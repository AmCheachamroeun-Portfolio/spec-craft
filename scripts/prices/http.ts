import type { Logger } from './types.ts'
import { ALLOW_ALL, BLOCK_ALL, isAllowed, parseRobots, type RobotsRules } from './robots.ts'

export interface HttpOptions {
  userAgent: string
  timeoutMs: number
  maxRetries: number
  /** Minimum gap between two requests to the same host. */
  delayMs: number
  maxBytes?: number
  /** Injected in tests. */
  fetchImpl?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  random?: () => number
  log?: Logger
}

export class HttpError extends Error {
  readonly status: number | null
  readonly blocked: boolean
  constructor(message: string, status: number | null, blocked = false) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.blocked = blocked
  }
}

const DEFAULT_MAX_BYTES = 2 * 1024 * 1024
const MAX_RETRY_WAIT_MS = 60_000

/** Rate-limited, timeout-bound, retrying GET client. It never tries to get around a refusal. */
export function createHttpClient(options: HttpOptions) {
  const fetchImpl = options.fetchImpl ?? fetch
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const now = options.now ?? Date.now
  const random = options.random ?? Math.random
  const lastRequestAt = new Map<string, number>()
  const robotsCache = new Map<string, RobotsRules>()
  /** Hosts that answered 401/403/429 and were not worth another request this run. */
  const blockedHosts = new Set<string>()
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES

  async function pace(host: string, extraDelayMs: number): Promise<void> {
    const gap = Math.max(options.delayMs, extraDelayMs)
    const last = lastRequestAt.get(host)
    if (last !== undefined) {
      const wait = last + gap - now()
      if (wait > 0) await sleep(wait)
    }
    lastRequestAt.set(host, now())
  }

  async function readLimited(response: Response): Promise<string> {
    const declared = Number(response.headers.get('content-length') ?? '0')
    if (declared > maxBytes)
      throw new HttpError(`response too large (${declared} bytes)`, response.status)
    const reader = response.body?.getReader()
    if (!reader) return response.text()
    const chunks: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel()
        throw new HttpError('response too large', response.status)
      }
      chunks.push(value)
    }
    const merged = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      merged.set(chunk, offset)
      offset += chunk.byteLength
    }
    return new TextDecoder().decode(merged)
  }

  async function get(
    rawUrl: string,
    init: { headers?: Record<string, string>; extraDelayMs?: number } = {},
  ): Promise<string> {
    const url = new URL(rawUrl)
    if (url.protocol !== 'https:')
      throw new HttpError(`refusing non-https URL: ${url.origin}`, null)
    if (blockedHosts.has(url.host))
      throw new HttpError(`host ${url.host} refused access earlier in this run`, null, true)

    let lastError: unknown
    for (let attempt = 0; attempt <= options.maxRetries; attempt += 1) {
      await pace(url.host, init.extraDelayMs ?? 0)
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), options.timeoutMs)
      try {
        const response = await fetchImpl(url, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: {
            'user-agent': options.userAgent,
            accept: 'application/json, text/html, text/csv;q=0.9, */*;q=0.1',
            ...init.headers,
          },
        })
        const finalUrl = response.url ? new URL(response.url) : url
        if (finalUrl.protocol !== 'https:' || finalUrl.host !== url.host) {
          throw new HttpError(`redirected away from ${url.host}`, response.status)
        }
        if (response.status === 401 || response.status === 403) {
          blockedHosts.add(url.host)
          throw new HttpError(`access refused (${response.status})`, response.status, true)
        }
        if (response.status === 429 || response.status === 408 || response.status >= 500) {
          const retryAfter = Number(response.headers.get('retry-after'))
          const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 0
          lastError = new HttpError(`HTTP ${response.status}`, response.status)
          if (attempt < options.maxRetries) {
            const backoff = Math.min(
              MAX_RETRY_WAIT_MS,
              Math.max(wait, 1000 * 2 ** attempt) + Math.floor(random() * 500),
            )
            options.log?.('warn', 'http.retry', {
              host: url.host,
              status: response.status,
              attempt: attempt + 1,
              waitMs: backoff,
            })
            await sleep(backoff)
            continue
          }
          if (response.status === 429) blockedHosts.add(url.host)
          throw lastError
        }
        if (!response.ok) throw new HttpError(`HTTP ${response.status}`, response.status)
        return await readLimited(response)
      } catch (error) {
        if (error instanceof HttpError) {
          // Definitive answers are not retried; transient ones were already handled above.
          if (
            error.blocked ||
            error.status === null ||
            (error.status >= 400 &&
              error.status < 500 &&
              error.status !== 408 &&
              error.status !== 429)
          )
            throw error
          lastError = error
          if (attempt >= options.maxRetries) throw error
        } else {
          lastError = error
          if (attempt >= options.maxRetries) {
            const reason =
              error instanceof Error && error.name === 'AbortError'
                ? 'timeout'
                : error instanceof Error
                  ? error.message
                  : 'network error'
            throw new HttpError(`request failed: ${reason}`, null)
          }
          const backoff = Math.min(
            MAX_RETRY_WAIT_MS,
            1000 * 2 ** attempt + Math.floor(random() * 500),
          )
          options.log?.('warn', 'http.retry', {
            host: url.host,
            reason: error instanceof Error ? error.name : 'error',
            attempt: attempt + 1,
            waitMs: backoff,
          })
          await sleep(backoff)
        }
      } finally {
        clearTimeout(timer)
      }
    }
    throw lastError instanceof Error ? lastError : new HttpError('request failed', null)
  }

  /** Reads robots.txt once per origin. A missing file allows everything; a refused or broken one allows nothing. */
  async function robotsFor(rawUrl: string): Promise<RobotsRules> {
    const url = new URL(rawUrl)
    const cached = robotsCache.get(url.origin)
    if (cached) return cached
    let rules: RobotsRules
    try {
      const text = await get(`${url.origin}/robots.txt`)
      rules = parseRobots(text, options.userAgent.split('/')[0] ?? options.userAgent)
    } catch (error) {
      rules = error instanceof HttpError && error.status === 404 ? ALLOW_ALL : BLOCK_ALL
      // The refusal came from robots.txt itself, not from the product pages, so do not poison the host.
      blockedHosts.delete(url.host)
    }
    robotsCache.set(url.origin, rules)
    return rules
  }

  /** GET that first checks robots.txt for the exact path and honours Crawl-delay. */
  async function getPolite(
    rawUrl: string,
    init: { headers?: Record<string, string> } = {},
  ): Promise<string> {
    const url = new URL(rawUrl)
    const rules = await robotsFor(rawUrl)
    if (!isAllowed(rules, `${url.pathname}${url.search}`)) {
      throw new HttpError(`robots.txt does not allow ${url.pathname}`, null, true)
    }
    return get(rawUrl, { ...init, extraDelayMs: (rules.crawlDelaySeconds ?? 0) * 1000 })
  }

  return { get, getPolite, robotsFor }
}

export type HttpClient = ReturnType<typeof createHttpClient>
