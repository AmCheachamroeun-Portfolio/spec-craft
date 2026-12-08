import { create } from 'zustand'
import type { PartSlot } from '@/features/build/types'

export const VIEW_MODES = ['assembled', 'panel-off', 'exploded', 'airflow', 'showcase'] as const
export type ViewMode = (typeof VIEW_MODES)[number]

export const PANEL_MODES = ['glass', 'ghost', 'off'] as const
export type PanelMode = (typeof PANEL_MODES)[number]

export const CAMERA_PRESETS = ['iso', 'front', 'rear', 'left', 'top'] as const
export type CameraPreset = (typeof CAMERA_PRESETS)[number]

export type MobileTab = 'parts' | 'details'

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
  mobileTab: MobileTab
  fullscreen: boolean

  select: (slot: PartSlot | null) => void
  hover: (slot: PartSlot | null) => void
  setMode: (mode: ViewMode) => void
  setPanel: (panel: PanelMode) => void
  setCamera: (preset: CameraPreset) => void
  resetCamera: () => void
  setLabels: (value: boolean) => void
  toggleLeft: () => void
  toggleRight: () => void
  setMobileTab: (tab: MobileTab) => void
  setFullscreen: (value: boolean) => void
}

export const useView = create<ViewState>()((set) => ({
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
  fullscreen: false,

  select: (selected) => set({ selected }),
  hover: (hovered) => set({ hovered }),
  setMode: (mode) =>
    set((state) => ({
      mode,
      // Modes that need to see inside also lift the glass; the explicit panel control can override later.
      panel: mode === 'exploded' || mode === 'panel-off' ? 'off' : mode === 'airflow' ? 'ghost' : state.panel === 'off' && mode === 'assembled' ? 'glass' : state.panel,
      cameraPreset: mode === 'showcase' ? 'iso' : state.cameraPreset,
      cameraNonce: mode === 'showcase' ? state.cameraNonce + 1 : state.cameraNonce,
    })),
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
type Capture = (options?: { width?: number; height?: number; type?: 'image/png' | 'image/webp' | 'image/jpeg' }) => string | null
let capture: Capture | null = null
export function registerCapture(fn: Capture | null): void {
  capture = fn
}
export function captureViewport(options?: Parameters<Capture>[0]): string | null {
  return capture ? capture(options) : null
}
