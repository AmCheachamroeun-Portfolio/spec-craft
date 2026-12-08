import { describe, expect, it } from 'vitest'
import { need } from '@/test-helpers'
import { parseBuildJson, toExportJson, withoutLocalImage } from '@/features/export/serialize'
import { appearanceFacts, differingFacts } from './appearanceFacts'
import { DEFAULT_DISPLAY } from './customization'
import { listAllItems } from '@/features/catalog/catalog'
import { createEmptyBuild, installItem, replaceZoneFans, setFan } from './model'
import { slotZone } from './mounting'
import { effectiveGpuMount, gpuThicknessMm, verticalGpuFit } from './mounting'
import { buildSchema } from './types'

const pcCase = need('case', 'corsair-4000d-airflow')
const gpu = need('gpu', 'nvidia-geforce-rtx-4090-fe')

describe('AIO display and GPU mount settings', () => {
  it('accepts older builds without the new records and validates the new ones', () => {
    const build = createEmptyBuild()
    expect(buildSchema.safeParse(build).success).toBe(true)
    build.appearance.studio = {
      display: { ...DEFAULT_DISPLAY, enabled: true, mode: 'image', imageId: 'lcd-build-abc123' },
      gpu: { mount: 'vertical', support: false },
    }
    expect(buildSchema.safeParse(build).success).toBe(true)
    build.appearance.studio = { display: { ...DEFAULT_DISPLAY, imageId: '../../evil' } }
    expect(buildSchema.safeParse(build).success).toBe(false)
    build.appearance.studio = { display: { ...DEFAULT_DISPLAY, text: 'x'.repeat(25) } }
    expect(buildSchema.safeParse(build).success).toBe(false)
  })

  it('never exports or imports a reference to a locally stored image', () => {
    const build = createEmptyBuild()
    build.appearance.studio = {
      display: { ...DEFAULT_DISPLAY, enabled: true, mode: 'image', imageId: 'lcd-build-abc123' },
    }
    const stripped = withoutLocalImage(build).appearance.studio?.display
    expect(stripped?.imageId).toBeUndefined()
    expect(stripped?.mode).toBe('clock')
    const imported = parseBuildJson(toExportJson(build))
    expect(imported.ok && imported.build.appearance.studio?.display?.imageId).toBeFalsy()
  })
})

describe('vertical graphics card mounting', () => {
  it('compares required depth with the published board-to-panel space', () => {
    const fit = verticalGpuFit(pcCase, gpu)
    expect(fit.required).toBe(Math.round(62 + gpuThicknessMm(gpu.slotWidth) + 8))
    expect(fit.available).toBe(pcCase.maxCoolerHeightMm + 4)
    expect(fit.margin).toBe(fit.available - fit.required)
  })

  it('falls back to horizontal when the request cannot be represented', () => {
    expect(effectiveGpuMount('vertical', pcCase, undefined)).toBe('horizontal')
    expect(effectiveGpuMount(undefined, pcCase, gpu)).toBe('horizontal')
    expect(effectiveGpuMount('horizontal', pcCase, gpu)).toBe('horizontal')
  })
})

describe('appearance facts', () => {
  it('lists the differences between two looks', () => {
    const a = createEmptyBuild().appearance
    const b = structuredClone(a)
    b.caseColor = '#ffffff'
    b.studio = { glass: 'tinted', gpu: { mount: 'vertical' } }
    const different = differingFacts([appearanceFacts(a), appearanceFacts(b)])
    expect(different.has('caseColor')).toBe(true)
    expect(different.has('glass')).toBe(true)
    expect(different.has('gpuMount')).toBe(true)
    expect(different.has('background')).toBe(false)
  })
})

describe('replacing every fan in a zone', () => {
  it('switches a zone to another fan size and keeps the fan count within the case capacity', () => {
    const small = need('fan', 'arctic-p12-pwm')
    const large = listAllItems('fan').find((fan) => fan.sizeMm === 140)
    expect(large).toBeDefined()
    if (!large) return
    let build = installItem(createEmptyBuild(), pcCase)
    for (const slot of ['front-0', 'front-1', 'front-2']) build = setFan(build, slot, small)
    const next = replaceZoneFans(build, 'front', large)
    const front = Object.entries(next.fans).filter(([slot]) => slotZone(slot) === 'front')
    expect(front.length).toBeGreaterThan(0)
    expect(front.length).toBeLessThanOrEqual(3)
    expect(front.every(([, id]) => id === large.id)).toBe(true)
  })

  it('leaves the build untouched when the case cannot take that size in the zone', () => {
    const small = need('fan', 'arctic-p12-pwm')
    const build = setFan(installItem(createEmptyBuild(), pcCase), 'rear-0', small)
    const large = listAllItems('fan').find((fan) => fan.sizeMm === 140)
    if (!large) return
    const rear = pcCase.fanZones.rear?.sizes ?? []
    if (rear.includes(large.sizeMm)) return
    expect(replaceZoneFans(build, 'rear', large)).toBe(build)
  })
})
