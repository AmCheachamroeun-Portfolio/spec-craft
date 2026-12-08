import { GPU_Z0, gpuThicknessMm } from '@/features/build/mounting'
import { lampKind } from '@/features/build/customization'
import type { CatalogItem } from '@/features/catalog/catalog'
import { bladeGeo, boxGeo } from '../core'
import { mats } from '../materials'
import { Glow } from '../rgb'
import { useFanRotor } from './fan'
import { Box, Cyl, HALF_PI } from './helpers'

/**
 * Graphics card. Origin: slot position on the board surface at the rear bracket plane.
 *  - x runs from the bracket (0) to the far end of the card (lengthMm),
 *  - z rises from the board surface towards the viewer (card height),
 *  - y is the slot axis: the PCB sits at y = 0, the cooler hangs towards -y (fans face the case floor)
 *    and the backplate sits on +y.
 * Dimensions come from the catalog; the exterior is a representative shape, not a product scan.
 */

const SLOT = 20.32
export { GPU_Z0 }
const Z0 = GPU_Z0

function GpuFan({ diameter, x, z, y, blades = 9 }: { diameter: number; x: number; z: number; y: number; blades?: number }) {
  const { rotor, reverse } = useFanRotor()
  return (
    <group position={[x, y, z]} rotation={[HALF_PI, 0, 0]}>
      <Cyl radius={diameter / 2 + 1.5} height={1} rotation={[HALF_PI, 0, 0]} position={[0, 0, 0.2]} material={mats.chip} segments={36} />
      <group ref={rotor}>
      {Array.from({ length: blades }, (_, i) => (
        <group key={i} rotation={[0, 0, (i / blades) * Math.PI * 2]}>
          <mesh geometry={bladeGeo(diameter * 1.1)} material={mats.softBlack} rotation={[reverse ? -0.5 : 0.5, 0, 0]} position={[0, 0, -0.4]} />
        </group>
      ))}
      <Cyl radius={diameter * 0.17} height={3} rotation={[HALF_PI, 0, 0]} position={[0, 0, 0]} material={mats.gunmetal} segments={28} />
      </group>
    </group>
  )
}

function Connectors({ item, x, y, z }: { item: CatalogItem<'gpu'>; x: number; y: number; z: number }) {
  return (
    <group position={[x, y, z]}>
      {item.powerConnectors.map((c, i) => {
        const wide = c === '16-pin' || c === '12-pin' ? 21 : c === '8-pin' ? 21 : 15
        return <Box key={`${c}${i}`} size={[wide, 10, 8]} position={[-i * (wide + 3), 0, 0]} material={mats.chip} cast={false} />
      })}
    </group>
  )
}

export function GpuModel({ item }: { item: CatalogItem<'gpu'> }) {
  const kind = item.model.builder
  const L = item.lengthMm
  const H = item.heightMm
  const T = gpuThicknessMm(item.slotWidth)
  const fans = Number(item.model.params['fans'] ?? 2)
  const fanD = Number(item.model.params['fanDiameter'] ?? Math.min(96, (L - 40) / fans - 4))
  const founders = kind === 'gpu-founders'
  const shell = founders ? mats.darkAlu : mats.softBlack
  const pcbHeight = H * 0.86
  const pitch = (L - 36) / fans

  return (
    <group>
      {/* bracket */}
      <Box size={[1.6, item.slotWidth * SLOT - 2, H + 6]} position={[-0.8, -(item.slotWidth * SLOT - 2) / 2 + 3, Z0 + (H + 6) / 2 - 2]} material={mats.nickel} cast={false} />

      {/* PCB and edge connector */}
      <Box size={[L - 12, 1.6, pcbHeight]} position={[(L - 12) / 2 + 4, 0, Z0 + pcbHeight / 2]} material={mats.pcb} cast={false} />
      <Box size={[89, 1.7, 3]} position={[14 + 44.5, 0, Z0 - 0.5]} material={mats.gold} cast={false} />

      {/* backplate */}
      <Box size={[L - 14, 1.8, H * 0.94]} position={[(L - 14) / 2 + 5, 1.7, Z0 + (H * 0.94) / 2]} material={founders ? mats.gunmetal : mats.darkAlu} radius={0.6} />

      {/* cooler shell */}
      <Box size={[L - 8, T, H - 4]} position={[(L - 8) / 2 + 4, -T / 2 - 1, Z0 + (H - 4) / 2 + 1]} material={shell} radius={founders ? 3 : 4} />
      {Array.from({ length: fans }, (_, i) => (
        <GpuFan key={i} diameter={fanD} x={22 + pitch * (i + 0.5)} y={-T - 1.4} z={Z0 + (H - 4) / 2 + 1} />
      ))}

      {/* edge facing the viewer: logo strip, power inputs, fins */}
      <Box size={[L * 0.42, 2.2, 4]} position={[L * 0.34, -T * 0.5 - 1, Z0 + H - 2.2]} material={mats.label} cast={false} />
      {lampKind(item) !== 'none' ? (
        <Glow geometry={boxGeo(L * 0.5, 2, 2.4)} target="gpu" position={[L * 0.5, -T * 0.5 - 1, Z0 + H - 1.6]} />
      ) : null}
      <Connectors item={item} x={L - 16} y={-T * 0.72} z={Z0 + H - 1} />
      {founders ? (
        // Flow-through fin stack at the far end of a Founders-style card
        <>
          {Array.from({ length: 11 }, (_, i) => (
            <Box key={i} size={[1, T - 6, 22]} position={[L - 36 + i * 2.6, -T / 2 - 1, Z0 + H - 14]} material={mats.nickel} cast={false} />
          ))}
        </>
      ) : null}
    </group>
  )
}

/**
 * Riser for a vertically mounted card, in the card's mount frame (origin: where the card's slot
 * edge would sit when mounted vertically). Two flat ribbons: one rising from the board slot, one
 * running along the card's connector edge. Illustrative, not a specific riser product.
 */
export function GpuRiser({ standoff, slotY }: { standoff: number; slotY: number }) {
  const run = Math.max(standoff - 6.8, 8)
  const span = Math.max(slotY - 3.5, 4)
  return (
    <group>
      <Box size={[92, 6, 6]} position={[58, slotY, -standoff + 3]} material={mats.chip} cast={false} />
      <Box size={[89, 1.6, run]} position={[58, slotY, -standoff + 6 + run / 2]} material={mats.softBlack} cast={false} />
      <Box size={[89, span, 1.6]} position={[58, 3.5 + span / 2, -0.8]} material={mats.softBlack} cast={false} />
      <Box size={[92, 5, 5]} position={[58, 3.5, -2.5]} material={mats.chip} cast={false} />
    </group>
  )
}

/** Anti-sag stand: a rubber-capped pillar from the case floor shelf to the card's underside. */
export function GpuSupportStand({ length }: { length: number }) {
  return (
    <group>
      <Cyl radius={13} height={3} position={[0, 1.5, 0]} material={mats.darkAlu} />
      <Cyl radius={3.2} height={length} position={[0, length / 2, 0]} material={mats.gunmetal} segments={16} />
      <Cyl radius={7} height={3} position={[0, length + 1.5, 0]} material={mats.rubber} segments={20} />
    </group>
  )
}
