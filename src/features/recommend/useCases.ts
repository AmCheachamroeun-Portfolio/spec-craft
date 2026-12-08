import { totalRamGB, type ResolvedParts } from '../build/parts'

/**
 * Use-case profiles for the build planner.
 *
 * These are transparent rules of thumb, not benchmarks. Each profile says how much each kind of part
 * matters for that kind of work and what size counts as "enough" (a target). A part scores by how much
 * of the target its published specification meets, capped at 100%, so money is not rewarded beyond what
 * the use case asks for. No performance measurements are involved or implied.
 */

export const USE_CASES = [
  'general',
  'office',
  'development',
  'budget-gaming',
  'gaming-1080p',
  'gaming-1440p',
  'gaming-4k',
  'streaming',
  'video-editing',
  'graphic-design',
  'rendering-3d',
  'ai-ml',
  'compact',
  'quiet',
  'efficient',
  'home-server',
] as const
export type UseCaseId = (typeof USE_CASES)[number]

/** Ids used before the profile list was expanded. Old links and notes keep working through these. */
const LEGACY_USE_CASES: Record<string, UseCaseId> = {
  gaming: 'gaming-1080p',
  content: 'video-editing',
}

/**
 * Hard rules a build must meet to be offered for a profile. They are about what the work needs to run
 * at all (memory, storage, a separate graphics card), never about performance.
 */
export interface ProfileRequired {
  ramGB?: number
  storageGB?: number
  /** A separate graphics card is required, so built-in graphics alone are not offered. */
  discreteGpu?: boolean
  gpuMemoryGB?: number
}

/**
 * Soft preferences that move the score without excluding anything. Each is a rule of thumb that is
 * explained in the recommendation methodology; none of them is a measurement.
 */
export interface ProfileStyle {
  /** 0 to 1: how strongly a high estimated power draw counts against a build. */
  lowPower?: number
  /** 0 to 1: how strongly a larger cooler and a lower-power graphics card count in favour. */
  quiet?: number
  /** Number of drive bays the case should offer. */
  driveBays?: number
  /** Only small cases are offered. */
  compactCase?: boolean
}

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
  required: ProfileRequired
  style: ProfileStyle
}

const profile = (
  id: UseCaseId,
  weights: UseCaseProfile['weights'],
  targets: UseCaseProfile['targets'],
  integratedGraphicsCredit: number,
  required: ProfileRequired = {},
  style: ProfileStyle = {},
): UseCaseProfile => ({ id, weights, targets, integratedGraphicsCredit, required, style })

const w = (cpu: number, gpu: number, ram: number, storage: number) => ({ cpu, gpu, ram, storage })
const tg = (cpuThreads: number, cpuBoostGhz: number, gpuMemoryGB: number, ramGB: number, storageGB: number) => ({
  cpuThreads,
  cpuBoostGhz,
  gpuMemoryGB,
  ramGB,
  storageGB,
})

export const USE_CASE_PROFILES: Record<UseCaseId, UseCaseProfile> = {
  general: profile('general', w(0.3, 0.15, 0.3, 0.25), tg(8, 4.2, 4, 16, 500), 0.8, { ramGB: 8 }),
  office: profile('office', w(0.3, 0.05, 0.35, 0.3), tg(8, 4, 2, 16, 500), 1, { ramGB: 8 }, { lowPower: 0.3 }),
  development: profile('development', w(0.35, 0.05, 0.35, 0.25), tg(16, 4.5, 4, 32, 1000), 1, { ramGB: 16 }),
  'budget-gaming': profile('budget-gaming', w(0.2, 0.5, 0.1, 0.2), tg(6, 4.4, 8, 16, 500), 0.05, { discreteGpu: true, ramGB: 16 }),
  'gaming-1080p': profile('gaming-1080p', w(0.25, 0.45, 0.15, 0.15), tg(12, 4.8, 8, 16, 1000), 0.1, { discreteGpu: true, ramGB: 16 }),
  'gaming-1440p': profile('gaming-1440p', w(0.25, 0.48, 0.12, 0.15), tg(12, 5, 12, 32, 1000), 0.05, { discreteGpu: true, ramGB: 16, gpuMemoryGB: 8 }),
  'gaming-4k': profile('gaming-4k', w(0.2, 0.55, 0.12, 0.13), tg(16, 5, 16, 32, 2000), 0, { discreteGpu: true, ramGB: 32, gpuMemoryGB: 12 }),
  streaming: profile('streaming', w(0.35, 0.25, 0.2, 0.2), tg(16, 4.8, 8, 32, 1000), 0.1, { ramGB: 16 }),
  'video-editing': profile('video-editing', w(0.3, 0.3, 0.25, 0.15), tg(20, 4.8, 16, 64, 2000), 0.15, { ramGB: 32 }),
  'graphic-design': profile('graphic-design', w(0.25, 0.2, 0.35, 0.2), tg(12, 4.6, 8, 32, 1000), 0.4, { ramGB: 16 }),
  'rendering-3d': profile('rendering-3d', w(0.4, 0.35, 0.15, 0.1), tg(24, 4.8, 16, 64, 2000), 0, { discreteGpu: true, ramGB: 32 }),
  'ai-ml': profile('ai-ml', w(0.15, 0.55, 0.15, 0.15), tg(16, 4.5, 24, 64, 2000), 0, { discreteGpu: true, ramGB: 32, gpuMemoryGB: 12 }),
  compact: profile('compact', w(0.3, 0.3, 0.2, 0.2), tg(8, 4.6, 8, 16, 1000), 0.5, { ramGB: 16 }, { compactCase: true, quiet: 0.2 }),
  quiet: profile('quiet', w(0.3, 0.2, 0.25, 0.25), tg(8, 4.4, 8, 16, 1000), 0.6, { ramGB: 16 }, { quiet: 0.9, lowPower: 0.4 }),
  efficient: profile('efficient', w(0.3, 0.15, 0.3, 0.25), tg(8, 4.2, 4, 16, 500), 1, { ramGB: 8 }, { lowPower: 0.9 }),
  'home-server': profile('home-server', w(0.25, 0.02, 0.3, 0.43), tg(8, 3.8, 2, 32, 4000), 1, { ramGB: 16, storageGB: 1000 }, { lowPower: 0.6, driveBays: 4 }),
}

export function isUseCase(value: unknown): value is UseCaseId {
  return typeof value === 'string' && (USE_CASES as readonly string[]).includes(value)
}

/** Accepts a current id or an older one; returns null for anything else. */
export function normalizeUseCase(value: unknown): UseCaseId | null {
  if (isUseCase(value)) return value
  return typeof value === 'string' ? (LEGACY_USE_CASES[value] ?? null) : null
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
