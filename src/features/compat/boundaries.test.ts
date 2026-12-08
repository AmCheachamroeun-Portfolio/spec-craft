import { describe, expect, it } from 'vitest'
import { evaluateBuild, type CompatReport, type RuleId } from './engine'
import { getItem, saveCustomItem, type CatalogItem } from '@/features/catalog/catalog'
import type { Category } from '@/features/catalog/schemas'
import { assemble, need } from '@/test-helpers'
import { createEmptyBuild, installItem } from '@/features/build/model'
import type { Build } from '@/features/build/types'

const complete = {
  case: 'corsair-4000d-airflow',
  motherboard: 'msi-pro-b650m-a-wifi',
  cpu: 'amd-ryzen-5-7600',
  gpu: 'nvidia-geforce-rtx-4060-ti-fe',
  ram: ['kingston-fury-beast-32gb-ddr5-5600'],
  storage: ['samsung-980-pro-1tb'],
  psu: 'corsair-rm850e',
  cooler: 'thermalright-peerless-assassin-120-se',
}

let counter = 0
/** Saves a derived custom part with exact numbers, so a threshold can be tested on either side. */
function derive<C extends Category>(
  category: C,
  baseId: string,
  changes: Record<string, unknown>,
): CatalogItem<C> {
  const base = JSON.parse(JSON.stringify(need(category, baseId))) as Record<string, unknown>
  delete base.referenceUrl
  delete base.referenceUrlKind
  const id = `custom-boundary-${counter++}`
  const result = saveCustomItem({ ...base, id, name: `Boundary ${id}`, ...changes })
  if (!result.ok) throw new Error(result.errors.join('; '))
  const saved = getItem(category, id)
  if (!saved) throw new Error(`custom part ${id} was not saved`)
  return saved
}

const rulesOf = (report: CompatReport, rule: RuleId) =>
  report.issues.filter((i) => i.rule === rule).map((i) => i.severity)

function withPart(build: Build, item: CatalogItem): Build {
  return installItem(build, item)
}

describe('GPU length thresholds', () => {
  const pcCase = need('case', complete.case)
  const lengthAt = (margin: number) => {
    const gpu = derive('gpu', complete.gpu, {
      lengthMm: pcCase.maxGpuLengthMm - margin,
      dimensionBasis: 'partner-listed',
    })
    return rulesOf(evaluateBuild(withPart(assemble(complete), gpu), 20), 'gpu-length')
  }
  it('is clean with a margin of 10 mm or more', () => expect(lengthAt(10)).toEqual([]))
  it('warns below 10 mm of margin', () => expect(lengthAt(9)).toEqual(['warning']))
  it('warns, but does not block, when the card exactly reaches the limit', () =>
    expect(lengthAt(0)).toEqual(['warning']))
  it('blocks a card 1 mm too long', () => expect(lengthAt(-1)).toEqual(['incompatible']))
  it('keeps the representative-size warning for estimated dimensions', () => {
    const gpu = derive('gpu', complete.gpu, { lengthMm: 200, dimensionBasis: 'representative' })
    expect(rulesOf(evaluateBuild(withPart(assemble(complete), gpu), 20), 'gpu-length')).toEqual([
      'warning',
    ])
  })
})

describe('air cooler height thresholds', () => {
  const pcCase = need('case', complete.case)
  const heightAt = (margin: number) => {
    const cooler = derive('cooler', complete.cooler, {
      heightMm: pcCase.maxCoolerHeightMm - margin,
    })
    return rulesOf(evaluateBuild(withPart(assemble(complete), cooler), 20), 'cooler-height')
  }
  it('is clean with 5 mm of margin', () => expect(heightAt(5)).toEqual([]))
  it('warns below 5 mm', () => expect(heightAt(4)).toEqual(['warning']))
  it('warns at exactly the limit', () => expect(heightAt(0)).toEqual(['warning']))
  it('blocks a cooler 1 mm too tall', () => expect(heightAt(-1)).toEqual(['incompatible']))
})

describe('power supply length thresholds', () => {
  const lengthAt = (margin: number) => {
    const pcCase = derive('case', complete.case, { maxPsuLengthMm: 180 })
    const psu = derive('psu', complete.psu, { lengthMm: 180 - margin })
    let build = assemble({ ...complete, case: undefined, psu: undefined })
    build = installItem(installItem(build, pcCase), psu)
    return rulesOf(evaluateBuild(build, 20), 'psu-length')
  }
  it('is clean with 10 mm of margin', () => expect(lengthAt(10)).toEqual([]))
  it('warns below 10 mm', () => expect(lengthAt(9)).toEqual(['warning']))
  it('blocks a longer supply', () => expect(lengthAt(-1)).toEqual(['incompatible']))
  it('skips the check, and lists it as not checked, when the supply length is unknown', () => {
    const pcCase = derive('case', complete.case, { maxPsuLengthMm: 180 })
    const psu = derive('psu', complete.psu, { lengthMm: undefined })
    const build = installItem(
      installItem(assemble({ ...complete, case: undefined, psu: undefined }), pcCase),
      psu,
    )
    const report = evaluateBuild(build, 20)
    expect(rulesOf(report, 'psu-length')).toEqual([])
    expect(report.notChecked.map((n) => n.id)).toContain('psu-dimensions')
  })
})

describe('power supply wattage', () => {
  it('blocks a supply below the estimated load and warns below the recommended headroom', () => {
    const base = assemble(complete)
    const power = evaluateBuild(base, 20).power
    const exact = derive('psu', complete.psu, { wattage: power.totalW })
    const below = derive('psu', complete.psu, { wattage: power.totalW - 1 })
    expect(rulesOf(evaluateBuild(installItem(base, below), 20), 'psu-power')).toContain(
      'incompatible',
    )
    const atLoad = rulesOf(evaluateBuild(installItem(base, exact), 20), 'psu-power')
    expect(atLoad).not.toContain('incompatible')
    expect(atLoad).toContain('warning')
  })
})

describe('memory limits', () => {
  it('blocks capacity above the lower of the board and CPU limits', () => {
    const board = derive('motherboard', complete.motherboard, { maxMemoryGB: 48 })
    const build = installItem(assemble({ ...complete, motherboard: undefined }), board)
    const small = evaluateBuild(build, 20)
    expect(rulesOf(small, 'memory-capacity')).toEqual([]) // 32 GB fits in 48 GB
    const two = installItem(
      installItem(build, need('ram', complete.ram[0]!)),
      need('ram', complete.ram[0]!),
    )
    expect(rulesOf(evaluateBuild(two, 20), 'memory-capacity')).toContain('incompatible') // 64 GB > 48 GB
  })
  it('lets a CPU limit override a larger board limit', () => {
    const cpu = derive('cpu', complete.cpu, { maxMemoryGB: 16 })
    const build = installItem(assemble({ ...complete, cpu: undefined }), cpu)
    expect(rulesOf(evaluateBuild(build, 20), 'memory-capacity')).toContain('incompatible')
  })
  it('accepts exactly the number of DIMMs the board has', () => {
    const kit = need('ram', 'kingston-fury-beast-32gb-ddr5-5600')
    const board = derive('motherboard', complete.motherboard, { memorySlots: 2 })
    let build = installItem(assemble({ ...complete, motherboard: undefined, ram: [] }), board)
    build = installItem(build, kit)
    expect(rulesOf(evaluateBuild(build, 20), 'memory-capacity')).toEqual([])
    build = installItem(build, kit)
    expect(rulesOf(evaluateBuild(build, 20), 'memory-capacity')).toContain('incompatible')
  })
})

describe('unknown information is never treated as compatible', () => {
  it('reports unknown CPU support as insufficient and keeps the build from reading compatible', () => {
    const board = derive('motherboard', complete.motherboard, {
      supportedCpuFamilies: undefined,
      biosUpdateFamilies: [],
    })
    const build = installItem(assemble({ ...complete, motherboard: undefined }), board)
    const report = evaluateBuild(build, 20)
    expect(rulesOf(report, 'cpu-support')).toEqual(['insufficient'])
    expect(report.status).not.toBe('compatible')
  })
  it('reports an air cooler RAM clearance as unknown when the RAM height is missing', () => {
    const cooler = derive('cooler', complete.cooler, { ramClearanceMm: 40 })
    const ram = derive('ram', complete.ram[0]!, { heightMm: undefined })
    const build = installItem(
      installItem(assemble({ ...complete, cooler: undefined, ram: [] }), cooler),
      ram,
    )
    expect(rulesOf(evaluateBuild(build, 20), 'cooler-ram')).toEqual(['insufficient'])
  })
  it('warns when a RAM kit is taller than the cooler clearance', () => {
    const cooler = derive('cooler', complete.cooler, { ramClearanceMm: 40 })
    const ram = derive('ram', complete.ram[0]!, { heightMm: 41 })
    const build = installItem(
      installItem(assemble({ ...complete, cooler: undefined, ram: [] }), cooler),
      ram,
    )
    expect(rulesOf(evaluateBuild(build, 20), 'cooler-ram')).toEqual(['warning'])
  })
})

describe('required parts and incomplete builds', () => {
  it('requires a GPU only when the CPU has no integrated graphics', () => {
    const noGpu = assemble({ ...complete, gpu: undefined })
    const cpu = need('cpu', complete.cpu)
    const report = evaluateBuild(noGpu, 20)
    expect(report.missing.includes('gpu')).toBe(!cpu.integratedGraphics)
  })
  it('lists every missing required part on an empty case', () => {
    const report = evaluateBuild(createEmptyBuild('Empty'), 20)
    expect(report.status).toBe('incomplete')
    expect(report.missing).toEqual(
      expect.arrayContaining(['motherboard', 'cpu', 'ram', 'storage', 'psu', 'cooler']),
    )
  })
  it('lets an incompatibility outrank an incomplete build', () => {
    const build = assemble({
      case: complete.case,
      motherboard: complete.motherboard,
      cpu: 'intel-core-i5-12400',
    })
    expect(evaluateBuild(build, 20).status).toBe('incompatible')
  })
})

describe('storage limits', () => {
  it('blocks more SATA drives than the board has ports and fewer is fine', () => {
    const board = derive('motherboard', complete.motherboard, { sataPorts: 1 })
    const ssd = need('storage', 'samsung-870-evo-1tb')
    let build = installItem(assemble({ ...complete, motherboard: undefined, storage: [] }), board)
    build = installItem(build, ssd)
    expect(rulesOf(evaluateBuild(build, 20), 'storage-sata')).toEqual([])
    build = installItem(build, ssd)
    expect(rulesOf(evaluateBuild(build, 20), 'storage-sata')).toEqual(['incompatible'])
  })
  it('accepts NVMe drives up to the M.2 slot count and blocks one more', () => {
    const board = derive('motherboard', complete.motherboard, { m2Slots: 1 })
    const nvme = need('storage', 'samsung-980-pro-1tb')
    let build = installItem(assemble({ ...complete, motherboard: undefined, storage: [] }), board)
    build = installItem(build, nvme)
    expect(rulesOf(evaluateBuild(build, 20), 'storage-m2')).toEqual([])
    build = installItem(build, nvme)
    expect(rulesOf(evaluateBuild(build, 20), 'storage-m2')).toEqual(['incompatible'])
  })
  it('warns when 2.5" drives need an adapter in a 3.5" bay, and blocks beyond that', () => {
    const pcCase = derive('case', complete.case, { bays25: 1, bays35: 1 })
    const ssd = need('storage', 'samsung-870-evo-1tb')
    let build = installItem(assemble({ ...complete, case: undefined, storage: [] }), pcCase)
    build = installItem(installItem(build, ssd), ssd)
    expect(rulesOf(evaluateBuild(build, 20), 'storage-bays')).toEqual(['warning'])
    build = installItem(build, ssd)
    expect(rulesOf(evaluateBuild(build, 20), 'storage-bays')).toEqual(['incompatible'])
  })
})

describe('fan and radiator rules', () => {
  it('flags a fan placed where the case has no such slot, never silently accepting it', () => {
    const build = {
      ...createEmptyBuild('Fans', undefined, complete.case),
      fans: { 'bottom-0': 'arctic-p12-pwm' },
    }
    expect(rulesOf(evaluateBuild(build, 20), 'fan-mount')).toContain('incompatible')
  })
  it('flags mixed fan sizes in one zone', () => {
    const pcCase = need('case', complete.case)
    expect(pcCase.fanZones.front?.sizes).toEqual(expect.arrayContaining([120, 140]))
    const build = {
      ...createEmptyBuild('Fans', undefined, pcCase.id),
      fans: { 'front-0': 'arctic-p12-pwm', 'front-1': 'arctic-p14-pwm' },
    }
    expect(rulesOf(evaluateBuild(build, 20), 'fan-mount')).toContain('incompatible')
  })
  it('warns about a fan sitting where the radiator is mounted', () => {
    let build = installItem(
      createEmptyBuild('Rad', undefined, complete.case),
      need('cooler', 'arctic-liquid-freezer-iii-240-argb'),
    )
    expect(build.coolerMount).not.toBeNull()
    const zone = build.coolerMount!
    build = { ...build, fans: { [`${zone}-0`]: 'arctic-p12-pwm' } }
    expect(rulesOf(evaluateBuild(build, 20), 'radiator')).toEqual(['warning'])
  })
  it('blocks an AIO whose radiator no case zone supports', () => {
    const pcCase = derive('case', complete.case, {
      fanZones: {
        front: { sizes: [120], span: 240, radiators: [120] },
        top: { sizes: [120], span: 240, radiators: [120] },
      },
    })
    const build = installItem(
      installItem(createEmptyBuild('Rad', undefined, null), pcCase),
      need('cooler', 'arctic-liquid-freezer-iii-360-argb'),
    )
    expect(rulesOf(evaluateBuild(build, 20), 'radiator')).toEqual(['incompatible'])
  })
})
