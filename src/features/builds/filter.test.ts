import { describe, expect, it } from 'vitest'
import { createEmptyBuild } from '@/features/build/model'
import type { SavedBuild } from '@/stores/library'
import { DEFAULT_BUILD_FILTER, filterBuilds } from './filter'

const make = (name: string, updatedAt: string, extra: Partial<SavedBuild> = {}): SavedBuild => ({
  build: { ...createEmptyBuild(name), updatedAt },
  ...extra,
})

const builds = [
  make('Alpha', '2026-01-01T00:00:00.000Z', { category: 'gaming', notes: 'for the living room' }),
  make('Bravo', '2026-03-01T00:00:00.000Z', { favorite: true, lastOpenedAt: '2026-03-02T00:00:00.000Z' }),
  make('Charlie', '2026-02-01T00:00:00.000Z', { category: 'work', lastOpenedAt: '2026-04-01T00:00:00.000Z' }),
]

describe('filterBuilds', () => {
  it('sorts by last update with favourites first', () => {
    expect(filterBuilds(builds, DEFAULT_BUILD_FILTER).map((b) => b.build.name)).toEqual(['Bravo', 'Charlie', 'Alpha'])
  })
  it('sorts by last opened and by name', () => {
    expect(filterBuilds(builds, { ...DEFAULT_BUILD_FILTER, sort: 'opened' }).map((b) => b.build.name)).toEqual(['Bravo', 'Charlie', 'Alpha'])
    expect(filterBuilds(builds, { ...DEFAULT_BUILD_FILTER, sort: 'name' }).map((b) => b.build.name)).toEqual(['Alpha', 'Bravo', 'Charlie'])
  })
  it('filters by text in name or notes, category and favourites', () => {
    expect(filterBuilds(builds, { ...DEFAULT_BUILD_FILTER, query: 'living' }).map((b) => b.build.name)).toEqual(['Alpha'])
    expect(filterBuilds(builds, { ...DEFAULT_BUILD_FILTER, category: 'work' }).map((b) => b.build.name)).toEqual(['Charlie'])
    expect(filterBuilds(builds, { ...DEFAULT_BUILD_FILTER, favoritesOnly: true }).map((b) => b.build.name)).toEqual(['Bravo'])
  })
})
