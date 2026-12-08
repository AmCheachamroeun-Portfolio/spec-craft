import { ContactShadows } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState, type ComponentProps, type RefObject } from 'react'
import type { Object3D } from 'three'
import { sceneSignature } from './sceneSignature'

/**
 * The studio shadows only depend on where the hardware is, never on the camera. Left on their
 * defaults, drei's ContactShadows redraws the whole scene (plus two blur passes) and the directional
 * light redraws its shadow map on every rendered frame, which roughly doubles the draw calls of every
 * orbit, fan-spin and RGB frame. This component watches the assembled hardware and refreshes both
 * only while it is changing, then freezes them.
 */

/** Calm frames required before freezing. The signature reads the previous frame's matrices, so the first calm frame is still the final pose. */
const SETTLE_FRAMES = 2

type ContactProps = Omit<ComponentProps<typeof ContactShadows>, 'frames' | 'ref'>

export function BakedShadows({
  root,
  contact,
  lightShadows,
}: {
  /** The assembled hardware. Overlays such as airflow arrows and measurements stay outside it. */
  root: RefObject<Object3D | null>
  contact: ContactProps | null
  lightShadows: boolean
}) {
  const gl = useThree((state) => state.gl)
  const invalidate = useThree((state) => state.invalidate)
  const [live, setLive] = useState(true)
  const liveRef = useRef(true)
  const last = useRef(Number.NaN)
  const calm = useRef(0)

  useEffect(() => {
    if (!lightShadows) return
    const map = gl.shadowMap
    map.autoUpdate = false
    map.needsUpdate = true
    return () => {
      map.autoUpdate = true
    }
  }, [gl, lightShadows])

  useFrame(() => {
    const target = root.current
    if (!target) return
    const signature = sceneSignature(target)
    if (signature !== last.current) {
      last.current = signature
      calm.current = 0
      gl.shadowMap.needsUpdate = true
      if (!liveRef.current) {
        liveRef.current = true
        setLive(true)
      }
      invalidate()
    } else if (liveRef.current) {
      calm.current += 1
      if (calm.current >= SETTLE_FRAMES) {
        liveRef.current = false
        setLive(false)
      } else {
        invalidate()
      }
    }
  })

  return contact ? <ContactShadows {...contact} frames={live ? Infinity : 0} /> : null
}
