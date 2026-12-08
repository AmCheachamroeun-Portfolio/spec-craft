import accessoriesRaw from './data/accessories.json'
import casesRaw from './data/cases.json'
import coolersRaw from './data/coolers.json'
import cpusRaw from './data/cpus.json'
import fansRaw from './data/fans.json'
import gpusRaw from './data/gpus.json'
import manufacturersRaw from './data/manufacturers.json'
import motherboardsRaw from './data/motherboards.json'
import psusRaw from './data/psus.json'
import ramRaw from './data/ram.json'
import storageRaw from './data/storage.json'
import { z } from 'zod'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'
import {
  CATEGORIES,
  componentSchema,
  manufacturersSchema,
  type Category,
  type CategoryMap,
  type Component,
} from './schemas'

/** Catalog item after validation, enriched with the reference link. */
export type CatalogItem<C extends Category = Category> = CategoryMap[C] & {
  referenceUrl: string
  /** `product` for a deep link, `manufacturer` when only the manufacturer site is known. */
  referenceUrlKind: 'product' | 'manufacturer'
}

export interface Catalog {
  items: readonly CatalogItem[]
  byId: ReadonlyMap<string, CatalogItem>
  byCategory: { [C in Category]: readonly CatalogItem<C>[] }
}

export interface CatalogFiles {
  files: Record<string, unknown>
  manufacturers: unknown
}

export interface CatalogResult {
  catalog: Catalog | null
  errors: string[]
}

interface RawFile {
  schemaVersion: number
  items: unknown[]
}

function isRawFile(value: unknown): value is RawFile {
  return (
    typeof value === 'object' &&
    value !== null &&
    'items' in value &&
    Array.isArray((value as RawFile).items)
  )
}

/** Cross-field checks that a per-item schema cannot express. */
function crossChecks(item: Component): string[] {
  const errors: string[] = []
  const at = `${item.category}:${item.id}`
  // "Verified" has to be backed by a recorded source, date and model number; it is never implied.
  if (item.verification === 'verified') {
    if (!item.specSource) errors.push(`${at} is marked verified but has no specSource`)
    if (!item.lastVerified) errors.push(`${at} is marked verified but has no lastVerified date`)
    if (!item.modelNumber) errors.push(`${at} is marked verified but has no modelNumber`)
  }
  if (item.verification !== 'unverified' && !item.specSource)
    errors.push(`${at} claims ${item.verification} specifications but has no specSource`)
  if (item.category === 'cooler') {
    if (item.coolerType === 'air' && item.heightMm === undefined)
      errors.push(`${at} air coolers need heightMm`)
    if (item.coolerType === 'aio' && item.radiatorSizeMm === undefined)
      errors.push(`${at} AIO coolers need radiatorSizeMm`)
    if (item.coolerType === 'aio' && item.model.builder !== 'aio-radiator')
      errors.push(`${at} AIO coolers must use the aio-radiator model`)
  }
  if (item.category === 'cpu') {
    for (const type of item.memoryTypes)
      if (item.officialMemorySpeedMTs[type] === undefined)
        errors.push(`${at} is missing an official memory speed for ${type}`)
    if (item.threads < item.cores) errors.push(`${at} has fewer threads than cores`)
    if (item.maxPowerW < item.tdpW) errors.push(`${at} maxPowerW is below tdpW`)
  }
  if (item.category === 'motherboard' && item.supportedCpuFamilies) {
    for (const family of item.biosUpdateFamilies)
      if (!item.supportedCpuFamilies.includes(family))
        errors.push(`${at} lists a BIOS-update family that is not in supportedCpuFamilies`)
  }
  if (item.category === 'storage') {
    if (item.interface === 'nvme' && item.formFactor !== 'm2-2280')
      errors.push(`${at} NVMe drives must use the m2-2280 form factor`)
    if (item.interface === 'sata' && item.formFactor === 'm2-2280')
      errors.push(`${at} SATA drives cannot use the m2-2280 form factor`)
  }
  if (item.category === 'case') {
    for (const [zone, spec] of Object.entries(item.fanZones))
      if (spec && spec.radiators.some((r) => r > spec.span))
        errors.push(`${at} ${zone} zone lists a radiator longer than its span`)
  }
  return errors
}

/** Validates raw catalog JSON and builds the lookup tables. Never throws. */
export function validateCatalog({ files, manufacturers }: CatalogFiles): CatalogResult {
  const errors: string[] = []
  const manufacturerParse = manufacturersSchema.safeParse(manufacturers)
  if (!manufacturerParse.success) {
    return { catalog: null, errors: ['manufacturers.json is malformed'] }
  }
  const sites = manufacturerParse.data
  const parsed: CatalogItem[] = []
  const seen = new Set<string>()

  for (const [fileName, raw] of Object.entries(files)) {
    if (!isRawFile(raw)) {
      errors.push(`${fileName}: expected an object with an items array`)
      continue
    }
    raw.items.forEach((entry, index) => {
      const result = componentSchema.safeParse(entry)
      if (!result.success) {
        const issue = result.error.issues[0]
        errors.push(`${fileName}[${index}]: ${issue?.path.join('.') ?? ''} ${issue?.message ?? ''}`)
        return
      }
      const item = result.data
      if (seen.has(item.id)) {
        errors.push(`${fileName}: duplicate id "${item.id}"`)
        return
      }
      seen.add(item.id)
      errors.push(...crossChecks(item))
      const site = sites[item.manufacturer]
      if (!site && !item.productUrl) {
        errors.push(`${item.id}: manufacturer "${item.manufacturer}" has no website entry`)
        return
      }
      parsed.push({
        ...item,
        referenceUrl: item.productUrl ?? site?.website ?? '',
        referenceUrlKind: item.productUrl ? 'product' : 'manufacturer',
      } as CatalogItem)
    })
  }

  if (errors.length > 0) return { catalog: null, errors }

  const byId = new Map(parsed.map((item) => [item.id, item]))
  const byCategory = Object.fromEntries(
    CATEGORIES.map((category) => [category, parsed.filter((item) => item.category === category)]),
  ) as unknown as Catalog['byCategory']
  return { catalog: { items: parsed, byId, byCategory }, errors }
}

export const rawCatalogFiles: CatalogFiles = {
  files: {
    'cases.json': casesRaw,
    'motherboards.json': motherboardsRaw,
    'cpus.json': cpusRaw,
    'gpus.json': gpusRaw,
    'ram.json': ramRaw,
    'storage.json': storageRaw,
    'psus.json': psusRaw,
    'coolers.json': coolersRaw,
    'fans.json': fansRaw,
    'accessories.json': accessoriesRaw,
  },
  manufacturers: manufacturersRaw,
}

function loadCatalog(): Catalog {
  const { catalog, errors } = validateCatalog(rawCatalogFiles)
  if (!catalog) {
    throw new Error(`Hardware catalog failed validation:\n${errors.join('\n')}`)
  }
  return catalog
}

export const catalog: Catalog = loadCatalog()

// --- Custom parts -------------------------------------------------------------------------------
// Parts the person enters themselves. They live in this browser only, are never part of the curated
// catalog, are never chosen by the planner, and always read as unverified.

export const MAX_CUSTOM_PARTS = 60
export const CUSTOM_ID_PREFIX = 'custom-'

const customById = new Map<string, CatalogItem>()
const customListeners = new Set<() => void>()
let customVersion = 0

export type ItemParse = { ok: true; item: CatalogItem } | { ok: false; errors: string[] }

/** Validates one raw item against the catalog schema and its cross-field rules. */
export function parseCatalogItem(raw: unknown): ItemParse {
  const result = componentSchema.safeParse(raw)
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.slice(0, 5).map((i) => `${i.path.join('.')} ${i.message}`.trim()),
    }
  }
  const item = result.data
  const errors = crossChecks(item)
  if (errors.length > 0) return { ok: false, errors }
  const site = (manufacturersRaw as Record<string, { website: string }>)[item.manufacturer]
  return {
    ok: true,
    item: {
      ...item,
      referenceUrl: item.productUrl ?? site?.website ?? '',
      referenceUrlKind: item.productUrl ? 'product' : 'manufacturer',
    } as CatalogItem,
  }
}

const storedCustomSchema = z.object({ items: z.array(z.unknown()).max(MAX_CUSTOM_PARTS) })

function notifyCustom(): void {
  customVersion += 1
  for (const listener of customListeners) listener()
}

function persistCustom(): void {
  const items = [...customById.values()].map((item) => {
    const raw: Record<string, unknown> = { ...item }
    delete raw.referenceUrl
    delete raw.referenceUrlKind
    return raw
  })
  writeVersioned(STORAGE_KEYS.customParts, 1, { items })
}

function loadStoredCustom(): void {
  const stored = readVersioned(STORAGE_KEYS.customParts, storedCustomSchema, 1)
  if (stored.status !== 'ok') return
  for (const raw of stored.data.items) {
    const parsed = parseCatalogItem(raw)
    if (parsed.ok && parsed.item.custom && parsed.item.id.startsWith(CUSTOM_ID_PREFIX) && !catalog.byId.has(parsed.item.id))
      customById.set(parsed.item.id, parsed.item)
  }
}
loadStoredCustom()

/** Saves a custom part. Forces the custom markers so an entered part can never claim to be verified. */
export function saveCustomItem(raw: unknown): ItemParse {
  const base = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const id = typeof base.id === 'string' ? base.id : ''
  if (!id.startsWith(CUSTOM_ID_PREFIX) || catalog.byId.has(id))
    return { ok: false, errors: ['id must start with "custom-" and must not reuse a catalog id'] }
  if (!customById.has(id) && customById.size >= MAX_CUSTOM_PARTS)
    return { ok: false, errors: [`at most ${MAX_CUSTOM_PARTS} custom parts can be stored`] }
  const parsed = parseCatalogItem({
    ...base,
    custom: true,
    verification: 'unverified',
    specSource: null,
    lastVerified: null,
    modelNumber: base.modelNumber ?? null,
  })
  if (!parsed.ok) return parsed
  customById.set(parsed.item.id, parsed.item)
  persistCustom()
  notifyCustom()
  return parsed
}

export function deleteCustomItem(id: string): void {
  if (!customById.delete(id)) return
  persistCustom()
  notifyCustom()
}

export function listCustomItems(): readonly CatalogItem[] {
  return [...customById.values()]
}

export function subscribeCustom(listener: () => void): () => void {
  customListeners.add(listener)
  return () => customListeners.delete(listener)
}

export function getCustomVersion(): number {
  return customVersion
}

/** Looks up a part in any category, curated or custom. */
export function getAnyItem(id: string | null | undefined): CatalogItem | undefined {
  if (!id) return undefined
  return catalog.byId.get(id) ?? customById.get(id)
}

export function getItem<C extends Category>(
  category: C,
  id: string | null | undefined,
): CatalogItem<C> | undefined {
  if (!id) return undefined
  const item = catalog.byId.get(id) ?? customById.get(id)
  return item && item.category === category ? (item as unknown as CatalogItem<C>) : undefined
}

/** Curated catalog parts only. The planner, upgrade tools and alternatives use this, never custom parts. */
export function listItems<C extends Category>(category: C): readonly CatalogItem<C>[] {
  return catalog.byCategory[category]
}

/** Curated parts followed by the person's own custom parts, for browsing and choosing by hand. */
export function listAllItems<C extends Category>(category: C): readonly CatalogItem<C>[] {
  const custom = [...customById.values()].filter((item) => item.category === category) as unknown as CatalogItem<C>[]
  return custom.length === 0 ? catalog.byCategory[category] : [...catalog.byCategory[category], ...custom]
}
