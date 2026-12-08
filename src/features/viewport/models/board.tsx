import { lampSupported } from '@/features/build/customization'
import { boxGeo } from '../core'
import { Glow } from '../rgb'
import type { CatalogItem } from '@/features/catalog/catalog'
import { BOARD_SPECS, PCB_THICKNESS, SLOT_PITCH, toBoard } from '@/features/build/mounting'
import { mats } from '../materials'
import { Box } from './helpers'

interface Props {
  item: CatalogItem<'motherboard'>
}

const P = PCB_THICKNESS

/**
 * Motherboard in board frame (see mounting.ts): PCB centred on the origin, component side towards +Z.
 * Layout comes from BOARD_SPECS so that every part that mounts on the board shares the same anchors.
 */
export function BoardModel({ item }: Props) {
  const spec = BOARD_SPECS[item.formFactor]
  const { width: w, height: h } = spec
  const at = (u: number, v: number, z: number): [number, number, number] => {
    const [x, y] = toBoard(spec, u, v)
    return [x, y, P / 2 + z]
  }
  const compact = item.formFactor === 'ITX'
  const [sx, sv] = spec.socket
  const [cu, cv, cs] = spec.chipset
  const heatsink = item.model.builder === 'board-itx' ? mats.darkAlu : mats.gunmetal

  const pcieSlots = compact
    ? [{ v: spec.pcieV, len: 89 }]
    : [
        { v: spec.pcieV - 2 * SLOT_PITCH, len: 25 },
        { v: spec.pcieV, len: 89 },
        { v: spec.pcieV + SLOT_PITCH, len: 25 },
        ...(item.formFactor === 'ATX' ? [{ v: spec.pcieV + 2 * SLOT_PITCH, len: 55 }] : []),
      ].filter((s) => s.v < h - 6)

  return (
    <group>
      {lampSupported(item) ? <Glow geometry={boxGeo(3, h * 0.28, 2)} target="fans" position={at(w - 7, h * 0.59, 2)} /> : null}
      <Box size={[w, h, P]} material={mats.pcb} cast={false} />

      {/* Socket: frame, load plate and the pin field the CPU sits on */}
      <Box size={[56, 60, 3.5]} position={at(sx, sv, 1.75)} material={mats.softBlack} />
      <Box size={[44, 48, 4.2]} position={at(sx, sv, 2.1)} material={mats.silicon} />
      <Box size={[38, 42, 4.6]} position={at(sx, sv, 2.3)} material={mats.chip} />

      {/* VRM heatsinks on the rear and top edges, joined by a heat pipe */}
      <Box size={[22, 62, 20]} position={at(sx - 46, sv + 6, 10)} material={heatsink} radius={2} />
      <Box size={[compact ? 56 : 74, 18, 16]} position={at(sx + 6, 14, 8)} material={heatsink} radius={2} />
      {!compact ? <Box size={[8, 54, 1.5]} position={at(sx - 46, sv + 6, 20.8)} material={mats.copper} /> : null}

      {/* DIMM slots */}
      {spec.dimms.slice(0, item.memorySlots).map(([u, v], i) => (
        <group key={i}>
          <Box size={[5.4, 133.5, 8]} position={at(u, v, 4)} material={mats.softBlack} cast={false} />
          <Box size={[3, 133.5, 2]} position={at(u, v, 8.6)} material={mats.matteBlack} cast={false} />
        </group>
      ))}

      {/* PCIe slots; the long one is the primary x16 */}
      {pcieSlots.map(({ v, len }) => (
        <group key={v}>
          <Box size={[len, 11, 11]} position={at(18 + len / 2, v, 5.5)} material={mats.softBlack} cast={false} />
          {len > 80 ? <Box size={[len, 3.2, 2]} position={at(18 + len / 2, v, 11.8)} material={mats.gunmetal} cast={false} /> : null}
        </group>
      ))}

      {/* M.2 sockets with standoffs; installed drives are separate parts */}
      {spec.m2.slice(0, Math.max(item.m2Slots, 1)).map(([u, v], i) => (
        <group key={i}>
          <Box size={[8, 6, 3]} position={at(u + 40, v, 1.5)} material={mats.gold} cast={false} />
          <Box size={[4, 4, 4]} position={at(u - 40, v, 2)} material={mats.nickel} cast={false} />
        </group>
      ))}

      {/* Chipset heatsink */}
      <Box size={[cs, cs, 9]} position={at(cu, cv, 4.5)} material={heatsink} radius={1.5} />

      {/* Rear I/O cover with the port stack tucked underneath */}
      <Box size={[38, compact ? 120 : 112, 28]} position={at(19, compact ? 72 : 66, 14)} material={mats.darkAlu} radius={2} />
      <Box size={[8, compact ? 112 : 104, 22]} position={at(-3, compact ? 72 : 66, 11)} material={mats.nickel} cast={false} />

      {/* Power connectors, SATA ports and headers along the front edge */}
      <Box size={[12, 52, 12]} position={at(w - 7, compact ? 80 : 108, 6)} material={mats.softBlack} cast={false} />
      <Box size={[26, 10, 12]} position={at(sx + 14, 5, 6)} material={mats.softBlack} cast={false} />
      {Array.from({ length: Math.min(item.sataPorts, 6) }, (_, i) => (
        <Box
          key={i}
          size={[10, 8, 8]}
          position={at(w - 8, h - 14 - i * 9.5 - (compact ? 80 : 0), 4)}
          material={mats.matteBlack}
          cast={false}
        />
      ))}
      {item.wifi ? <Box size={[12, 14, 6]} position={at(30, 8, 3)} material={mats.nickel} cast={false} /> : null}
    </group>
  )
}
