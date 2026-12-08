import { listItems, type CatalogItem } from '../catalog/catalog'
import { installItem, replaceMulti } from '../build/model'
import { resolveParts } from '../build/parts'
import type { Build } from '../build/types'
import { evaluateBuild, type CompatReport } from '../compat/engine'
import { isUnavailable, resolvePrice, type PriceOptions } from '../pricing/pricing'
import { fitScore, USE_CASE_PROFILES, type UseCaseId } from './useCases'

/**
 * Incremental upgrade path for an existing build.
 *
 * Starting from the current build, repeatedly picks the single swap with the best specification gain
 * per dollar that fits the remaining extra budget and keeps the build free of incompatible or
 * insufficient-information findings. A graphics card swap that needs a bigger power supply is offered
 * as one combined step so the cost of the supply is never hidden. Gains are specification-fit points
 * (see useCases.ts), not performance.
 */

export type UpgradeCategory = 'cpu' | 'gpu' | 'ram' | 'storage'

export interface UpgradeStep {
  category: UpgradeCategory
  from: CatalogItem
  to: CatalogItem
  /** Power supply added with this step, when the swap needs one. */
  withPsu: { from: CatalogItem | null; to: CatalogItem } | null
  /** Extra cost of this step: new price minus the price of what it replaces (supply included). */
  costUsd: number
  gain: number
  scoreAfter: number
  remainingUsd: number
  newWarnings: number
  /** Build after this step and every step before it. */
  build: Build
}

export type UpgradePathStatus = 'ok' | 'build-incompatible' | 'no-budget' | 'nothing-to-upgrade'

export interface UpgradePath {
  status: UpgradePathStatus
  scoreBefore: number
  steps: UpgradeStep[]
  /** Swaps skipped because a price needed to cost them was unknown. */
  skippedUnknownPrice: number
}

export interface UpgradePathRequest {
  build: Build
  extraBudgetUsd: number
  useCase: UseCaseId
  headroomPercent: number
  maxSteps?: number
  allowUnavailable?: boolean
  prices?: PriceOptions['prices']
  now?: number
}

const blocking = (report: CompatReport) =>
  report.issues.filter((i) => i.severity === 'incompatible' || i.severity === 'insufficient')
const warnings = (report: CompatReport) =>
  report.issues.filter((i) => i.severity === 'warning').length
const POWER_RULES = new Set(['psu-power', 'psu-connector'])

export function planUpgradePath(request: UpgradePathRequest): UpgradePath {
  const profile = USE_CASE_PROFILES[request.useCase]
  const priceOptions: PriceOptions = {
    ...(request.prices ? { prices: request.prices } : {}),
    now: request.now ?? Date.now(),
  }
  const priceOf = (item: CatalogItem, overrides: Build['priceOverrides']) =>
    resolvePrice(item, overrides, priceOptions)
  const scoreOf = (build: Build) => fitScore(resolveParts(build), profile).total
  const evalBuild = (build: Build) => evaluateBuild(build, request.headroomPercent)

  let current = request.build
  const startReport = evalBuild(current)
  const scoreBefore = scoreOf(current)
  if (blocking(startReport).length > 0) {
    return { status: 'build-incompatible', scoreBefore, steps: [], skippedUnknownPrice: 0 }
  }
  if (!(request.extraBudgetUsd > 0)) {
    return { status: 'no-budget', scoreBefore, steps: [], skippedUnknownPrice: 0 }
  }

  let remaining = request.extraBudgetUsd
  let skippedUnknownPrice = 0
  const steps: UpgradeStep[] = []
  const maxSteps = request.maxSteps ?? 5

  for (let round = 0; round < maxSteps; round += 1) {
    const parts = resolveParts(current)
    const report = evalBuild(current)
    const currentScore = scoreOf(current)
    const slots: {
      category: UpgradeCategory
      item: CatalogItem | undefined
      index: number | null
    }[] = [
      { category: 'cpu', item: parts.cpu, index: null },
      { category: 'gpu', item: parts.gpu, index: null },
      { category: 'ram', item: parts.rams[0], index: 0 },
      { category: 'storage', item: parts.storages[0], index: 0 },
    ]
    let best: (UpgradeStep & { ratio: number }) | null = null

    for (const slot of slots) {
      if (!slot.item) continue
      const fromPrice = priceOf(slot.item, current.priceOverrides)
      for (const candidate of listItems(slot.category) as readonly CatalogItem[]) {
        if (candidate.id === slot.item.id) continue
        const info = priceOf(candidate, current.priceOverrides)
        if (fromPrice.unitUsd === null || info.unitUsd === null) {
          skippedUnknownPrice += 1
          continue
        }
        if (!request.allowUnavailable && isUnavailable(info.availability)) continue
        let cost = info.unitUsd - fromPrice.unitUsd
        if (cost > remaining) continue
        let next =
          slot.index !== null && (slot.category === 'ram' || slot.category === 'storage')
            ? replaceMulti(current, slot.category, slot.index, candidate)
            : installItem(current, candidate)
        let after = evalBuild(next)
        let withPsu: UpgradeStep['withPsu'] = null

        // A swap that only fails on power can be rescued by the cheapest power supply that fixes it.
        const failing = blocking(after)
        if (failing.length > 0 && failing.every((i) => POWER_RULES.has(i.rule))) {
          const oldPsu = parts.psu ?? null
          const oldPsuPrice = oldPsu ? priceOf(oldPsu, current.priceOverrides).unitUsd : 0
          const options = (listItems('psu') as readonly CatalogItem[])
            .map((psu) => ({ psu, info: priceOf(psu, current.priceOverrides) }))
            .filter(
              ({ psu, info: p }) =>
                psu.id !== oldPsu?.id &&
                p.unitUsd !== null &&
                (request.allowUnavailable || !isUnavailable(p.availability)),
            )
            .sort(
              (a, b) =>
                (a.info.unitUsd ?? 0) - (b.info.unitUsd ?? 0) || a.psu.id.localeCompare(b.psu.id),
            )
          for (const { psu, info: p } of options) {
            if (oldPsuPrice === null) break
            const extra = (p.unitUsd ?? 0) - oldPsuPrice
            if (cost + extra > remaining) break
            const trial = installItem(next, psu)
            const trialReport = evalBuild(trial)
            if (blocking(trialReport).length === 0) {
              next = trial
              after = trialReport
              cost += extra
              withPsu = { from: oldPsu, to: psu }
              break
            }
          }
        }
        if (blocking(after).length > 0) continue

        const gain = scoreOf(next) - currentScore
        if (gain <= 0.05) continue
        const ratio = gain / Math.max(cost, 1)
        const better =
          best === null ||
          ratio > best.ratio + 1e-9 ||
          (Math.abs(ratio - best.ratio) <= 1e-9 &&
            (gain > best.gain + 1e-9 ||
              (Math.abs(gain - best.gain) <= 1e-9 && candidate.id < best.to.id)))
        if (better) {
          best = {
            category: slot.category,
            from: slot.item,
            to: candidate,
            withPsu,
            costUsd: Math.round(cost * 100) / 100,
            gain: Math.round(gain * 10) / 10,
            scoreAfter: Math.round(scoreOf(next) * 10) / 10,
            remainingUsd: Math.round((remaining - cost) * 100) / 100,
            newWarnings: Math.max(0, warnings(after) - warnings(report)),
            build: next,
            ratio,
          }
        }
      }
    }
    if (!best) break
    const { ratio: _ratio, ...step } = best
    void _ratio
    steps.push(step)
    current = step.build
    remaining = step.remainingUsd
  }

  return {
    status: steps.length > 0 ? 'ok' : 'nothing-to-upgrade',
    scoreBefore: Math.round(scoreBefore * 10) / 10,
    steps,
    skippedUnknownPrice,
  }
}
