import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { InstancedMesh} from 'three';
import { Color, Object3D, Quaternion, Vector3 } from 'three'
import { radiatorOccupiesSlot } from '@/features/build/model'
import { motionPaused } from './motion'
import { resolveParts } from '@/features/build/parts'
import { radiatorFanLayout, zoneSlots } from '@/features/build/mounting'
import { FAN_DEFAULT_DIRECTION } from '@/features/build/types'
import type { FanZone } from '@/features/catalog/schemas'
import { useDisplayedBuild } from '@/features/builder/previewState'

const PER_FAN = 14
const TRAVEL = 340

interface Lane {
  origin: [number, number, number]
  direction: [number, number, number]
  intake: boolean
  radius: number
}

const dummy = new Object3D()
const cool = new Color('#5ac8fa')
const warm = new Color('#ff9f0a')

/**
 * Illustrative airflow: particles stream through every installed fan in its configured direction.
 * This is a visual guide to fan orientation, not a thermal simulation.
 */
export function Airflow() {
  const build = useDisplayedBuild()
  const mesh = useRef<InstancedMesh>(null)
  const lanes = useMemo<Lane[]>(() => {
    const parts = resolveParts(build)
    const layoutCase = parts.case
    if (!layoutCase) return []
    const result: Lane[] = []
    const push = (slot: ReturnType<typeof zoneSlots>[number], intake: boolean) => {
      const sign = intake ? -1 : 1
      result.push({
        origin: [slot.position[0], slot.position[1], slot.position[2]],
        direction: [slot.outward[0] * sign, slot.outward[1] * sign, slot.outward[2] * sign],
        intake,
        radius: slot.size * 0.26,
      })
    }
    for (const [slotId, fan] of parts.fans) {
      const zone = slotId.split('-')[0] as FanZone
      const index = Number(slotId.split('-')[1])
      const slot = zoneSlots(layoutCase, zone, fan.sizeMm).find((s) => s.index === index)
      if (slot && !radiatorOccupiesSlot(build, slotId, fan.sizeMm)) {
        push(slot, (FAN_DEFAULT_DIRECTION[zone] === 'intake') !== Boolean(build.fanFlips[slotId]))
      }
    }
    const mount = parts.coolerMount
    const layout = parts.cooler?.radiatorSizeMm ? radiatorFanLayout(parts.cooler.radiatorSizeMm) : null
    if (mount && layout) {
      const intake = build.appearance.studio?.cooling?.radiatorIntake ?? FAN_DEFAULT_DIRECTION[mount] === 'intake'
      for (const slot of zoneSlots(layoutCase, mount, layout.size).slice(0, layout.count)) push(slot, intake)
    }
    return result
  }, [build])

  const count = lanes.length * PER_FAN
  const seeds = useMemo(() => Array.from({ length: count }, (_, i) => ({ phase: (i * 0.618) % 1, angle: i * 2.399, r: ((i * 7) % 10) / 10 })), [count])

  useFrame(({ clock, invalidate }) => {
    const m = mesh.current
    if (!m || count === 0) return
    const moving = !motionPaused()
    const t = moving ? clock.elapsedTime * 0.24 : 0
    lanes.forEach((lane, li) => {
      for (let k = 0; k < PER_FAN; k += 1) {
        const i = li * PER_FAN + k
        const seed = seeds[i]
        if (!seed) continue
        const progress = (t + seed.phase) % 1
        // Intake air starts outside the case and travels in; exhaust air starts inside and leaves.
        const start = lane.intake ? -TRAVEL * 0.55 : -TRAVEL * 0.3
        const along = start + progress * TRAVEL
        const swirl = lane.radius * (0.35 + 0.65 * seed.r)
        const lateral = [Math.cos(seed.angle + progress * 5) * swirl, Math.sin(seed.angle + progress * 5) * swirl]
        const [dx, dy, dz] = lane.direction
        // Build two axes perpendicular to the flow direction.
        const ax: [number, number, number] = Math.abs(dy) > 0.9 ? [1, 0, 0] : [0, 1, 0]
        const px = [ax[1] * dz - ax[2] * dy, ax[2] * dx - ax[0] * dz, ax[0] * dy - ax[1] * dx]
        const py = [dy * px[2]! - dz * px[1]!, dz * px[0]! - dx * px[2]!, dx * px[1]! - dy * px[0]!]
        dummy.position.set(
          lane.origin[0] + dx * along + px[0]! * lateral[0]! + py[0]! * lateral[1]!,
          lane.origin[1] + dy * along + px[1]! * lateral[0]! + py[1]! * lateral[1]!,
          lane.origin[2] + dz * along + px[2]! * lateral[0]! + py[2]! * lateral[1]!,
        )
        const fade = Math.sin(progress * Math.PI)
        dummy.scale.setScalar(1.2 + 3.2 * fade)
        dummy.updateMatrix()
        m.setMatrixAt(i, dummy.matrix)
        m.setColorAt(i, lane.intake ? cool : warm)
      }
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    if (moving) invalidate()
  })

  if (count === 0) return null
  return (
    <>
      {lanes.map((lane, index) => {
        const direction = new Vector3(...lane.direction)
        const origin = new Vector3(...lane.origin).addScaledVector(direction, 65)
        const quaternion = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction)
        const color = lane.intake ? cool : warm
        return <group key={index} position={origin} quaternion={quaternion}>
          <mesh raycast={() => null}>
            <cylinderGeometry args={[1.5, 1.5, 42, 6]} />
            <meshBasicMaterial color={color} transparent opacity={0.65} depthWrite={false} />
          </mesh>
          <mesh position-y={26} raycast={() => null}>
            <coneGeometry args={[6, 12, 7]} />
            <meshBasicMaterial color={color} transparent opacity={0.86} depthWrite={false} />
          </mesh>
        </group>
      })}
      <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false} raycast={() => null}>
        <sphereGeometry args={[1, 7, 5]} />
        <meshBasicMaterial transparent opacity={0.42} toneMapped={false} depthWrite={false} />
      </instancedMesh>
    </>
  )
}
