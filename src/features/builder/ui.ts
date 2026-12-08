import { create } from 'zustand'
import type { Build } from '@/features/build/types'
import type { Category } from '@/features/catalog/schemas'

export interface PickerTarget {
  category: Category
  /** Index in a multi-slot category to replace; null means "add". */
  replaceIndex: number | null
  /** For fans: the case slot being filled, e.g. `front-1`. */
  fanSlot?: string
  /** Fill every empty slot of the fan's zone with the chosen fan. */
  fillZone?: boolean
  /** Replace every fan in the zone, which also allows switching the zone to another fan size. */
  replaceZone?: boolean
}

export type RightTab = 'summary' | 'planner' | 'part' | 'look' | 'assemble'

export interface PlannerPreview {
  base: Build
  build: Build
}

interface BuilderUi {
  preview: PlannerPreview | null
  setPreview: (preview: PlannerPreview | null) => void
  picker: PickerTarget | null
  rightTab: RightTab
  openPicker: (target: PickerTarget) => void
  closePicker: () => void
  setRightTab: (tab: RightTab) => void
}

export const useBuilderUi = create<BuilderUi>()((set) => ({
  preview: null,
  setPreview: (preview) => set({ preview }),
  picker: null,
  rightTab: 'summary',
  openPicker: (picker) => set({ picker }),
  closePicker: () => set({ picker: null }),
  setRightTab: (rightTab) => set({ rightTab }),
}))
