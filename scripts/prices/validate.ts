import type { PriceEntry } from '../../src/features/pricing/priceSchema.ts'
import type { CatalogRef, Quote } from './types.ts'

export interface ValidationLimits {
  minUsd: number
  maxUsd: number
  /** Accepted range relative to the bundled reference price, when there is one. */
  referenceBand: readonly [number, number]
  /** Largest accepted fall and rise relative to the previous validated price. */
  maxDropRatio: number
  maxRiseRatio: number
  /** Quotes older than this are not accepted (manual prices are allowed to age; they go stale in the app). */
  maxFutureSkewMs: number
}

export const DEFAULT_LIMITS: ValidationLimits = {
  minUsd: 1,
  maxUsd: 20_000,
  referenceBand: [0.25, 4],
  maxDropRatio: 0.6,
  maxRiseRatio: 1.5,
  maxFutureSkewMs: 24 * 60 * 60 * 1000,
}

export type RejectReason =
  | 'not-a-number'
  | 'below-minimum'
  | 'above-maximum'
  | 'outside-reference-band'
  | 'implausible-drop'
  | 'implausible-rise'
  | 'invalid-url'
  | 'invalid-timestamp'

export type Verdict = { ok: true } | { ok: false; reason: RejectReason }

/**
 * Last line of defence before a price is written. A price that fails any check is dropped and the
 * previous validated price is kept; it is never replaced by zero, null or a guess.
 */
export function validateQuote(
  quote: Quote,
  item: CatalogRef,
  previous: PriceEntry | undefined,
  now: number,
  limits: ValidationLimits = DEFAULT_LIMITS,
): Verdict {
  if (!Number.isFinite(quote.priceUsd) || !Number.isFinite(quote.amount))
    return { ok: false, reason: 'not-a-number' }
  if (quote.priceUsd < limits.minUsd) return { ok: false, reason: 'below-minimum' }
  if (quote.priceUsd > limits.maxUsd) return { ok: false, reason: 'above-maximum' }
  if (!quote.sourceUrl.startsWith('https://')) return { ok: false, reason: 'invalid-url' }
  const observed = Date.parse(quote.observedAt)
  if (!Number.isFinite(observed) || observed - now > limits.maxFutureSkewMs)
    return { ok: false, reason: 'invalid-timestamp' }

  // A part that is free or bundled (reference price 0) or has no reference has no band to check against.
  if (item.referenceUsd !== null && item.referenceUsd > 0) {
    const [low, high] = limits.referenceBand
    if (quote.priceUsd < item.referenceUsd * low || quote.priceUsd > item.referenceUsd * high) {
      return { ok: false, reason: 'outside-reference-band' }
    }
  }
  // A hand-entered price is a deliberate decision, so it may move the price by more than a feed could.
  if (previous && quote.origin !== 'manual') {
    if (quote.priceUsd < previous.priceUsd * (1 - limits.maxDropRatio))
      return { ok: false, reason: 'implausible-drop' }
    if (quote.priceUsd > previous.priceUsd * (1 + limits.maxRiseRatio))
      return { ok: false, reason: 'implausible-rise' }
  }
  return { ok: true }
}
