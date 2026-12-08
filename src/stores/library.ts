import { create } from 'zustand'
import { z } from 'zod'
import { thumbnailSignature, THUMBNAIL_MAX_CHARS } from '@/features/builds/thumbnail'
import { cloneBuild, touch } from '@/features/build/model'
import { copyImage, newImageId } from '@/lib/imageStore'
import { buildSchema, type Build } from '@/features/build/types'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'
import { sanitizeText } from '@/lib/utils'

export const MAX_SAVED_BUILDS = 50
const MAX_THUMBNAIL_CHARS = 90_000

export const BUILD_CATEGORIES = ['gaming', 'work', 'creative', 'server', 'budget', 'other'] as const
export type BuildCategory = (typeof BUILD_CATEGORIES)[number]
export const MAX_NOTES_CHARS = 2000

export const savedBuildSchema = z.object({
  build: buildSchema,
  /** Organising data kept with the saved copy, not inside the build, so shared links and exports are unchanged. */
  favorite: z.boolean().optional(),
  category: z.enum(BUILD_CATEGORIES).optional(),
  notes: z.string().max(MAX_NOTES_CHARS).optional(),
  lastOpenedAt: z.iso.datetime().optional(),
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
  setThumbnail: (build: Build, image: string) => void
  rename: (id: string, name: string) => void
  setMeta: (id: string, patch: { favorite?: boolean; category?: BuildCategory | null; notes?: string }) => void
  markOpened: (id: string) => void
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

/** A duplicate gets its own stored copy of the local display image, never the original's id. */
function withOwnImage(build: Build): Build {
  const display = build.appearance.studio?.display
  if (!display?.imageId) return build
  const imageId = newImageId(build.id)
  void copyImage(display.imageId, imageId)
  return {
    ...build,
    appearance: { ...build.appearance, studio: { ...build.appearance.studio, display: { ...display, imageId } } },
  }
}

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
      const previous = builds[existing]
      const sameConfiguration =
        previous && thumbnailSignature(previous.build) === thumbnailSignature(build)
      const entry: SavedBuild = {
        // Keep the organising data of an existing saved copy when it is saved again.
        ...(existing >= 0 ? { ...builds[existing] } : {}),
        build: touch(structuredClone(build)),
        thumbnail:
          thumbnail && thumbnail.length <= MAX_THUMBNAIL_CHARS
            ? thumbnail
            : sameConfiguration
              ? previous?.thumbnail
              : undefined,
      }
      const next = [...builds]
      if (existing >= 0) next[existing] = entry
      else next.unshift(entry)
      commit(next)
      return true
    },
    setThumbnail: (build, image) => {
      if (image.length > THUMBNAIL_MAX_CHARS || !/^data:image\/(webp|jpeg);base64,/.test(image))
        return
      const { builds } = get()
      const signature = thumbnailSignature(build)
      const saved = builds.find((entry) => entry.build.id === build.id)
      if (!saved || thumbnailSignature(saved.build) !== signature || image === saved.thumbnail)
        return
      commit(builds.map((entry) => (entry === saved ? { ...entry, thumbnail: image } : entry)))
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
    setMeta: (id, patch) => {
      commit(
        get().builds.map((entry) => {
          if (entry.build.id !== id) return entry
          const next: SavedBuild = { ...entry }
          if (patch.favorite !== undefined) next.favorite = patch.favorite
          if (patch.category !== undefined) {
            if (patch.category === null) delete next.category
            else next.category = patch.category
          }
          if (patch.notes !== undefined) {
            const notes = patch.notes.slice(0, MAX_NOTES_CHARS)
            if (notes.trim() === '') delete next.notes
            else next.notes = notes
          }
          return next
        }),
      )
    },
    markOpened: (id) => {
      const now = new Date().toISOString()
      commit(get().builds.map((entry) => (entry.build.id === id ? { ...entry, lastOpenedAt: now } : entry)))
    },
    duplicate: (id) => {
      const { builds } = get()
      const source = builds.find((entry) => entry.build.id === id)
      if (!source || builds.length >= MAX_SAVED_BUILDS) return null
      const copy = withOwnImage(cloneBuild(source.build, `${source.build.name} (copy)`.slice(0, 80)))
      commit([
        {
          build: copy,
          ...(source.thumbnail ? { thumbnail: source.thumbnail } : {}),
          ...(source.category ? { category: source.category } : {}),
          ...(source.notes ? { notes: source.notes } : {}),
        },
        ...builds,
      ])
      return copy.id
    },
    remove: (id) => commit(get().builds.filter((entry) => entry.build.id !== id)),
    dismissRecovered: () => set({ recovered: false }),
  }
})
