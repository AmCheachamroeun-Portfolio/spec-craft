// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { manualFileSchema } from './config.ts'
import { parseCsv, quotesFromFeed } from './adapters/feed.ts'
import { quotesFromHtml } from './adapters/jsonld.ts'
import { manualQuotes } from './adapters/manual.ts'

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

const jsonFeed = {
  url: 'https://feeds.example/f.json',
  format: 'json' as const,
  itemsPath: 'products',
  fields: {
    title: 'name',
    mpn: 'mpn',
    price: 'price',
    currency: 'currency',
    availability: 'stock',
    url: 'link',
  },
}

describe('feed adapter', () => {
  it('reads products from a JSON feed and keeps unparseable prices as null', () => {
    const quotes = quotesFromFeed('shop', jsonFeed, fixture('feed.json'), 'https://shop.example/')
    expect(quotes).toHaveLength(6)
    expect(quotes[0]).toMatchObject({
      title: 'AMD Ryzen 5 7600 Processor',
      mpn: '100-100001015BOX',
      amount: 189,
      currency: 'USD',
      availability: 'in-stock',
    })
    expect(quotes[2]?.amount).toBeNull() // "0" is not a price
    expect(quotes[3]).toMatchObject({ amount: 1299, availability: 'out-of-stock' })
    expect(quotes[4]).toMatchObject({ amount: 400000, currency: 'KHR', availability: 'low-stock' })
    expect(quotes[5]?.amount).toBeNull() // "free"
  })

  it('falls back to the storefront URL when the feed link is missing or not https', () => {
    const body = JSON.stringify({
      products: [{ name: 'A', price: '5', currency: 'USD', link: 'http://insecure.example/x' }],
    })
    expect(quotesFromFeed('shop', jsonFeed, body, 'https://shop.example/')[0]?.url).toBe(
      'https://shop.example/',
    )
  })

  it('rejects a document that is not a list', () => {
    expect(() =>
      quotesFromFeed('shop', jsonFeed, '{"products": {"a": 1}}', 'https://shop.example/'),
    ).toThrow(/list of products/)
  })

  it('does not follow prototype-polluting paths', () => {
    const feed = { ...jsonFeed, fields: { ...jsonFeed.fields, title: '__proto__.polluted' } }
    const quotes = quotesFromFeed('shop', feed, fixture('feed.json'), 'https://shop.example/')
    expect(quotes[0]?.title).toBeNull()
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('applies the default currency when the feed has none', () => {
    const feed = { ...jsonFeed, fields: { title: 'name', price: 'price' }, defaultCurrency: 'USD' }
    const body = JSON.stringify({ products: [{ name: 'A', price: 12 }] })
    expect(quotesFromFeed('shop', feed, body, 'https://shop.example/')[0]).toMatchObject({
      amount: 12,
      currency: 'USD',
    })
  })

  it('parses CSV with quoted commas, doubled quotes and embedded newlines', () => {
    const rows = parseCsv(fixture('feed.csv'))
    expect(rows).toHaveLength(2)
    expect(rows[0]?.title).toBe('AMD Ryzen 5 7600 Processor, boxed')
    expect(rows[1]?.title).toBe('Quoted "Name" with\nnewline')
    const quotes = quotesFromFeed(
      'shop',
      {
        url: 'https://feeds.example/f.csv',
        format: 'csv',
        fields: {
          title: 'title',
          mpn: 'mpn',
          price: 'price',
          currency: 'currency',
          availability: 'availability',
          url: 'url',
        },
      },
      fixture('feed.csv'),
      'https://shop.example/',
    )
    expect(quotes[1]).toMatchObject({ availability: 'out-of-stock', amount: 10 })
  })
})

describe('JSON-LD page adapter', () => {
  it('reads a Product offer and tolerates a broken block on the same page', () => {
    const [quote] = quotesFromHtml('shop', fixture('product-page.html'), 'https://shop.example/d15')
    expect(quote).toMatchObject({
      title: 'Noctua NH-D15 CPU Cooler',
      mpn: 'NH-D15',
      sku: 'NOC-D15',
      gtin: '9010018000013',
      amount: 109.95,
      currency: 'USD',
      availability: 'in-stock',
      url: 'https://shop.example/d15',
    })
  })

  it('finds a Product inside @graph with a multi-type and a price specification', () => {
    const [quote] = quotesFromHtml(
      'shop',
      fixture('product-page-graph.html'),
      'https://shop.example/ak400',
    )
    expect(quote).toMatchObject({
      title: 'DeepCool AK400',
      amount: 29.9,
      availability: 'out-of-stock',
    })
  })

  it('refuses to guess between several offers', () => {
    expect(
      quotesFromHtml('shop', fixture('product-page-multi-offer.html'), 'https://shop.example/p12'),
    ).toEqual([])
  })

  it('treats a hostile page purely as data', () => {
    const globals = globalThis as { __pwned?: boolean }
    const [quote] = quotesFromHtml(
      'shop',
      fixture('product-page-hostile.html'),
      'https://shop.example/x',
    )
    expect(globals.__pwned).toBeUndefined()
    // The title is carried as inert text; it is never rendered as HTML anywhere.
    expect(quote?.title).toContain('<img')
    expect(quote?.availability).toBe('unknown')
    expect(quote?.url).toBe('https://shop.example/x')
    expect(quote?.amount).toBe(19.99)
  })

  it('returns nothing for pages without structured data', () => {
    expect(
      quotesFromHtml('shop', '<html><body>No data</body></html>', 'https://shop.example/'),
    ).toEqual([])
  })
})

describe('manual adapter', () => {
  it('keeps the most recent entry per part', () => {
    const file = manualFileSchema.parse({
      schemaVersion: 1,
      entries: [
        {
          id: 'amd-ryzen-5-7600',
          amount: 200,
          currency: 'USD',
          availability: 'in-stock',
          sourceName: 'Shop A',
          sourceUrl: 'https://a.example/p',
          checkedOn: '2026-11-01',
        },
        {
          id: 'amd-ryzen-5-7600',
          amount: 190,
          currency: 'USD',
          availability: 'in-stock',
          sourceName: 'Shop A',
          sourceUrl: 'https://a.example/p',
          checkedOn: '2026-12-01',
        },
      ],
    })
    const quotes = manualQuotes(file)
    expect(quotes).toHaveLength(1)
    expect(quotes[0]).toMatchObject({ amount: 190, observedAt: '2026-12-01T00:00:00.000Z' })
  })

  it('rejects invalid manual entries at parse time', () => {
    const bad = (patch: object) =>
      manualFileSchema.safeParse({
        schemaVersion: 1,
        entries: [
          {
            id: 'amd-ryzen-5-7600',
            amount: 1,
            currency: 'USD',
            availability: 'in-stock',
            sourceName: 'Shop',
            sourceUrl: 'https://a.example/p',
            checkedOn: '2026-12-01',
            ...patch,
          },
        ],
      }).success
    expect(bad({})).toBe(true)
    expect(bad({ amount: 0 })).toBe(false)
    expect(bad({ amount: -3 })).toBe(false)
    expect(bad({ sourceUrl: 'javascript:alert(1)' })).toBe(false)
    expect(bad({ sourceUrl: 'http://a.example/p' })).toBe(false)
    expect(bad({ checkedOn: 'yesterday' })).toBe(false)
    expect(bad({ id: 'Not A Kebab' })).toBe(false)
  })
})
