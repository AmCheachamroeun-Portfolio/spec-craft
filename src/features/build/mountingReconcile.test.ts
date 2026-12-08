import { describe, expect, it } from 'vitest'
import { catalog } from '@/features/catalog/catalog'
import { FAN_ZONES } from '@/features/catalog/schemas'
import { canMountFan, createEmptyBuild, installItem, reconcileFans, setFan } from './model'
import { slotZone, zoneSlots } from './mounting'
import { parseBuildJson, toExportJson, encodeShare, decodeShare } from '@/features/export/serialize'
import { evaluateBuild } from '@/features/compat/engine'
import { need } from '@/test-helpers'

const cases = catalog.byCategory.case
const fans = catalog.byCategory.fan

/** Fills every slot the case offers with the first fan model that fits, one size per zone. */
function fillAllFans(caseId: string) {
  const pcCase = need('case', caseId)
  let build = createEmptyBuild('Fans', undefined, caseId)
  for (const zone of FAN_ZONES) {
    const spec = pcCase.fanZones[zone]
    if (!spec) continue
    const size = spec.sizes[0]!
    const fan = fans.find((f) => f.sizeMm === size)!
    for (const slot of zoneSlots(pcCase, zone, size)) build = setFan(build, slot.id, fan)
  }
  return build
}

describe('fans follow the case', () => {
  it('leaves only mountable fans after switching between any two bundled cases', () => {
    for (const from of cases)
      for (const to of cases) {
        if (from.id === to.id) continue
        const next = installItem(fillAllFans(from.id), to)
        for (const [slot, id] of Object.entries(next.fans)) {
          const fan = need('fan', id)
          const exists = zoneSlots(to, slotZone(slot), fan.sizeMm).some((s) => s.id === slot)
          expect(exists, `${from.id} -> ${to.id}: ${slot}`).toBe(true)
        }
        const report = evaluateBuild(next, 20)
        expect(
          report.issues.filter((i) => i.rule === 'fan-mount'),
          `${from.id} -> ${to.id}`,
        ).toEqual([])
      }
  })

  it('keeps fans that the new case can still mount, with their flip flag', () => {
    const fan = need('fan', 'lian-li-uni-fan-sl120-v2')
    let build = createEmptyBuild('Keep', undefined, 'corsair-4000d-airflow')
    build = setFan(setFan(build, 'front-0', fan), 'front-2', fan)
    build = { ...build, fanFlips: { 'front-0': true, 'front-2': true } }
    const next = installItem(build, need('case', 'nzxt-h510-flow'))
    // The NZXT case has two front slots at 120 mm: front-0 survives with its flip, front-2 does not exist.
    expect(next.fans).toEqual({ 'front-0': fan.id })
    expect(next.fanFlips).toEqual({ 'front-0': true })
  })

  it('drops the colour override of a fan that is dropped with it', () => {
    const fan = need('fan', 'lian-li-uni-fan-sl120-v2')
    let build = setFan(
      createEmptyBuild('Colour', undefined, 'corsair-4000d-airflow'),
      'front-2',
      fan,
    )
    build = {
      ...build,
      appearance: {
        ...build.appearance,
        rgb: { ...build.appearance.rgb, fanOverrides: { 'front-2': '#ff0000' } },
      },
    }
    const next = installItem(build, need('case', 'nzxt-h510-flow'))
    expect(next.fans['front-2']).toBeUndefined()
    expect(next.appearance.rgb.fanOverrides['front-2']).toBeUndefined()
  })

  it('returns the same object when every fan is already valid', () => {
    const build = fillAllFans('corsair-4000d-airflow')
    expect(reconcileFans(build)).toBe(build)
  })

  it('keeps one fan size per zone when a file mixes them', () => {
    const pcCase = need('case', 'corsair-4000d-airflow')
    const f120 = need('fan', 'arctic-p12-pwm')
    const f140 = need('fan', 'arctic-p14-pwm')
    expect(pcCase.fanZones.front?.sizes).toEqual(expect.arrayContaining([120, 140]))
    const mixed = {
      ...createEmptyBuild('Mixed', undefined, pcCase.id),
      fans: { 'front-0': f120.id, 'front-1': f140.id },
    }
    const next = reconcileFans(mixed)
    expect(Object.keys(next.fans)).toEqual(['front-0'])
    expect(canMountFan(next, 'front-1', f140)).toBe(false)
  })
})

describe('untrusted builds cannot create invalid mounting', () => {
  const fan = need('fan', 'arctic-p12-pwm')

  it('drops fans in slots the case does not have when importing JSON', () => {
    const build = {
      ...createEmptyBuild('Bad', undefined, 'cooler-master-masterbox-q300l'),
      fans: { 'front-0': fan.id, 'bottom-9': fan.id, 'side-0': fan.id },
    }
    const result = parseBuildJson(toExportJson(build))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    for (const slot of Object.keys(result.build.fans)) {
      const found = zoneSlots(
        need('case', 'cooler-master-masterbox-q300l'),
        slotZone(slot),
        120,
      ).some((s) => s.id === slot)
      expect(found, slot).toBe(true)
    }
    expect(result.build.fans['bottom-9']).toBeUndefined()
  })

  it('repairs an AIO radiator mount the case does not support when decoding a share link', () => {
    let build = createEmptyBuild('Aio', undefined, 'corsair-4000d-airflow')
    build = installItem(build, need('cooler', 'arctic-liquid-freezer-iii-360-argb'))
    const broken = { ...build, coolerMount: 'bottom' as const }
    const link = encodeShare(broken)
    expect(link).not.toBeNull()
    const decoded = decodeShare(link!)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    const mount = decoded.build.coolerMount
    expect(
      mount === null ||
        need('case', 'corsair-4000d-airflow').fanZones[mount]?.radiators.includes(360),
    ).toBe(true)
    expect(mount).not.toBe('bottom')
  })
})
