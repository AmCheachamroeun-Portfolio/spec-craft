import { describe, expect, it } from 'vitest'
import { need } from '@/test-helpers'
import { decodeShare, encodeShare, parseBuildJson, toExportJson } from '@/features/export/serialize'
import { canMountFan, createEmptyBuild, installItem, setFan, setRadiatorMount } from './model'
import {
  copyCompatibleAppearance,
  globalLight,
  independentLight,
  lightingPreset,
  lightingZones,
} from './customization'
import { buildSchema } from './types'

const rgbFan = need('fan', 'lian-li-uni-fan-sl120-v2')
const standardFan = need('fan', 'arctic-p12-pwm')

describe('studio appearance', () => {
  it('retains independent zone settings through synchronization, JSON, and sharing', () => {
    const build = setFan(createEmptyBuild(), 'front-0', rgbFan)
    const zone = lightingZones(build).find((point) => point.zone === 'side-strip')!
    const local = lightingPreset('crimson')
    build.appearance.studio = {
      enabled: true,
      synchronized: true,
      global: lightingPreset('ice'),
      zones: { [zone.key]: { partId: rgbFan.id, profile: local } },
      glass: 'tinted',
      cables: { visible: true, primary: '#202428', accent: '#c3c3c3', combs: true },
    }
    expect(globalLight(build.appearance)).not.toEqual(local)
    expect(independentLight(build.appearance, zone)).toEqual(local)
    const imported = parseBuildJson(toExportJson(build))
    expect(imported.ok && imported.build.appearance).toEqual(build.appearance)
    const shared = decodeShare(encodeShare(build)!)
    expect(shared.ok && shared.build.appearance).toEqual(build.appearance)
  })

  it('packs large lighting configurations within the existing share limit', () => {
    const build = createEmptyBuild()
    build.appearance.studio = {
      zones: Object.fromEntries(
        Array.from({ length: 36 }, (_, index) => [
          `fan:front-${Math.floor(index / 3)}/${['front-ring', 'rear-ring', 'hub'][index % 3]}`,
          { partId: rgbFan.id, profile: { ...lightingPreset('spectrum'), reverse: true } },
        ]),
      ),
    }
    const encoded = encodeShare(build)
    expect(encoded).not.toBeNull()
    const shared = decodeShare(encoded!)
    expect(shared.ok && shared.build.appearance).toEqual(build.appearance)
  })

  it('limits copied zone settings to compatible hardware and defaults an older build', () => {
    const build = setFan(createEmptyBuild(), 'front-0', rgbFan)
    const key = 'fan:front-0/side-strip'
    build.appearance.studio = {
      zones: { [key]: { partId: rgbFan.id, profile: lightingPreset('amber') } },
    }
    const other = setFan(createEmptyBuild(), 'front-0', standardFan)
    expect(lightingZones(other)).toEqual([])
    expect(copyCompatibleAppearance(build.appearance, other).studio?.zones).toEqual({})
    const old: Record<string, unknown> = { ...other }
    delete old['appearance']
    expect(buildSchema.parse(old).appearance.rgb).toBeDefined()
  })
})

describe('studio cooling edits', () => {
  it('checks supported slots and clears radiator overlaps in the same hardware edit', () => {
    let build = installItem(
      createEmptyBuild(),
      need('cooler', 'corsair-icue-h100i-elite-capellix-xt'),
    )
    expect(canMountFan(build, 'side-0', standardFan)).toBe(false)
    expect(canMountFan(build, 'front-9', standardFan)).toBe(false)
    build = setFan(setFan(build, 'front-0', standardFan), 'front-2', standardFan)
    build = setRadiatorMount(build, 'front')
    expect(build.coolerMount).toBe('front')
    expect(build.fans['front-0']).toBeUndefined()
    expect(build.fans['front-2']).toBe(standardFan.id)
    expect(canMountFan(build, 'front-0', standardFan)).toBe(false)
    expect(setRadiatorMount(build, 'side')).toBe(build)
  })
})
