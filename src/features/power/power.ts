import type { ResolvedParts } from '../build/parts'

export interface PowerLine {
  key: 'cpu' | 'gpu' | 'motherboard' | 'memory' | 'storage' | 'cooling' | 'accessories'
  watts: number
}

export interface PowerEstimate {
  lines: PowerLine[]
  /** Estimated peak DC load, rounded to the nearest 10 W so it does not imply false precision. */
  totalW: number
  /** Recommended PSU rating including the configured headroom, rounded up to the next 50 W. */
  recommendedW: number
  headroomPercent: number
}

export const DEFAULT_HEADROOM_PERCENT = 25
export const MIN_HEADROOM_PERCENT = 0
export const MAX_HEADROOM_PERCENT = 100

/** Allowances for parts that do not publish a power figure. Documented in docs/power-estimation.md. */
export const ALLOWANCES = {
  motherboardW: { ATX: 40, mATX: 30, ITX: 25 },
  ramModuleW: { DDR4: 3, DDR5: 5 },
  storageW: { 'nvme-ssd': 7, 'sata-ssd': 3, hdd: 8 },
  aioPumpW: 8,
  airFanW: 2,
} as const

const roundTo = (value: number, step: number, mode: 'nearest' | 'up') =>
  (mode === 'up' ? Math.ceil(value / step) : Math.round(value / step)) * step

export function clampHeadroom(percent: number): number {
  if (!Number.isFinite(percent)) return DEFAULT_HEADROOM_PERCENT
  return Math.min(MAX_HEADROOM_PERCENT, Math.max(MIN_HEADROOM_PERCENT, percent))
}

/**
 * Estimates peak system draw as the sum of published CPU and GPU power limits plus fixed
 * allowances for everything else. It is an estimate for sizing a PSU, not a measurement.
 */
export function estimatePower(
  parts: ResolvedParts,
  headroomPercent: number = DEFAULT_HEADROOM_PERCENT,
): PowerEstimate {
  const headroom = clampHeadroom(headroomPercent)
  const lines: PowerLine[] = []

  if (parts.cpu) lines.push({ key: 'cpu', watts: parts.cpu.maxPowerW })
  if (parts.gpu) lines.push({ key: 'gpu', watts: parts.gpu.tgpW })
  if (parts.motherboard)
    lines.push({
      key: 'motherboard',
      watts: ALLOWANCES.motherboardW[parts.motherboard.formFactor],
    })

  const modules = parts.rams.reduce(
    (sum, kit) => sum + kit.modules * ALLOWANCES.ramModuleW[kit.memoryType],
    0,
  )
  if (modules > 0) lines.push({ key: 'memory', watts: modules })

  const storage = parts.storages.reduce((sum, drive) => sum + ALLOWANCES.storageW[drive.storageType], 0)
  if (storage > 0) lines.push({ key: 'storage', watts: storage })

  let cooling = 0
  if (parts.cooler) {
    cooling +=
      parts.cooler.coolerType === 'aio'
        ? ALLOWANCES.aioPumpW + parts.cooler.fanCount * ALLOWANCES.airFanW
        : parts.cooler.fanCount * ALLOWANCES.airFanW
  }
  for (const fan of parts.fans.values()) cooling += fan.powerW
  if (cooling > 0) lines.push({ key: 'cooling', watts: cooling })

  const accessories = parts.accessories.reduce((sum, item) => sum + item.powerW, 0)
  if (accessories > 0) lines.push({ key: 'accessories', watts: accessories })

  const raw = lines.reduce((sum, line) => sum + line.watts, 0)
  const totalW = roundTo(raw, 10, 'nearest')
  const recommendedW = raw === 0 ? 0 : roundTo(raw * (1 + headroom / 100), 50, 'up')
  return { lines, totalW, recommendedW, headroomPercent: headroom }
}
