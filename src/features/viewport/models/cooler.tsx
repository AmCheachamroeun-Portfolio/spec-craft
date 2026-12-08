import { lampKind } from '@/features/build/customization'
import { useContext, useMemo } from 'react'
import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three'
import type { CatalogItem } from '@/features/catalog/catalog'
import type { Vec3 } from '@/features/build/mounting'
import { boxGeo, torusGeo } from '../core'
import { mats } from '../materials'
import { LcdScreen } from '../lcd'
import { Glow } from '../rgb'
import { CPU_TOP } from './cpu'
import { FanModel } from './fan'
import { VisualAppearanceContext, SnapshotAppearanceContext } from '../motion'
import { Box, Cyl, HALF_PI } from './helpers'

/**
 * Coolers. Air coolers and the AIO pump use the board frame with the origin on the socket centre
 * (z up from the PCB surface). The AIO radiator uses its own frame: width along x, length along y,
 * outward face along +z, origin at the radiator centre.
 */

const BASE = CPU_TOP + 0.4

function Fins({ x, w, y0, y1, z0, z1, material = mats.aluminium }: { x: number; w: number; y0?: number; y1?: number; z0: number; z1: number; material?: typeof mats.aluminium }) {
  const top = y1 ?? w / 2
  const bottom = y0 ?? -w / 2
  const count = 26
  const span = z1 - z0
  return (
    <group>
      <Box size={[w, top - bottom, span]} position={[x, (top + bottom) / 2, z0 + span / 2]} material={material} cast={false} />
      {Array.from({ length: count }, (_, i) => (
        <Box
          key={i}
          size={[w + 0.6, top - bottom + 0.4, 0.5]}
          position={[x, (top + bottom) / 2, z0 + ((i + 0.5) / count) * span]}
          material={mats.nickel}
          cast={false}
        />
      ))}
    </group>
  )
}

export function AirCoolerModel({ item }: { item: CatalogItem<'cooler'> }) {
  const kind = item.model.builder
  const H = item.heightMm ?? 150
  const fan = item.fanSizeMm
  if (kind === 'air-low-profile') {
    return (
      <group>
        <Box size={[40, 40, 2.4]} position={[0, 0, BASE + 1.2]} material={mats.copper} cast={false} />
        <Cyl radius={44} height={H - BASE - 14} rotation={[HALF_PI, 0, 0]} position={[0, 0, BASE + (H - BASE - 14) / 2]} material={mats.aluminium} segments={40} />
        <group position={[0, 0, H - 7]}>
          <FanModel size={fan} thickness={14} blades={7} />
        </group>
      </group>
    )
  }
  const dual = kind === 'air-dual-tower'
  const z0 = BASE + 10
  const z1 = H - 2
  const finY = dual ? 140 : 100
  const depth = dual ? 30 : 48
  const frontX = dual ? 30 : -8 + depth / 2
  return (
    <group>
      <Box size={[42, 42, 2.4]} position={[0, 0, BASE + 1.2]} material={mats.copper} cast={false} />
      <Box size={[44, 44, 6]} position={[0, 0, BASE + 5]} material={mats.nickel} radius={1} cast={false} />
      {[-15, -5, 5, 15].map((p) => (
        <Cyl key={p} radius={3.1} height={z1 - BASE - 6} position={[dual ? -22 : -8, p, BASE + 6 + (z1 - BASE - 6) / 2]} rotation={[HALF_PI, 0, 0]} material={mats.copper} segments={14} />
      ))}
      <Fins x={dual ? -25 : -8} w={depth} y0={-finY / 2} y1={finY / 2} z0={z0} z1={z1} />
      <Box size={[depth + 1, finY + 1, 3]} position={[dual ? -25 : -8, 0, z1 + 0.5]} material={mats.darkAlu} radius={1} cast={false} />
      {dual ? <Fins x={frontX} w={depth} y0={-finY / 2} y1={finY / 2} z0={z0} z1={z1} /> : null}
      {/* fans: between and in front of the fin stacks; the airflow runs from the front to the rear */}
      {Array.from({ length: Math.min(item.fanCount, 2) }, (_, i) => {
        const x = dual ? (i === 0 ? 2.5 : frontX + depth / 2 + 12.5) : -8 + depth / 2 + 12.5
        const zc = Math.min(z1 - fan / 2, H - fan / 2 - 2)
        return (
          <group key={i} position={[x, 0, Math.max(zc, z0 + fan / 2)]} rotation={[0, HALF_PI, 0]}>
            <FanModel size={fan} thickness={25} />
          </group>
        )
      })}
      {lampKind(item) !== 'none' ? <Glow geometry={boxGeo(2, finY * 0.7, 2)} target="cooler" position={[frontX, 0, z1 + 2.4]} /> : null}
    </group>
  )
}

/** Ports where the tubes leave the pump, in board-frame coordinates relative to the socket. */
export const PUMP_PORTS: readonly [Vec3, Vec3] = [
  [-8, 26, 16],
  [8, 26, 16],
]

export function AioPumpModel({ item }: { item: CatalogItem<'cooler'> }) {
  const snapshot = useContext(SnapshotAppearanceContext)
  const live = useContext(VisualAppearanceContext)
  const screen = Boolean((snapshot ?? live)?.studio?.display?.enabled)
  return (
    <group>
      <Box size={[42, 42, 2.4]} position={[0, 0, BASE + 1.2]} material={mats.copper} cast={false} />
      <Cyl radius={31} height={20} rotation={[HALF_PI, 0, 0]} position={[0, 0, BASE + 12]} material={mats.softBlack} segments={48} />
      <Cyl radius={27} height={0.8} rotation={[HALF_PI, 0, 0]} position={[0, 0, BASE + 22.2]} material={mats.chip} segments={48} />
      {lampKind(item) !== 'none' ? (
        <>
          <Glow geometry={torusGeo(24, 1.2, 64)} target="cooler" zone="pump" position={[0, 0, BASE + 22.8]} />
          <Glow geometry={torusGeo(15, 1, 48)} target="cooler" zone="pump" phase={0.3} position={[0, 0, BASE + 22.8]} />
        </>
      ) : null}
      <LcdScreen radius={26} position={[0, 0, BASE + 22.7]} />
      {screen ? null : (
        <Cyl radius={9} height={2} rotation={[HALF_PI, 0, 0]} position={[0, 0, BASE + 23]} material={mats.gunmetal} segments={28} />
      )}
      {PUMP_PORTS.map((p, i) => (
        <Cyl key={i} radius={6.5} height={10} position={[p[0], 20 + 2, p[2] - 3]} material={mats.darkAlu} segments={16} />
      ))}
    </group>
  )
}

interface RadiatorProps {
  item: CatalogItem<'cooler'>
  fanSize: 120 | 140
  fanCount: number
  slotPrefix: string
  intake?: boolean
}

/** Radiator with its fans on the inside face (towards -z). */
export function AioRadiatorModel({ item, fanSize, fanCount, intake = false }: RadiatorProps) {
  const length = fanSize * fanCount
  const thick = item.radiatorThicknessMm ?? 27
  const width = fanSize === 140 ? 140 : 120
  return (
    <group>
      <Box size={[width, length, thick]} material={mats.darkAlu} radius={2} />
      <Box size={[width - 6, length - 6, thick + 0.4]} material={mats.matteBlack} cast={false} />
      {Array.from({ length: Math.round(length / 3) }, (_, i) => (
        <Box key={i} size={[width - 6, 0.5, thick + 0.6]} position={[0, -length / 2 + 4 + i * 3, 0]} material={mats.nickel} cast={false} />
      ))}
      {Array.from({ length: fanCount }, (_, i) => (
        <group key={i} position={[0, -length / 2 + fanSize * (i + 0.5), -thick / 2 - 12.5]} rotation={[0, intake ? 0 : Math.PI, 0]}>
          <FanModel size={fanSize} rgb={lampKind(item) !== 'none'} target="cooler" ledZone="radiator" />
        </group>
      ))}
      <Box size={[22, 14, thick + 4]} position={[width / 2 - 20, -length / 2 - 6, 0]} material={mats.darkAlu} cast={false} />
      <Box size={[22, 14, thick + 4]} position={[width / 2 - 20, length / 2 + 6, 0]} material={mats.darkAlu} cast={false} />
    </group>
  )
}

/** Where the radiator tubes attach, in the radiator frame. */
export function radiatorPorts(length: number): readonly [Vec3, Vec3] {
  return [
    [-4, -length / 2 - 12, 0],
    [4, -length / 2 - 12, 0],
  ]
}

interface TubesProps {
  /** Start and end points in the case frame, one pair per tube. */
  pairs: readonly (readonly [Vec3, Vec3])[]
  outward: Vec3
}

/** Two flexible sleeved tubes between the pump and the radiator. */
export function AioTubes({ pairs, outward }: TubesProps) {
  const geometries = useMemo(
    () =>
      pairs.map(([a, b]) => {
        const start = new Vector3(...a)
        const end = new Vector3(...b)
        const mid = start.clone().lerp(end, 0.5).add(new Vector3(...outward).multiplyScalar(-30))
        const c1 = start.clone().lerp(mid, 0.6).add(new Vector3(-24, 18, 0))
        const c2 = end.clone().lerp(mid, 0.5).add(new Vector3(-12, 10, 0))
        const curve = new CatmullRomCurve3([start, c1, mid, c2, end], false, 'catmullrom', 0.5)
        return new TubeGeometry(curve, 48, 5.2, 12, false)
      }),
    [pairs, outward],
  )
  return (
    <>
      {geometries.map((g, i) => (
        <mesh key={i} geometry={g} material={mats.tube} />
      ))}
    </>
  )
}
