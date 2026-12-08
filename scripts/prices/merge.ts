import {
  type Availability,
  type PriceEntry,
  type PriceFile,
} from '../../src/features/pricing/priceSchema.ts'
import type { Quote } from './types.ts'

const AVAILABILITY_RANK: Record<Availability, number> = {
  'in-stock': 0,
  'low-stock': 1,
  preorder: 2,
  unknown: 3,
  'out-of-stock': 4,
  discontinued: 5,
}

/** Even an unchanged price is re-confirmed this often, so "last checked" keeps moving while sources are healthy. */
export const HEARTBEAT_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

export type ChangeKind = 'added' | 'changed' | 'reconfirmed' | 'unchanged'

export interface Change {
  id: string
  kind: ChangeKind
  from: number | null
  to: number
  availability: Availability
  sourceId: string
}

/** Orders quotes for one part: in stock first, then the configured source order, then the lower price. */
export function pickBest(quotes: readonly Quote[]): Quote | undefined {
  return [...quotes].sort(
    (a, b) =>
      AVAILABILITY_RANK[a.availability] - AVAILABILITY_RANK[b.availability] ||
      a.priority - b.priority ||
      a.priceUsd - b.priceUsd ||
      a.sourceId.localeCompare(b.sourceId),
  )[0]
}

function entryFrom(quote: Quote, previous: PriceEntry | undefined, nowIso: string): PriceEntry {
  const unchanged =
    previous !== undefined &&
    previous.priceUsd === quote.priceUsd &&
    previous.availability === quote.availability &&
    previous.sourceId === quote.sourceId &&
    previous.sourceUrl === quote.sourceUrl
  return {
    priceUsd: quote.priceUsd,
    originalAmount: quote.amount,
    originalCurrency: quote.currency,
    availability: quote.availability,
    sourceId: quote.sourceId,
    sourceName: quote.sourceName,
    sourceUrl: quote.sourceUrl,
    origin: quote.origin,
    matchedBy: quote.matchedBy,
    matchedName: quote.matchedName,
    checkedAt: quote.origin === 'manual' ? quote.observedAt : nowIso,
    changedAt:
      unchanged && previous
        ? previous.changedAt
        : quote.origin === 'manual'
          ? quote.observedAt
          : nowIso,
  }
}

export interface MergeResult {
  file: PriceFile
  changes: Change[]
  /** True when the file would differ from the previous one. */
  dirty: boolean
}

/**
 * Applies validated quotes to the previous file. Parts without a validated quote are left exactly as
 * they were. The file is only rewritten when something changed or a price is due to be re-confirmed,
 * so a quiet day produces no commit and no deployment.
 */
export function mergeQuotes(previous: PriceFile, quotes: readonly Quote[], now: Date): MergeResult {
  const nowIso = now.toISOString()
  const grouped = new Map<string, Quote[]>()
  for (const quote of quotes) {
    const list = grouped.get(quote.catalogId) ?? []
    list.push(quote)
    grouped.set(quote.catalogId, list)
  }

  const entries: Record<string, PriceEntry> = { ...previous.entries }
  const changes: Change[] = []
  let dirty = false

  for (const [id, list] of [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    // Automatic quotes win; a manual price only fills in where nothing automatic was validated.
    const automatic = list.filter((q) => q.origin !== 'manual')
    const best = pickBest(automatic.length > 0 ? automatic : list)
    if (!best) continue
    const prev = previous.entries[id]
    const candidate = entryFrom(best, prev, nowIso)

    // A manual price that is older than what is already stored must not roll the price back.
    if (
      prev &&
      best.origin === 'manual' &&
      Date.parse(candidate.checkedAt) <= Date.parse(prev.checkedAt)
    ) {
      changes.push({
        id,
        kind: 'unchanged',
        from: prev.priceUsd,
        to: prev.priceUsd,
        availability: prev.availability,
        sourceId: prev.sourceId,
      })
      continue
    }

    const sameValue =
      prev !== undefined &&
      prev.priceUsd === candidate.priceUsd &&
      prev.availability === candidate.availability &&
      prev.sourceId === candidate.sourceId &&
      prev.sourceUrl === candidate.sourceUrl
    if (prev && sameValue) {
      const due =
        Date.parse(candidate.checkedAt) - Date.parse(prev.checkedAt) >= HEARTBEAT_DAYS * DAY_MS
      if (due) {
        entries[id] = {
          ...prev,
          checkedAt: candidate.checkedAt,
          matchedName: candidate.matchedName,
        }
        dirty = true
        changes.push({
          id,
          kind: 'reconfirmed',
          from: prev.priceUsd,
          to: prev.priceUsd,
          availability: prev.availability,
          sourceId: prev.sourceId,
        })
      } else {
        changes.push({
          id,
          kind: 'unchanged',
          from: prev.priceUsd,
          to: prev.priceUsd,
          availability: prev.availability,
          sourceId: prev.sourceId,
        })
      }
      continue
    }
    entries[id] = candidate
    dirty = true
    changes.push({
      id,
      kind: prev ? 'changed' : 'added',
      from: prev?.priceUsd ?? null,
      to: candidate.priceUsd,
      availability: candidate.availability,
      sourceId: candidate.sourceId,
    })
  }

  const file: PriceFile = dirty
    ? {
        schemaVersion: previous.schemaVersion,
        generatedAt: nowIso,
        lastSuccessfulRunAt: nowIso,
        entries: sortEntries(entries),
      }
    : previous
  return { file, changes, dirty }
}

function sortEntries(entries: Record<string, PriceEntry>): Record<string, PriceEntry> {
  return Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)))
}
