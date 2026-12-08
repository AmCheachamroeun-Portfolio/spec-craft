import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { catalogIdSchema, sourceIdSchema } from '../../src/features/pricing/priceSchema.ts'

const identifier = z.string().min(2).max(80)
const httpsUrl = z
  .url()
  .max(2000)
  .refine((v) => v.startsWith('https://'), 'must be an https URL')
const isoDate = z.iso.date()

const productMapping = z
  .object({
    mpn: identifier.optional(),
    gtin: identifier.optional(),
    sku: identifier.optional(),
    /** Product page (required for `product-pages` sources, optional for feeds). */
    url: httpsUrl.optional(),
  })
  .strict()
export type ProductMapping = z.infer<typeof productMapping>

/**
 * Why SpecCraft is allowed to collect from a source. A source cannot be enabled without it, so the
 * permission check is a reviewable record in the repository rather than an assumption in code.
 */
const permission = z.object({
  basis: z.enum(['official-api', 'product-feed', 'written-permission', 'terms-allow']),
  evidenceUrl: httpsUrl,
  verifiedOn: isoDate,
  notes: z.string().min(10).max(500),
})

const feedConfig = z.object({
  url: httpsUrl,
  format: z.enum(['json', 'csv']),
  /** Name of an environment variable holding a bearer token (set as a repository secret). Never the token itself. */
  tokenEnv: z
    .string()
    .regex(/^[A-Z][A-Z0-9_]{2,60}$/)
    .optional(),
  /** Dotted path to the array of products inside a JSON document; omit when the document is the array. */
  itemsPath: z.string().max(100).optional(),
  fields: z.object({
    title: z.string().max(100),
    price: z.string().max(100),
    currency: z.string().max(100).optional(),
    availability: z.string().max(100).optional(),
    url: z.string().max(100).optional(),
    mpn: z.string().max(100).optional(),
    gtin: z.string().max(100).optional(),
    sku: z.string().max(100).optional(),
  }),
  /** Used when the feed has no currency column. */
  defaultCurrency: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
})

const sourceSchema = z
  .object({
    id: sourceIdSchema,
    name: z.string().min(2).max(80),
    enabled: z.boolean(),
    kind: z.enum(['feed', 'product-pages']),
    /** Product page or storefront to show people as the price source. */
    homepage: httpsUrl,
    permission: permission.optional(),
    feed: feedConfig.optional(),
    products: z.record(catalogIdSchema, productMapping),
    requestDelayMs: z.number().int().min(500).max(60_000).optional(),
  })
  .superRefine((source, ctx) => {
    if (source.enabled && !source.permission) {
      ctx.addIssue({
        code: 'custom',
        message: `source "${source.id}" is enabled without a recorded permission`,
      })
    }
    if (source.kind === 'feed' && !source.feed) {
      ctx.addIssue({
        code: 'custom',
        message: `source "${source.id}" is a feed but has no feed settings`,
      })
    }
    if (source.kind === 'product-pages') {
      for (const [id, mapping] of Object.entries(source.products)) {
        if (!mapping.url)
          ctx.addIssue({ code: 'custom', message: `${source.id}: product ${id} needs a url` })
      }
    }
  })
export type SourceConfig = z.infer<typeof sourceSchema>

export const sourcesFileSchema = z.object({
  schemaVersion: z.literal(1),
  defaults: z.object({
    requestDelayMs: z.number().int().min(500).max(60_000),
    timeoutMs: z.number().int().min(1000).max(60_000),
    maxRetries: z.number().int().min(0).max(4),
    userAgent: z.string().min(10).max(200),
  }),
  sources: z.array(sourceSchema),
})
export type SourcesFile = z.infer<typeof sourcesFileSchema>

export const fxFileSchema = z.object({
  schemaVersion: z.literal(1),
  asOf: isoDate,
  note: z.string().max(300),
  /** Units of each currency per one US dollar. */
  perUsd: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().finite().positive()),
})
export type FxFile = z.infer<typeof fxFileSchema>

export const manualFileSchema = z.object({
  schemaVersion: z.literal(1),
  entries: z.array(
    z.object({
      id: catalogIdSchema,
      amount: z.number().finite().positive().max(1e9),
      currency: z.string().regex(/^[A-Z]{3}$/),
      availability: z.enum([
        'in-stock',
        'low-stock',
        'out-of-stock',
        'preorder',
        'discontinued',
        'unknown',
      ]),
      sourceName: z.string().min(2).max(80),
      sourceUrl: httpsUrl,
      /** The day a person looked at the price. Manual prices go stale like any other. */
      checkedOn: isoDate,
    }),
  ),
})
export type ManualFile = z.infer<typeof manualFileSchema>

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'))
}

export function parseSources(raw: unknown): SourcesFile {
  const file = sourcesFileSchema.parse(raw)
  const ids = new Set<string>()
  for (const source of file.sources) {
    if (ids.has(source.id)) throw new Error(`duplicate source id "${source.id}"`)
    ids.add(source.id)
  }
  return file
}
