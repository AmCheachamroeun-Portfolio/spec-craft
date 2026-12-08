import { totalRamGB, type ResolvedParts } from '../build/parts'

/**
 * Use-case profiles for the build planner.
 *
 * These are transparent rules of thumb, not benchmarks. Each profile says how much each kind of part
 * matters for that kind of work and what size counts as "enough" (a target). A part scores by how much
 * of the target its published specification meets, capped at 100%, so money is not rewarded beyond what
 * the use case asks for. No performance measurements are involved or implied.
 */

export const USE_CASES = ['gaming', 'office', 'development', 'content'] as const
export type UseCaseId = (typeof USE_CASES)[number]

export interface UseCaseProfile {
  id: UseCaseId
  /** Share of the fit score for each kind of part. Sums to 1. */
  weights: { cpu: number; gpu: number; ram: number; storage: number }
  targets: {
    cpuThreads: number
    cpuBoostGhz: number
    gpuMemoryGB: number
    ramGB: number
    storageGB: number
  }
  /** Share of the graphics target that a processor's built-in graphics already meets (0 to 1). */
  integratedGraphicsCredit: number
}

export const USE_CASE_PROFILES: Record<UseCaseId, UseCaseProfile> = {
  gaming: {
    id: 'gaming',
    weights: { cpu: 0.25, gpu: 0.45, ram: 0.15, storage: 0.15 },
    targets: { cpuThreads: 12, cpuBoostGhz: 4.8, gpuMemoryGB: 12, ramGB: 32, storageGB: 1000 },
    integratedGraphicsCredit: 0.1,
  },
  office: {
    id: 'office',
    weights: { cpu: 0.3, gpu: 0.05, ram: 0.35, storage: 0.3 },
    targets: { cpuThreads: 8, cpuBoostGhz: 4, gpuMemoryGB: 2, ramGB: 16, storageGB: 500 },
    integratedGraphicsCredit: 1,
  },
  development: {
    id: 'development',
    weights: { cpu: 0.35, gpu: 0.05, ram: 0.35, storage: 0.25 },
    targets: { cpuThreads: 16, cpuBoostGhz: 4.5, gpuMemoryGB: 4, ramGB: 32, storageGB: 1000 },
    integratedGraphicsCredit: 1,
  },
  content: {
    id: 'content',
    weights: { cpu: 0.3, gpu: 0.3, ram: 0.25, storage: 0.15 },
    targets: { cpuThreads: 20, cpuBoostGhz: 4.8, gpuMemoryGB: 16, ramGB: 64, storageGB: 2000 },
    integratedGraphicsCredit: 0.15,
  },
}

export function isUseCase(value: unknown): value is UseCaseId {
  return typeof value === 'string' && (USE_CASES as readonly string[]).includes(value)
}

const share = (value: number, target: number) =>
  target <= 0 ? 1 : Math.max(0, Math.min(1, value / target))

export interface FitBreakdown {
  cpu: number
  gpu: number
  ram: number
  storage: number
  /** Weighted total on a 0 to 100 scale. */
  total: number
}

/** Scores the installed parts against a profile. Missing parts score zero, so partial builds compare fairly. */
export function fitScore(parts: ResolvedParts, profile: UseCaseProfile): FitBreakdown {
  const { cpu, gpu } = parts
  const { targets, weights } = profile
  const cpuShare = cpu
    ? 0.6 * share(cpu.threads, targets.cpuThreads) +
      0.4 * share(cpu.boostClockGhz, targets.cpuBoostGhz)
    : 0
  const gpuShare = gpu
    ? share(gpu.memoryGB, targets.gpuMemoryGB)
    : cpu?.integratedGraphics
      ? profile.integratedGraphicsCredit
      : 0
  const ramShare = share(totalRamGB(parts), targets.ramGB)
  const storageGB = parts.storages.reduce((sum, drive) => sum + drive.capacityGB, 0)
  const hasNvme = parts.storages.some((drive) => drive.storageType === 'nvme-ssd')
  const hasSsd = parts.storages.some((drive) => drive.storageType !== 'hdd')
  // A drive that is not an SSD scores lower for the same capacity: noticeably slower to boot and load.
  const storageShare = share(storageGB, targets.storageGB) * (hasNvme ? 1 : hasSsd ? 0.9 : 0.6)
  const total =
    100 *
    (weights.cpu * cpuShare +
      weights.gpu * gpuShare +
      weights.ram * ramShare +
      weights.storage * storageShare)
  return { cpu: cpuShare, gpu: gpuShare, ram: ramShare, storage: storageShare, total }
}
