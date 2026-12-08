import type { CatalogItem } from '@/features/catalog/catalog'
import { mats } from '../materials'
import { Box } from './helpers'

/**
 * Drives share one local convention: x = length, y = width, z = thickness with the label face on +Z.
 * The assembly rotates or lays them into M.2 sockets or onto the drive mounts.
 */
export function StorageModel({ item }: { item: CatalogItem<'storage'> }) {
  const kind = item.model.builder
  if (kind === 'nvme-m2') {
    const sink = item.model.params['heatsink'] === true
    return (
      <group>
        <Box size={[80, 22, 1.2]} position={[0, 0, 0.6]} material={mats.pcbGreen} cast={false} />
        {sink ? (
          <Box size={[70, 21, 6.5]} position={[2, 0, 4.4]} material={mats.darkAlu} radius={1.2} />
        ) : (
          <>
            <Box size={[20, 14, 1.2]} position={[-22, 0, 1.8]} material={mats.chip} cast={false} />
            <Box size={[14, 14, 1.2]} position={[2, 0, 1.8]} material={mats.chip} cast={false} />
            <Box size={[14, 14, 1.2]} position={[20, 0, 1.8]} material={mats.chip} cast={false} />
            <Box size={[72, 20, 0.3]} position={[0, 0, 2.55]} material={mats.label} cast={false} />
          </>
        )}
        <Box size={[8, 18, 0.9]} position={[-38, 0, 0.5]} material={mats.gold} cast={false} />
      </group>
    )
  }
  if (kind === 'ssd-25') {
    return (
      <group>
        <Box size={[100.2, 69.9, 7]} position={[0, 0, 3.5]} material={mats.darkAlu} radius={1.4} />
        <Box size={[70, 42, 0.3]} position={[0, 0, 7.1]} material={mats.label} cast={false} />
        <Box size={[22, 7, 3]} position={[-39, 0, 3.5]} material={mats.gold} cast={false} />
      </group>
    )
  }
  return (
    <group>
      <Box size={[147, 101.6, 26.1]} position={[0, 0, 13.05]} material={mats.aluminium} radius={2} />
      <Box size={[110, 70, 0.3]} position={[0, 0, 26.2]} material={mats.label} cast={false} />
      <Box size={[147, 101.6, 3]} position={[0, 0, 24.6]} material={mats.nickel} radius={1.5} cast={false} />
    </group>
  )
}
