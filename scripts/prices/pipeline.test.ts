// @vitest-environment node
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { emptyPriceFile, type PriceFile } from '../../src/features/pricing/priceSchema.ts'
import { fakeClock, fakeFetch, type FakeReply } from './fakes.ts'
import { fxFileSchema, manualFileSchema, parseSources, type SourcesFile } from './config.ts'
import { createHttpClient } from './http.ts'
import { runPipeline, type PipelineInput } from './pipeline.ts'
import { loadCatalogRefs } from './run.ts'

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')
const NOW = new Date('2026-12-08T02:00:00.000Z')
const catalog = loadCatalogRefs()
const fx = fxFileSchema.parse({
  schemaVersion: 1,
  asOf: '2026-12-08',
  note: 'test',
  perUsd: { USD: 1, KHR: 4100 },
})
const noManual = manualFileSchema.parse({ schemaVersion: 1, entries: [] })

const permission = {
  basis: 'product-feed',
  evidenceUrl: 'https://shop.example/terms',
  verifiedOn: '2026-12-01',
  notes: 'Test fixture permission, not a real shop.',
} as const
const defaults = {
  requestDelayMs: 500,
  timeoutMs: 1000,
  maxRetries: 1,
  userAgent: 'SpecCraftPriceBot/1.0 (+test)',
}

const feedSource = (products: Record<string, object>, enabled = true) => ({
  id: 'fixture-feed',
  name: 'Fixture Shop',
  enabled,
  kind: 'feed' as const,
  homepage: 'https://shop.example/',
  permission,
  feed: {
    url: 'https://shop.example/feed.json',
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
  },
  products,
})
const sourcesOf = (...sources: object[]): SourcesFile =>
  parseSources({ schemaVersion: 1, defaults, sources })

function setup(
  handler: (url: string, call: number) => FakeReply,
  patch: Partial<PipelineInput> & { sources: SourcesFile },
) {
  const clock = fakeClock(NOW.getTime())
  const fake = fakeFetch(handler)
  const logs: { level: string; event: string; fields?: Record<string, unknown> }[] = []
  const http = createHttpClient({
    ...defaults,
    delayMs: 500,
    fetchImpl: fake.fetchImpl,
    sleep: clock.sleep,
    now: clock.now,
    random: () => 0,
  })
  const input: PipelineInput = {
    catalog,
    previous: emptyPriceFile(),
    fx,
    manual: noManual,
    http,
    env: {},
    now: NOW,
    log: (level, event, fields) => logs.push({ level, event, fields }),
    onlySources: null,
    manualOnly: false,
    ...patch,
  }
  return { input, logs, calls: fake.calls }
}

const withPrevious = (entries: PriceFile['entries']): PriceFile => ({
  ...emptyPriceFile(),
  generatedAt: '2026-12-01T00:00:00.000Z',
  lastSuccessfulRunAt: '2026-12-01T00:00:00.000Z',
  entries,
})
const prevEntry = (priceUsd: number): PriceFile['entries'][string] => ({
  priceUsd,
  originalAmount: priceUsd,
  originalCurrency: 'USD',
  availability: 'in-stock',
  sourceId: 'fixture-feed',
  sourceName: 'Fixture Shop',
  sourceUrl: 'https://shop.example/p',
  origin: 'feed',
  matchedBy: 'mpn',
  matchedName: null,
  checkedAt: '2026-12-07T00:00:00.000Z',
  changedAt: '2026-12-01T00:00:00.000Z',
})

const feedProducts = {
  'amd-ryzen-5-7600': { mpn: '100-100001015BOX' },
  'corsair-rm750e': { mpn: 'CP-9020248-NA' },
  'kingston-nv2-1tb': { mpn: 'SNV2S/1000G' },
  'samsung-980-pro-1tb': { mpn: 'MZ-V8P1T0BW' },
  'crucial-mx500-500gb': { mpn: 'CT500MX500SSD1' },
}

describe('price pipeline (feed source)', () => {
  const sources = sourcesOf(feedSource(feedProducts))

  it('accepts exact matches, converts currency, and drops zero, free and implausible prices', async () => {
    const previous = withPrevious({
      'kingston-nv2-1tb': prevEntry(59),
      'corsair-rm750e': prevEntry(109),
    })
    const { input } = setup(() => ({ body: fixture('feed.json') }), { sources, previous })
    const result = await runPipeline(input)

    expect(result.dirty).toBe(true)
    expect(result.file.entries['amd-ryzen-5-7600']).toMatchObject({
      priceUsd: 189,
      matchedBy: 'mpn',
      availability: 'in-stock',
      origin: 'feed',
      sourceId: 'fixture-feed',
    })
    expect(result.file.entries['samsung-980-pro-1tb']).toMatchObject({
      priceUsd: 97.56,
      originalAmount: 400000,
      originalCurrency: 'KHR',
      availability: 'low-stock',
    })
    // "0", "free" and a 22x price are all refused, and previous valid prices survive untouched.
    expect(result.file.entries['corsair-rm750e']?.priceUsd).toBe(109)
    expect(result.file.entries['kingston-nv2-1tb']?.priceUsd).toBe(59)
    expect(result.file.entries['crucial-mx500-500gb']).toBeUndefined()
    const report = result.sources[0]
    expect(report).toMatchObject({ status: 'ok', fetched: 6, matched: 5, accepted: 2 })
    expect(report?.rejected).toMatchObject({ 'unparseable-price': 2, 'outside-reference-band': 1 })
  })

  it('never matches a different model (7600X) to the 7600', async () => {
    const onlyX = JSON.stringify({
      products: [
        {
          name: 'AMD Ryzen 5 7600X',
          mpn: '100-100000593WOF',
          price: '239',
          currency: 'USD',
          stock: 'in_stock',
          link: 'https://shop.example/p/x',
        },
      ],
    })
    const { input } = setup(() => ({ body: onlyX }), { sources })
    const result = await runPipeline(input)
    expect(result.file.entries['amd-ryzen-5-7600']).toBeUndefined()
    expect(result.sources[0]?.rejected['no-match']).toBeGreaterThan(0)
  })

  it('refuses ambiguous matches where two listings share one identifier', async () => {
    const dup = JSON.stringify({
      products: [
        {
          name: 'A',
          mpn: '100-100001015BOX',
          price: '189',
          currency: 'USD',
          stock: 'in_stock',
          link: 'https://shop.example/a',
        },
        {
          name: 'B',
          mpn: '100-100001015BOX',
          price: '179',
          currency: 'USD',
          stock: 'in_stock',
          link: 'https://shop.example/b',
        },
      ],
    })
    const { input, logs } = setup(() => ({ body: dup }), { sources })
    const result = await runPipeline(input)
    expect(result.file.entries['amd-ryzen-5-7600']).toBeUndefined()
    expect(logs.some((l) => l.event === 'quote.ambiguous')).toBe(true)
  })

  it('keeps every previous price when the source is down and reports a failed run', async () => {
    const previous = withPrevious({ 'amd-ryzen-5-7600': prevEntry(189) })
    const { input, calls } = setup(() => ({ status: 503 }), { sources, previous })
    const result = await runPipeline(input)
    expect(result.allSourcesFailed).toBe(true)
    expect(result.dirty).toBe(false)
    expect(result.file).toBe(previous)
    expect(result.sources[0]).toMatchObject({ status: 'failed' })
    expect(calls).toHaveLength(2) // one try and one retry, not a hammering loop
  })

  it('treats a refused request (403) as final and does not try to get around it', async () => {
    const { input, calls } = setup(() => ({ status: 403 }), { sources })
    const result = await runPipeline(input)
    expect(result.sources[0]?.status).toBe('failed')
    expect(calls).toHaveLength(1)
  })

  it('fails the source (not the run) when the feed is not valid JSON', async () => {
    const { input } = setup(() => ({ body: '<html>maintenance</html>' }), { sources })
    const result = await runPipeline(input)
    expect(result.sources[0]?.status).toBe('failed')
    expect(result.dirty).toBe(false)
  })

  it('does not call any enabled-source network code when every source is disabled', async () => {
    const { input, calls } = setup(() => ({ body: '{}' }), {
      sources: sourcesOf(feedSource(feedProducts, false)),
    })
    const result = await runPipeline(input)
    expect(calls).toHaveLength(0)
    expect(result.allSourcesFailed).toBe(false)
    expect(result.dirty).toBe(false)
  })

  it('--source restricts the run to the named sources', async () => {
    const { input, calls } = setup(() => ({ body: fixture('feed.json') }), {
      sources,
      onlySources: ['someone-else'],
    })
    await runPipeline(input)
    expect(calls).toHaveLength(0)
  })

  it('requires the token variable to be present and never logs it', async () => {
    const source = {
      ...feedSource(feedProducts),
      feed: { ...feedSource(feedProducts).feed, tokenEnv: 'FIXTURE_TOKEN' },
    }
    const missing = setup(() => ({ body: fixture('feed.json') }), { sources: sourcesOf(source) })
    expect((await runPipeline(missing.input)).sources[0]?.error).toMatch(/FIXTURE_TOKEN is not set/)
    const present = setup(() => ({ body: fixture('feed.json') }), {
      sources: sourcesOf(source),
      env: { FIXTURE_TOKEN: 'super-secret-value' },
    })
    await runPipeline(present.input)
    expect(JSON.stringify(present.logs)).not.toContain('super-secret-value')
  })
})

describe('price pipeline (product pages)', () => {
  const pageSource = {
    id: 'fixture-pages',
    name: 'Fixture Pages',
    enabled: true,
    kind: 'product-pages',
    homepage: 'https://pages.example/',
    permission: { ...permission, basis: 'written-permission' },
    products: {
      'noctua-nh-d15': { mpn: 'NH-D15', url: 'https://pages.example/d15' },
      'deepcool-ak400': { url: 'https://pages.example/ak400' },
    },
  }
  const handler = (url: string): FakeReply => {
    if (url.endsWith('/robots.txt')) return { body: 'User-agent: *\nDisallow: /admin' }
    if (url.endsWith('/d15')) return { body: fixture('product-page.html') }
    if (url.endsWith('/ak400')) return { body: fixture('product-page-graph.html') }
    return { status: 404 }
  }

  it('reads JSON-LD, matches by identifier or exact title, and tracks availability', async () => {
    const { input } = setup(handler, { sources: sourcesOf(pageSource) })
    const result = await runPipeline(input)
    expect(result.file.entries['noctua-nh-d15']).toMatchObject({
      priceUsd: 109.95,
      matchedBy: 'mpn',
      origin: 'html',
      availability: 'in-stock',
      sourceUrl: 'https://pages.example/d15',
    })
    expect(result.file.entries['deepcool-ak400']).toMatchObject({
      priceUsd: 29.9,
      matchedBy: 'name',
      availability: 'out-of-stock',
    })
  })

  it('respects robots.txt: disallowed pages are never requested', async () => {
    const blocked = (url: string): FakeReply =>
      url.endsWith('/robots.txt')
        ? { body: 'User-agent: *\nDisallow: /' }
        : { body: fixture('product-page.html') }
    const { input, calls } = setup(blocked, { sources: sourcesOf(pageSource) })
    const result = await runPipeline(input)
    expect(result.sources[0]?.status).toBe('failed')
    expect(calls).toEqual(['https://pages.example/robots.txt'])
  })

  it('rejects a page whose product identifier differs from the mapping', async () => {
    const wrong = {
      ...pageSource,
      products: { 'noctua-nh-d15': { mpn: 'SOMETHING-ELSE', url: 'https://pages.example/d15' } },
    }
    const { input } = setup(handler, { sources: sourcesOf(wrong) })
    const result = await runPipeline(input)
    expect(result.file.entries['noctua-nh-d15']).toBeUndefined()
  })
})

describe('price pipeline (manual fallback)', () => {
  const manual = manualFileSchema.parse({
    schemaVersion: 1,
    entries: [
      {
        id: 'amd-ryzen-5-7600',
        amount: 185,
        currency: 'USD',
        availability: 'in-stock',
        sourceName: 'Local shop visit',
        sourceUrl: 'https://shop.example/visit',
        checkedOn: '2026-12-06',
      },
      {
        id: 'amd-ryzen-5-7600-typo',
        amount: 1,
        currency: 'USD',
        availability: 'in-stock',
        sourceName: 'Typo',
        sourceUrl: 'https://shop.example/visit',
        checkedOn: '2026-12-06',
      },
      {
        id: 'kingston-nv2-1tb',
        amount: 0.5,
        currency: 'USD',
        availability: 'in-stock',
        sourceName: 'Typo',
        sourceUrl: 'https://shop.example/visit',
        checkedOn: '2026-12-06',
      },
    ],
  })

  it('applies valid manual prices, skips unknown ids and implausible values, and needs no network', async () => {
    const { input, calls } = setup(() => ({ status: 500 }), { sources: sourcesOf(), manual })
    const result = await runPipeline(input)
    expect(calls).toHaveLength(0)
    expect(Object.keys(result.file.entries)).toEqual(['amd-ryzen-5-7600'])
    expect(result.file.entries['amd-ryzen-5-7600']).toMatchObject({
      origin: 'manual',
      priceUsd: 185,
      checkedAt: '2026-12-06T00:00:00.000Z',
    })
  })

  it('--manual-only ignores enabled sources', async () => {
    const { input, calls } = setup(() => ({ body: fixture('feed.json') }), {
      sources: sourcesOf(feedSource(feedProducts)),
      manual,
      manualOnly: true,
    })
    await runPipeline(input)
    expect(calls).toHaveLength(0)
  })
})
