// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { PriceEntry } from '../../src/features/pricing/priceSchema.ts'
import type { CatalogRef, Quote } from './types.ts'
import { validateQuote } from './validate.ts'

const NOW = Date.parse('2026-12-08T00:00:00.000Z')
const item: CatalogRef = {
  id: 'amd-ryzen-5-7600',
  name: 'AMD Ryzen 5 7600',
  category: 'cpu',
  referenceUsd: 189,
}
const quote = (patch: Partial<Quote> = {}): Quote => ({
  catalogId: item.id,
  sourceId: 'shop',
  sourceName: 'Shop',
  sourceUrl: 'https://shop.example/p',
  origin: 'feed',
  matchedBy: 'mpn',
  matchedName: 'AMD Ryzen 5 7600',
  amount: 180,
  currency: 'USD',
  priceUsd: 180,
  availability: 'in-stock',
  observedAt: '2026-12-08T00:00:00.000Z',
  priority: 0,
  ...patch,
})
const previous: PriceEntry = {
  priceUsd: 180,
  originalAmount: 180,
  originalCurrency: 'USD',
  availability: 'in-stock',
  sourceId: 'shop',
  sourceName: 'Shop',
  sourceUrl: 'https://shop.example/p',
  origin: 'feed',
  matchedBy: 'mpn',
  matchedName: null,
  checkedAt: '2026-12-01T00:00:00.000Z',
  changedAt: '2026-12-01T00:00:00.000Z',
}

describe('validateQuote', () => {
  it('accepts a sensible price', () => {
    expect(validateQuote(quote(), item, previous, NOW)).toEqual({ ok: true })
  })
  it('rejects zero, negative, NaN and sub-dollar prices', () => {
    expect(validateQuote(quote({ priceUsd: 0 }), item, undefined, NOW)).toEqual({
      ok: false,
      reason: 'below-minimum',
    })
    expect(validateQuote(quote({ priceUsd: -5 }), item, undefined, NOW)).toEqual({
      ok: false,
      reason: 'below-minimum',
    })
    expect(validateQuote(quote({ priceUsd: Number.NaN }), item, undefined, NOW)).toEqual({
      ok: false,
      reason: 'not-a-number',
    })
    expect(
      validateQuote(quote({ priceUsd: 0.5 }), { ...item, referenceUsd: null }, undefined, NOW),
    ).toEqual({ ok: false, reason: 'below-minimum' })
  })
  it('rejects absurdly high prices', () => {
    expect(
      validateQuote(
        quote({ priceUsd: 1_000_000 }),
        { ...item, referenceUsd: null },
        undefined,
        NOW,
      ),
    ).toEqual({ ok: false, reason: 'above-maximum' })
  })
  it('rejects a price far from the reference price (a likely wrong product)', () => {
    expect(validateQuote(quote({ priceUsd: 20 }), item, undefined, NOW)).toEqual({
      ok: false,
      reason: 'outside-reference-band',
    })
    expect(validateQuote(quote({ priceUsd: 1200 }), item, undefined, NOW)).toEqual({
      ok: false,
      reason: 'outside-reference-band',
    })
  })
  it('skips the reference band for parts with no reference or a free bundled one', () => {
    expect(
      validateQuote(quote({ priceUsd: 5000 }), { ...item, referenceUsd: null }, undefined, NOW).ok,
    ).toBe(true)
    expect(
      validateQuote(quote({ priceUsd: 25 }), { ...item, referenceUsd: 0 }, undefined, NOW).ok,
    ).toBe(true)
  })
  it('rejects implausible jumps against the previous price but lets a person override them', () => {
    const wide = { ...item, referenceUsd: null }
    expect(validateQuote(quote({ priceUsd: 60 }), wide, previous, NOW)).toEqual({
      ok: false,
      reason: 'implausible-drop',
    })
    expect(validateQuote(quote({ priceUsd: 500 }), wide, previous, NOW)).toEqual({
      ok: false,
      reason: 'implausible-rise',
    })
    expect(validateQuote(quote({ priceUsd: 60, origin: 'manual' }), wide, previous, NOW).ok).toBe(
      true,
    )
  })
  it('rejects non-https links and timestamps from the future', () => {
    expect(
      validateQuote(quote({ sourceUrl: 'http://shop.example/p' }), item, undefined, NOW),
    ).toEqual({ ok: false, reason: 'invalid-url' })
    expect(
      validateQuote(quote({ observedAt: '2027-06-01T00:00:00.000Z' }), item, undefined, NOW),
    ).toEqual({ ok: false, reason: 'invalid-timestamp' })
    expect(validateQuote(quote({ observedAt: 'soon' }), item, undefined, NOW)).toEqual({
      ok: false,
      reason: 'invalid-timestamp',
    })
  })
})
