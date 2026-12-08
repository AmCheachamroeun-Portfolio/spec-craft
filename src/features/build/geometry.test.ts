import { describe, expect, it } from 'vitest'
import { listItems } from '@/features/catalog/catalog'
import { evaluateBuild } from '@/features/compat/engine'
import { assemble } from '@/test-helpers'
import {
  BOARD_SPECS,
  DRIVE_FOOTPRINT,
  PCB_THICKNESS,
  PSU_SIZES,
  SLOT_PITCH,
  boardPlacement,
  driveMounts,
  psuPlacement,
  zoneSlots,
} from './mounting'

/**
 * Scene-geometry invariants. They check the placement maths (millimetres, case frame) for every
 * case in the catalog so that a data or layout change cannot silently leave a part floating
 * outside the shell, poking through the roof or sinking into the PSU shroud.
 */

const cases = listItems('case')

describe('case geometry', () => {
  it('keeps every supported motherboard inside its case, above the PSU shroud', () => {
    const violations: string[] = []
    for (const pcCase of cases) {
      for (const ff of pcCase.formFactors) {
        const spec = BOARD_SPECS[ff]
        const { position } = boardPlacement(pcCase, ff)
        const [trayX, centreY, centreZ] = position
        const top = centreY + spec.height / 2
        const bottom = centreY - spec.height / 2
        const rear = centreZ - spec.width / 2
        const front = centreZ + spec.width / 2
        const at = `${pcCase.id}/${ff}`
        if (trayX <= -pcCase.widthMm / 2 || trayX >= pcCase.widthMm / 2)
          violations.push(`${at}: tray outside the shell`)
        if (top > pcCase.heightMm) violations.push(`${at}: board pokes through the roof`)
        if (bottom < pcCase.shroudHeightMm)
          violations.push(
            `${at}: board overlaps the PSU shroud (${bottom.toFixed(0)} < ${pcCase.shroudHeightMm})`,
          )
        if (rear < -pcCase.depthMm / 2) violations.push(`${at}: board behind the rear panel`)
        if (front > pcCase.depthMm / 2) violations.push(`${at}: board through the front panel`)
      }
    }
    expect(violations).toEqual([])
  })

  it('keeps every engine-compatible graphics card inside the case and clear of the PSU shroud', () => {
    const violations: string[] = []
    for (const pcCase of cases) {
      for (const ff of pcCase.formFactors) {
        const board = listItems('motherboard').find((m) => m.formFactor === ff)
        if (!board) continue
        const spec = BOARD_SPECS[ff]
        const { position } = boardPlacement(pcCase, ff)
        const rear = position[2] - spec.width / 2
        const slotY = position[1] + spec.height / 2 - spec.pcieV
        for (const gpu of listItems('gpu')) {
          const build = assemble({ case: pcCase.id, motherboard: board.id, gpu: gpu.id })
          const report = evaluateBuild(build)
          const sizeIssues = report.issues.filter(
            (i) => i.rule === 'gpu-length' || i.rule === 'gpu-slots',
          )
          if (sizeIssues.some((i) => i.severity === 'incompatible')) continue
          const at = `${pcCase.id}/${ff}/${gpu.id}`
          if (rear + gpu.lengthMm > pcCase.depthMm / 2)
            violations.push(`${at}: card runs through the front panel`)
          const bottom = slotY - gpu.slotWidth * SLOT_PITCH
          if (bottom < pcCase.shroudHeightMm - 12)
            violations.push(
              `${at}: card sinks into the shroud (${bottom.toFixed(0)} < ${pcCase.shroudHeightMm})`,
            )
          const outward = PCB_THICKNESS / 2 + 4 + gpu.heightMm
          const clearance = position[0] + pcCase.widthMm / 2
          if (outward > clearance) violations.push(`${at}: card height reaches the side panel`)
        }
      }
    }
    expect(violations).toEqual([])
  })

  it('places the PSU and drive mounts inside the shell without overlapping each other', () => {
    const violations: string[] = []
    for (const pcCase of cases) {
      for (const ff of pcCase.psuFormFactors) {
        const psu = psuPlacement(pcCase, ff)
        const size = PSU_SIZES[ff]
        const at = `${pcCase.id}/${ff}`
        if (psu.position[2] - size[2] / 2 < -pcCase.depthMm / 2)
          violations.push(`${at}: PSU behind the rear panel`)
        if (size[0] > pcCase.widthMm) violations.push(`${at}: PSU wider than the case`)
        if (psu.position[1] + size[1] / 2 > pcCase.shroudHeightMm)
          violations.push(`${at}: PSU taller than the shroud`)
      }
      const mounts = driveMounts(pcCase)
      if (mounts.length !== pcCase.bays35 + pcCase.bays25)
        violations.push(`${pcCase.id}: wrong number of drive mounts`)
      mounts.forEach((mount, index) => {
        const f = DRIVE_FOOTPRINT[mount.kind]
        const at = `${pcCase.id}/drive${index}`
        if (Math.abs(mount.position[0]) + f.width / 2 > pcCase.widthMm / 2)
          violations.push(`${at}: drive outside the side panels`)
        if (mount.position[2] + f.length / 2 > pcCase.depthMm / 2)
          violations.push(`${at}: drive through the front panel`)
        if (mount.position[1] - f.thickness / 2 < pcCase.shroudHeightMm - 0.01)
          violations.push(`${at}: drive sunk into the shroud`)
        mounts.slice(0, index).forEach((other, otherIndex) => {
          const g = DRIVE_FOOTPRINT[other.kind]
          const overlapX = Math.abs(mount.position[0] - other.position[0]) < (f.width + g.width) / 2
          const overlapY =
            Math.abs(mount.position[1] - other.position[1]) < (f.thickness + g.thickness) / 2
          if (overlapX && overlapY) violations.push(`${at}: overlaps drive ${otherIndex}`)
        })
      })
    }
    expect(violations).toEqual([])
  })

  it('keeps every fan slot inside the shell and inside the zone span', () => {
    const violations: string[] = []
    for (const pcCase of cases) {
      for (const [zone, spec] of Object.entries(pcCase.fanZones)) {
        for (const size of spec.sizes) {
          for (const slot of zoneSlots(pcCase, zone as 'front' | 'top' | 'rear', size)) {
            const at = `${pcCase.id}/${slot.id}@${size}`
            const [x, y, z] = slot.position
            const thickness = 25
            // Front/rear fans stand in the XY plane; roof fans lie flat in the XZ plane.
            const half = {
              x: size / 2,
              y: zone === 'top' ? thickness / 2 : size / 2,
              z: zone === 'top' ? size / 2 : thickness / 2,
            }
            if (Math.abs(x) + half.x > pcCase.widthMm / 2 + 0.01)
              violations.push(`${at}: outside the side panels`)
            if (y - half.y < -0.01 || y + half.y > pcCase.heightMm + 0.01)
              violations.push(`${at}: outside floor/roof`)
            if (Math.abs(z) + half.z > pcCase.depthMm / 2 + 0.01)
              violations.push(`${at}: outside front/rear`)
          }
        }
      }
    }
    expect(violations).toEqual([])
  })
})
