import type { SourceConfig } from '../config.ts'
import type { HttpClient } from '../http.ts'
import { parseAvailability, parsePriceText } from '../normalize.ts'
import type { RawQuote } from '../types.ts'

type Feed = NonNullable<SourceConfig['feed']>

/** Minimal RFC 4180 CSV reader: quoted fields, doubled quotes and embedded newlines. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"'
        i += 1
      } else if (char === '"') quoted = false
      else field += char
    } else if (char === '"') quoted = true
    else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      field = ''
      if (row.some((cell) => cell !== '')) rows.push(row)
      row = []
    } else field += char
  }
  row.push(field)
  if (row.some((cell) => cell !== '')) rows.push(row)
  const [header, ...body] = rows
  if (!header) return []
  const names = header.map((name) => name.trim())
  return body.map((cells) =>
    Object.fromEntries(names.map((name, index) => [name, cells[index] ?? ''])),
  )
}

function pick(record: unknown, path: string | undefined): unknown {
  if (!path) return undefined
  let value: unknown = record
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined
    value = (value as Record<string, unknown>)[key]
  }
  return value
}

const asText = (value: unknown, max = 300): string | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, max) : null
}

function asAmount(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null
  if (typeof value === 'string') return parsePriceText(value)
  return null
}

/** Turns one feed document (already downloaded) into raw quotes. Pure, so it is tested with fixtures. */
export function quotesFromFeed(
  sourceId: string,
  feed: Feed,
  body: string,
  fallbackUrl: string,
): RawQuote[] {
  let records: unknown[]
  if (feed.format === 'csv') records = parseCsv(body)
  else {
    const document: unknown = JSON.parse(body)
    const list = feed.itemsPath ? pick(document, feed.itemsPath) : document
    if (!Array.isArray(list)) throw new Error('feed does not contain a list of products')
    records = list
  }
  const quotes: RawQuote[] = []
  for (const record of records) {
    const url = asText(pick(record, feed.fields.url), 2000)
    quotes.push({
      sourceId,
      title: asText(pick(record, feed.fields.title)),
      mpn: asText(pick(record, feed.fields.mpn), 80),
      gtin: asText(pick(record, feed.fields.gtin), 80),
      sku: asText(pick(record, feed.fields.sku), 80),
      amount: asAmount(pick(record, feed.fields.price)),
      currency:
        (
          asText(pick(record, feed.fields.currency), 3) ??
          feed.defaultCurrency ??
          null
        )?.toUpperCase() ?? null,
      availability: parseAvailability(pick(record, feed.fields.availability)),
      url: url && url.startsWith('https://') ? url : fallbackUrl,
    })
  }
  return quotes
}

export async function fetchFeedQuotes(
  source: SourceConfig,
  http: HttpClient,
  env: NodeJS.ProcessEnv,
): Promise<RawQuote[]> {
  const feed = source.feed
  if (!feed) throw new Error(`source ${source.id} has no feed settings`)
  const headers: Record<string, string> = {}
  if (feed.tokenEnv) {
    const token = env[feed.tokenEnv]
    if (!token) throw new Error(`environment variable ${feed.tokenEnv} is not set`)
    headers.authorization = `Bearer ${token}`
  }
  const body = await http.get(feed.url, { headers })
  return quotesFromFeed(source.id, feed, body, source.homepage)
}
