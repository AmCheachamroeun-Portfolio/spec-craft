import { describe, expect, it } from 'vitest'
import {
  addMulti, clearParts, cloneBuild, createEmptyBuild, flipFan, installedCount, installItem, MAX_RAM_KITS,
  removeSlot, replaceMulti, setFan, setPriceOverride,
} from './model'
import { buildSchema } from './types'
import { need } from '@/test-helpers'

describe('build model', () => {
  it('starts with a case and nothing else, and passes its own schema', () => {
    const build = createEmptyBuild()
    expect(build.caseId).not.toBeNull()
    expect(installedCount(build)).toBe(1)
    expect(buildSchema.safeParse(build).success).toBe(true)
  })

  it('installs and removes single parts without mutating the original', () => {
    const before = createEmptyBuild()
    const after = installItem(before, need('cpu', 'amd-ryzen-5-7600'))
    expect(before.cpuId).toBeNull()
    expect(after.cpuId).toBe('amd-ryzen-5-7600')
    expect(removeSlot(after, 'cpu').cpuId).toBeNull()
  })

  it('caps memory kits and supports replace/remove by index', () => {
    let build = createEmptyBuild()
    const kit = need('ram', 'kingston-fury-beast-16gb-ddr5-5600')
    for (let i = 0; i < MAX_RAM_KITS + 2; i++) build = addMulti(build, 'ram', kit)
    expect(build.ramIds).toHaveLength(MAX_RAM_KITS)
    build = replaceMulti(build, 'ram', 0, need('ram', 'corsair-vengeance-32gb-ddr5-6000'))
    expect(build.ramIds[0]).toBe('corsair-vengeance-32gb-ddr5-6000')
    build = removeSlot(build, 'ram:1')
    expect(build.ramIds).toHaveLength(MAX_RAM_KITS - 1)
    expect(replaceMulti(build, 'ram', 99, null)).toBe(build)
  })

  it('places and flips fans, and clears flips when the fan is removed', () => {
    const fan = need('fan', 'arctic-p12-pwm')
    let build = setFan(createEmptyBuild(), 'front-0', fan)
    expect(build.fans['front-0']).toBe(fan.id)
    build = flipFan(build, 'front-0')
    expect(build.fanFlips['front-0']).toBe(true)
    build = flipFan(build, 'front-0')
    expect(build.fanFlips['front-0']).toBeUndefined()
    build = flipFan(build, 'front-0')
    build = setFan(build, 'front-0', null)
    expect(build.fans['front-0']).toBeUndefined()
    expect(build.fanFlips['front-0']).toBeUndefined()
    expect(flipFan(build, 'rear-0')).toBe(build)
  })

  it('assigns a radiator mount for an AIO and drops fans the radiator now occupies', () => {
    const fan = need('fan', 'arctic-p12-pwm')
    let build = createEmptyBuild()
    const aio = need('cooler', 'arctic-liquid-freezer-iii-360-argb')
    build = installItem(build, aio)
    const mount = build.coolerMount
    expect(mount).not.toBeNull()
    build = setFan(build, `${mount}-0`, fan)
    build = installItem(build, aio)
    expect(build.fans[`${mount}-0`]).toBeUndefined()
    build = installItem(build, need('cooler', 'deepcool-ak400'))
    expect(build.coolerMount).toBeNull()
  })

  it('clearParts keeps identity, budget and price overrides but removes parts', () => {
    let build = installItem(createEmptyBuild('Mine'), need('cpu', 'amd-ryzen-5-7600'))
    build = setPriceOverride({ ...build, budgetUsd: 900 }, 'amd-ryzen-5-7600', 199)
    const cleared = clearParts(build)
    expect(cleared.id).toBe(build.id)
    expect(cleared.cpuId).toBeNull()
    expect(cleared.budgetUsd).toBe(900)
    expect(cleared.priceOverrides['amd-ryzen-5-7600']).toBe(199)
  })

  it('cloneBuild creates a new identity and a deep copy', () => {
    const build = createEmptyBuild('Original')
    const copy = cloneBuild(build, 'Copy')
    expect(copy.id).not.toBe(build.id)
    expect(copy.name).toBe('Copy')
    copy.appearance.rgb.fanOverrides.x = '#fff'
    expect(build.appearance.rgb.fanOverrides.x).toBeUndefined()
  })

  it('setPriceOverride adds and removes overrides', () => {
    const build = setPriceOverride(createEmptyBuild(), 'a', 10)
    expect(build.priceOverrides.a).toBe(10)
    expect(setPriceOverride(build, 'a', null).priceOverrides.a).toBeUndefined()
  })
})
