import type { CatalogItem } from '@/features/catalog/catalog'
import type { ResolvedParts } from '@/features/build/parts'
import { slotIndex } from '@/features/build/mounting'
import type { PartSlot } from '@/features/build/types'

/** Maps a scene slot to the installed catalog item (undefined when the slot is empty). */
export function itemForSlot(parts: ResolvedParts, slot: PartSlot): CatalogItem | undefined {
  if (slot === 'case' || slot === 'motherboard' || slot === 'cpu' || slot === 'gpu' || slot === 'psu' || slot === 'cooler') {
    return parts[slot]
  }
  const [kind, rest = ''] = slot.split(':')
  if (kind === 'ram') return parts.rams[Number(rest)]
  if (kind === 'storage') return parts.storages[Number(rest)]
  if (kind === 'accessory') return parts.accessories[Number(rest)]
  if (kind === 'fan') return parts.fans.get(rest)
  return undefined
}

/** Short human label for a fan slot id, used in the UI and in 3D labels. */
export function fanSlotNumber(slotId: string): number {
  return slotIndex(slotId) + 1
}
