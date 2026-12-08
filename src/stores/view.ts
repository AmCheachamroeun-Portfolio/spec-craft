import { create } from 'zustand'
import type { AppearanceStudio, PartSlot } from '@/features/build/types'

export const VIEW_MODES = ['assembled', 'panel-off', 'exploded', 'airflow', 'showcase'] as const
export type ViewMode = (typeof VIEW_MODES)[number]

export const PANEL_MODES = ['glass', 'ghost', 'off'] as const
export type PanelMode = (typeof PANEL_MODES)[number]

export const CAMERA_PRESETS = ['iso', 'front', 'rear', 'left', 'right', 'top', 'interior', 'close'] as const
export type CameraPreset = (typeof CAMERA_PRESETS)[number]

export type MobileTab = 'parts' | 'details'

export const ASSEMBLY_STEP_COUNT = 12

export interface AssemblyState {
  active: boolean
  /** 0-based index of the step being shown. */
  step: number
}

type ShowcaseSettings = NonNullable<AppearanceStudio['presentation']>
type ViewBeforeShowcase = Pick<ViewState, 'mode' | 'panel' | 'cameraPreset' | 'selected' | 'isolated' | 'hiddenSlots' | 'assembly' | 'fullscreen'>

interface ViewState {
  selected: PartSlot | null
  hovered: PartSlot | null
  mode: ViewMode
  panel: PanelMode
  cameraPreset: CameraPreset
  /** Incremented to request a camera move even when the preset did not change. */
  cameraNonce: number
  focusSelection: boolean
  labels: boolean
  leftOpen: boolean
  rightOpen: boolean
  sheetExpanded: boolean
  mobileTab: MobileTab
  fullscreen: boolean
  beforeShowcase: ViewBeforeShowcase | null
  assembly: AssemblyState
  /** Panel and mode to restore when assembly mode ends. */
  beforeAssembly: { panel: PanelMode; mode: ViewMode } | null
  /** When set, every other part is hidden so one part can be inspected alone. */
  isolated: PartSlot | null
  hiddenSlots: PartSlot[]
  autoRotate: boolean
  spinFans: boolean
  clearanceView: boolean
  measure: boolean
  focusNonce: number

  startAssembly: () => void
  stopAssembly: () => void
  setAssemblyStep: (step: number) => void
  isolate: (slot: PartSlot | null) => void
  toggleHidden: (slot: PartSlot) => void
  showAll: () => void
  setAutoRotate: (value: boolean) => void
  setSpinFans: (value: boolean) => void
  setClearanceView: (value: boolean) => void
  setMeasure: (value: boolean) => void
  focusSelected: () => void
  select: (slot: PartSlot | null) => void
  hover: (slot: PartSlot | null) => void
  setMode: (mode: ViewMode) => void
  startShowcase: (settings?: ShowcaseSettings) => void
  endShowcase: () => void
  setPanel: (panel: PanelMode) => void
  setCamera: (preset: CameraPreset) => void
  resetCamera: () => void
  setLabels: (value: boolean) => void
  toggleLeft: () => void
  toggleRight: () => void
  setMobileTab: (tab: MobileTab) => void
  setFullscreen: (value: boolean) => void
}

export const useView = create<ViewState>()((set, get) => ({
  selected: null,
  hovered: null,
  mode: 'assembled',
  panel: 'glass',
  cameraPreset: 'iso',
  cameraNonce: 0,
  focusSelection: true,
  labels: true,
  leftOpen: true,
  rightOpen: true,
  mobileTab: 'parts',
  sheetExpanded: typeof matchMedia === 'function' && matchMedia('(min-width: 700px)').matches,
  fullscreen: false,
  beforeShowcase: null,
  assembly: { active: false, step: 0 },
  beforeAssembly: null,
  isolated: null,
  hiddenSlots: [],
  autoRotate: false,
  spinFans: false,
  clearanceView: false,
  measure: false,
  focusNonce: 0,

  startAssembly: () =>
    set((state) =>
      state.assembly.active
        ? state
        : {
            assembly: { active: true, step: 0 },
            beforeAssembly: { panel: state.panel, mode: state.mode },
            mode: 'assembled',
            panel: 'off',
            isolated: null,
            hiddenSlots: [],
            selected: null,
          },
    ),
  stopAssembly: () =>
    set((state) => {
      if (!state.assembly.active) return state
      const before = state.beforeAssembly
      return {
        assembly: { active: false, step: 0 },
        beforeAssembly: null,
        mode: before?.mode ?? 'assembled',
        panel: before?.panel ?? 'glass',
        selected: null,
      }
    }),
  setAssemblyStep: (step) =>
    set((state) => {
      const clamped = Math.max(0, Math.min(ASSEMBLY_STEP_COUNT - 1, Math.round(step)))
      // The final step closes the case; earlier steps keep the side open.
      return state.assembly.active
        ? { assembly: { active: true, step: clamped }, panel: clamped === ASSEMBLY_STEP_COUNT - 1 ? 'glass' : 'off' }
        : state
    }),
  isolate: (isolated) => set({ isolated }),
  toggleHidden: (slot) =>
    set((state) => ({
      hiddenSlots: state.hiddenSlots.includes(slot) ? state.hiddenSlots.filter((s) => s !== slot) : [...state.hiddenSlots, slot],
    })),
  showAll: () => set({ isolated: null, hiddenSlots: [] }),
  setAutoRotate: (autoRotate) => set({ autoRotate }),
  setSpinFans: (spinFans) => set({ spinFans }),
  setClearanceView: (clearanceView) => set({ clearanceView }),
  setMeasure: (measure) => set({ measure }),
  focusSelected: () => set((state) => (state.selected ? { focusNonce: state.focusNonce + 1 } : state)),
  select: (selected) => set({ selected }),
  hover: (hovered) => set({ hovered }),
  setMode: (mode) => {
    if (mode === 'showcase') { get().startShowcase(); return }
    if (get().beforeShowcase) get().endShowcase()
    set((state) => ({
      mode,
      panel: mode === 'exploded' || mode === 'panel-off' ? 'off' : mode === 'airflow' ? 'ghost' : state.panel === 'off' && mode === 'assembled' ? 'glass' : state.panel,
    }))
  },
  startShowcase: (settings) => set((state) => {
    if (state.beforeShowcase) return state
    const { mode, panel, cameraPreset, selected, isolated, hiddenSlots, assembly, fullscreen } = state
    return {
      beforeShowcase: { mode, panel, cameraPreset, selected, isolated, hiddenSlots, assembly, fullscreen },
      mode: 'showcase', fullscreen: true, assembly: { active: false, step: 0 },
      selected: null, hovered: null, isolated: null, hiddenSlots: [],
      panel: settings?.panel ?? 'glass', cameraPreset: settings?.camera ?? 'iso', cameraNonce: state.cameraNonce + 1,
    }
  }),
  endShowcase: () => set((state) => state.beforeShowcase ? {
    ...state.beforeShowcase, beforeShowcase: null, hovered: null, cameraNonce: state.cameraNonce + 1,
  } : state),
  setPanel: (panel) => set({ panel }),
  setCamera: (cameraPreset) => set((state) => ({ cameraPreset, cameraNonce: state.cameraNonce + 1 })),
  resetCamera: () => set((state) => ({ cameraPreset: 'iso', cameraNonce: state.cameraNonce + 1, selected: null })),
  setLabels: (labels) => set({ labels }),
  toggleLeft: () => set((state) => ({ leftOpen: !state.leftOpen })),
  toggleRight: () => set((state) => ({ rightOpen: !state.rightOpen })),
  setMobileTab: (mobileTab) => set({ mobileTab }),
  setFullscreen: (fullscreen) => set({ fullscreen }),
}))

/** Imperative bridge so export code can request a screenshot without importing Three.js. */
type Capture = (options?: { width?: number; height?: number; type?: 'image/png' | 'image/webp' | 'image/jpeg'; transparent?: boolean }) => string | null
let capture: Capture | null = null
export function registerCapture(fn: Capture): () => void {
  capture = fn
  return () => {
    if (capture === fn) capture = null
  }
}
export function captureViewport(options?: Parameters<Capture>[0]): string | null {
  try {
    return capture?.(options) ?? null
  } catch {
    return null
  }
}
