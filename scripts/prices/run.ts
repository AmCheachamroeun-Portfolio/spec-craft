/**
 * Price update entry point.
 *
 *   node scripts/prices/run.ts [--dry-run] [--check] [--source <id>]... [--manual-only]
 *                              [--prices <file>] [--now <iso>] [--summary <file>]
 *
 * Exit codes: 0 success (including "nothing to do"), 1 fatal configuration or file error,
 * 3 every enabled source failed (nothing is written).
 */
import { appendFileSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
import { fxFileSchema, manualFileSchema, parseSources, readJson } from './config.ts'
import { createHttpClient } from './http.ts'
import { runPipeline } from './pipeline.ts'
import { readPriceFile, writePriceFileAtomically } from './store.ts'
import type { CatalogRef, LogLevel, Logger } from './types.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const catalogDir = join(root, 'src/features/catalog/data')

interface Args {
  dryRun: boolean
  sources: string[]
  manualOnly: boolean
  prices: string
  now: Date
  summary: string | null
  check: boolean
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    dryRun: false,
    sources: [],
    manualOnly: false,
    prices: join(root, 'src/features/pricing/data/prices.json'),
    now: new Date(),
    summary: process.env.GITHUB_STEP_SUMMARY ?? null,
    check: false,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    const next = () => {
      const value = argv[(i += 1)]
      if (!value) throw new Error(`${arg} needs a value`)
      return value
    }
    if (arg === '--dry-run') args.dryRun = true
    else if (arg === '--manual-only') args.manualOnly = true
    else if (arg === '--check') args.check = true
    else if (arg === '--source') args.sources.push(next())
    else if (arg === '--prices') args.prices = resolve(next())
    else if (arg === '--summary') args.summary = resolve(next())
    else if (arg === '--now') {
      args.now = new Date(next())
      if (Number.isNaN(args.now.getTime())) throw new Error('--now is not a valid date')
    } else throw new Error(`unknown argument ${arg}`)
  }
  return args
}

/** Minimal view of the hardware catalog: just what matching and validation need. */
const catalogItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  price: z.object({ amountUsd: z.number().nullable() }),
})

export function loadCatalogRefs(directory: string = catalogDir): CatalogRef[] {
  const refs: CatalogRef[] = []
  for (const file of readdirSync(directory)
    .filter((name) => name.endsWith('.json') && name !== 'manufacturers.json')
    .sort()) {
    const parsed = z
      .object({ items: z.array(catalogItemSchema) })
      .parse(JSON.parse(readFileSync(join(directory, file), 'utf8')))
    for (const item of parsed.items) {
      refs.push({
        id: item.id,
        name: item.name,
        category: item.category,
        referenceUsd: item.price.amountUsd,
      })
    }
  }
  return refs
}

const log: Logger = (level: LogLevel, event, fields = {}) => {
  // One JSON object per line: easy to read in the Actions log and to grep. Secrets are never passed here.
  process.stdout.write(
    `${JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields })}\n`,
  )
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2))
  const sources = parseSources(readJson(join(root, 'data/price-sources.json')))
  const fx = fxFileSchema.parse(readJson(join(root, 'data/fx-rates.json')))
  const manual = manualFileSchema.parse(readJson(join(root, 'data/manual-prices.json')))
  const catalog = loadCatalogRefs()
  const ids = new Set(catalog.map((item) => item.id))
  const previous = readPriceFile(args.prices)

  for (const source of sources.sources) {
    for (const id of Object.keys(source.products)) {
      if (!ids.has(id)) throw new Error(`source ${source.id} maps unknown catalog id "${id}"`)
    }
  }

  if (args.check) {
    log('info', 'check.ok', {
      sources: sources.sources.length,
      enabled: sources.sources.filter((s) => s.enabled).length,
      manualEntries: manual.entries.length,
      priceEntries: Object.keys(previous.entries).length,
    })
    return 0
  }

  const http = createHttpClient({
    userAgent: sources.defaults.userAgent,
    timeoutMs: sources.defaults.timeoutMs,
    maxRetries: sources.defaults.maxRetries,
    delayMs: sources.defaults.requestDelayMs,
    log,
  })

  log('info', 'run.start', {
    dryRun: args.dryRun,
    enabledSources: sources.sources.filter((s) => s.enabled).length,
    manualEntries: manual.entries.length,
  })
  const result = await runPipeline({
    catalog,
    previous,
    sources,
    fx,
    manual,
    http,
    env: process.env,
    now: args.now,
    log,
    onlySources: args.sources.length > 0 ? args.sources : null,
    manualOnly: args.manualOnly,
  })

  for (const change of result.changes.filter((c) => c.kind !== 'unchanged'))
    log('info', `price.${change.kind}`, { ...change })
  const counts = Object.fromEntries(
    ['added', 'changed', 'reconfirmed', 'unchanged'].map((kind) => [
      kind,
      result.changes.filter((c) => c.kind === kind).length,
    ]),
  )

  if (result.allSourcesFailed) {
    log('error', 'run.failed', {
      reason: 'every enabled source failed; the price file was not touched',
    })
    summarize(
      args.summary,
      '### Price update failed\nEvery enabled source failed. The price file was not changed.',
    )
    return 3
  }
  if (!result.dirty) {
    log('info', 'run.nothing-to-write', counts)
    summarize(args.summary, `### Price update\nNothing to write. ${JSON.stringify(counts)}`)
    return 0
  }
  if (args.dryRun) {
    log('info', 'run.dry-run', { wouldWrite: Object.keys(result.file.entries).length, ...counts })
    summarize(
      args.summary,
      `### Price update (dry run)\nWould write ${Object.keys(result.file.entries).length} prices. ${JSON.stringify(counts)}`,
    )
    return 0
  }
  writePriceFileAtomically(args.prices, result.file, ids)
  log('info', 'run.written', { entries: Object.keys(result.file.entries).length, ...counts })
  summarize(
    args.summary,
    `### Price update\nWrote ${Object.keys(result.file.entries).length} prices. ${JSON.stringify(counts)}`,
  )
  return 0
}

function summarize(path: string | null, markdown: string): void {
  if (!path) return
  try {
    appendFileSync(path, `${markdown}\n`)
  } catch {
    /* a missing summary file must never fail the run */
  }
}

const isMain =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().then(
    (code) => process.exit(code),
    (error: unknown) => {
      log('error', 'run.fatal', { error: error instanceof Error ? error.message : String(error) })
      process.exit(1)
    },
  )
}
