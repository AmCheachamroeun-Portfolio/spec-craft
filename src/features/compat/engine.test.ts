import { describe, expect, it } from 'vitest'
import { evaluateBuild, type RuleId } from './engine'
import { evaluateCandidate, suggestReplacements } from './candidates'
import { assemble, need } from '@/test-helpers'
import { createEmptyBuild } from '@/features/build/model'

const base = {
  case: 'corsair-4000d-airflow',
  motherboard: 'msi-pro-b650m-a-wifi',
  cpu: 'amd-ryzen-5-7600',
  ram: ['kingston-fury-beast-32gb-ddr5-5600'],
  storage: ['samsung-980-pro-1tb'],
  psu: 'corsair-rm750e',
  cooler: 'thermalright-peerless-assassin-120-se',
}

const rules = (b: Parameters<typeof evaluateBuild>[0]) =>
  new Set(evaluateBuild(b, 20).issues.map((i) => `${i.rule}:${i.severity}`))
const has = (b: Parameters<typeof evaluateBuild>[0], rule: RuleId, severity: string) =>
  rules(b).has(`${rule}:${severity}`)

describe('compatibility engine', () => {
  it('reports a clean, complete build as compatible with no blocking issues', () => {
    const report = evaluateBuild(assemble(base), 20)
    expect(report.issues.filter((i) => i.severity === 'incompatible')).toEqual([])
    expect(report.missing).toEqual([])
    expect(report.completion.filled).toBe(report.completion.total)
  })

  it('is deterministic for identical input', () => {
    const a = evaluateBuild(assemble(base), 20)
    const b = evaluateBuild(assemble(base), 20)
    expect(a.status).toBe(b.status)
    expect(a.issues.map((i) => [i.rule, i.severity, i.messageKey])).toEqual(
      b.issues.map((i) => [i.rule, i.severity, i.messageKey]),
    )
  })

  it('flags a CPU socket mismatch', () => {
    const b = assemble({ ...base, motherboard: 'msi-b550m-pro-vdh-wifi' })
    expect(has(b, 'cpu-socket', 'incompatible')).toBe(true)
    expect(evaluateBuild(b, 20).status).toBe('incompatible')
  })

  it('flags DDR4 memory on a DDR5 board', () => {
    const b = assemble({ ...base, ram: ['corsair-vengeance-lpx-16gb-ddr4-3200'] })
    expect(has(b, 'memory-type', 'incompatible')).toBe(true)
  })

  it('flags more memory modules than the board has slots', () => {
    const kit = 'kingston-fury-beast-32gb-ddr5-5600'
    const b = assemble({ ...base, ram: [kit, kit, kit] })
    expect(has(b, 'memory-capacity', 'incompatible')).toBe(true)
  })

  it('warns when memory kits are mixed', () => {
    const b = assemble({
      ...base,
      ram: ['kingston-fury-beast-16gb-ddr5-5600', 'corsair-vengeance-32gb-ddr5-6000'],
    })
    expect(has(b, 'memory-capacity', 'warning')).toBe(true)
  })

  it('flags a board that does not fit the case', () => {
    const b = assemble({
      ...base,
      case: 'cooler-master-masterbox-q300l',
      motherboard: 'asus-tuf-gaming-b650-plus-wifi',
    })
    expect(has(b, 'case-form-factor', 'incompatible')).toBe(true)
  })

  it('flags a graphics card longer than the case allows', () => {
    const b = assemble({ ...base, gpu: 'asus-rog-strix-geforce-rtx-4090-oc', case: 'fractal-design-north', motherboard: 'asus-tuf-gaming-b650-plus-wifi' })
    expect(has(b, 'gpu-length', 'incompatible')).toBe(true)
    const tight = assemble({ ...base, gpu: 'asus-rog-strix-geforce-rtx-4090-oc', case: 'cooler-master-masterbox-q300l' })
    expect(has(tight, 'gpu-length', 'warning')).toBe(true)
  })

  it('flags a card that needs more slots than the case offers', () => {
    const b = assemble({ ...base, gpu: 'nvidia-geforce-rtx-4090-fe', case: 'fractal-design-north', motherboard: 'asus-tuf-gaming-b650-plus-wifi' })
    expect(has(b, 'gpu-slots', 'incompatible')).toBe(false)
    const itx = assemble({ ...base, gpu: 'asus-rog-strix-geforce-rtx-4090-oc', motherboard: 'asus-rog-strix-b650e-i-gaming-wifi' })
    expect(has(itx, 'gpu-slots', 'incompatible')).toBe(true)
  })

  it('flags an air cooler taller than the case supports', () => {
    const b = assemble({ ...base, cooler: 'noctua-nh-d15', case: 'cooler-master-masterbox-q300l' })
    expect(has(b, 'cooler-height', 'incompatible')).toBe(true)
  })

  it('flags a cooler without socket support', () => {
    const intel = assemble({ ...base, motherboard: 'msi-mag-z790-tomahawk-wifi', cpu: 'intel-core-i5-13600k', cooler: 'amd-wraith-stealth' })
    expect(has(intel, 'cooler-socket', 'incompatible')).toBe(true)
  })

  it('flags an underpowered PSU', () => {
    const b = assemble({ ...base, gpu: 'nvidia-geforce-rtx-4090-fe', psu: 'corsair-cv550' })
    expect(has(b, 'psu-power', 'incompatible')).toBe(true)
  })

  it('warns when a 16-pin card has no native 16-pin PSU cable', () => {
    const b = assemble({ ...base, gpu: 'nvidia-geforce-rtx-4070-super-fe', psu: 'seasonic-focus-gx-750' })
    expect(has(b, 'psu-connector', 'warning')).toBe(true)
  })

  it('does not warn about the connector when the PSU has a native cable', () => {
    const b = assemble({ ...base, gpu: 'nvidia-geforce-rtx-4070-super-fe', psu: 'corsair-rm850e' })
    expect(has(b, 'psu-connector', 'warning')).toBe(false)
  })

  it('warns that an SFX PSU needs an adapter in an ATX-only case', () => {
    const b = assemble({ ...base, psu: 'corsair-sf750' })
    expect(has(b, 'psu-form-factor', 'warning')).toBe(true)
  })

  it('flags more NVMe drives than the board has M.2 slots', () => {
    const board = need('motherboard', base.motherboard)
    const drives = Array.from({ length: board.m2Slots + 1 }, () => 'samsung-980-pro-1tb')
    const b = assemble({ ...base, storage: drives })
    expect(has(b, 'storage-m2', 'incompatible')).toBe(true)
  })

  it('flags 3.5" drives beyond the case bays', () => {
    const pcCase = need('case', base.case)
    const drives = Array.from({ length: pcCase.bays35 + 1 }, () => 'seagate-barracuda-2tb')
    const b = assemble({ ...base, storage: drives })
    expect(has(b, 'storage-bays', 'incompatible')).toBe(true)
  })

  it('flags an AIO radiator the case cannot mount', () => {
    const b = assemble({ ...base, case: 'cooler-master-masterbox-q300l', cooler: 'arctic-liquid-freezer-iii-360-argb' })
    expect(has(b, 'radiator', 'incompatible')).toBe(true)
  })

  it('accepts a 360 mm AIO in a case that supports it', () => {
    const b = assemble({ ...base, cooler: 'arctic-liquid-freezer-iii-360-argb' })
    expect(b.coolerMount).not.toBeNull()
    expect(has(b, 'radiator', 'incompatible')).toBe(false)
  })

  it('reports an empty build as incomplete rather than compatible', () => {
    const report = evaluateBuild(createEmptyBuild('Empty'), 20)
    expect(report.status).toBe('incomplete')
    expect(report.missing.length).toBeGreaterThan(0)
  })

  it('treats a PCIe Wi-Fi card on an ITX board with a GPU as incompatible', () => {
    const b = assemble({
      ...base,
      motherboard: 'asus-rog-strix-b650e-i-gaming-wifi',
      gpu: 'nvidia-geforce-rtx-4060-ti-fe',
      accessory: ['tp-link-archer-txe75e'],
    })
    expect(has(b, 'expansion', 'incompatible')).toBe(true)
  })

  it('evaluateCandidate only reports issues that involve the candidate category', () => {
    const b = assemble({ ...base, psu: 'corsair-cv550' })
    const result = evaluateCandidate(b, need('gpu', 'nvidia-geforce-rtx-4090-fe'), 20)
    expect(result.issues.every((i) => i.categories.includes('gpu'))).toBe(true)
  })

  it('suggestReplacements returns parts that clear the issue', () => {
    const b = assemble({ ...base, motherboard: 'msi-b550m-pro-vdh-wifi' })
    const issue = evaluateBuild(b, 20).issues.find((i) => i.rule === 'cpu-socket')
    expect(issue).toBeDefined()
    const suggestions = suggestReplacements(b, issue!, 20)
    expect(suggestions.length).toBeGreaterThan(0)
  })
})

describe('report honesty', () => {
  const full = () =>
    assemble({
      case: 'corsair-4000d-airflow',
      motherboard: 'msi-b550m-pro-vdh-wifi',
      cpu: 'amd-ryzen-5-5600',
      gpu: 'nvidia-geforce-rtx-3060-ti-fe',
      ram: ['corsair-vengeance-lpx-16gb-ddr4-3200'],
      storage: ['crucial-mx500-500gb'],
      psu: 'corsair-rm750e',
      cooler: 'thermalright-peerless-assassin-120-se',
    })

  it('lists the checks it cannot make, and only for parts that are installed', () => {
    const report = evaluateBuild(full(), 25)
    expect(report.notChecked.map((n) => n.id).sort()).toEqual(['memory-support-list', 'psu-cables', 'psu-dimensions', 'storage-lanes'])
    expect(evaluateBuild(createEmptyBuild('Empty'), 25).notChecked).toEqual([])
  })

  it('gives every issue a unique id within one report, with no state shared between reports', () => {
    const b = assemble({
      case: 'cooler-master-masterbox-q300l',
      motherboard: 'msi-b550m-pro-vdh-wifi',
      cpu: 'amd-ryzen-5-7600',
      ram: ['kingston-fury-beast-16gb-ddr5-5600', 'kingston-fury-beast-32gb-ddr5-5600'],
    })
    const first = evaluateBuild(b, 25)
    const ids = first.issues.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(evaluateBuild(b, 25).issues.map((i) => i.id)).toEqual(ids)
  })
})
