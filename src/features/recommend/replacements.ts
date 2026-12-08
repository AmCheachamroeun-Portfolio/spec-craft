import { listItems, type CatalogItem } from '../catalog/catalog'
import { simulate } from '../compat/candidates'
import { evaluateBuild, type CompatReport } from '../compat/engine'
import type { Build } from '../build/types'
import { unitPrice } from '../pricing/pricing'

export interface Replacement {
  candidate: CatalogItem
  /** Candidate price minus current price in USD; null when either is unknown. */
  priceDeltaUsd: number | null
  /** Warnings the swap would add compared with today. */
  newWarnings: number
}

const blocking = (report: CompatReport) =>
  report.issues.filter((i) => i.severity === 'incompatible' || i.severity === 'insufficient').length
const warnings = (report: CompatReport) => report.issues.filter((i) => i.severity === 'warning').length

const SINGLE = new Set(['case', 'motherboard', 'cpu', 'gpu', 'psu', 'cooler'])

/**
 * Other catalog parts of the same kind that the compatibility engine accepts in the current build.
 * Nothing is ranked by performance: options are listed by how close their price is to the part being
 * replaced, and swaps that would add an incompatible or insufficient-data finding are never offered.
 * Curated catalog parts only. Fans are placed per slot and are not offered here.
 */
export function compatibleReplacements(
  build: Build,
  current: CatalogItem,
  replaceIndex: number | null,
  headroomPercent: number,
  limit = 4,
): Replacement[] {
  if (current.category === 'fan') return []
  if (!SINGLE.has(current.category) && replaceIndex === null) return []
  const before = evaluateBuild(build, headroomPercent)
  const currentPrice = unitPrice(current, build.priceOverrides).unitUsd
  const options = (listItems(current.category) as readonly CatalogItem[])
    .filter((item) => item.id !== current.id)
    .map((item) => ({ item, price: unitPrice(item, build.priceOverrides).unitUsd }))
    .sort((a, b) => {
      const da = a.price !== null && currentPrice !== null ? Math.abs(a.price - currentPrice) : Infinity
      const db = b.price !== null && currentPrice !== null ? Math.abs(b.price - currentPrice) : Infinity
      return da - db || a.item.id.localeCompare(b.item.id)
    })
  const out: Replacement[] = []
  for (const { item, price } of options) {
    const after = evaluateBuild(simulate(build, item, replaceIndex), headroomPercent)
    if (blocking(after) > blocking(before)) continue
    out.push({
      candidate: item,
      priceDeltaUsd: price !== null && currentPrice !== null ? price - currentPrice : null,
      newWarnings: Math.max(0, warnings(after) - warnings(before)),
    })
    if (out.length >= limit) break
  }
  return out
}
