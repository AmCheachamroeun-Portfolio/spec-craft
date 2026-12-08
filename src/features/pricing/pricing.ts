import type { CatalogItem } from '../catalog/catalog'
import type { Category } from '../catalog/schemas'
import type { Build } from '../build/types'
import type { ResolvedParts } from '../build/parts'

export type PriceKind = 'reference' | 'user' | 'unknown'

export interface PriceLine {
  /** Stable React key, unique even for duplicated parts. */
  key: string
  item: CatalogItem
  quantity: number
  unitUsd: number | null
  kind: PriceKind
  subtotalUsd: number | null
}

export interface PriceSummary {
  lines: PriceLine[]
  totalUsd: number
  unknownCount: number
  byCategory: Partial<Record<Category, number>>
  budgetUsd: number | null
  remainingUsd: number | null
  overBudget: boolean
}

export type Currency = 'USD' | 'KHR'

/** Unit price for one catalog item after applying any user override. */
export function unitPrice(
  item: CatalogItem,
  overrides: Build['priceOverrides'],
): { unitUsd: number | null; kind: PriceKind } {
  const override = overrides[item.id]
  if (override !== undefined) return { unitUsd: override, kind: 'user' }
  if (item.price.amountUsd === null) return { unitUsd: null, kind: 'unknown' }
  return { unitUsd: item.price.amountUsd, kind: 'reference' }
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

export function summarizePrices(build: Build, parts: ResolvedParts): PriceSummary {
  const lines: PriceLine[] = collect(parts).map(({ item, quantity }) => {
    const { unitUsd, kind } = unitPrice(item, build.priceOverrides)
    return {
      key: item.id,
      item,
      quantity,
      unitUsd,
      kind,
      subtotalUsd: unitUsd === null ? null : unitUsd * quantity,
    }
  })

  const byCategory: Partial<Record<Category, number>> = {}
  let total = 0
  let unknown = 0
  for (const line of lines) {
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
