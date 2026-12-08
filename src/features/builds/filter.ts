import type { BuildCategory, SavedBuild } from '@/stores/library'

export const BUILD_SORTS = ['updated', 'opened', 'name'] as const
export type BuildSort = (typeof BUILD_SORTS)[number]

export interface BuildFilter {
  query: string
  category: BuildCategory | 'all'
  favoritesOnly: boolean
  sort: BuildSort
}

export const DEFAULT_BUILD_FILTER: BuildFilter = { query: '', category: 'all', favoritesOnly: false, sort: 'updated' }

/** Filters and sorts saved builds. Pure, so the page can memoise it and tests can cover it. */
export function filterBuilds(builds: readonly SavedBuild[], filter: BuildFilter): SavedBuild[] {
  const query = filter.query.trim().toLowerCase()
  const matches = builds.filter((entry) => {
    if (filter.favoritesOnly && !entry.favorite) return false
    if (filter.category !== 'all' && entry.category !== filter.category) return false
    if (query === '') return true
    return entry.build.name.toLowerCase().includes(query) || (entry.notes ?? '').toLowerCase().includes(query)
  })
  const time = (iso?: string) => (iso ? Date.parse(iso) : 0)
  return matches.sort((a, b) => {
    // Favourites stay on top when sorting by recency, so pinned builds are always easy to find.
    if (filter.sort !== 'name' && Boolean(a.favorite) !== Boolean(b.favorite)) return a.favorite ? -1 : 1
    if (filter.sort === 'name') return a.build.name.localeCompare(b.build.name)
    if (filter.sort === 'opened') return time(b.lastOpenedAt) - time(a.lastOpenedAt) || time(b.build.updatedAt) - time(a.build.updatedAt)
    return time(b.build.updatedAt) - time(a.build.updatedAt)
  })
}
