import type { Build } from '@/features/build/types'

export const THUMBNAIL_MAX_CHARS = 14_000

/** Fields that affect the snapshot, independent of the build name, pricing and save date. */
export function thumbnailSignature(build: Build): string {
  const sorted = (slots: Build['fans'] | Build['fanFlips']) =>
    Object.entries(slots).sort(([a], [b]) => a.localeCompare(b))
  return JSON.stringify([
    build.caseId,
    build.motherboardId,
    build.cpuId,
    build.gpuId,
    build.ramIds,
    build.storageIds,
    build.psuId,
    build.coolerId,
    build.coolerMount,
    sorted(build.fans),
    sorted(build.fanFlips),
    build.accessoryIds,
    build.appearance,
  ])
}

type Capture = (build: Build) => Promise<string | null>
let capture: Capture | null = null

export function registerThumbnailCapture(next: Capture): () => void {
  capture = next
  return () => {
    if (capture === next) capture = null
  }
}

export function captureThumbnail(build: Build): Promise<string | null> {
  return capture?.(build) ?? Promise.resolve(null)
}
