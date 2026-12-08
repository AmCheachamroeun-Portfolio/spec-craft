import type { MatchMethod } from '../../src/features/pricing/priceSchema.ts'
import type { ProductMapping } from './config.ts'
import { normalizeId } from './normalize.ts'
import type { CatalogRef, RawQuote } from './types.ts'

/**
 * Model suffixes that turn one product into another ("RTX 4070" vs "RTX 4070 Ti SUPER", "7600" vs
 * "7600X"). A title that carries one of these must also carry it in the catalog name.
 */
const VARIANT_TOKENS = new Set([
  'ti',
  'super',
  'xt',
  'xtx',
  'gre',
  'x3d',
  'x',
  'f',
  'k',
  'kf',
  'ks',
  't',
  'g',
  'ge',
  'oc',
  'se',
  'v2',
  'v3',
])

/** Words that mean the listing is not a new, single, retail unit. */
const DISQUALIFIERS = new Set([
  'refurbished',
  'renewed',
  'used',
  'openbox',
  'open',
  'bundle',
  'combo',
  'preowned',
  'pre-owned',
  'bulk',
  'oem',
])

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, ' ')
    .split(' ')
    .map((token) => token.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean)
}

/**
 * Exact-model title check used only when a product has no identifier mapping. Every token of the
 * catalog name must appear in the title, and the title must not add a variant suffix or a
 * used/bundle marker the catalog name does not have.
 */
export function titleMatchesCatalogName(title: string, catalogName: string): boolean {
  const wanted = tokenize(catalogName)
  const have = new Set(tokenize(title))
  if (wanted.length === 0) return false
  if (!wanted.every((token) => have.has(token))) return false
  const wantedSet = new Set(wanted)
  for (const token of have) {
    if (wantedSet.has(token)) continue
    if (VARIANT_TOKENS.has(token) || DISQUALIFIERS.has(token)) return false
  }
  return true
}

export interface MatchResult {
  method: MatchMethod
}

/**
 * Decides whether a quote is the mapped catalog part. Identifiers must match exactly (after removing
 * punctuation and case). Without any identifier the title check above is the only evidence, and it is
 * only used for product pages the maintainer pointed at directly.
 */
export function matchQuote(
  quote: RawQuote,
  mapping: ProductMapping,
  catalogItem: CatalogRef,
): MatchResult | null {
  const pairs: [MatchMethod, string | null | undefined, string | null][] = [
    ['gtin', mapping.gtin, quote.gtin],
    ['mpn', mapping.mpn, quote.mpn],
    ['sku', mapping.sku, quote.sku],
  ]
  let conflict = false
  for (const [method, wanted, got] of pairs) {
    const a = normalizeId(wanted)
    const b = normalizeId(got)
    if (a && b) {
      if (a === b) return { method }
      conflict = true
    }
  }
  // A mapping that names an identifier the page contradicts is a wrong product, whatever the title says.
  if (conflict) return null
  const hasWanted = Boolean(mapping.gtin || mapping.mpn || mapping.sku)
  if (hasWanted) return null
  if (quote.title && titleMatchesCatalogName(quote.title, catalogItem.name))
    return { method: 'name' }
  return null
}
