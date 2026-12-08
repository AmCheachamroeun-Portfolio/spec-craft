import type { CatalogItem } from '../catalog/catalog'
import { totalRamGB, type ResolvedParts } from '../build/parts'
import type { CompatReport } from '../compat/engine'
import type { UseCaseProfile } from './useCases'

/**
 * Custom build requirements.
 *
 * `minRamGB`, `minStorageGB` and `caseSize` are hard: a build that breaks them is never offered.
 * Everything else is a preference that moves the score a few points. The adjustments are listed here
 * in one place so the rules are easy to read and to test. None of them is a measurement of noise,
 * heat or speed: they compare published specifications only.
 */

export type VendorChoice<V extends string> = V | 'any'

export interface PlanRequirements {
  cpuVendor: VendorChoice<'amd' | 'intel'>
  gpuVendor: VendorChoice<'nvidia' | 'amd' | 'intel'>
  /** Smallest total memory, in GB. 0 means no minimum beyond the profile's own. */
  minRamGB: number
  minStorageGB: number
  caseSize: 'any' | 'compact' | 'mid' | 'full'
  cooling: 'any' | 'air' | 'aio'
  rgb: 'any' | 'prefer' | 'avoid'
  efficiency: 'any' | 'high'
  noise: 'any' | 'quiet'
  upgradeFlexibility: 'any' | 'high'
}

export const DEFAULT_REQUIREMENTS: PlanRequirements = {
  cpuVendor: 'any',
  gpuVendor: 'any',
  minRamGB: 0,
  minStorageGB: 0,
  caseSize: 'any',
  cooling: 'any',
  rgb: 'any',
  efficiency: 'any',
  noise: 'any',
  upgradeFlexibility: 'any',
}

/** Case volume limits, in litres. Compact fits small-form-factor cases; full is a large tower. */
export const CASE_SIZE_LITRES = { compactMax: 36, midMax: 50 } as const

export const caseVolumeLitres = (c: CatalogItem<'case'>): number => (c.widthMm * c.heightMm * c.depthMm) / 1_000_000

export function caseSizeOf(c: CatalogItem<'case'>): 'compact' | 'mid' | 'full' {
  const litres = caseVolumeLitres(c)
  return litres < CASE_SIZE_LITRES.compactMax ? 'compact' : litres <= CASE_SIZE_LITRES.midMax ? 'mid' : 'full'
}

/** The rules the planner enforces: the profile's own needs raised by anything the person asked for. */
export interface EffectiveRules {
  minRamGB: number
  minStorageGB: number
  discreteGpu: boolean
  minGpuMemoryGB: number
  caseSize: PlanRequirements['caseSize']
}

export function effectiveRules(profile: UseCaseProfile, req: PlanRequirements): EffectiveRules {
  return {
    minRamGB: Math.max(profile.required.ramGB ?? 0, req.minRamGB),
    minStorageGB: Math.max(profile.required.storageGB ?? 0, req.minStorageGB),
    discreteGpu: profile.required.discreteGpu === true,
    minGpuMemoryGB: profile.required.gpuMemoryGB ?? 0,
    caseSize: profile.style.compactCase ? 'compact' : req.caseSize,
  }
}

export function casePasses(c: CatalogItem<'case'>, rules: EffectiveRules): boolean {
  return rules.caseSize === 'any' || caseSizeOf(c) === rules.caseSize
}

export function gpuPasses(g: CatalogItem<'gpu'>, rules: EffectiveRules): boolean {
  return g.memoryGB >= rules.minGpuMemoryGB
}

export function storageGBOf(parts: ResolvedParts): number {
  return parts.storages.reduce((sum, drive) => sum + drive.capacityGB, 0)
}

/** True when the finished build meets every hard rule. */
export function meetsRules(parts: ResolvedParts, rules: EffectiveRules): boolean {
  if (totalRamGB(parts) < rules.minRamGB) return false
  if (storageGBOf(parts) < rules.minStorageGB) return false
  if (rules.discreteGpu && !parts.gpu) return false
  if (parts.gpu && parts.gpu.memoryGB < rules.minGpuMemoryGB) return false
  if (parts.case && rules.caseSize !== 'any' && caseSizeOf(parts.case) !== rules.caseSize) return false
  return true
}

const EFFICIENCY_RANK: Record<string, number> = { bronze: 1, silver: 2, gold: 3, platinum: 4, titanium: 5 }
const efficiencyRank = (text: string): number => {
  const lower = text.toLowerCase()
  for (const [name, rank] of Object.entries(EFFICIENCY_RANK)) if (lower.includes(name)) return rank
  return 0
}

/** 0 to 1: how much cooling capacity a cooler offers for the heat the processor can produce. */
function coolerRoom(parts: ResolvedParts): number {
  const { cooler, cpu } = parts
  if (!cooler) return 0
  if (cooler.coolerType === 'aio') return (cooler.radiatorSizeMm ?? 0) >= 240 ? 1 : 0.6
  if (cooler.ratedTdpW && cpu) return Math.max(0, Math.min(1, cooler.ratedTdpW / (cpu.maxPowerW * 1.5)))
  // No published rating: only a large heatsink with a large fan earns partial credit.
  return (cooler.heightMm ?? 0) >= 150 && cooler.fanSizeMm >= 120 ? 0.5 : 0.2
}

export interface AdjustInput {
  parts: ResolvedParts
  report: CompatReport
  profile: UseCaseProfile
  req: PlanRequirements
}

/**
 * Score points (positive or negative) for preferences. The sum is bounded so preferences can break
 * ties and nudge a choice, but never outweigh a large gap in specification fit.
 */
export function preferenceAdjustment({ parts, report, profile, req }: AdjustInput): number {
  let points = 0
  const watts = report.power.totalW

  const lowPower = Math.max(profile.style.lowPower ?? 0, req.efficiency === 'high' ? 0.6 : 0)
  if (lowPower > 0) points -= lowPower * 12 * Math.min(1, watts / 500)

  const quiet = Math.max(profile.style.quiet ?? 0, req.noise === 'quiet' ? 0.8 : 0)
  if (quiet > 0) {
    points += quiet * 10 * coolerRoom(parts)
    if (parts.gpu) points -= quiet * 6 * Math.min(1, parts.gpu.tgpW / 350)
  }

  if (req.efficiency === 'high' && parts.psu) points += 1.5 * Math.max(0, efficiencyRank(parts.psu.efficiency) - 1)

  const bays = profile.style.driveBays
  if (bays && parts.case) points += 6 * Math.min(1, (parts.case.bays35 + parts.case.bays25) / bays)

  if (req.cpuVendor !== 'any' && parts.cpu) points += parts.cpu.vendor === req.cpuVendor ? 6 : 0
  if (req.gpuVendor !== 'any' && parts.gpu) points += parts.gpu.vendor === req.gpuVendor ? 6 : 0

  if (req.cooling !== 'any' && parts.cooler) points += parts.cooler.coolerType === req.cooling ? 6 : 0

  if (req.rgb !== 'any') {
    const lit =
      parts.rams.filter((k) => k.rgb).length +
      (parts.gpu?.rgb ? 1 : 0) +
      (parts.cooler?.rgb ? 1 : 0) +
      [...parts.fans.values()].filter((f) => f.rgb).length
    points += (req.rgb === 'prefer' ? 1 : -1) * Math.min(6, 1.5 * lit)
  }

  if (req.upgradeFlexibility === 'high') {
    if (parts.motherboard) {
      points += parts.motherboard.memorySlots >= 4 ? 3 : 0
      points += parts.motherboard.m2Slots >= 3 ? 2 : 0
    }
    if (parts.psu && watts > 0) points += Math.min(3, Math.max(0, (parts.psu.wattage / watts - 1) * 3))
    if (parts.case) points += Math.min(1, (parts.case.bays35 + parts.case.bays25) / 4)
  }
  return points
}
