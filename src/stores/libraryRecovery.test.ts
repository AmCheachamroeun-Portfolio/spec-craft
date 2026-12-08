import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyBuild } from '@/features/build/model'
import { STORAGE_KEYS } from '@/lib/storage'

const seed = (builds: unknown[]) =>
  localStorage.setItem(STORAGE_KEYS.library, JSON.stringify({ v: 1, data: { builds } }))

async function freshLibrary() {
  vi.resetModules()
  return (await import('./library')).useLibrary
}

beforeEach(() => localStorage.clear())

describe('saved build library recovery', () => {
  it('keeps readable builds and sets aside only the unreadable ones', async () => {
    const good = createEmptyBuild('Keep me')
    const broken = { build: { ...createEmptyBuild('Broken'), caseId: 'NOT A VALID ID!' } }
    seed([{ build: good }, broken, { nonsense: true }])
    const library = await freshLibrary()
    const state = library.getState()
    expect(state.builds.map((entry) => entry.build.name)).toEqual(['Keep me'])
    expect(state.skipped).toBe(2)
    expect(state.recovered).toBe(true)
    const aside = JSON.parse(
      localStorage.getItem(`speccraft:corrupt:${STORAGE_KEYS.library}:entries`)!,
    ) as unknown[]
    expect(aside).toHaveLength(2)
    expect(JSON.stringify(aside)).toContain('Broken')
  })

  it('does not lose the readable builds when the library is saved again', async () => {
    const good = createEmptyBuild('Keep me')
    seed([{ build: good }, { nonsense: true }])
    const library = await freshLibrary()
    library.getState().save(createEmptyBuild('Second'))
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.library)!) as {
      data: { builds: { build: { name: string } }[] }
    }
    expect(stored.data.builds.map((entry) => entry.build.name).sort()).toEqual([
      'Keep me',
      'Second',
    ])
  })

  it('reports nothing skipped for a healthy library and clears the notice on dismiss', async () => {
    seed([{ build: createEmptyBuild('Fine') }])
    const library = await freshLibrary()
    expect(library.getState().skipped).toBe(0)
    expect(library.getState().recovered).toBe(false)
    seed([{ junk: 1 }])
    const damaged = await freshLibrary()
    expect(damaged.getState().recovered).toBe(true)
    damaged.getState().dismissRecovered()
    expect(damaged.getState().recovered).toBe(false)
    expect(damaged.getState().skipped).toBe(0)
  })

  it('loads a build saved before appearance settings existed, with default appearance', async () => {
    const legacy: Record<string, unknown> = { ...createEmptyBuild('Legacy') }
    delete legacy.appearance
    seed([{ build: legacy }])
    const library = await freshLibrary()
    const [entry] = library.getState().builds
    expect(entry?.build.name).toBe('Legacy')
    expect(entry?.build.appearance.caseColor).toMatch(/^#[0-9a-f]{6}$/i)
    expect(library.getState().skipped).toBe(0)
  })

  it('treats a library written by a newer version as unreadable without overwriting it', async () => {
    localStorage.setItem(STORAGE_KEYS.library, JSON.stringify({ v: 99, data: { builds: [] } }))
    const library = await freshLibrary()
    expect(library.getState().recovered).toBe(true)
    expect(library.getState().builds).toEqual([])
    expect(localStorage.getItem(`speccraft:corrupt:${STORAGE_KEYS.library}`)).toContain('"v":99')
  })

  it('keeps working in memory and reports the error when storage refuses to write', async () => {
    const library = await freshLibrary()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError: quota exceeded')
    })
    try {
      expect(library.getState().save(createEmptyBuild('Too big'))).toBe(true)
      expect(library.getState().builds).toHaveLength(1)
      expect(library.getState().storageError).toMatch(/quota/i)
    } finally {
      spy.mockRestore()
    }
  })
})
