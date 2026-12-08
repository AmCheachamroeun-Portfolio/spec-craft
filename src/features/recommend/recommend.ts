import { listItems, type CatalogItem } from '../catalog/catalog'
import type { Category } from '../catalog/schemas'
import { simulate } from '../compat/candidates'
import { evaluateBuild, type CompatReport, type Severity } from '../compat/engine'
import { resolveParts } from '../build/parts'
import type { Build } from '../build/types'
import { buildFromPreset, PRESETS, type PresetDefinition } from '../presets/presets'
import { summarizePrices, unitPrice } from '../pricing/pricing'

/**
 * Deterministic recommendations. There is no scoring model, no benchmark data and no network: every
 * suggestion is chosen by an explicit rule over catalog specifications and the compatibility engine,
 * so the same inputs always give the same answer.
 */

// --- budget presets -----------------------------------------------------------------------

export interface BudgetMatch {
  preset: PresetDefinition
  build: Build
  /** Total of the catalog reference prices (illustrative unless a part says it is verified). */
  totalUsd: number
  /** Parts whose price is unknown; a preset with any unknown price is never claimed to fit. */
  unknownCount: number
  status: Severity
  withinBudget: boolean
}

/**
 * Ranks the presets for a budget. Presets inside the budget come first, most expensive first (the
 * best use of the money); the rest follow from cheapest to dearest so the nearest miss is obvious.
 * Presets the engine rates incompatible are dropped.
 */
export function matchPresetsToBudget(
  budgetUsd: number | null,
  headroomPercent: number,
): BudgetMatch[] {
  const matches: BudgetMatch[] = []
  for (const preset of PRESETS) {
    const build = buildFromPreset(preset)
    const report = evaluateBuild(build, headroomPercent)
    if (report.status === 'incompatible') continue
    const prices = summarizePrices(build, resolveParts(build))
    matches.push({
      preset,
      build,
      totalUsd: prices.totalUsd,
      unknownCount: prices.unknownCount,
      status: report.status,
      withinBudget: budgetUsd !== null && prices.unknownCount === 0 && prices.totalUsd <= budgetUsd,
    })
  }
  const inside = matches
    .filter((m) => m.withinBudget)
    .sort((a, b) => b.totalUsd - a.totalUsd || a.preset.id.localeCompare(b.preset.id))
  const outside = matches
    .filter((m) => !m.withinBudget)
    .sort((a, b) => a.totalUsd - b.totalUsd || a.preset.id.localeCompare(b.preset.id))
  return [...inside, ...outside]
}

// --- upgrade suggestions --------------------------------------------------------------------

export type UpgradeBasis = 'gpuMemory' | 'cpuCores' | 'ramCapacity' | 'storageCapacity'

export interface Upgrade {
  category: Extract<Category, 'gpu' | 'cpu' | 'ram' | 'storage'>
  basis: UpgradeBasis
  current: CatalogItem
  candidate: CatalogItem
  /** Index of the installed kit or drive to replace; null for single-slot categories. */
  replaceIndex: number | null
  /** Candidate price minus current price; null when either is unknown. */
  priceDeltaUsd: number | null
  /** True when the candidate would push a build with a budget over it. */
  overBudget: boolean
  params: { from: number; to: number }
  /** Warnings the swap would add; swaps that add an incompatible or insufficient-data finding are never offered. */
  newWarnings: number
}

const blocking = (report: CompatReport) =>
  report.issues.filter((i) => i.severity === 'incompatible' || i.severity === 'insufficient').length
const warnings = (report: CompatReport) =>
  report.issues.filter((i) => i.severity === 'warning').length

interface Rule {
  category: Upgrade['category']
  basis: UpgradeBasis
  /** Comparable size of an item for this rule (VRAM, cores, capacity). */
  measure: (item: CatalogItem) => number
}

const RULES: Rule[] = [
  { category: 'gpu', basis: 'gpuMemory', measure: (i) => (i.category === 'gpu' ? i.memoryGB : 0) },
  { category: 'cpu', basis: 'cpuCores', measure: (i) => (i.category === 'cpu' ? i.cores : 0) },
  {
    category: 'ram',
    basis: 'ramCapacity',
    measure: (i) => (i.category === 'ram' ? i.modules * i.capacityPerModuleGB : 0),
  },
  {
    category: 'storage',
    basis: 'storageCapacity',
    measure: (i) => (i.category === 'storage' ? i.capacityGB : 0),
  },
]

/**
 * Suggests one step-up per category: the cheapest catalog part that is larger by the category's own
 * specification (VRAM, core count, memory or drive capacity) and that the compatibility engine accepts
 * without adding an incompatible or insufficient-data finding. The comparison is by specification only,
 * never by performance, because no benchmark data is bundled.
 */
export function suggestUpgrades(build: Build, headroomPercent: number, limit = 4): Upgrade[] {
  const before = evaluateBuild(build, headroomPercent)
  if (before.status === 'incompatible') return []
  const parts = resolveParts(build)
  const currentByRule: Record<
    Upgrade['category'],
    { item: CatalogItem; index: number | null } | undefined
  > = {
    gpu: parts.gpu ? { item: parts.gpu, index: null } : undefined,
    cpu: parts.cpu ? { item: parts.cpu, index: null } : undefined,
    ram: parts.rams[0] ? { item: parts.rams[0], index: 0 } : undefined,
    storage: parts.storages[0] ? { item: parts.storages[0], index: 0 } : undefined,
  }
  const total = summarizePrices(build, parts).totalUsd
  const out: Upgrade[] = []

  for (const rule of RULES) {
    const current = currentByRule[rule.category]
    if (!current) continue
    const currentSize = rule.measure(current.item)
    const currentPrice = unitPrice(current.item, build.priceOverrides).unitUsd
    const options = (listItems(rule.category) as readonly CatalogItem[])
      .filter((item) => item.id !== current.item.id && rule.measure(item) > currentSize)
      .map((item) => ({ item, price: unitPrice(item, build.priceOverrides).unitUsd }))
      // Cheapest step-up first; items with an unknown price sort last, ties break on id for stability.
      .sort(
        (a, b) =>
          (a.price ?? Infinity) - (b.price ?? Infinity) || a.item.id.localeCompare(b.item.id),
      )

    for (const option of options) {
      const after = evaluateBuild(simulate(build, option.item, current.index), headroomPercent)
      if (blocking(after) > blocking(before)) continue
      const delta =
        option.price !== null && currentPrice !== null ? option.price - currentPrice : null
      out.push({
        category: rule.category,
        basis: rule.basis,
        current: current.item,
        candidate: option.item,
        replaceIndex: current.index,
        priceDeltaUsd: delta,
        overBudget: build.budgetUsd !== null && delta !== null && total + delta > build.budgetUsd,
        params: { from: currentSize, to: rule.measure(option.item) },
        newWarnings: Math.max(0, warnings(after) - warnings(before)),
      })
      break
    }
  }
  return out.slice(0, limit)
}
