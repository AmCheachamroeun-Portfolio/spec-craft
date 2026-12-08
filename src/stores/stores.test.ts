import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyBuild } from '@/features/build/model'
import { STORAGE_KEYS } from '@/lib/storage'
import { need } from '@/test-helpers'

const loadedStores: { flushBuildSave: () => void }[] = []

/** Loads a fresh copy of the build store, so each test sees its own localStorage at start-up. */
async function freshStore() {
  vi.resetModules()
  const store = await import('./build')
  loadedStores.push(store)
  return store
}

afterEach(() => {
  // Finish debounced saves before the next test seeds its own storage.
  for (const store of loadedStores.splice(0)) {
    store.flushBuildSave()
    window.removeEventListener('pagehide', store.flushBuildSave)
  }
})

describe('build store: editing and history', () => {
  beforeEach(() => localStorage.clear())

  it('installs, replaces and removes parts, and undo/redo walk the same path', async () => {
    const { useBuild } = await freshStore()
    const s = useBuild.getState()
    s.install(need('motherboard', 'msi-b550m-pro-vdh-wifi'))
    s.install(need('cpu', 'amd-ryzen-5-5600'))
    s.install(need('cpu', 'amd-ryzen-7-5800x3d'))
    expect(useBuild.getState().build.cpuId).toBe('amd-ryzen-7-5800x3d')

    useBuild.getState().remove('cpu')
    expect(useBuild.getState().build.cpuId).toBeNull()

    useBuild.getState().undo()
    expect(useBuild.getState().build.cpuId).toBe('amd-ryzen-7-5800x3d')
    useBuild.getState().undo()
    expect(useBuild.getState().build.cpuId).toBe('amd-ryzen-5-5600')
    useBuild.getState().redo()
    expect(useBuild.getState().build.cpuId).toBe('amd-ryzen-7-5800x3d')
    expect(useBuild.getState().history.future).toHaveLength(1)
  })

  it('does not record a no-op (a fifth memory kit changes nothing)', async () => {
    const { useBuild } = await freshStore()
    const kit = need('ram', 'kingston-fury-beast-16gb-ddr5-5600')
    for (let i = 0; i < 4; i += 1) useBuild.getState().install(kit)
    const depth = useBuild.getState().history.past.length
    useBuild.getState().install(kit)
    expect(useBuild.getState().build.ramIds).toHaveLength(4)
    expect(useBuild.getState().history.past).toHaveLength(depth)
  })

  it('undoes clearing the build and keeps the whole parts list intact', async () => {
    const { useBuild } = await freshStore()
    useBuild.getState().install(need('cpu', 'amd-ryzen-5-5600'))
    useBuild.getState().install(need('psu', 'seasonic-focus-gx-750'))
    useBuild.getState().clearAll()
    expect(useBuild.getState().build.cpuId).toBeNull()
    useBuild.getState().undo()
    expect(useBuild.getState().build.cpuId).toBe('amd-ryzen-5-5600')
    expect(useBuild.getState().build.psuId).toBe('seasonic-focus-gx-750')
  })

  it('switches the case without losing other parts and without leaving a stale radiator mount', async () => {
    const { useBuild } = await freshStore()
    const s = useBuild.getState()
    s.install(need('cpu', 'amd-ryzen-5-5600'))
    s.install(need('cooler', 'corsair-icue-h100i-elite-capellix-xt'))
    const mountBefore = useBuild.getState().build.coolerMount
    expect(mountBefore).not.toBeNull()
    s.install(need('case', 'cooler-master-masterbox-q300l'))
    const after = useBuild.getState().build
    expect(after.cpuId).toBe('amd-ryzen-5-5600')
    expect(after.caseId).toBe('cooler-master-masterbox-q300l')
    // Either a valid mount in the new case or none; never the zone of the old case if unsupported.
    if (after.coolerMount !== null) {
      const zone = need('case', 'cooler-master-masterbox-q300l').fanZones[after.coolerMount]
      expect(zone?.radiators.includes(240)).toBe(true)
    }
  })

  it('collapses rapid price edits into a single undo step', async () => {
    const { useBuild } = await freshStore()
    useBuild.getState().install(need('cpu', 'amd-ryzen-5-5600'))
    const depth = useBuild.getState().history.past.length
    for (const value of [10, 20, 30, 40]) useBuild.getState().setPrice('amd-ryzen-5-5600', value)
    expect(useBuild.getState().history.past).toHaveLength(depth + 1)
    useBuild.getState().undo()
    expect(useBuild.getState().build.priceOverrides['amd-ryzen-5-5600']).toBeUndefined()
  })

  it('opening another build resets the history', async () => {
    const { useBuild } = await freshStore()
    useBuild.getState().install(need('cpu', 'amd-ryzen-5-5600'))
    useBuild.getState().load(createEmptyBuild('Other'))
    expect(useBuild.getState().history.past).toHaveLength(0)
    useBuild.getState().undo()
    expect(useBuild.getState().build.name).toBe('Other')
  })
})

describe('build store: persistence and recovery', () => {
  beforeEach(() => localStorage.clear())

  it('restores the last active build after a reload', async () => {
    const first = await freshStore()
    first.useBuild.getState().install(need('cpu', 'amd-ryzen-5-5600'))
    first.flushBuildSave()
    const second = await freshStore()
    expect(second.useBuild.getState().build.cpuId).toBe('amd-ryzen-5-5600')
    expect(second.useBuild.getState().recovered).toBe(false)
    // History is session-only.
    expect(second.useBuild.getState().history.past).toHaveLength(0)
  })

  it('recovers from corrupted storage with a fresh build and keeps the broken payload aside', async () => {
    localStorage.setItem(STORAGE_KEYS.activeBuild, '{"v":1,"data":{"build":')
    const { useBuild } = await freshStore()
    expect(useBuild.getState().recovered).toBe(true)
    expect(useBuild.getState().build.caseId).not.toBeNull()
    expect(localStorage.getItem(`speccraft:corrupt:${STORAGE_KEYS.activeBuild}`)).toContain(
      '"build":',
    )
  })

  it('recovers from a stored build that no longer matches the schema', async () => {
    localStorage.setItem(
      STORAGE_KEYS.activeBuild,
      JSON.stringify({ v: 1, data: { build: { id: 1 } } }),
    )
    const { useBuild } = await freshStore()
    expect(useBuild.getState().recovered).toBe(true)
  })

  it('recovers from data written by a newer app version instead of overwriting it silently', async () => {
    localStorage.setItem(STORAGE_KEYS.activeBuild, JSON.stringify({ v: 99, data: {} }))
    const { useBuild } = await freshStore()
    expect(useBuild.getState().recovered).toBe(true)
    expect(localStorage.getItem(`speccraft:corrupt:${STORAGE_KEYS.activeBuild}`)).not.toBeNull()
  })
})

describe('saved build thumbnails', () => {
  beforeEach(() => localStorage.clear())

  it('keeps legacy thumbnails through metadata edits and ignores a capture of superseded hardware', async () => {
    vi.resetModules()
    const { useLibrary } = await import('./library')
    const library = useLibrary.getState()
    const build = createEmptyBuild('Original')
    const legacy = 'data:image/png;base64,bGVnYWN5'
    const snapshot = 'data:image/webp;base64,c25hcHNob3Q='

    library.save(build, legacy)
    library.rename(build.id, 'Renamed')
    expect(useLibrary.getState().builds[0]?.thumbnail).toBe(legacy)

    const changed = { ...build, name: 'Renamed', cpuId: 'amd-ryzen-5-7600' }
    library.save(changed)
    library.setThumbnail(build, snapshot)
    expect(useLibrary.getState().builds[0]?.thumbnail).toBeUndefined()

    library.setThumbnail(changed, snapshot)
    expect(useLibrary.getState().builds[0]?.thumbnail).toBe(snapshot)
  })
})
