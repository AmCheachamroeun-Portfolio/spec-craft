import { describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { BOARD_SPECS, radiatorFanLayout, zoneSlots } from '@/features/build/mounting'
import { FAN_ZONES } from './schemas'

const cases = catalog.byCategory.case
const boards = catalog.byCategory.motherboard
const cpus = catalog.byCategory.cpu
const gpus = catalog.byCategory.gpu
const coolers = catalog.byCategory.cooler
const rams = catalog.byCategory.ram

describe('catalog integrity (cross-record)', () => {
  it('has no two parts in a category sharing a normalised name', () => {
    for (const category of Object.keys(catalog.byCategory) as (keyof typeof catalog.byCategory)[]) {
      const names = catalog.byCategory[category].map((i) => i.name.trim().toLowerCase())
      expect(new Set(names).size, `duplicate names in ${category}`).toBe(names.length)
    }
  })

  it('never lists a model number twice', () => {
    const numbers = catalog.items.map((i) => i.modelNumber).filter((n): n is string => n !== null)
    expect(new Set(numbers.map((n) => n.toLowerCase())).size).toBe(numbers.length)
  })

  it('keeps board memory type consistent with the socket where only one generation exists', () => {
    for (const board of boards) {
      if (board.socket === 'AM4') expect(board.memoryType, board.id).toBe('DDR4')
      if (board.socket === 'AM5' || board.socket === 'LGA1851')
        expect(board.memoryType, board.id).toBe('DDR5')
    }
  })

  it('has a board for every CPU socket and a CPU that can use every board', () => {
    for (const cpu of cpus)
      expect(
        boards.some((b) => b.socket === cpu.socket),
        cpu.id,
      ).toBe(true)
    for (const board of boards) {
      const usable = cpus.some(
        (c) => c.socket === board.socket && c.memoryTypes.includes(board.memoryType),
      )
      expect(usable, board.id).toBe(true)
    }
  })

  it('keeps board capacities consistent with the 3D board layout', () => {
    for (const board of boards) {
      const spec = BOARD_SPECS[board.formFactor]
      expect(board.memorySlots, board.id).toBeLessThanOrEqual(spec.dimms.length)
      expect(board.m2Slots, board.id).toBeLessThanOrEqual(spec.m2.length)
      expect(board.maxMemoryGB, board.id).toBeGreaterThan(0)
      expect(board.memorySlots % 2 === 0, `${board.id} odd DIMM count`).toBe(true)
    }
  })

  it('keeps RAM kits within the module counts boards offer and with a plausible capacity', () => {
    const maxSlots = Math.max(...boards.map((b) => b.memorySlots))
    for (const kit of rams) {
      expect(kit.modules, kit.id).toBeLessThanOrEqual(maxSlots)
      expect(kit.casLatency, kit.id).toBeLessThan(80)
    }
  })

  it('keeps GPU power data plausible', () => {
    for (const gpu of gpus) {
      expect(gpu.recommendedPsuW, gpu.id).toBeGreaterThanOrEqual(gpu.tgpW)
      expect(gpu.lengthMm, gpu.id).toBeLessThan(450)
      expect(gpu.slotWidth, gpu.id).toBeLessThanOrEqual(5)
    }
  })

  it('keeps every case fan zone inside the case and every radiator representable', () => {
    for (const pcCase of cases) {
      expect(pcCase.maxGpuLengthMm, pcCase.id).toBeLessThan(pcCase.depthMm)
      expect(pcCase.maxCoolerHeightMm, pcCase.id).toBeLessThan(pcCase.widthMm)
      for (const zone of FAN_ZONES) {
        const spec = pcCase.fanZones[zone]
        if (!spec) continue
        for (const size of spec.sizes) {
          for (const slot of zoneSlots(pcCase, zone, size)) {
            const [x, y, z] = slot.position
            expect(Math.abs(x), `${pcCase.id} ${slot.id} x`).toBeLessThanOrEqual(
              pcCase.widthMm / 2 + 1,
            )
            expect(y, `${pcCase.id} ${slot.id} y`).toBeGreaterThanOrEqual(-1)
            expect(y, `${pcCase.id} ${slot.id} y`).toBeLessThanOrEqual(pcCase.heightMm + 1)
            expect(Math.abs(z), `${pcCase.id} ${slot.id} z`).toBeLessThanOrEqual(
              pcCase.depthMm / 2 + 1,
            )
          }
        }
        for (const radiator of spec.radiators) {
          const layout = radiatorFanLayout(radiator)
          expect(layout, `${pcCase.id} ${zone} radiator ${radiator}`).not.toBeNull()
          expect(spec.sizes, `${pcCase.id} ${zone} radiator ${radiator} fan size`).toContain(
            layout!.size,
          )
        }
      }
    }
  })

  it('keeps cooler data self-consistent', () => {
    for (const cooler of coolers) {
      if (cooler.coolerType === 'aio') {
        expect(cooler.fanSizeMm * cooler.fanCount, cooler.id).toBeLessThanOrEqual(
          cooler.radiatorSizeMm! + 1,
        )
        expect(
          cooler.heightMm,
          `${cooler.id} AIO should not carry an air-cooler height`,
        ).toBeUndefined()
      } else {
        expect(cooler.radiatorSizeMm, cooler.id).toBeUndefined()
      }
    }
  })

  it('keeps LED metadata consistent with the legacy rgb flag', () => {
    for (const item of catalog.items) {
      if (!item.led) continue
      if ('rgb' in item && item.rgb) expect(item.led.kind, item.id).not.toBe('none')
    }
  })

  it('only claims verified data when a source exists, and keeps prices non-negative', () => {
    for (const item of catalog.items) {
      expect(item.price.amountUsd === null || item.price.amountUsd >= 0, item.id).toBe(true)
      if (item.price.status === 'verified') expect(item.price.source, item.id).toBeTruthy()
    }
  })
})
