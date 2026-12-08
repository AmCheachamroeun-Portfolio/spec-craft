import { z } from 'zod'

/**
 * Schema of the collected price file (`data/prices.json`). It is shared by the update script (Node)
 * and the app (browser), so this file must only import Zod: no catalog, no React, no path aliases.
 *
 * Everything in the file is treated as untrusted data. Strings are only ever rendered as text, and
 * the only URL scheme accepted for links is https.
 */

export const PRICE_FILE_VERSION = 1

export const AVAILABILITY = [
  'in-stock',
  'low-stock',
  'out-of-stock',
  'preorder',
  'discontinued',
  'unknown',
] as const
export type Availability = (typeof AVAILABILITY)[number]

/** How a price reached the file: a product feed, a product page, or a person typing it in. */
export const PRICE_ORIGINS = ['feed', 'html', 'manual'] as const
export type PriceOrigin = (typeof PRICE_ORIGINS)[number]

export const MATCH_METHODS = ['mpn', 'gtin', 'sku', 'url', 'name', 'manual'] as const
export type MatchMethod = (typeof MATCH_METHODS)[number]

export const catalogIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(120)
export const sourceIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(40)

const httpsUrl = z
  .url()
  .max(2000)
  .refine((value) => value.startsWith('https://'), 'only https links are accepted')

export const priceEntrySchema = z.object({
  /** Normalised price in US dollars, never zero or negative. */
  priceUsd: z.number().finite().positive().max(100_000),
  /** Price exactly as the source published it, kept for auditing the conversion. */
  originalAmount: z.number().finite().positive().max(1e9),
  originalCurrency: z.string().regex(/^[A-Z]{3}$/),
  availability: z.enum(AVAILABILITY),
  sourceId: sourceIdSchema,
  sourceName: z.string().min(1).max(80),
  sourceUrl: httpsUrl,
  origin: z.enum(PRICE_ORIGINS),
  matchedBy: z.enum(MATCH_METHODS),
  /** Product title as the source wrote it. Display as plain text only. */
  matchedName: z.string().max(200).nullable(),
  /** Last time this price was confirmed by a successful check. */
  checkedAt: z.iso.datetime(),
  /** Last time the price or availability actually changed. */
  changedAt: z.iso.datetime(),
})
export type PriceEntry = z.infer<typeof priceEntrySchema>

export const priceFileSchema = z.object({
  schemaVersion: z.literal(PRICE_FILE_VERSION),
  /** When the file was last written by the update script. */
  generatedAt: z.iso.datetime().nullable(),
  /** When a run last validated at least one price. Null until the first success. */
  lastSuccessfulRunAt: z.iso.datetime().nullable(),
  entries: z.record(catalogIdSchema, priceEntrySchema),
})
export type PriceFile = z.infer<typeof priceFileSchema>

export function emptyPriceFile(): PriceFile {
  return {
    schemaVersion: PRICE_FILE_VERSION,
    generatedAt: null,
    lastSuccessfulRunAt: null,
    entries: {},
  }
}
