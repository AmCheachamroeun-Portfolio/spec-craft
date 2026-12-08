import type { PriceFile } from '../../src/features/pricing/priceSchema.ts'
import { fetchFeedQuotes } from './adapters/feed.ts'
import { fetchPageQuotes } from './adapters/jsonld.ts'
import { manualQuotes } from './adapters/manual.ts'
import type { FxFile, ManualFile, ProductMapping, SourceConfig, SourcesFile } from './config.ts'
import type { HttpClient } from './http.ts'
import { matchQuote } from './match.ts'
import { mergeQuotes, type Change } from './merge.ts'
import { toUsd } from './normalize.ts'
import type { CatalogRef, Logger, Quote, RawQuote } from './types.ts'
import {
  DEFAULT_LIMITS,
  validateQuote,
  type RejectReason,
  type ValidationLimits,
} from './validate.ts'

export interface PipelineInput {
  catalog: readonly CatalogRef[]
  previous: PriceFile
  sources: SourcesFile
  fx: FxFile
  manual: ManualFile
  http: HttpClient
  env: NodeJS.ProcessEnv
  now: Date
  log: Logger
  /** Restrict the run to these source ids; null runs every enabled source. */
  onlySources: readonly string[] | null
  manualOnly: boolean
  limits?: ValidationLimits
}

export interface SourceReport {
  id: string
  status: 'ok' | 'failed' | 'skipped'
  fetched: number
  matched: number
  accepted: number
  rejected: Partial<
    Record<RejectReason | 'no-match' | 'unknown-currency' | 'unparseable-price', number>
  >
  error?: string
}

export interface PipelineResult {
  file: PriceFile
  dirty: boolean
  changes: Change[]
  sources: SourceReport[]
  /** True when at least one enabled source was attempted and none of them worked. */
  allSourcesFailed: boolean
}

function bump(map: SourceReport['rejected'], key: keyof SourceReport['rejected']): void {
  map[key] = (map[key] ?? 0) + 1
}

/** Converts, matches and validates raw quotes for one source. Pure apart from logging. */
function processQuotes(
  source: SourceConfig,
  priority: number,
  raws: readonly RawQuote[],
  catalogById: ReadonlyMap<string, CatalogRef>,
  input: PipelineInput,
  report: SourceReport,
): Quote[] {
  const limits = input.limits ?? DEFAULT_LIMITS
  const accepted: Quote[] = []
  const nowIso = input.now.toISOString()
  for (const [catalogId, mapping] of Object.entries(source.products) as [
    string,
    ProductMapping,
  ][]) {
    const item = catalogById.get(catalogId)
    if (!item) {
      input.log('warn', 'source.unknown-catalog-id', { source: source.id, catalogId })
      continue
    }
    const candidates = raws
      .map((raw) => ({ raw, match: matchQuote(raw, mapping, item) }))
      .filter((entry) => entry.match !== null)
    if (candidates.length === 0) {
      bump(report.rejected, 'no-match')
      input.log('warn', 'quote.no-match', { source: source.id, catalogId })
      continue
    }
    // Two different listings matching one part is ambiguous; an exact match must be unique.
    const distinct = new Set(
      candidates.map((entry) => `${entry.raw.url}|${entry.raw.amount}|${entry.raw.currency}`),
    )
    if (distinct.size > 1) {
      bump(report.rejected, 'no-match')
      input.log('warn', 'quote.ambiguous', {
        source: source.id,
        catalogId,
        listings: distinct.size,
      })
      continue
    }
    const first = candidates[0]
    if (!first?.match) continue
    report.matched += 1
    const { raw, match } = first
    if (raw.amount === null) {
      bump(report.rejected, 'unparseable-price')
      input.log('warn', 'quote.unparseable-price', { source: source.id, catalogId })
      continue
    }
    const currency = raw.currency ?? ''
    const priceUsd = toUsd(raw.amount, currency, input.fx.perUsd)
    if (priceUsd === null) {
      bump(report.rejected, 'unknown-currency')
      input.log('warn', 'quote.unknown-currency', { source: source.id, catalogId, currency })
      continue
    }
    const quote: Quote = {
      catalogId,
      sourceId: source.id,
      sourceName: source.name,
      sourceUrl: raw.url,
      origin: source.kind === 'feed' ? 'feed' : 'html',
      matchedBy: match.method,
      matchedName: raw.title,
      amount: raw.amount,
      currency: currency.toUpperCase(),
      priceUsd,
      availability: raw.availability,
      observedAt: nowIso,
      priority,
    }
    const verdict = validateQuote(
      quote,
      item,
      input.previous.entries[catalogId],
      input.now.getTime(),
      limits,
    )
    if (!verdict.ok) {
      bump(report.rejected, verdict.reason)
      input.log('warn', 'quote.rejected', {
        source: source.id,
        catalogId,
        reason: verdict.reason,
        priceUsd,
      })
      continue
    }
    report.accepted += 1
    accepted.push(quote)
  }
  return accepted
}

export async function runPipeline(input: PipelineInput): Promise<PipelineResult> {
  const catalogById = new Map(input.catalog.map((item) => [item.id, item]))
  const quotes: Quote[] = []
  const reports: SourceReport[] = []
  const only = input.onlySources ? new Set(input.onlySources) : null
  const limits = input.limits ?? DEFAULT_LIMITS

  if (!input.manualOnly) {
    for (const [priority, source] of input.sources.sources.entries()) {
      const report: SourceReport = {
        id: source.id,
        status: 'ok',
        fetched: 0,
        matched: 0,
        accepted: 0,
        rejected: {},
      }
      reports.push(report)
      if (!source.enabled || (only && !only.has(source.id))) {
        report.status = 'skipped'
        input.log('info', 'source.skipped', { source: source.id, enabled: source.enabled })
        continue
      }
      input.log('info', 'source.start', {
        source: source.id,
        kind: source.kind,
        products: Object.keys(source.products).length,
      })
      try {
        let raws: RawQuote[] = []
        if (source.kind === 'feed') {
          raws = await fetchFeedQuotes(source, input.http, input.env)
        } else {
          const pages = await fetchPageQuotes(source, input.http, (catalogId, error) =>
            input.log('warn', 'page.failed', {
              source: source.id,
              catalogId,
              error: error instanceof Error ? error.message : 'error',
            }),
          )
          raws = pages.flatMap((page) => page.quotes)
          if (pages.length === 0 && Object.keys(source.products).length > 0)
            throw new Error('no product page could be read')
        }
        report.fetched = raws.length
        quotes.push(...processQuotes(source, priority, raws, catalogById, input, report))
        input.log('info', 'source.done', {
          source: source.id,
          fetched: report.fetched,
          matched: report.matched,
          accepted: report.accepted,
        })
      } catch (error) {
        report.status = 'failed'
        report.error = error instanceof Error ? error.message : 'unknown error'
        input.log('error', 'source.failed', { source: source.id, error: report.error })
      }
    }
  }

  // Hand-entered prices are validated like any other and only fill gaps left by automatic sources.
  for (const manual of manualQuotes(input.manual)) {
    const item = catalogById.get(manual.catalogId)
    if (!item) {
      input.log('warn', 'manual.unknown-catalog-id', { catalogId: manual.catalogId })
      continue
    }
    const priceUsd = toUsd(manual.amount, manual.currency, input.fx.perUsd)
    if (priceUsd === null) {
      input.log('warn', 'manual.unknown-currency', {
        catalogId: manual.catalogId,
        currency: manual.currency,
      })
      continue
    }
    const quote: Quote = {
      catalogId: manual.catalogId,
      sourceId: 'manual',
      sourceName: manual.sourceName,
      sourceUrl: manual.sourceUrl,
      origin: 'manual',
      matchedBy: 'manual',
      matchedName: null,
      amount: manual.amount,
      currency: manual.currency,
      priceUsd,
      availability: manual.availability,
      observedAt: manual.observedAt,
      priority: Number.MAX_SAFE_INTEGER,
    }
    const verdict = validateQuote(
      quote,
      item,
      input.previous.entries[manual.catalogId],
      input.now.getTime(),
      limits,
    )
    if (!verdict.ok) {
      input.log('warn', 'manual.rejected', { catalogId: manual.catalogId, reason: verdict.reason })
      continue
    }
    quotes.push(quote)
  }

  const merged = mergeQuotes(input.previous, quotes, input.now)
  const attempted = reports.filter((r) => r.status !== 'skipped')
  return {
    file: merged.file,
    dirty: merged.dirty,
    changes: merged.changes,
    sources: reports,
    allSourcesFailed: attempted.length > 0 && attempted.every((r) => r.status === 'failed'),
  }
}
