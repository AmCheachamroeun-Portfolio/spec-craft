import { describe, expect, it } from 'vitest'
import { evaluateBuild } from '../compat/engine'
import { installItem, createEmptyBuild } from '../build/model'
import { PRESETS } from '../presets/presets'
import { matchPresetsToBudget, suggestUpgrades } from './recommend'
import { assemble, need } from '@/test-helpers'
import { simulate } from '../compat/candidates'

const midBuild = () =>
  assemble({
    case: 'corsair-4000d-airflow',
    motherboard: 'msi-b550m-pro-vdh-wifi',
    cpu: 'amd-ryzen-5-5600',
    gpu: 'nvidia-geforce-rtx-3060-ti-fe',
    ram: ['gskill-ripjaws-v-32gb-ddr4-3600'],
    storage: ['wd-black-sn850x-1tb'],
    psu: 'seasonic-focus-gx-750',
    cooler: 'thermalright-peerless-assassin-120-se',
  })

describe('budget presets', () => {
  it('puts presets inside the budget first, most expensive first', () => {
    const matches = matchPresetsToBudget(2000, 25)
    const inside = matches.filter((m) => m.withinBudget)
    expect(inside.length).toBeGreaterThan(0)
    expect(matches.slice(0, inside.length).every((m) => m.withinBudget)).toBe(true)
    for (let i = 1; i < inside.length; i += 1)
      expect(inside[i - 1]!.totalUsd).toBeGreaterThanOrEqual(inside[i]!.totalUsd)
    for (const m of inside) expect(m.totalUsd).toBeLessThanOrEqual(2000)
  })

  it('lists the nearest miss first when nothing fits', () => {
    const matches = matchPresetsToBudget(10, 25)
    expect(matches.some((m) => m.withinBudget)).toBe(false)
    for (let i = 1; i < matches.length; i += 1)
      expect(matches[i - 1]!.totalUsd).toBeLessThanOrEqual(matches[i]!.totalUsd)
  })

  it('never marks anything as within budget when no budget is set, and never offers an incompatible preset', () => {
    const matches = matchPresetsToBudget(null, 25)
    expect(matches.every((m) => !m.withinBudget)).toBe(true)
    expect(matches.every((m) => m.status !== 'incompatible')).toBe(true)
    expect(matches.length).toBe(PRESETS.length)
  })

  it('is deterministic', () => {
    expect(matchPresetsToBudget(1500, 25).map((m) => m.preset.id)).toEqual(
      matchPresetsToBudget(1500, 25).map((m) => m.preset.id),
    )
  })
})

describe('upgrade suggestions', () => {
  it('offers only larger parts that the compatibility engine accepts', () => {
    const build = midBuild()
    const before = evaluateBuild(build)
    const upgrades = suggestUpgrades(build, 25)
    expect(upgrades.length).toBeGreaterThan(0)
    for (const upgrade of upgrades) {
      expect(upgrade.params.to).toBeGreaterThan(upgrade.params.from)
      const after = evaluateBuild(simulate(build, upgrade.candidate, upgrade.replaceIndex))
      const bad = (r: typeof after) =>
        r.issues.filter((i) => i.severity === 'incompatible' || i.severity === 'insufficient')
          .length
      expect(bad(after)).toBeLessThanOrEqual(bad(before))
    }
  })

  it('picks the cheapest step-up for a graphics card and reports the price difference', () => {
    const upgrade = suggestUpgrades(midBuild(), 25).find((u) => u.category === 'gpu')
    expect(upgrade).toBeDefined()
    expect(upgrade!.params.from).toBe(8)
    expect(upgrade!.priceDeltaUsd).toBe(
      upgrade!.candidate.price.amountUsd! - upgrade!.current.price.amountUsd!,
    )
  })

  it('flags an upgrade that would exceed the budget', () => {
    const build = { ...midBuild(), budgetUsd: 1 }
    const upgrades = suggestUpgrades(build, 25)
    expect(upgrades.some((u) => u.overBudget)).toBe(true)
  })

  it('does not suggest anything for an empty build or an incompatible one', () => {
    expect(suggestUpgrades(createEmptyBuild(), 25)).toEqual([])
    const broken = installItem(midBuild(), need('cpu', 'amd-ryzen-5-7600'))
    expect(suggestUpgrades(broken, 25)).toEqual([])
  })
})
