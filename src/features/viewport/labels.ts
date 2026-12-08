import { slotIndex } from '@/features/build/mounting'

export { itemForSlot } from '@/features/build/parts'

/** Short human label for a fan slot id, used in the UI and in 3D labels. */
export function fanSlotNumber(slotId: string): number {
  return slotIndex(slotId) + 1
}
