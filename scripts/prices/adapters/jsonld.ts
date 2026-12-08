import * as cheerio from 'cheerio'
import type { SourceConfig } from '../config.ts'
import { HttpError, type HttpClient } from '../http.ts'
import { parseAvailability, parsePriceText } from '../normalize.ts'
import type { RawQuote } from '../types.ts'

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const asArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : value === undefined ? [] : [value]
const text = (value: unknown, max = 300): string | null =>
  typeof value === 'string' && value.trim()
    ? value.trim().slice(0, max)
    : typeof value === 'number'
      ? String(value)
      : null

function collectNodes(value: unknown, out: Json[], depth = 0): void {
  if (depth > 6) return
  if (Array.isArray(value)) {
    for (const item of value) collectNodes(item, out, depth + 1)
  } else if (isObject(value)) {
    out.push(value)
    if (value['@graph']) collectNodes(value['@graph'], out, depth + 1)
  }
}

function isProduct(node: Json): boolean {
  return asArray(node['@type']).some(
    (type) => typeof type === 'string' && type.toLowerCase() === 'product',
  )
}

function offerOf(product: Json): Json | null {
  const offers = asArray(product.offers).filter(isObject)
  // Several offers are several sellers or conditions; without a single clear one we refuse to guess.
  if (offers.length !== 1) return null
  return offers[0] ?? null
}

/**
 * Reads schema.org Product data from a product page. Only `application/ld+json` blocks are read, and
 * only as data: nothing in the page is executed, rendered or followed.
 */
export function quotesFromHtml(sourceId: string, html: string, pageUrl: string): RawQuote[] {
  const $ = cheerio.load(html)
  const nodes: Json[] = []
  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).text()
    if (raw.length > 500_000) return
    try {
      collectNodes(JSON.parse(raw), nodes)
    } catch {
      // A broken block is ignored; other blocks on the page may still be fine.
    }
  })
  const quotes: RawQuote[] = []
  for (const product of nodes.filter(isProduct)) {
    const offer = offerOf(product)
    if (!offer) continue
    const spec = isObject(offer.priceSpecification) ? offer.priceSpecification : null
    const rawPrice = offer.price ?? spec?.price
    const amount =
      typeof rawPrice === 'number'
        ? rawPrice > 0
          ? rawPrice
          : null
        : typeof rawPrice === 'string'
          ? parsePriceText(rawPrice)
          : null
    quotes.push({
      sourceId,
      title: text(product.name),
      mpn: text(product.mpn, 80),
      gtin: text(
        product.gtin ?? product.gtin13 ?? product.gtin14 ?? product.gtin12 ?? product.gtin8,
        80,
      ),
      sku: text(product.sku, 80),
      amount,
      currency: text(offer.priceCurrency ?? spec?.priceCurrency, 3)?.toUpperCase() ?? null,
      availability: parseAvailability(offer.availability),
      url: pageUrl,
    })
  }
  return quotes
}

/** Fetches each mapped product page (robots.txt checked, rate limited) and extracts its Product data. */
export async function fetchPageQuotes(
  source: SourceConfig,
  http: HttpClient,
  onError: (catalogId: string, error: unknown) => void,
): Promise<{ catalogId: string; quotes: RawQuote[] }[]> {
  const results: { catalogId: string; quotes: RawQuote[] }[] = []
  for (const [catalogId, mapping] of Object.entries(source.products)) {
    if (!mapping.url) continue
    try {
      const html = await http.getPolite(mapping.url)
      results.push({ catalogId, quotes: quotesFromHtml(source.id, html, mapping.url) })
    } catch (error) {
      onError(catalogId, error)
      // A refusal from the server (not just robots.txt for one page) is final for the run: stop asking.
      if (
        error instanceof HttpError &&
        (error.status === 401 || error.status === 403 || error.status === 429)
      )
        break
    }
  }
  return results
}
