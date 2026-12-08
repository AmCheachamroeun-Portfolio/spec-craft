import type { Availability } from '../../src/features/pricing/priceSchema.ts'

/**
 * Parses a price written as text. Only unambiguous formats are accepted: plain digits with an optional
 * decimal point, optionally with comma thousands separators and a currency symbol or code around them.
 * "1.299,00" (European) is rejected rather than guessed, because misreading it is a 100x error.
 */
export function parsePriceText(text: string): number | null {
  const cleaned = text
    .replace(/[\s\u00a0]/g, '')
    .replace(/^(?:USD|KHR|US|[$€£៛¥])+/i, '')
    .replace(/(?:USD|KHR|[$€£៛¥])+$/i, '')
  let value: number | null = null
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,4})?$/.test(cleaned)) value = Number(cleaned.replace(/,/g, ''))
  else if (/^\d+(?:\.\d{1,4})?$/.test(cleaned)) value = Number(cleaned)
  // Zero is "no price", not a price: a free listing is almost always a placeholder.
  return value !== null && Number.isFinite(value) && value > 0 ? value : null
}

/** Converts to USD using a configured table (units per one dollar). Returns null for unknown currencies. */
export function toUsd(
  amount: number,
  currency: string,
  perUsd: Readonly<Record<string, number>>,
): number | null {
  const rate = perUsd[currency.toUpperCase()]
  if (rate === undefined || !Number.isFinite(rate) || rate <= 0) return null
  if (!Number.isFinite(amount)) return null
  return Math.round((amount / rate) * 100) / 100
}

/** Maps schema.org availability URLs and the loose words feeds use onto SpecCraft's availability values. */
export function parseAvailability(value: unknown): Availability {
  if (typeof value === 'boolean') return value ? 'in-stock' : 'out-of-stock'
  if (typeof value !== 'string') return 'unknown'
  const text = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/schema\.org\//, '')
  if (/^(instock|in[ _-]?stock|available|true|yes|1)$/.test(text)) return 'in-stock'
  if (/^(limitedavailability|low[ _-]?stock|limited)$/.test(text)) return 'low-stock'
  if (
    /^(outofstock|out[ _-]?of[ _-]?stock|soldout|sold[ _-]?out|unavailable|false|no|0)$/.test(text)
  )
    return 'out-of-stock'
  if (/^(preorder|pre[ _-]?order|presale|backorder)$/.test(text)) return 'preorder'
  if (/^(discontinued)$/.test(text)) return 'discontinued'
  return 'unknown'
}

export function normalizeId(value: string | null | undefined): string | null {
  if (!value) return null
  const cleaned = value.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return cleaned.length >= 3 ? cleaned : null
}
