import type { PriceEntry } from './priceSchema'

/**
 * A price is "fresh" for two weeks after its last successful check. The update job re-confirms every
 * price at least weekly (see docs/pricing-sources.md), so a price that is older than this means the
 * job or the source has been failing and the number should not be relied on.
 */
export const STALE_AFTER_DAYS = 14

const DAY_MS = 24 * 60 * 60 * 1000

export type Freshness = 'fresh' | 'outdated'

/** Whole days between a check and `now`; negative when the timestamp is in the future. */
export function ageInDays(checkedAt: string, now: number): number {
  const time = Date.parse(checkedAt)
  if (!Number.isFinite(time)) return Number.POSITIVE_INFINITY
  return Math.floor((now - time) / DAY_MS)
}

export function freshnessOf(entry: Pick<PriceEntry, 'checkedAt'>, now: number): Freshness {
  const time = Date.parse(entry.checkedAt)
  if (!Number.isFinite(time)) return 'outdated'
  // A timestamp more than a day ahead of the clock is a bad entry or a bad clock: do not call it fresh.
  if (time - now > DAY_MS) return 'outdated'
  return now - time > STALE_AFTER_DAYS * DAY_MS ? 'outdated' : 'fresh'
}
