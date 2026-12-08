// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { matchQuote, titleMatchesCatalogName, tokenize } from './match.ts'
import type { CatalogRef, RawQuote } from './types.ts'

const ref = (name: string): CatalogRef => ({ id: 'x', name, category: 'cpu', referenceUsd: 100 })
const quote = (patch: Partial<RawQuote>): RawQuote => ({
  sourceId: 's',
  title: null,
  mpn: null,
  gtin: null,
  sku: null,
  amount: 10,
  currency: 'USD',
  availability: 'in-stock',
  url: 'https://shop.example/p',
  ...patch,
})

describe('titleMatchesCatalogName', () => {
  it('accepts the exact model with extra descriptive words', () => {
    expect(titleMatchesCatalogName('AMD Ryzen 5 7600 Processor (Box)', 'AMD Ryzen 5 7600')).toBe(
      true,
    )
    expect(titleMatchesCatalogName('Kingston NV2 1TB M.2 SSD', 'Kingston NV2 1TB')).toBe(true)
  })
  it('rejects a different model that shares the same words', () => {
    expect(titleMatchesCatalogName('AMD Ryzen 5 7600X Processor', 'AMD Ryzen 5 7600')).toBe(false)
    expect(titleMatchesCatalogName('Intel Core i5-12400F', 'Intel Core i5-12400')).toBe(false)
    expect(
      titleMatchesCatalogName(
        'NVIDIA GeForce RTX 4070 Ti SUPER',
        'NVIDIA GeForce RTX 4070 SUPER Founders Edition',
      ),
    ).toBe(false)
  })
  it('rejects variant suffixes the catalog name does not have', () => {
    expect(titleMatchesCatalogName('GeForce RTX 4070 SUPER', 'GeForce RTX 4070')).toBe(false)
    expect(titleMatchesCatalogName('Ryzen 7 7800X3D', 'Ryzen 7 7800')).toBe(false)
  })
  it('rejects used, refurbished and bundled listings', () => {
    expect(titleMatchesCatalogName('Corsair RM750e Refurbished', 'Corsair RM750e')).toBe(false)
    expect(titleMatchesCatalogName('Corsair RM750e Open Box', 'Corsair RM750e')).toBe(false)
    expect(titleMatchesCatalogName('Corsair RM750e + cable bundle', 'Corsair RM750e')).toBe(false)
  })
  it('requires every catalog token', () => {
    expect(titleMatchesCatalogName('AMD Ryzen 5 Processor', 'AMD Ryzen 5 7600')).toBe(false)
    expect(titleMatchesCatalogName('anything', '')).toBe(false)
  })
  it('tokenizes consistently', () => {
    expect(tokenize('Intel® Core™ i5-12400F')).toEqual(['intel', 'core', 'i5', '12400f'])
  })
})

describe('matchQuote', () => {
  const item = ref('AMD Ryzen 5 7600')
  it('matches on an identifier regardless of case and punctuation', () => {
    expect(
      matchQuote(quote({ mpn: '100-100001015box' }), { mpn: '100-100001015BOX' }, item),
    ).toEqual({ method: 'mpn' })
    expect(matchQuote(quote({ gtin: '0730143314930' }), { gtin: '730143314930' }, item)).toBeNull()
  })
  it('prefers the strongest identifier and never accepts a contradicted one', () => {
    expect(
      matchQuote(quote({ gtin: 'AAA111', mpn: 'BBB222' }), { gtin: 'AAA111', mpn: 'BBB222' }, item),
    ).toEqual({ method: 'gtin' })
    expect(
      matchQuote(quote({ mpn: 'OTHER-1', title: 'AMD Ryzen 5 7600' }), { mpn: 'RIGHT-1' }, item),
    ).toBeNull()
  })
  it('does not fall back to the title when an identifier was configured but the listing has none', () => {
    expect(matchQuote(quote({ title: 'AMD Ryzen 5 7600' }), { mpn: 'RIGHT-1' }, item)).toBeNull()
  })
  it('uses the title only for url-only mappings', () => {
    expect(
      matchQuote(
        quote({ title: 'AMD Ryzen 5 7600 Boxed' }),
        { url: 'https://shop.example/p' },
        item,
      ),
    ).toEqual({ method: 'name' })
    expect(
      matchQuote(quote({ title: 'AMD Ryzen 5 7600X' }), { url: 'https://shop.example/p' }, item),
    ).toBeNull()
    expect(matchQuote(quote({ title: null }), { url: 'https://shop.example/p' }, item)).toBeNull()
  })
})
