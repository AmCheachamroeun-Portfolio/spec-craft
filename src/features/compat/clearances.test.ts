import { describe, expect, it } from 'vitest'
import { resolveParts } from '../build/parts'
import { assemble, need } from '@/test-helpers'
import { clearancesFor } from './clearances'

describe('clearancesFor', () => {
  const build = assemble({
    case: 'cooler-master-masterbox-q300l',
    motherboard: 'msi-pro-h610m-e-ddr4',
    cpu: 'intel-core-i5-12400',
    gpu: 'amd-radeon-rx-7600',
    ram: ['corsair-vengeance-lpx-32gb-ddr4-3200'],
    cooler: 'thermalright-peerless-assassin-120-se',
  })
  const parts = resolveParts(build)

  it('reports graphics card length and slots against the case limits', () => {
    const gpu = need('gpu', 'amd-radeon-rx-7600')
    const rows = clearancesFor(gpu, parts)
    expect(rows.map((r) => r.id)).toEqual(['gpu-length', 'gpu-slots'])
    const length = rows[0]!
    expect(length.value).toBe(gpu.lengthMm)
    expect(length.limit).toBe(parts.case!.maxGpuLengthMm)
    expect(length.margin).toBe(parts.case!.maxGpuLengthMm - gpu.lengthMm)
  })

  it('reports air cooler height and memory clearance, one row per memory kit', () => {
    const cooler = need('cooler', 'thermalright-peerless-assassin-120-se')
    const rows = clearancesFor(cooler, parts)
    expect(rows[0]!.id).toBe('cooler-height')
    expect(rows[0]!.limit).toBe(parts.case!.maxCoolerHeightMm)
    const ram = rows.filter((r) => r.id === 'cooler-ram')
    expect(ram.length).toBe(cooler.ramClearanceMm === undefined ? 0 : parts.rams.length)
  })

  it('leaves a number unknown instead of guessing when the catalog does not have it', () => {
    const cooler = need('cooler', 'thermalright-peerless-assassin-120-se')
    const rows = clearancesFor({ ...cooler, heightMm: undefined } as typeof cooler, parts)
    expect(rows[0]!.value).toBeNull()
    expect(rows[0]!.margin).toBeNull()
  })

  it('has nothing to say without a case or for parts with no clearance data', () => {
    expect(clearancesFor(need('gpu', 'amd-radeon-rx-7600'), resolveParts(assemble({})))).toEqual([])
    expect(clearancesFor(need('cpu', 'intel-core-i5-12400'), parts)).toEqual([])
  })
})
