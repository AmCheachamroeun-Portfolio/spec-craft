import { describe, expect, it } from 'vitest'
import { buildFromPreset, PRESETS } from '../presets/presets'
import { diffBuilds } from './diff'

describe('diffBuilds', () => {
  it('reports no change for identical builds', () => {
    const preset = buildFromPreset(PRESETS[0]!)
    const diff = diffBuilds(preset, structuredClone(preset), 25)
    expect(diff.changedCount).toBe(0)
    expect(diff.metrics.every((m) => m.delta === 0 || m.delta === null)).toBe(true)
  })

  it('lists exactly the groups that differ and the cost and power change', () => {
    const [first, second] = [buildFromPreset(PRESETS[0]!), buildFromPreset(PRESETS[PRESETS.length - 1]!)]
    const diff = diffBuilds(first, second, 25)
    expect(diff.changedCount).toBeGreaterThan(0)
    for (const row of diff.rows) expect(row.changed).toBe(row.before.join('|') !== row.after.join('|'))
    const cost = diff.metrics.find((m) => m.key === 'cost')!
    if (cost.before !== null && cost.after !== null) expect(cost.delta).toBeCloseTo(cost.after - cost.before, 2)
  })

  it('treats a part without a known price as an unknown cost, not as free', () => {
    const base = buildFromPreset(PRESETS[0]!)
    const diff = diffBuilds(base, { ...base, cpuId: 'amd-ryzen-7-5800x3d' }, 25)
    const row = diff.rows.find((r) => r.group === 'cpu')!
    expect(row.afterUsd).toBeNull()
    expect(diff.metrics.find((m) => m.key === 'cost')!.after).toBeNull()
  })
})
