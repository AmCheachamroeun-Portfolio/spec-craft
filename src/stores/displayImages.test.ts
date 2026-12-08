import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyBuild } from '@/features/build/model'
import type { Build } from '@/features/build/types'

const deleted: string[] = []
const copies: [string, string][] = []
let copySucceeds = true

vi.mock('@/lib/imageStore', () => ({
  newImageId: (buildId: string) => `lcd-${buildId.slice(0, 8)}-copy`,
  deleteImage: async (id: string) => void deleted.push(id),
  copyImage: async (from: string, to: string) => {
    copies.push([from, to])
    return copySucceeds
  },
}))

const withImage = (build: Build, imageId: string | undefined): Build => ({
  ...build,
  appearance: {
    ...build.appearance,
    studio: {
      ...build.appearance.studio,
      display: {
        enabled: true,
        mode: 'image',
        text: 'x',
        background: '#000000',
        color: '#ffffff',
        brightness: 0.8,
        imageId,
      },
    },
  },
})

async function stores() {
  vi.resetModules()
  const library = await import('./library')
  const build = await import('./build')
  return { ...library, ...build }
}

beforeEach(() => {
  localStorage.clear()
  deleted.length = 0
  copies.length = 0
  copySucceeds = true
})

describe('LCD display image lifecycle', () => {
  it('deletes the stored image when its only saved build is removed', async () => {
    const { useLibrary } = await stores()
    const saved = withImage(createEmptyBuild('A'), 'lcd-a-1')
    useLibrary.getState().save(saved)
    useLibrary.getState().remove(saved.id)
    expect(deleted).toEqual(['lcd-a-1'])
  })

  it('keeps the image while another saved build still uses it', async () => {
    const { useLibrary } = await stores()
    const first = withImage(createEmptyBuild('A'), 'lcd-shared')
    const second = withImage(createEmptyBuild('B'), 'lcd-shared')
    useLibrary.getState().save(first)
    useLibrary.getState().save(second)
    useLibrary.getState().remove(first.id)
    expect(deleted).toEqual([])
    useLibrary.getState().remove(second.id)
    expect(deleted).toEqual(['lcd-shared'])
  })

  it('keeps the image of a removed saved build while it is the open build', async () => {
    const { useLibrary, useBuild } = await stores()
    const open = withImage(createEmptyBuild('Open'), 'lcd-open')
    useBuild.getState().load(open)
    useLibrary.getState().save(open)
    useLibrary.getState().remove(open.id)
    expect(deleted).toEqual([])
  })

  it('does not delete an image that an undo step or a saved copy can still show', async () => {
    const { useLibrary, useBuild, releaseImage } = await stores()
    const open = withImage(createEmptyBuild('Open'), 'lcd-old')
    useBuild.getState().load(open)
    useLibrary.getState().save(open)
    // Replace the image: the old id is now only reachable through undo and the saved copy.
    useBuild
      .getState()
      .setAppearance((a) => ({
        ...withImage(createEmptyBuild('x'), 'lcd-new').appearance,
        rgb: a.rgb,
      }))
    releaseImage('lcd-old')
    expect(deleted).toEqual([])
    useBuild.getState().undo()
    expect(useBuild.getState().build.appearance.studio?.display?.imageId).toBe('lcd-old')
  })

  it('deletes an image nothing refers to, and ignores an empty id', async () => {
    const { releaseImage } = await stores()
    releaseImage('lcd-orphan')
    releaseImage(undefined)
    expect(deleted).toEqual(['lcd-orphan'])
  })

  it('gives a duplicate its own copy of the image and leaves the original in place', async () => {
    const { useLibrary } = await stores()
    const source = withImage(createEmptyBuild('Src'), 'lcd-src')
    useLibrary.getState().save(source)
    const copyId = useLibrary.getState().duplicate(source.id)!
    const copy = useLibrary.getState().builds.find((e) => e.build.id === copyId)!.build
    expect(copy.appearance.studio?.display?.imageId).not.toBe('lcd-src')
    expect(copies).toEqual([['lcd-src', copy.appearance.studio!.display!.imageId]])
    useLibrary.getState().remove(copyId)
    expect(deleted).toEqual([copy.appearance.studio!.display!.imageId])
    expect(useLibrary.getState().builds[0]!.build.appearance.studio?.display?.imageId).toBe(
      'lcd-src',
    )
  })

  it('does not leave a duplicate pointing at a missing image when the source record is gone', async () => {
    copySucceeds = false
    const { useLibrary } = await stores()
    const source = withImage(createEmptyBuild('Src'), 'lcd-gone')
    useLibrary.getState().save(source)
    const copyId = useLibrary.getState().duplicate(source.id)!
    await vi.waitFor(() => {
      const copy = useLibrary.getState().builds.find((e) => e.build.id === copyId)!.build
      expect(copy.appearance.studio?.display?.imageId).toBeUndefined()
      expect(copy.appearance.studio?.display?.mode).toBe('clock')
    })
    const stored = JSON.parse(localStorage.getItem('speccraft:v1:builds')!) as {
      data: { builds: { build: Build }[] }
    }
    const persisted = stored.data.builds.find((e) => e.build.id === copyId)!.build
    expect(persisted.appearance.studio?.display?.imageId).toBeUndefined()
  })
})
