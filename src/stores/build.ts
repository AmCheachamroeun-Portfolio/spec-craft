import { create } from 'zustand'
import { z } from 'zod'
import type { CatalogItem } from '@/features/catalog/catalog'
import {
  installItem,
  clearParts,
  createEmptyBuild,
  flipFan,
  removeSlot,
  replaceMulti,
  setFan,
  setPriceOverride,
  touch,
} from '@/features/build/model'
import { presetAppearance } from '@/features/build/appearancePresets'
import { buildSchema, type Appearance, type AppearancePresetId, type Build, type PartSlot } from '@/features/build/types'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'

const activeSchema = z.object({ build: buildSchema })

interface BuildState {
  build: Build
  /** True when the stored active build could not be read and a fresh build was created. */
  recovered: boolean
  storageError: string | null

  install: (item: CatalogItem) => void
  /** Replaces the item at an index of a multi-slot category. */
  replaceAt: (category: 'ram' | 'storage' | 'accessory', index: number, item: CatalogItem) => void
  remove: (slot: PartSlot) => void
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
}

function loadInitial(): { build: Build; recovered: boolean } {
  const result = readVersioned(STORAGE_KEYS.activeBuild, activeSchema, 1)
  if (result.status === 'ok') return { build: result.data.build, recovered: false }
  return { build: createEmptyBuild('My first build'), recovered: result.status === 'recovered' }
}

const initial = loadInitial()
let saveTimer: ReturnType<typeof setTimeout> | undefined

export const useBuild = create<BuildState>()((set) => {
  const apply = (fn: (build: Build) => Build) => set((state) => ({ build: fn(state.build) }))
  return {
    build: initial.build,
    recovered: initial.recovered,
    storageError: null,

    install: (item) => apply((b) => installItem(b, item)),
    replaceAt: (category, index, item) => apply((b) => replaceMulti(b, category, index, item)),
    remove: (slot) => apply((b) => removeSlot(b, slot)),
    setFanSlot: (slotId, fan) => apply((b) => setFan(b, slotId, fan)),
    toggleFanDirection: (slotId) => apply((b) => flipFan(b, slotId)),
    setPrice: (id, usd) => apply((b) => setPriceOverride(b, id, usd)),
    setBudget: (usd) => apply((b) => touch({ ...b, budgetUsd: usd })),
    rename: (name) => apply((b) => touch({ ...b, name })),
    setAppearance: (patch) =>
      apply((b) => touch({ ...b, appearance: { ...patch(b.appearance), presetId: 'custom' } })),
    applyAppearancePreset: (id) => apply((b) => touch({ ...b, appearance: presetAppearance(id) })),
    clearAll: () => apply(clearParts),
    load: (build) => set({ build, recovered: false }),
    dismissRecovered: () => set({ recovered: false }),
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
