import { create } from 'zustand'
import { z } from 'zod'
import type { FanZone } from '@/features/catalog/schemas'
import type { CatalogItem } from '@/features/catalog/catalog'
import {
  installItem,
  canMountFan,
  setRadiatorMount,
  clearParts,
  createEmptyBuild,
  flipFan,
  removeSlot,
  replaceMulti,
  setFan,
  replaceZoneFans,
  setPriceOverride,
  touch,
} from '@/features/build/model'
import { presetAppearance } from '@/features/build/appearancePresets'
import { EMPTY_HISTORY, record, redo as redoStep, undo as undoStep, type History } from '@/features/build/history'
import { buildSchema, type Appearance, type AppearancePresetId, type Build, type PartSlot } from '@/features/build/types'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'

const activeSchema = z.object({ build: buildSchema })

interface BuildState {
  build: Build
  /** Undo/redo stacks for the active build; they are not persisted. */
  history: History
  /** True when the stored active build could not be read and a fresh build was created. */
  recovered: boolean
  storageError: string | null

  install: (item: CatalogItem) => void
  /** Replaces the whole build as one undoable step, e.g. when applying a planned build. */
  replaceBuild: (build: Build) => void
  /** Replaces the item at an index of a multi-slot category. */
  replaceAt: (category: 'ram' | 'storage' | 'accessory', index: number, item: CatalogItem) => void
  remove: (slot: PartSlot) => void
  installFans: (slots: string[], fan: CatalogItem<'fan'>) => void
  replaceZoneFans: (zone: FanZone, fan: CatalogItem<'fan'>) => void
  setRadiatorMount: (zone: FanZone) => void
  setFanSlot: (slotId: string, fan: CatalogItem | null) => void
  toggleFanDirection: (slotId: string) => void
  setPrice: (id: string, usd: number | null) => void
  setBudget: (usd: number | null) => void
  rename: (name: string) => void
  setAppearance: (patch: (current: Appearance) => Appearance) => void
  applyAppearancePreset: (id: Exclude<AppearancePresetId, 'custom'>) => void
  clearAll: () => void
  /** Replaces the active build, e.g. when opening a saved build, preset or shared link. */
  load: (build: Build) => void
  dismissRecovered: () => void
  undo: () => void
  redo: () => void
}

function loadInitial(): { build: Build; recovered: boolean } {
  const result = readVersioned(STORAGE_KEYS.activeBuild, activeSchema, 1)
  if (result.status === 'ok') return { build: result.data.build, recovered: false }
  return { build: createEmptyBuild('My first build'), recovered: result.status === 'recovered' }
}

const initial = loadInitial()
let saveTimer: ReturnType<typeof setTimeout> | undefined

export const useBuild = create<BuildState>()((set) => {
  /** Applies an edit and records an undo point. Edits sharing a `key` (typing, sliders) collapse together. */
  const apply = (fn: (build: Build) => Build, key: string | null = null) =>
    set((state) => {
      const next = fn(state.build)
      if (next === state.build) return state
      return { build: next, history: record(state.history, state.build, key, Date.now()) }
    })
  return {
    build: initial.build,
    history: EMPTY_HISTORY,
    recovered: initial.recovered,
    storageError: null,

    install: (item) => apply((b) => installItem(b, item)),
    replaceBuild: (build) => apply(() => build),
    replaceAt: (category, index, item) => apply((b) => replaceMulti(b, category, index, item)),
    remove: (slot) => apply((b) => removeSlot(b, slot)),
    setFanSlot: (slotId, fan) => apply((b) => !fan || fan.category === 'fan' && canMountFan(b, slotId, fan) ? setFan(b, slotId, fan) : b),
    installFans: (slots, fan) => apply((build) => slots.reduce((current, slot) =>
      canMountFan(current, slot, fan) ? setFan(current, slot, fan) : current, build)),
    replaceZoneFans: (zone, fan) => apply((build) => replaceZoneFans(build, zone, fan)),
    setRadiatorMount: (zone) => apply((build) => setRadiatorMount(build, zone)),
    toggleFanDirection: (slotId) => apply((b) => flipFan(b, slotId)),
    setPrice: (id, usd) => apply((b) => setPriceOverride(b, id, usd), `price:${id}`),
    setBudget: (usd) => apply((b) => touch({ ...b, budgetUsd: usd }), 'budget'),
    rename: (name) => apply((b) => touch({ ...b, name }), 'rename'),
    setAppearance: (patch) =>
      apply((b) => touch({ ...b, appearance: { ...patch(b.appearance), presetId: 'custom' } }), 'appearance'),
    applyAppearancePreset: (id) => apply((b) => touch({ ...b, appearance: presetAppearance(id) })),
    clearAll: () => apply(clearParts),
    load: (build) => set({ build, history: EMPTY_HISTORY, recovered: false }),
    dismissRecovered: () => set({ recovered: false }),
    undo: () =>
      set((state) => {
        const step = undoStep(state.history, state.build)
        return step ? { build: step.build, history: step.history } : state
      }),
    redo: () =>
      set((state) => {
        const step = redoStep(state.history, state.build)
        return step ? { build: step.build, history: step.history } : state
      }),
  }
})

function persist(build: Build): void {
  const result = writeVersioned(STORAGE_KEYS.activeBuild, 1, { build })
  useBuild.setState({ storageError: result.ok ? null : result.error })
}

// Debounced autosave: restores the last active build after a refresh.
useBuild.subscribe((state, previous) => {
  if (state.build === previous.build) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => persist(state.build), 200)
})

export function flushBuildSave(): void {
  clearTimeout(saveTimer)
  persist(useBuild.getState().build)
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', flushBuildSave)
