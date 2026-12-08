import { lampSupported } from '@/features/build/customization'
import { boxGeo } from '../core'
import { Glow } from '../rgb'
import type { CatalogItem } from '@/features/catalog/catalog'
import { mats } from '../materials'
import { Box, Cyl } from './helpers'

/**
 * Wi-Fi card on a PCIe x1 edge. Origin: slot position on the board surface at the rear bracket plane;
 * the card extends along +x, rises along +z and carries antenna posts on the bracket.
 */
export function PcieCardModel({ item }: { item: CatalogItem<'accessory'> }) {
  const antennas = Number(item.model.params['antennas'] ?? 2)
  return (
    <group>
      {lampSupported(item) ? <Glow geometry={boxGeo(12, 1, 2)} target="fans" position={[53, 1.3, 55]} /> : null}
      <Box size={[1.6, 18, 116]} position={[-0.8, 0, 62]} material={mats.nickel} cast={false} />
      <Box size={[70, 1.6, 52]} position={[36, 0, 32]} material={mats.pcb} cast={false} />
      <Box size={[25, 1.7, 3]} position={[26, 0, 5]} material={mats.gold} cast={false} />
      <Box size={[22, 3, 18]} position={[40, 0.4, 34]} material={mats.chip} cast={false} />
      {Array.from({ length: antennas }, (_, i) => (
        <Cyl key={i} radius={3} height={14} rotation={[0, 0, Math.PI / 2]} position={[-7, (i - (antennas - 1) / 2) * 8, 108]} material={mats.gold} segments={12} />
      ))}
    </group>
  )
}
