import type { CatalogItem } from '../catalog/catalog'
import type { ResolvedParts } from '../build/parts'
import { BOARD_SPECS, verticalGpuFit } from '../build/mounting'

/**
 * Physical clearances for one installed part, taken straight from catalog dimensions. Every row is a
 * published number compared with a published limit; nothing is estimated. A row with a missing number
 * says so instead of guessing.
 */

export type ClearanceId = 'gpu-length' | 'gpu-slots' | 'gpu-vertical-depth' | 'cooler-height' | 'cooler-ram'

export interface ClearanceRow {
  id: ClearanceId
  /** What was measured, in millimetres (or slots for `gpu-slots`). */
  value: number | null
  limit: number | null
  /** Limit minus value; negative means it does not fit. Null when either number is unknown. */
  margin: number | null
  unit: 'mm' | 'slots'
  /** Extra text for the row, e.g. the memory kit it refers to. */
  subject?: string
}

const row = (
  id: ClearanceId,
  value: number | null,
  limit: number | null,
  unit: 'mm' | 'slots',
  subject?: string,
): ClearanceRow => ({
  id,
  value,
  limit,
  margin: value !== null && limit !== null ? limit - value : null,
  unit,
  ...(subject ? { subject } : {}),
})

export function clearancesFor(
  item: CatalogItem,
  parts: ResolvedParts,
  gpuMount: 'horizontal' | 'vertical' = 'horizontal',
): ClearanceRow[] {
  const pcCase = parts.case
  if (!pcCase) return []
  if (item.category === 'gpu') {
    const boardLimit = parts.motherboard
      ? BOARD_SPECS[parts.motherboard.formFactor].expansionSlotsBelow
      : Number.POSITIVE_INFINITY
    const rows = [
      row('gpu-length', item.lengthMm, pcCase.maxGpuLengthMm, 'mm'),
      row('gpu-slots', item.slotWidth, Math.min(pcCase.expansionSlots, boardLimit), 'slots'),
    ]
    if (gpuMount === 'vertical') {
      const fit = verticalGpuFit(pcCase, item)
      rows.push(row('gpu-vertical-depth', fit.required, fit.available, 'mm'))
    }
    return rows
  }
  if (item.category === 'cooler' && item.coolerType === 'air') {
    const rows = [row('cooler-height', item.heightMm ?? null, pcCase.maxCoolerHeightMm, 'mm')]
    if (item.ramClearanceMm !== undefined) {
      for (const kit of parts.rams) {
        rows.push(row('cooler-ram', kit.heightMm ?? null, item.ramClearanceMm, 'mm', kit.name))
      }
    }
    return rows
  }
  return []
}
