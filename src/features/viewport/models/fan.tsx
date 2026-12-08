import { useFrame } from '@react-three/fiber'
import { useContext, useRef } from 'react'
import type { Group } from 'three'
import type { RgbTarget } from '@/features/build/types'
import { bladeGeo, fanFrameGeo, torusGeo } from '../core'
import { mats } from '../materials'
import { Glow } from '../rgb'
import { SnapshotAppearanceContext } from '../motion'
import { useView } from '@/stores/view'
import { Cyl, HALF_PI } from './helpers'

interface FanProps {
  size: 120 | 140 | number
  thickness?: number
  rgb?: boolean
  target?: RgbTarget
  slot?: string
  blades?: number
}

const BLADE_PITCH = 0.5

/**
 * Case fan. Local +Z is the fan's outward-facing side; the frame is centred on the origin.
 * Rotors only turn in the airflow and showcase views, so the idle scene never needs a render loop.
 */
export function FanModel({ size, thickness = 25, rgb = false, target = 'fans', slot, blades = 9 }: FanProps) {
  const rotor = useRef<Group>(null)
  const snapshot = useContext(SnapshotAppearanceContext)
  useFrame(({ invalidate }, dt) => {
    if (snapshot) return
    const { mode, spinFans } = useView.getState()
    if ((mode === 'airflow' || mode === 'showcase' || spinFans) && rotor.current) {
      rotor.current.rotation.z += dt * 7
      invalidate()
    }
  })
  const hub = size * 0.2
  const ringRadius = size * 0.462
  return (
    <group>
      <mesh geometry={fanFrameGeo(size, thickness)} material={mats.softBlack} />
      <group ref={rotor}>
        <Cyl radius={hub} height={thickness * 0.7} rotation={[HALF_PI, 0, 0]} material={mats.matteBlack} />
        {Array.from({ length: blades }, (_, i) => (
          <group key={i} rotation={[0, 0, (i / blades) * Math.PI * 2]}>
            <mesh
              geometry={bladeGeo(size)}
              material={mats.matteBlack}
              rotation={[BLADE_PITCH, 0, 0]}
              position={[0, 0, -size * 0.006]}
            />
          </group>
        ))}
      </group>
      {rgb ? (
        <>
          <Glow geometry={torusGeo(ringRadius, 1.3, 64)} target={target} slot={slot} position={[0, 0, thickness / 2 - 0.4]} />
          <Glow geometry={torusGeo(ringRadius, 1.3, 64)} target={target} slot={slot} position={[0, 0, -thickness / 2 + 0.4]} />
          <Glow geometry={torusGeo(hub * 0.75, 1.1, 40)} target={target} slot={slot} position={[0, 0, thickness * 0.36]} />
        </>
      ) : null}
    </group>
  )
}
