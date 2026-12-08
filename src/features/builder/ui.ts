import { create } from 'zustand'
import type { Category } from '@/features/catalog/schemas'

export interface PickerTarget {
  category: Category
  /** Index in a multi-slot category to replace; null means "add". */
  replaceIndex: number | null
  /** For fans: the case slot being filled, e.g. `front-1`. */
  fanSlot?: string
  /** Fill every empty slot of the fan's zone with the chosen fan. */
  fillZone?: boolean
}

export type RightTab = 'summary' | 'part' | 'look' | 'assemble'

interface BuilderUi {
  picker: PickerTarget | null
  rightTab: RightTab
  openPicker: (target: PickerTarget) => void
  closePicker: () => void
  setRightTab: (tab: RightTab) => void
}

export const useBuilderUi = create<BuilderUi>()((set) => ({
  picker: null,
  rightTab: 'summary',
  openPicker: (picker) => set({ picker }),
  closePicker: () => set({ picker: null }),
  setRightTab: (rightTab) => set({ rightTab }),
}))
