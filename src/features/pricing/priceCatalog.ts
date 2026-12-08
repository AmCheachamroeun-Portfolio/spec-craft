import pricesRaw from './data/prices.json'
import {
  emptyPriceFile,
  priceEntrySchema,
  PRICE_FILE_VERSION,
  type PriceEntry,
} from './priceSchema'

export interface PriceCatalog {
  entries: ReadonlyMap<string, PriceEntry>
  generatedAt: string | null
  lastSuccessfulRunAt: string | null
  /** Entries that failed validation and were ignored. The rest of the file is still used. */
  rejected: string[]
}

export const EMPTY_PRICE_CATALOG: PriceCatalog = {
  entries: new Map(),
  generatedAt: null,
  lastSuccessfulRunAt: null,
  rejected: [],
}

const isoOrNull = (value: unknown): string | null =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null

/**
 * Reads the collected price file defensively. A malformed file or entry never throws and never blocks
 * the app: bad entries are dropped one by one, and the app falls back to the bundled reference prices.
 * Pass `knownIds` to also drop entries for parts that are not in the hardware catalog.
 */
export function parsePriceCatalog(raw: unknown, knownIds?: ReadonlySet<string>): PriceCatalog {
  const fallback = emptyPriceFile()
  if (typeof raw !== 'object' || raw === null) return { ...EMPTY_PRICE_CATALOG, rejected: ['file'] }
  const file = raw as Record<string, unknown>
  if (
    file.schemaVersion !== PRICE_FILE_VERSION ||
    typeof file.entries !== 'object' ||
    file.entries === null
  ) {
    return { ...EMPTY_PRICE_CATALOG, rejected: ['file'] }
  }
  const entries = new Map<string, PriceEntry>()
  const rejected: string[] = []
  for (const [id, value] of Object.entries(file.entries as Record<string, unknown>)) {
    const parsed = priceEntrySchema.safeParse(value)
    if (!parsed.success || (knownIds && !knownIds.has(id))) {
      rejected.push(id)
      continue
    }
    entries.set(id, parsed.data)
  }
  return {
    entries,
    generatedAt: isoOrNull(file.generatedAt) ?? fallback.generatedAt,
    lastSuccessfulRunAt: isoOrNull(file.lastSuccessfulRunAt) ?? fallback.lastSuccessfulRunAt,
    rejected,
  }
}

/** The price file bundled with this build. Replaced by the scheduled update job. */
export const priceCatalog: PriceCatalog = parsePriceCatalog(pricesRaw)
