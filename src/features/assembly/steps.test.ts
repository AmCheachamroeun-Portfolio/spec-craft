import { describe, expect, it } from 'vitest'
import { resolveParts } from '@/features/build/parts'
import { buildFromPreset, PRESETS } from '@/features/presets/presets'
import {
  ASSEMBLY_STEP_IDS,
  BOARD_INSTALL_STEP,
  boardIsOutside,
  buildAssemblySteps,
  cableTargetSlot,
  slotShownAtStep,
  stepIndexOfSlot,
} from './steps'
import { ASSEMBLY_STEP_COUNT } from '@/stores/view'

const partsOf = (index: number) => resolveParts(buildFromPreset(PRESETS[index]!))

describe('assembly steps', () => {
  it('has exactly twelve steps in a fixed order', () => {
    expect(ASSEMBLY_STEP_IDS).toHaveLength(12)
    expect(ASSEMBLY_STEP_COUNT).toBe(ASSEMBLY_STEP_IDS.length)
    expect(buildAssemblySteps(partsOf(0)).map((s) => s.index)).toEqual([...ASSEMBLY_STEP_IDS.keys()])
  })

  it('shows every installed slot exactly once and by the last step', () => {
    for (let i = 0; i < PRESETS.length; i++) {
      const parts = partsOf(i)
      const steps = buildAssemblySteps(parts)
      const seen = steps.flatMap((s) => s.slots)
      const board = seen.filter((s) => s === 'motherboard')
      expect(board.length).toBeLessThanOrEqual(2)
      const unique = new Set(seen)
      for (const slot of unique) expect(slotShownAtStep(slot, parts, ASSEMBLY_STEP_COUNT - 1)).toBe(true)
      if (parts.cpu) expect(unique.has('cpu')).toBe(true)
      if (parts.gpu) expect(unique.has('gpu')).toBe(true)
      parts.rams.forEach((_, n) => expect(unique.has(`ram:${n}`)).toBe(true))
      parts.storages.forEach((_, n) => expect(unique.has(`storage:${n}`)).toBe(true))
      for (const id of parts.fans.keys()) expect(unique.has(`fan:${id}`)).toBe(true)
    }
  })

  it('installs the board after the parts that go on it and keeps it outside until then', () => {
    const parts = partsOf(0)
    expect(stepIndexOfSlot('cpu', parts)).toBeLessThan(BOARD_INSTALL_STEP)
    expect(stepIndexOfSlot('gpu', parts)).toBeGreaterThan(BOARD_INSTALL_STEP)
    expect(boardIsOutside(BOARD_INSTALL_STEP - 1)).toBe(true)
    expect(boardIsOutside(BOARD_INSTALL_STEP)).toBe(false)
  })

  it('adapts notes to the hardware instead of using generic text', () => {
    const parts = partsOf(0)
    const cpuStep = buildAssemblySteps(parts)[1]!
    expect(cpuStep.notes.find((n) => n.key === 'cpuSocket')?.params.socket).toBe(parts.cpu?.socket)
  })

  it('maps cable rows to a part to highlight', () => {
    const parts = partsOf(0)
    const rows = buildAssemblySteps(parts)[10]!.cables
    for (const row of rows) expect(cableTargetSlot(row, parts)).not.toBeNull()
  })
})
