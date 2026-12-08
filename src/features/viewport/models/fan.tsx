import { MathUtils } from 'three'
import { useFrame } from '@react-three/fiber'
import { useContext, useRef } from 'react'
import type { Group } from 'three'
import { DEFAULT_COOLING } from '@/features/build/customization'
import type { ZoneName } from '@/features/build/customization'
import type { RgbTarget } from '@/features/build/types'
import { bladeGeo, boxGeo, fanFrameGeo, torusGeo } from '../core'
import { mats } from '../materials'
import { Glow } from '../rgb'
import {
  InstalledPartContext,
  motionPaused,
  SnapshotAppearanceContext,
  VisualAppearanceContext,
} from '../motion'
import { useView } from '@/stores/view'
import { Cyl, HALF_PI } from './helpers'

interface FanProps {
  size: 120 | 140 | number
  thickness?: number
  rgb?: boolean
  target?: RgbTarget
  slot?: string
  blades?: number
  ledZone?: ZoneName
  ledZones?: readonly ZoneName[]
}

const BLADE_PITCH = 0.5

export function useFanRotor(ledZone?: ZoneName) {
  const rotor = useRef<Group>(null)
  const velocity = useRef(0)
  const snapshot = useContext(SnapshotAppearanceContext)
  const appearance = useContext(VisualAppearanceContext)
  const part = useContext(InstalledPartContext)
  const settings = appearance?.studio?.cooling
  const key = part ? `${part.slot}${ledZone === 'radiator' ? '/radiator' : ''}` : ''
  const candidate = settings?.individual?.[key]
  const individual = candidate?.partId === part?.item.id ? candidate : undefined
  const reverse = Boolean(individual?.reverseBlade)
  useFrame(({ invalidate }, dt) => {
    if (snapshot || motionPaused() || !rotor.current) return
    const { mode, spinFans } = useView.getState()
    const running = settings?.running ?? (mode === 'airflow' || mode === 'showcase')
    const speed =
      running || spinFans ? (individual?.speed ?? settings?.speed ?? DEFAULT_COOLING.speed) * 14 : 0
    velocity.current = MathUtils.damp(velocity.current, speed, 5, Math.min(dt, 0.05))
    if (Math.abs(velocity.current - speed) < 0.025) velocity.current = speed
    if (velocity.current > 0) {
      rotor.current.rotation.z += Math.min(dt, 0.05) * velocity.current * (reverse ? -1 : 1)
      invalidate()
    }
  })
  return { rotor, reverse }
}

/** Local +Z points out of the frame. Only the rotor and hub turn. */
export function FanModel({
  size,
  thickness = 25,
  rgb = false,
  target = 'fans',
  slot,
  blades = 9,
  ledZone,
  ledZones,
}: FanProps) {
  const { rotor, reverse } = useFanRotor(ledZone)
  const hub = size * 0.2
  const ringRadius = size * 0.462
  return (
    <group>
      <mesh geometry={fanFrameGeo(size, thickness)} material={mats.softBlack} />
      <group ref={rotor}>
        <Cyl
          radius={hub}
          height={thickness * 0.7}
          rotation={[HALF_PI, 0, 0]}
          material={mats.matteBlack}
        />
        {Array.from({ length: blades }, (_, i) => (
          <group key={i} rotation={[0, 0, (i / blades) * Math.PI * 2]}>
            <mesh
              geometry={bladeGeo(size)}
              material={mats.matteBlack}
              rotation={[reverse ? -BLADE_PITCH : BLADE_PITCH, 0, 0]}
              position={[0, 0, -size * 0.006]}
            />
          </group>
        ))}
      </group>
      {rgb && ledZones?.includes('side-strip') ? (
        [-1, 1].flatMap((side) =>
          Array.from({ length: 5 }, (_, segment) => (
            <Glow
              key={`${side}:${segment}`}
              geometry={boxGeo(1.9, size * 0.139, 3.2)}
              target={target}
              slot={slot}
              zone="side-strip"
              phase={segment / 5}
              position={[side * (size / 2 - 0.5), (segment - 2) * size * 0.142, thickness * 0.22]}
            />
          )),
        )
      ) : rgb ? (
        <>
          {!ledZones || ledZones.includes('front-ring') ? (
            <Glow
              geometry={torusGeo(ringRadius, 1.45, 64)}
              target={target}
              slot={slot}
              zone={ledZone ?? 'front-ring'}
              phase={0.05}
              position={[0, 0, thickness / 2 - 0.4]}
            />
          ) : null}
          {!ledZones || ledZones.includes('rear-ring') ? (
            <Glow
              geometry={torusGeo(ringRadius, 1.45, 64)}
              target={target}
              slot={slot}
              zone={ledZone ?? 'rear-ring'}
              phase={0.2}
              position={[0, 0, -thickness / 2 + 0.4]}
            />
          ) : null}
          {!ledZones || ledZones.includes('hub') ? (
            <Glow
              geometry={torusGeo(hub * 0.87, 1.8, 40)}
              target={target}
              slot={slot}
              zone={ledZone ?? 'hub'}
              phase={0.4}
              position={[0, 0, thickness * 0.36]}
            />
          ) : null}
        </>
      ) : null}
    </group>
  )
}
