// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { fakeClock, fakeFetch } from './fakes.ts'
import { createHttpClient, HttpError } from './http.ts'

function client(
  handler: Parameters<typeof fakeFetch>[0],
  overrides: Partial<Parameters<typeof createHttpClient>[0]> = {},
) {
  const clock = fakeClock()
  const fake = fakeFetch(handler)
  const http = createHttpClient({
    userAgent: 'SpecCraftPriceBot/1.0',
    timeoutMs: 1000,
    maxRetries: 2,
    delayMs: 2000,
    fetchImpl: fake.fetchImpl,
    sleep: clock.sleep,
    now: clock.now,
    random: () => 0,
    ...overrides,
  })
  return { http, clock, ...fake }
}

describe('http client', () => {
  it('waits between requests to the same host', async () => {
    const { http, clock } = client(() => ({ body: 'ok' }))
    await http.get('https://shop.example/a')
    await http.get('https://shop.example/b')
    expect(clock.sleeps[0]).toBe(2000)
    await http.get('https://other.example/a')
    expect(clock.sleeps).toHaveLength(1)
  })

  it('retries server errors with growing backoff and then succeeds', async () => {
    const { http, clock, calls } = client(
      (_, call) => (call < 3 ? { status: 503 } : { body: 'fine' }),
      { delayMs: 100 },
    )
    await expect(http.get('https://shop.example/a')).resolves.toBe('fine')
    expect(calls).toHaveLength(3)
    expect(clock.sleeps.filter((ms) => ms >= 1000)).toEqual([1000, 2000])
  })

  it('gives up after the configured retries and reports the status', async () => {
    const { http, calls } = client(() => ({ status: 500 }))
    await expect(http.get('https://shop.example/a')).rejects.toMatchObject({ status: 500 })
    expect(calls).toHaveLength(3)
  })

  it('honours Retry-After on 429', async () => {
    const { http, clock } = client((_, call) =>
      call === 1 ? { status: 429, headers: { 'retry-after': '7' } } : { body: 'ok' },
    )
    await http.get('https://shop.example/a')
    expect(clock.sleeps).toContain(7000)
  })

  it('does not retry other client errors', async () => {
    const { http, calls } = client(() => ({ status: 404 }))
    await expect(http.get('https://shop.example/a')).rejects.toMatchObject({ status: 404 })
    expect(calls).toHaveLength(1)
  })

  it('treats 403 as final, never retries, and stops asking that host', async () => {
    const { http, calls } = client(() => ({ status: 403 }))
    await expect(http.get('https://shop.example/a')).rejects.toMatchObject({ blocked: true })
    await expect(http.get('https://shop.example/b')).rejects.toMatchObject({ blocked: true })
    expect(calls).toHaveLength(1)
  })

  it('retries network failures and reports a readable error', async () => {
    const { http, calls } = client(() => ({ error: new Error('socket hang up') }))
    await expect(http.get('https://shop.example/a')).rejects.toThrow(
      /request failed: socket hang up/,
    )
    expect(calls).toHaveLength(3)
  })

  it('refuses plain http and redirects to another host', async () => {
    const { http, calls } = client(() => ({ body: 'x', url: 'https://evil.example/landing' }))
    await expect(http.get('http://shop.example/a')).rejects.toBeInstanceOf(HttpError)
    expect(calls).toHaveLength(0)
    await expect(http.get('https://shop.example/a')).rejects.toThrow(/redirected away/)
  })

  it('rejects oversized bodies', async () => {
    const { http } = client(() => ({ body: 'x'.repeat(5000) }), { maxBytes: 1000 })
    await expect(http.get('https://shop.example/a')).rejects.toThrow(/too large/)
  })

  describe('robots.txt', () => {
    const robots = 'User-agent: *\nDisallow: /private\nCrawl-delay: 4'
    it('refuses disallowed paths without requesting them', async () => {
      const { http, calls } = client((url) =>
        url.endsWith('/robots.txt') ? { body: robots } : { body: 'page' },
      )
      await expect(http.getPolite('https://shop.example/private/x')).rejects.toMatchObject({
        blocked: true,
      })
      expect(calls).toEqual(['https://shop.example/robots.txt'])
      await expect(http.getPolite('https://shop.example/public/x')).resolves.toBe('page')
    })
    it('honours Crawl-delay and reads robots.txt once per origin', async () => {
      const { http, clock, calls } = client((url) =>
        url.endsWith('/robots.txt') ? { body: robots } : { body: 'page' },
      )
      await http.getPolite('https://shop.example/a')
      await http.getPolite('https://shop.example/b')
      expect(calls.filter((c) => c.endsWith('/robots.txt'))).toHaveLength(1)
      expect(clock.sleeps).toContain(4000)
    })
    it('allows everything when robots.txt does not exist', async () => {
      const { http } = client((url) =>
        url.endsWith('/robots.txt') ? { status: 404 } : { body: 'page' },
      )
      await expect(http.getPolite('https://shop.example/a')).resolves.toBe('page')
    })
    it('blocks everything when robots.txt is refused or broken', async () => {
      const { http } = client((url) =>
        url.endsWith('/robots.txt') ? { status: 403 } : { body: 'page' },
      )
      await expect(http.getPolite('https://shop.example/a')).rejects.toMatchObject({
        blocked: true,
      })
    })
  })
})
