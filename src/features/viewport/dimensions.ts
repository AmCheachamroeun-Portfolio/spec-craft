import type { ResolvedParts } from '@/features/build/parts'
import {
  BOARD_SPECS,
  boardPlacement,
  effectiveGpuMount,
  GPU_Z0,
  gpuThicknessMm,
  PCB_THICKNESS,
  radiatorFanLayout,
  slotIndex,
  slotZone,
  toBoard,
  VERTICAL_GPU_STANDOFF,
  zoneSlots,
  type Vec3,
} from '@/features/build/mounting'
import type { Appearance, PartSlot } from '@/features/build/types'
import { boardToCase } from './core'

export type MeasurementId = 'gpu-length' | 'gpu-thickness' | 'cooler-height' | 'radiator' | 'fan'

export interface Measurement {
  id: MeasurementId
  /** End points in the case frame, millimetres. */
  a: Vec3
  b: Vec3
  valueMm: number
  /** True when the number comes from the representative model, not from a catalog dimension. */
  approximate: boolean
  /** The case limit this number is compared with, when the catalog records one. */
  limitMm?: number
  subject?: string
}

const add = (p: Vec3, d: Vec3, k: number): Vec3 => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k]
const norm = (v: Vec3): Vec3 => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

/**
 * Dimension lines for the installed hardware. Catalog dimensions are exact copies of the numbers the
 * compatibility engine uses; numbers marked `approximate` are read off the representative model.
 * Pure and free of rendering, so the 3D layer and the legend share one source.
 */
export function measurementsFor(
  parts: ResolvedParts,
  appearance: Appearance,
  selected: PartSlot | null,
): Measurement[] {
  const pcCase = parts.case
  const board = parts.motherboard
  const result: Measurement[] = []
  if (!pcCase || !board) return result
  const spec = BOARD_SPECS[board.formFactor]
  const placement = boardPlacement(pcCase, board.formFactor)
  const P = PCB_THICKNESS / 2

  const gpu = parts.gpu
  if (gpu) {
    const [gx, gy] = toBoard(spec, 0, spec.pcieV)
    const mount = effectiveGpuMount(appearance.studio?.gpu?.mount, pcCase, gpu)
    const vy = toBoard(spec, 0, spec.height - 24)[1] - GPU_Z0
    const T = gpuThicknessMm(gpu.slotWidth)
    const point = (x: number, y: number, z: number): Vec3 =>
      boardToCase(
        placement,
        mount === 'vertical'
          ? [gx + x, vy + z, P + VERTICAL_GPU_STANDOFF - y]
          : [gx + x, gy + y, P + z],
      )
    result.push({
      id: 'gpu-length',
      a: point(0, -T - 14, GPU_Z0),
      b: point(gpu.lengthMm, -T - 14, GPU_Z0),
      valueMm: gpu.lengthMm,
      approximate: false,
      limitMm: pcCase.maxGpuLengthMm,
      subject: gpu.name,
    })
    result.push({
      id: 'gpu-thickness',
      a: point(gpu.lengthMm * 0.55, 0, gpu.heightMm + 10),
      b: point(gpu.lengthMm * 0.55, -T - 1, gpu.heightMm + 10),
      valueMm: Math.round(T + 1),
      approximate: true,
      subject: gpu.name,
    })
  }

  const cooler = parts.cooler
  if (cooler?.coolerType === 'air' && cooler.heightMm) {
    const [sx, sy] = toBoard(spec, spec.socket[0], spec.socket[1])
    result.push({
      id: 'cooler-height',
      a: boardToCase(placement, [sx, sy + 70, P]),
      b: boardToCase(placement, [sx, sy + 70, P + cooler.heightMm]),
      valueMm: cooler.heightMm,
      approximate: false,
      limitMm: pcCase.maxCoolerHeightMm,
      subject: cooler.name,
    })
  }

  const layout = cooler?.radiatorSizeMm ? radiatorFanLayout(cooler.radiatorSizeMm) : null
  if (cooler && layout && parts.coolerMount) {
    const slots = zoneSlots(pcCase, parts.coolerMount, layout.size).slice(0, layout.count)
    const first = slots[0]
    const last = slots[slots.length - 1]
    if (first && last) {
      const single = first === last
      const axis: Vec3 = single
        ? parts.coolerMount === 'top' || parts.coolerMount === 'bottom'
          ? [0, 0, 1]
          : [0, 1, 0]
        : norm([
            last.position[0] - first.position[0],
            last.position[1] - first.position[1],
            last.position[2] - first.position[2],
          ])
      const lift = (cooler.radiatorThicknessMm ?? 27) + 28
      const half = layout.size / 2
      result.push({
        id: 'radiator',
        a: add(add(first.position, axis, -half), first.outward, lift),
        b: add(add(last.position, axis, half), last.outward, lift),
        valueMm: cooler.radiatorSizeMm ?? layout.size * layout.count,
        approximate: false,
        subject: cooler.name,
      })
    }
  }

  const fanSlot = (selected?.startsWith('fan:') ? selected.slice(4) : null) ?? Array.from(parts.fans.keys())[0]
  const fan = fanSlot ? parts.fans.get(fanSlot) : undefined
  if (fanSlot && fan) {
    const slot = zoneSlots(pcCase, slotZone(fanSlot), fan.sizeMm).find((entry) => entry.index === slotIndex(fanSlot))
    if (slot) {
      const tangent = norm(cross(slot.outward, Math.abs(slot.outward[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
      const base = add(slot.position, slot.outward, 18)
      result.push({
        id: 'fan',
        a: add(base, tangent, -fan.sizeMm / 2),
        b: add(base, tangent, fan.sizeMm / 2),
        valueMm: fan.sizeMm,
        approximate: false,
        subject: fan.name,
      })
    }
  }
  return result
}
