import { create } from 'zustand'
import { z } from 'zod'
import { appearanceSchema, type Appearance } from '@/features/build/types'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'

const MAX_RECENT = 8
const MAX_FAVORITES = 24
const recentSchema = z.array(z.string().regex(/^#[0-9a-f]{6}$/)).max(MAX_RECENT)
const favoriteSchema = z.array(z.string().min(1).max(64)).max(MAX_FAVORITES)

function load<T>(key: string, schema: z.ZodType<T>, empty: T): T {
  const stored = readVersioned(key, schema, 1)
  return stored.status === 'ok' ? stored.data : empty
}

interface PaletteMemory {
  recent: string[]
  /** Ids of favorite lighting presets: built-in keys or custom preset ids. */
  favorites: string[]
  /** Copied appearance, kept across reloads so it can be pasted into another saved build. */
  clipboard: Appearance | null
  copyAppearance: (appearance: Appearance) => void
  remember: (color: string) => void
  toggleFavorite: (id: string) => void
}

/** Small local conveniences for the lighting editor. Both lists live only in this browser. */
export const usePaletteMemory = create<PaletteMemory>()((set, get) => ({
  recent: load(STORAGE_KEYS.recentColors, recentSchema, []),
  favorites: load(STORAGE_KEYS.lightingFavorites, favoriteSchema, []),
  clipboard: load<Appearance | null>(STORAGE_KEYS.appearanceClipboard, appearanceSchema.nullable(), null),
  copyAppearance: (appearance) => {
    // The local display image belongs to this browser and one build, so it is never carried over.
    const display = appearance.studio?.display
    const clipboard: Appearance = structuredClone(
      display?.imageId
        ? {
            ...appearance,
            studio: {
              ...appearance.studio,
              display: { ...display, imageId: undefined, mode: display.mode === 'image' ? 'clock' : display.mode },
            },
          }
        : appearance,
    )
    writeVersioned(STORAGE_KEYS.appearanceClipboard, 1, clipboard)
    set({ clipboard })
  },
  remember: (color) => {
    const value = color.toLowerCase()
    if (!/^#[0-9a-f]{6}$/.test(value)) return
    const recent = [value, ...get().recent.filter((entry) => entry !== value)].slice(0, MAX_RECENT)
    writeVersioned(STORAGE_KEYS.recentColors, 1, recent)
    set({ recent })
  },
  toggleFavorite: (id) => {
    const current = get().favorites
    const favorites = current.includes(id)
      ? current.filter((entry) => entry !== id)
      : [id, ...current].slice(0, MAX_FAVORITES)
    writeVersioned(STORAGE_KEYS.lightingFavorites, 1, favorites)
    set({ favorites })
  },
}))
