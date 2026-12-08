import { describe, expect, it } from 'vitest'
import { ALLOWANCES, clampHeadroom, DEFAULT_HEADROOM_PERCENT, estimatePower } from './power'
import { resolveParts } from '@/features/build/parts'
import { assemble, need } from '@/test-helpers'
import { createEmptyBuild } from '@/features/build/model'

const parts = (b: Parameters<typeof resolveParts>[0]) => resolveParts(b)

describe('power estimate', () => {
  it('is zero for an empty build', () => {
    const e = estimatePower(parts(createEmptyBuild()))
    expect(e.totalW).toBe(0)
    expect(e.recommendedW).toBe(0)
  })

  it('sums CPU, GPU and documented allowances', () => {
    const build = assemble({
      case: 'corsair-4000d-airflow',
      motherboard: 'msi-pro-b650m-a-wifi',
      cpu: 'amd-ryzen-5-7600',
      gpu: 'amd-radeon-rx-7600',
      ram: ['kingston-fury-beast-32gb-ddr5-5600'],
      storage: ['samsung-980-pro-1tb'],
    })
    const e = estimatePower(parts(build), 0)
    const ram = need('ram', 'kingston-fury-beast-32gb-ddr5-5600')
    const expected =
      need('cpu', 'amd-ryzen-5-7600').maxPowerW +
      need('gpu', 'amd-radeon-rx-7600').tgpW +
      ALLOWANCES.motherboardW.mATX +
      ram.modules * ALLOWANCES.ramModuleW.DDR5 +
      ALLOWANCES.storageW['nvme-ssd']
    expect(e.lines.reduce((s, l) => s + l.watts, 0)).toBe(expected)
    expect(e.totalW).toBe(Math.round(expected / 10) * 10)
  })

  it('applies headroom and rounds the recommendation up to 50 W', () => {
    const build = assemble({ case: 'corsair-4000d-airflow', cpu: 'amd-ryzen-5-7600', gpu: 'amd-radeon-rx-7600' })
    const e = estimatePower(parts(build), 25)
    expect(e.recommendedW % 50).toBe(0)
    expect(e.recommendedW).toBeGreaterThanOrEqual(e.totalW * 1.2)
    expect(estimatePower(parts(build), 50).recommendedW).toBeGreaterThanOrEqual(e.recommendedW)
  })

  it('clamps and sanitises the headroom value', () => {
    expect(clampHeadroom(-10)).toBe(0)
    expect(clampHeadroom(500)).toBe(100)
    expect(clampHeadroom(Number.NaN)).toBe(DEFAULT_HEADROOM_PERCENT)
  })
})
