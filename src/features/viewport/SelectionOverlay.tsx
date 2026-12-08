import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import type { Group} from 'three';
import { Box3, BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { resolveParts } from '@/features/build/parts'
import type { PartSlot } from '@/features/build/types'
import { useBuild } from '@/stores/build'
import { useView } from '@/stores/view'
import { itemForSlot } from './labels'

const box = new Box3()
const size = new Vector3()
const center = new Vector3()

/** Corner brackets: 8 corners x 3 short segments, scaled to the box each frame. */
function bracketGeometry(): BufferGeometry {
  const points: number[] = []
  const l = 0.28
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

function Brackets({ slot, color, label }: { slot: PartSlot; color: string; label: string | null }) {
  const group = useRef<Group>(null)
  const { scene } = useThree()
  const geometry = useMemo(() => bracketGeometry(), [])

  useFrame(({ invalidate }) => {
    const target = scene.getObjectByName(`part:${slot}`)
    const g = group.current
    if (!target || !g) {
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
    invalidate()
  })

  return (
    <group ref={group} visible={false}>
      <lineSegments geometry={geometry} raycast={() => null}>
        <lineBasicMaterial color={color} transparent opacity={0.95} depthTest={false} />
      </lineSegments>
      {label ? (
        <group position={[0, 0.5, 0]}>
          <Html center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
            <div className="glass -translate-y-4 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium shadow-float">{label}</div>
          </Html>
        </group>
      ) : null}
    </group>
  )
}

/** Highlights the hovered and selected parts. Labels show the catalog name of the part. */
export function SelectionOverlay() {
  const selected = useView((s) => s.selected)
  const hovered = useView((s) => s.hovered)
  const labels = useView((s) => s.labels)
  const build = useBuild((s) => s.build)
  const parts = useMemo(() => resolveParts(build), [build])
  const nameOf = (slot: PartSlot) => itemForSlot(parts, slot)?.name ?? null
  return (
    <>
      {selected ? <Brackets slot={selected} color="#0a84ff" label={labels ? nameOf(selected) : null} /> : null}
      {hovered && hovered !== selected ? <Brackets slot={hovered} color="#8e9bb0" label={labels ? nameOf(hovered) : null} /> : null}
    </>
  )
}
