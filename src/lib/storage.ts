import type { ZodType } from 'zod'

/** Keys are namespaced and versioned so a future breaking change can ship a clean migration. */
export const STORAGE_KEYS = {
  settings: 'speccraft:v1:settings',
  activeBuild: 'speccraft:v1:active-build',
  library: 'speccraft:v1:builds',
  customParts: 'speccraft:v1:custom-parts',
  collection: 'speccraft:v1:collection',
  lightingPresets: 'speccraft:v1:lighting-presets',
  recentColors: 'speccraft:v1:recent-colors',
  lightingFavorites: 'speccraft:v1:lighting-favorites',
  appearanceClipboard: 'speccraft:v1:appearance-clipboard',
} as const

export interface Envelope<T> {
  v: number
  data: T
}

export type ReadResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'empty' }
  | { status: 'recovered'; reason: 'corrupt' | 'invalid' | 'newer' }

type Migration = (data: unknown) => unknown

const memoryFallback = new Map<string, string>()
let persistent: Storage | null | undefined

/** Returns window.localStorage when it works (it can throw in private modes), else null. */
function getStorage(): Storage | null {
  if (persistent !== undefined) return persistent
  try {
    const probe = '__speccraft_probe__'
    window.localStorage.setItem(probe, '1')
    window.localStorage.removeItem(probe)
    persistent = window.localStorage
  } catch {
    persistent = null
  }
  return persistent
}

export function isStoragePersistent(): boolean {
  return getStorage() !== null
}

/** Test hook: forget the cached storage probe so a stubbed storage is picked up. */
export function resetStorageProbe(): void {
  persistent = undefined
  memoryFallback.clear()
}

function rawGet(key: string): string | null {
  const storage = getStorage()
  if (!storage) return memoryFallback.get(key) ?? null
  try {
    return storage.getItem(key)
  } catch {
    return memoryFallback.get(key) ?? null
  }
}

function rawSet(key: string, value: string): void {
  const storage = getStorage()
  if (!storage) {
    memoryFallback.set(key, value)
    return
  }
  storage.setItem(key, value)
}

/** Keeps the unreadable payload under a side key so the user's data is never silently destroyed. */
function quarantine(key: string, raw: string): void {
  try {
    rawSet(`speccraft:corrupt:${key}`, raw.slice(0, 200_000))
  } catch {
    /* nothing more can be done if even the backup does not fit */
  }
}

/** Keeps entries that could not be read next to the main key, so a partial recovery never destroys them. */
export function setAside(key: string, payload: unknown): void {
  try {
    rawSet(`speccraft:corrupt:${key}:entries`, JSON.stringify(payload).slice(0, 200_000))
  } catch {
    /* nothing more can be done if even the backup does not fit */
  }
}

export function readVersioned<T>(
  key: string,
  schema: ZodType<T>,
  version: number,
  migrations: Record<number, Migration> = {},
): ReadResult<T> {
  const raw = rawGet(key)
  if (raw === null) return { status: 'empty' }
  let envelope: unknown
  try {
    envelope = JSON.parse(raw)
  } catch {
    quarantine(key, raw)
    return { status: 'recovered', reason: 'corrupt' }
  }
  if (
    typeof envelope !== 'object' ||
    envelope === null ||
    typeof (envelope as Envelope<unknown>).v !== 'number'
  ) {
    quarantine(key, raw)
    return { status: 'recovered', reason: 'invalid' }
  }
  let { v, data } = envelope as Envelope<unknown>
  if (v > version) {
    quarantine(key, raw)
    return { status: 'recovered', reason: 'newer' }
  }
  try {
    while (v < version) {
      const migrate = migrations[v]
      if (!migrate) throw new Error(`no migration from v${v}`)
      data = migrate(data)
      v += 1
    }
  } catch {
    quarantine(key, raw)
    return { status: 'recovered', reason: 'invalid' }
  }
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    quarantine(key, raw)
    return { status: 'recovered', reason: 'invalid' }
  }
  return { status: 'ok', data: parsed.data }
}

export type WriteResult = { ok: true } | { ok: false; error: string }

export function writeVersioned<T>(key: string, version: number, data: T): WriteResult {
  try {
    rawSet(key, JSON.stringify({ v: version, data } satisfies Envelope<T>))
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'storage write failed' }
  }
}

export function removeKey(key: string): void {
  try {
    getStorage()?.removeItem(key)
  } catch {
    /* ignore */
  }
  memoryFallback.delete(key)
}
