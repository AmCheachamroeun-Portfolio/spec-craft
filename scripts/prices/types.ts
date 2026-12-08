import type {
  Availability,
  MatchMethod,
  PriceOrigin,
} from '../../src/features/pricing/priceSchema.ts'

/** A price as a source reported it, before any validation. Everything here is untrusted text or numbers. */
export interface RawQuote {
  sourceId: string
  /** Product title exactly as the source wrote it. */
  title: string | null
  mpn: string | null
  gtin: string | null
  sku: string | null
  /** Price as a number, or null when the source's text could not be parsed unambiguously. */
  amount: number | null
  currency: string | null
  availability: Availability
  url: string
}

export interface CatalogRef {
  id: string
  name: string
  category: string
  /** Bundled reference price in USD (null when unknown). Used only as a sanity band. */
  referenceUsd: number | null
}

/** A quote that was matched to one catalog part and converted to USD, ready for validation. */
export interface Quote {
  catalogId: string
  sourceId: string
  sourceName: string
  sourceUrl: string
  origin: PriceOrigin
  matchedBy: MatchMethod
  matchedName: string | null
  amount: number
  currency: string
  priceUsd: number
  availability: Availability
  /** When the source was actually read (a run timestamp, or the date a person checked a manual price). */
  observedAt: string
  /** Position of the source in the configuration; lower wins ties. */
  priority: number
}

export type LogLevel = 'info' | 'warn' | 'error'
export type Logger = (level: LogLevel, event: string, fields?: Record<string, unknown>) => void
