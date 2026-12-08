import { create } from 'zustand'
import { z } from 'zod'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'

const MAX_FAVORITES = 200
export const MAX_RECENT = 12

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120)
const schema = z.object({
  favorites: z.array(id).max(MAX_FAVORITES),
  recent: z.array(id).max(MAX_RECENT),
})

interface CollectionState {
  /** Parts the person starred. Kept in this browser only. */
  favorites: string[]
  /** Most recently opened parts, newest first. */
  recent: string[]
  toggleFavorite: (partId: string) => void
  markViewed: (partId: string) => void
  clearRecent: () => void
}

function load(): { favorites: string[]; recent: string[] } {
  const result = readVersioned(STORAGE_KEYS.collection, schema, 1)
  return result.status === 'ok' ? result.data : { favorites: [], recent: [] }
}

const initial = load()

export const useCollection = create<CollectionState>()((set, get) => {
  const commit = (next: { favorites: string[]; recent: string[] }) => {
    set(next)
    writeVersioned(STORAGE_KEYS.collection, 1, next)
  }
  return {
    favorites: initial.favorites,
    recent: initial.recent,
    toggleFavorite: (partId) => {
      const { favorites, recent } = get()
      const next = favorites.includes(partId)
        ? favorites.filter((entry) => entry !== partId)
        : [partId, ...favorites].slice(0, MAX_FAVORITES)
      commit({ favorites: next, recent })
    },
    markViewed: (partId) => {
      const { favorites, recent } = get()
      if (recent[0] === partId) return
      commit({ favorites, recent: [partId, ...recent.filter((entry) => entry !== partId)].slice(0, MAX_RECENT) })
    },
    clearRecent: () => commit({ favorites: get().favorites, recent: [] }),
  }
})
