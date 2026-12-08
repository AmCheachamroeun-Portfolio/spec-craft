import { create } from 'zustand'
import { z } from 'zod'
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
  remember: (color: string) => void
  toggleFavorite: (id: string) => void
}

/** Small local conveniences for the lighting editor. Both lists live only in this browser. */
export const usePaletteMemory = create<PaletteMemory>()((set, get) => ({
  recent: load(STORAGE_KEYS.recentColors, recentSchema, []),
  favorites: load(STORAGE_KEYS.lightingFavorites, favoriteSchema, []),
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
