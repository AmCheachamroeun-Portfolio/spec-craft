import { create } from 'zustand'
import { z } from 'zod'
import { cloneBuild, touch } from '@/features/build/model'
import { buildSchema, type Build } from '@/features/build/types'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'
import { sanitizeText } from '@/lib/utils'

export const MAX_SAVED_BUILDS = 50
const MAX_THUMBNAIL_CHARS = 90_000

export const savedBuildSchema = z.object({
  build: buildSchema,
  thumbnail: z
    .string()
    .startsWith('data:image/')
    .max(MAX_THUMBNAIL_CHARS)
    .optional(),
})
export type SavedBuild = z.infer<typeof savedBuildSchema>

const librarySchema = z.object({ builds: z.array(savedBuildSchema).max(MAX_SAVED_BUILDS) })

interface LibraryState {
  builds: SavedBuild[]
  recovered: boolean
  storageError: string | null
  /** Inserts or updates by build id. Returns false when the library is full. */
  save: (build: Build, thumbnail?: string | null) => boolean
  rename: (id: string, name: string) => void
  duplicate: (id: string) => string | null
  remove: (id: string) => void
  dismissRecovered: () => void
}

function loadInitial(): { builds: SavedBuild[]; recovered: boolean } {
  const result = readVersioned(STORAGE_KEYS.library, librarySchema, 1)
  if (result.status === 'ok') return { builds: result.data.builds, recovered: false }
  return { builds: [], recovered: result.status === 'recovered' }
}

const initial = loadInitial()

export const useLibrary = create<LibraryState>()((set, get) => {
  const commit = (builds: SavedBuild[]) => {
    const result = writeVersioned(STORAGE_KEYS.library, 1, { builds })
    set({ builds, storageError: result.ok ? null : result.error })
  }
  return {
    builds: initial.builds,
    recovered: initial.recovered,
    storageError: null,
    save: (build, thumbnail) => {
      const { builds } = get()
      const existing = builds.findIndex((entry) => entry.build.id === build.id)
      if (existing < 0 && builds.length >= MAX_SAVED_BUILDS) return false
      const entry: SavedBuild = {
        build: touch(structuredClone(build)),
        thumbnail:
          thumbnail && thumbnail.length <= MAX_THUMBNAIL_CHARS
            ? thumbnail
            : existing >= 0
              ? builds[existing]?.thumbnail
              : undefined,
      }
      const next = [...builds]
      if (existing >= 0) next[existing] = entry
      else next.unshift(entry)
      commit(next)
      return true
    },
    rename: (id, name) => {
      const clean = sanitizeText(name)
      if (!clean) return
      commit(
        get().builds.map((entry) =>
          entry.build.id === id ? { ...entry, build: touch({ ...entry.build, name: clean }) } : entry,
        ),
      )
    },
    duplicate: (id) => {
      const { builds } = get()
      const source = builds.find((entry) => entry.build.id === id)
      if (!source || builds.length >= MAX_SAVED_BUILDS) return null
      const copy = cloneBuild(source.build, `${source.build.name} (copy)`.slice(0, 80))
      commit([{ build: copy, thumbnail: source.thumbnail }, ...builds])
      return copy.id
    },
    remove: (id) => commit(get().builds.filter((entry) => entry.build.id !== id)),
    dismissRecovered: () => set({ recovered: false }),
  }
})
