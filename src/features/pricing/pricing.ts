import type { CatalogItem } from '../catalog/catalog'
import type { Category } from '../catalog/schemas'
import type { Build } from '../build/types'
import type { ResolvedParts } from '../build/parts'
import { freshnessOf, type Freshness } from './freshness'
import { priceCatalog, type PriceCatalog } from './priceCatalog'
import type { Availability, PriceEntry } from './priceSchema'

/**
 * Where a unit price came from, strongest first:
 *  - `user`: typed by the person for this build
 *  - `collected`: gathered by the scheduled update job (or entered by hand into data/manual-prices.json)
 *  - `reference`: the illustrative estimate bundled with the hardware catalog
 */
export type PriceKind = 'user' | 'collected' | 'reference' | 'unknown'

export interface PriceOptions {
  /** Collected prices; defaults to the file bundled with the app. Injected in tests. */
  prices?: PriceCatalog
  /** Clock used to decide whether a collected price is outdated. */
  now?: number
}

export interface PriceInfo {
  unitUsd: number | null
  kind: PriceKind
  /** The collected entry behind a `collected` price, even when a user override is shown instead. */
  entry: PriceEntry | null
  /** Freshness of the collected entry, when there is one. */
  freshness: Freshness | null
  /** Availability from the collected entry; `unknown` when nothing was collected. */
  availability: Availability
}

export interface PriceLine {
  /** Stable React key, unique even for duplicated parts. */
  key: string
  item: CatalogItem
  quantity: number
  unitUsd: number | null
  kind: PriceKind
  subtotalUsd: number | null
  freshness: Freshness | null
  availability: Availability
}

export interface PriceSummary {
  lines: PriceLine[]
  totalUsd: number
  unknownCount: number
  /** Priced parts whose collected price is outdated (user overrides are never counted). */
  outdatedCount: number
  /** Parts the latest collected data lists as out of stock or discontinued. */
  unavailableCount: number
  byCategory: Partial<Record<Category, number>>
  budgetUsd: number | null
  remainingUsd: number | null
  overBudget: boolean
}

export type Currency = 'USD' | 'KHR'

/**
 * Resolves the price to use for one catalog item: the person's own price first, then the collected
 * price, then the bundled illustrative estimate. Collected prices are never described as live; the
 * entry keeps the time of its last successful check so the UI can say how old it is.
 */
export function resolvePrice(
  item: CatalogItem,
  overrides: Build['priceOverrides'],
  options: PriceOptions = {},
): PriceInfo {
  const catalog = options.prices ?? priceCatalog
  const now = options.now ?? Date.now()
  const entry = catalog.entries.get(item.id) ?? null
  const freshness = entry ? freshnessOf(entry, now) : null
  const availability: Availability = entry?.availability ?? 'unknown'
  const override = overrides[item.id]
  if (override !== undefined) return { unitUsd: override, kind: 'user', entry, freshness, availability }
  if (entry) return { unitUsd: entry.priceUsd, kind: 'collected', entry, freshness, availability }
  if (item.price.amountUsd === null) return { unitUsd: null, kind: 'unknown', entry: null, freshness: null, availability }
  return { unitUsd: item.price.amountUsd, kind: 'reference', entry: null, freshness: null, availability }
}

/** Unit price for one catalog item after applying any user override. */
export function unitPrice(
  item: CatalogItem,
  overrides: Build['priceOverrides'],
  options?: PriceOptions,
): { unitUsd: number | null; kind: PriceKind } {
  const { unitUsd, kind } = resolvePrice(item, overrides, options)
  return { unitUsd, kind }
}

/** True when the latest collected data says the part cannot currently be bought new. */
export function isUnavailable(availability: Availability): boolean {
  return availability === 'out-of-stock' || availability === 'discontinued'
}

/** Groups identical parts into quantity lines, preserving the first-seen order. */
function collect(parts: ResolvedParts): { item: CatalogItem; quantity: number }[] {
  const ordered: CatalogItem[] = []
  if (parts.case) ordered.push(parts.case)
  if (parts.motherboard) ordered.push(parts.motherboard)
  if (parts.cpu) ordered.push(parts.cpu)
  if (parts.gpu) ordered.push(parts.gpu)
  ordered.push(...parts.rams)
  ordered.push(...parts.storages)
  if (parts.psu) ordered.push(parts.psu)
  if (parts.cooler) ordered.push(parts.cooler)
  ordered.push(...parts.fans.values())
  ordered.push(...parts.accessories)

  const counts = new Map<string, { item: CatalogItem; quantity: number }>()
  for (const item of ordered) {
    const entry = counts.get(item.id)
    if (entry) entry.quantity += 1
    else counts.set(item.id, { item, quantity: 1 })
  }
  return [...counts.values()]
}

export function summarizePrices(build: Build, parts: ResolvedParts, options: PriceOptions = {}): PriceSummary {
  const now = options.now ?? Date.now()
  const lines: PriceLine[] = collect(parts).map(({ item, quantity }) => {
    const { unitUsd, kind, freshness, availability } = resolvePrice(item, build.priceOverrides, { ...options, now })
    return {
      key: item.id,
      item,
      quantity,
      unitUsd,
      kind,
      subtotalUsd: unitUsd === null ? null : unitUsd * quantity,
      freshness,
      availability,
    }
  })

  const byCategory: Partial<Record<Category, number>> = {}
  let total = 0
  let unknown = 0
  let outdated = 0
  let unavailable = 0
  for (const line of lines) {
    if (line.kind === 'collected' && line.freshness === 'outdated') outdated += line.quantity
    if (isUnavailable(line.availability)) unavailable += line.quantity
    if (line.subtotalUsd === null) {
      unknown += line.quantity
      continue
    }
    total += line.subtotalUsd
    byCategory[line.item.category] = (byCategory[line.item.category] ?? 0) + line.subtotalUsd
  }

  const budgetUsd = build.budgetUsd
  const remainingUsd = budgetUsd === null ? null : budgetUsd - total
  return {
    lines,
    totalUsd: roundCents(total),
    unknownCount: unknown,
    outdatedCount: outdated,
    unavailableCount: unavailable,
    byCategory,
    budgetUsd,
    remainingUsd: remainingUsd === null ? null : roundCents(remainingUsd),
    overBudget: remainingUsd !== null && remainingUsd < 0,
  }
}

export function roundCents(value: number): number {
  return Math.round(value * 100) / 100
}

export const DEFAULT_KHR_RATE = 4100
export const MIN_KHR_RATE = 1000
export const MAX_KHR_RATE = 20000

export function usdToDisplay(usd: number, currency: Currency, khrRate: number): number {
  return currency === 'USD' ? usd : usd * khrRate
}

export function displayToUsd(value: number, currency: Currency, khrRate: number): number {
  return roundCents(currency === 'USD' ? value : value / khrRate)
}

/** Formats an amount that is stored in USD for the chosen display currency. */
export function formatMoney(
  usd: number,
  currency: Currency,
  khrRate: number,
  locale: string = 'en-US',
): string {
  if (currency === 'USD') {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: usd % 1 === 0 ? 0 : 2,
    }).format(usd)
  }
  const riel = Math.round((usd * khrRate) / 100) * 100
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(riel)} ៛`
}
