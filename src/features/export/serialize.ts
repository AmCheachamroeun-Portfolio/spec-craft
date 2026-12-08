import { z } from 'zod'
import { getItem } from '../catalog/catalog'
import { buildSchema, lightingProfileSchema, type Build } from '../build/types'
import { reconcileMounting } from '../build/model'
import { sanitizeText, uid } from '@/lib/utils'

export const EXPORT_APP = 'speccraft'
export const EXPORT_SCHEMA = 1
/** Imports above this size are refused before parsing; real builds are a few kilobytes. */
export const MAX_IMPORT_BYTES = 256 * 1024
export const MAX_SHARE_CHARS = 6000

const envelopeSchema = z.object({
  app: z.literal(EXPORT_APP),
  schema: z.number().int().positive(),
  build: buildSchema,
})

export type ImportError = 'tooLarge' | 'notJson' | 'wrongFormat' | 'newerVersion' | 'invalid'

export interface ImportOk {
  ok: true
  build: Build
  /** Catalog ids in the file that this version of the catalog does not know; they are removed. */
  dropped: string[]
}
export interface ImportFail {
  ok: false
  error: ImportError
}

/**
 * Display images live in this browser's IndexedDB, so a copy of the build that leaves the device (or
 * arrives from elsewhere) cannot refer to one. The display settings themselves are kept.
 */
export function withoutLocalImage(build: Build): Build {
  const display = build.appearance.studio?.display
  if (!display?.imageId) return build
  return {
    ...build,
    appearance: {
      ...build.appearance,
      studio: {
        ...build.appearance.studio,
        display: { ...display, imageId: undefined, mode: display.mode === 'image' ? 'clock' : display.mode },
      },
    },
  }
}

export function toExportJson(build: Build): string {
  return JSON.stringify({ app: EXPORT_APP, schema: EXPORT_SCHEMA, build: withoutLocalImage(build) }, null, 2)
}

/** Removes ids that are not in the catalog, so a build from a different catalog version still opens. */
function reconcile(build: Build): { build: Build; dropped: string[] } {
  const dropped: string[] = []
  const keep = <C extends Parameters<typeof getItem>[0]>(
    category: C,
    id: string | null,
  ): string | null => {
    if (id === null) return null
    if (getItem(category, id)) return id
    dropped.push(id)
    return null
  }
  const keepList = (category: 'ram' | 'storage' | 'accessory', ids: string[]) =>
    ids.filter((id) => keep(category, id) !== null)

  const fans: Build['fans'] = {}
  for (const [slot, id] of Object.entries(build.fans)) if (keep('fan', id)) fans[slot] = id

  return {
    dropped,
    // An untrusted file can name fan slots or a radiator zone the case cannot offer; settle them here.
    build: reconcileMounting({
      ...build,
      caseId: keep('case', build.caseId),
      motherboardId: keep('motherboard', build.motherboardId),
      cpuId: keep('cpu', build.cpuId),
      gpuId: keep('gpu', build.gpuId),
      psuId: keep('psu', build.psuId),
      coolerId: keep('cooler', build.coolerId),
      ramIds: keepList('ram', build.ramIds),
      storageIds: keepList('storage', build.storageIds),
      accessoryIds: keepList('accessory', build.accessoryIds),
      fans,
    }),
  }
}

/** Validates untrusted text as a SpecCraft build. Never throws; never trusts the file's own id. */
export function parseBuildJson(text: string): ImportOk | ImportFail {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, error: 'tooLarge' }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'notJson' }
  }
  if (typeof raw !== 'object' || raw === null || (raw as { app?: unknown }).app !== EXPORT_APP) {
    return { ok: false, error: 'wrongFormat' }
  }
  const schema = (raw as { schema?: unknown }).schema
  if (typeof schema === 'number' && schema > EXPORT_SCHEMA)
    return { ok: false, error: 'newerVersion' }
  const parsed = envelopeSchema.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const { build, dropped } = reconcile(withoutLocalImage(parsed.data.build))
  const now = new Date().toISOString()
  return {
    ok: true,
    dropped,
    build: {
      ...build,
      id: uid(),
      name: sanitizeText(build.name, 80) || 'Imported build',
      updatedAt: now,
    },
  }
}

// --- share links ------------------------------------------------------------------------

const toBase64Url = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const fromBase64Url = (value: string) => {
  const padded =
    value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4)
  return new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)))
}

const compactLighting = z.object({
  parts: z.array(z.string()).max(40),
  profiles: z.array(lightingProfileSchema).max(40),
  zones: z
    .array(z.tuple([z.string(), z.number().int().nonnegative(), z.number().int().nonnegative()]))
    .max(40),
})

/** Compact share payload: the build without ids, timestamps or price overrides. */
export function encodeShare(build: Build): string | null {
  const { id: _id, createdAt: _c, updatedAt: _u, priceOverrides: _p, ...rest } = withoutLocalImage(build)
  void _id
  void _c
  void _u
  void _p
  const encoded = toBase64Url(JSON.stringify(rest))
  if (encoded.length <= MAX_SHARE_CHARS) return encoded
  const studio = rest.appearance.studio
  if (!studio?.zones) return null

  // Keep ordinary links readable by previous versions. Repeated parts and palettes share an index.
  const parts: string[] = []
  type Profile = z.infer<typeof lightingProfileSchema>
  const storedProfiles: Profile[] = []
  const profileIndexes = new Map<string, number>()
  const zones = Object.entries(studio.zones).map(([key, { partId, profile }]) => {
    let partIndex = parts.indexOf(partId)
    if (partIndex < 0) partIndex = parts.push(partId) - 1
    const signature = JSON.stringify(profile)
    let profileIndex = profileIndexes.get(signature)
    if (profileIndex === undefined) {
      profileIndex = storedProfiles.push(profile) - 1
      profileIndexes.set(signature, profileIndex)
    }
    return [key, partIndex, profileIndex]
  })
  const compact = toBase64Url(
    JSON.stringify({
      ...rest,
      appearance: { ...rest.appearance, studio: { ...studio, zones: undefined } },
      studioLightingV1: { parts, profiles: storedProfiles, zones },
    }),
  )
  return compact.length <= MAX_SHARE_CHARS ? compact : null
}

export function decodeShare(value: string): ImportOk | ImportFail {
  if (value.length > MAX_SHARE_CHARS) return { ok: false, error: 'tooLarge' }
  let json: string
  try {
    json = fromBase64Url(value)
  } catch {
    return { ok: false, error: 'notJson' }
  }
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { ok: false, error: 'notJson' }
  }
  if (typeof raw !== 'object' || raw === null) return { ok: false, error: 'wrongFormat' }
  const payload = raw as { studioLightingV1?: unknown; appearance?: Build['appearance'] }
  if (payload.studioLightingV1 !== undefined) {
    const lighting = compactLighting.safeParse(payload.studioLightingV1)
    if (!lighting.success || !payload.appearance?.studio) return { ok: false, error: 'invalid' }
    const { parts, profiles, zones } = lighting.data
    if (zones.some(([, partId, profile]) => !parts[partId] || !profiles[profile]))
      return { ok: false, error: 'invalid' }
    payload.appearance = {
      ...payload.appearance,
      studio: {
        ...payload.appearance.studio,
        zones: Object.fromEntries(
          zones.map(([key, part, profile]) => [
            key,
            { partId: parts[part]!, profile: profiles[profile]! },
          ]),
        ),
      },
    }
  }
  const now = new Date().toISOString()
  const candidate = {
    ...(raw as object),
    id: uid(),
    createdAt: now,
    updatedAt: now,
    priceOverrides: {},
  }
  const parsed = buildSchema.safeParse(candidate)
  if (!parsed.success) return { ok: false, error: 'invalid' }
  const { build, dropped } = reconcile(withoutLocalImage(parsed.data))
  return {
    ok: true,
    dropped,
    build: { ...build, name: sanitizeText(build.name, 80) || 'Shared build' },
  }
}

export function shareUrl(build: Build): string | null {
  const encoded = encodeShare(build)
  if (!encoded) return null
  const url = new URL(window.location.origin + '/builder')
  url.searchParams.set('b', encoded)
  return url.toString()
}

export function fileSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48)
  return slug || 'build'
}
