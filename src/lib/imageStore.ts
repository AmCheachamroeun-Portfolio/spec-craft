/**
 * Local image storage for the AIO display. Images stay in this browser's IndexedDB and never leave
 * it. Builds only keep a short id, so LocalStorage and share links stay small.
 */
const DB = 'speccraft-images'
const STORE = 'images'
const VERSION = 1

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024
export const IMAGE_EDGE = 256

export type ImageError = 'type' | 'size' | 'decode' | 'storage'
export type ImageResult = { ok: true } | { ok: false; error: ImageError }

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'))
    const request = indexedDB.open(DB, VERSION)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('open failed'))
  })
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = work(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = () => reject(transaction.error ?? new Error('transaction failed'))
      transaction.onabort = () => reject(transaction.error ?? new Error('transaction aborted'))
    })
  } finally {
    db.close()
  }
}

/** A fresh id per upload, so replacing an image never shows a stale cached bitmap. */
export const newImageId = (buildId: string) =>
  `lcd-${buildId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'build'}-${Date.now().toString(36)}`

/** Validates, shrinks to a square thumbnail-sized WebP and stores it. */
export async function saveImage(id: string, file: File): Promise<ImageResult> {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return { ok: false, error: 'type' }
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: 'size' }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return { ok: false, error: 'decode' }
  }
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = IMAGE_EDGE
    const context = canvas.getContext('2d')
    if (!context) return { ok: false, error: 'decode' }
    // Cover-fit: crop the longer edge so the circular display is filled.
    const edge = Math.min(bitmap.width, bitmap.height)
    context.drawImage(
      bitmap,
      (bitmap.width - edge) / 2,
      (bitmap.height - edge) / 2,
      edge,
      edge,
      0,
      0,
      IMAGE_EDGE,
      IMAGE_EDGE,
    )
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86))
    if (!blob) return { ok: false, error: 'decode' }
    await run('readwrite', (store) => store.put(blob, id))
    return { ok: true }
  } catch {
    return { ok: false, error: 'storage' }
  } finally {
    bitmap.close()
  }
}

export async function loadImage(id: string): Promise<ImageBitmap | null> {
  try {
    const blob = await run<Blob | undefined>('readonly', (store) => store.get(id))
    return blob ? await createImageBitmap(blob) : null
  } catch {
    return null
  }
}

export async function deleteImage(id: string): Promise<void> {
  try {
    await run('readwrite', (store) => store.delete(id))
  } catch {
    /* nothing stored, or storage is unavailable */
  }
}

/** Stores a second copy under a new id, so duplicated builds never share (and never delete) one image. */
export async function copyImage(fromId: string, toId: string): Promise<boolean> {
  try {
    const blob = await run<Blob | undefined>('readonly', (store) => store.get(fromId))
    if (!blob) return false
    await run('readwrite', (store) => store.put(blob, toId))
    return true
  } catch {
    return false
  }
}
