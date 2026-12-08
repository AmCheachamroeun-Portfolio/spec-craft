import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'
import { Box3, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import type { PartSlot } from '@/features/build/types'
import { useView } from '@/stores/view'

const box = new Box3()
const size = new Vector3()
const center = new Vector3()

/** Corner brackets: 8 corners x 3 short segments, scaled to the box each frame. */
function bracketGeometry(): BufferGeometry {
  const points: number[] = []
  const l = 0.18
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1]) {
        const c = [sx * 0.5, sy * 0.5, sz * 0.5]
        points.push(...c, c[0]! - sx * l, c[1]!, c[2]!)
        points.push(...c, c[0]!, c[1]! - sy * l, c[2]!)
        points.push(...c, c[0]!, c[1]!, c[2]! - sz * l)
      }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  return geometry
}

function Brackets({ slot, color, opacity }: { slot: PartSlot; color: string; opacity: number }) {
  const group = useRef<Group>(null)
  const { scene } = useThree()
  const geometry = useMemo(() => bracketGeometry(), [])

  useEffect(() => () => geometry.dispose(), [geometry])

  useFrame(() => {
    const target = scene.getObjectByName(`part:${slot}`)
    const g = group.current
    if (!target?.visible || !g) {
      if (g) g.visible = false
      return
    }
    box.setFromObject(target)
    if (box.isEmpty()) {
      g.visible = false
      return
    }
    box.getSize(size)
    box.getCenter(center)
    g.visible = true
    g.position.copy(center)
    g.scale.set(size.x + 0.006, size.y + 0.006, size.z + 0.006)
  })

  return (
    <group ref={group} visible={false}>
      <lineSegments geometry={geometry} renderOrder={6} raycast={() => null}>
        <lineBasicMaterial
          color={color}
          transparent
          opacity={opacity}
          depthWrite={false}
          depthTest={false}
        />
      </lineSegments>
    </group>
  )
}

/** Mark the hardware bounds without starting an independent DOM root or a render loop. */
export function SelectionOverlay() {
  const selected = useView((s) => s.selected)
  const hovered = useView((s) => s.hovered)
  return (
    <>
      {selected ? <Brackets slot={selected} color="#8cb5cb" opacity={0.85} /> : null}
      {hovered && hovered !== selected ? (
        <Brackets slot={hovered} color="#a3abb8" opacity={0.55} />
      ) : null}
    </>
  )
}
