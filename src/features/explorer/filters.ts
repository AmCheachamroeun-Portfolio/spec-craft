import type { CatalogItem } from '@/features/catalog/catalog'
import type { Category } from '@/features/catalog/schemas'

/**
 * Specification filters for the Explorer. Each filter reads one published value from a part. A part
 * whose value is not recorded never matches an active filter, so "unknown" is not shown as a match.
 */
export type FilterDef =
  | { key: string; kind: 'select'; read: (item: CatalogItem) => string[] }
  | { key: string; kind: 'min' | 'max'; unit: string; read: (item: CatalogItem) => number | null }

const asItem = <C extends Category>(item: CatalogItem, category: C) =>
  item.category === category ? (item as Extract<CatalogItem, { category: C }>) : null

export const FILTERS: Record<Category, FilterDef[]> = {
  cpu: [
    { key: 'socket', kind: 'select', read: (i) => (asItem(i, 'cpu') ? [asItem(i, 'cpu')!.socket] : []) },
    { key: 'memoryTypes', kind: 'select', read: (i) => asItem(i, 'cpu')?.memoryTypes ?? [] },
    { key: 'cores', kind: 'min', unit: '', read: (i) => asItem(i, 'cpu')?.cores ?? null },
    { key: 'tdp', kind: 'max', unit: 'W', read: (i) => asItem(i, 'cpu')?.tdpW ?? null },
    { key: 'integratedGraphics', kind: 'select', read: (i) => (asItem(i, 'cpu') ? [asItem(i, 'cpu')!.integratedGraphics ? 'yes' : 'no'] : []) },
  ],
  motherboard: [
    { key: 'socket', kind: 'select', read: (i) => (asItem(i, 'motherboard') ? [asItem(i, 'motherboard')!.socket] : []) },
    { key: 'formFactor', kind: 'select', read: (i) => (asItem(i, 'motherboard') ? [asItem(i, 'motherboard')!.formFactor] : []) },
    { key: 'memoryType', kind: 'select', read: (i) => (asItem(i, 'motherboard') ? [asItem(i, 'motherboard')!.memoryType] : []) },
    { key: 'chipset', kind: 'select', read: (i) => (asItem(i, 'motherboard') ? [asItem(i, 'motherboard')!.chipset] : []) },
    { key: 'm2Slots', kind: 'min', unit: '', read: (i) => asItem(i, 'motherboard')?.m2Slots ?? null },
  ],
  gpu: [
    { key: 'vendor', kind: 'select', read: (i) => (asItem(i, 'gpu') ? [asItem(i, 'gpu')!.vendor] : []) },
    { key: 'memory', kind: 'min', unit: 'GB', read: (i) => asItem(i, 'gpu')?.memoryGB ?? null },
    { key: 'length', kind: 'max', unit: 'mm', read: (i) => asItem(i, 'gpu')?.lengthMm ?? null },
    { key: 'tgp', kind: 'max', unit: 'W', read: (i) => asItem(i, 'gpu')?.tgpW ?? null },
  ],
  ram: [
    { key: 'memoryType', kind: 'select', read: (i) => (asItem(i, 'ram') ? [asItem(i, 'ram')!.memoryType] : []) },
    {
      key: 'capacity',
      kind: 'min',
      unit: 'GB',
      read: (i) => {
        const r = asItem(i, 'ram')
        return r ? r.modules * r.capacityPerModuleGB : null
      },
    },
    { key: 'speed', kind: 'min', unit: 'MT/s', read: (i) => asItem(i, 'ram')?.speedMTs ?? null },
    { key: 'height', kind: 'max', unit: 'mm', read: (i) => asItem(i, 'ram')?.heightMm ?? null },
  ],
  storage: [
    { key: 'storageType', kind: 'select', read: (i) => (asItem(i, 'storage') ? [asItem(i, 'storage')!.storageType] : []) },
    { key: 'interface', kind: 'select', read: (i) => (asItem(i, 'storage') ? [asItem(i, 'storage')!.interface] : []) },
    { key: 'capacity', kind: 'min', unit: 'GB', read: (i) => asItem(i, 'storage')?.capacityGB ?? null },
  ],
  psu: [
    { key: 'formFactor', kind: 'select', read: (i) => (asItem(i, 'psu') ? [asItem(i, 'psu')!.formFactor] : []) },
    { key: 'efficiency', kind: 'select', read: (i) => (asItem(i, 'psu') ? [asItem(i, 'psu')!.efficiency] : []) },
    { key: 'modular', kind: 'select', read: (i) => (asItem(i, 'psu') ? [asItem(i, 'psu')!.modular] : []) },
    { key: 'wattage', kind: 'min', unit: 'W', read: (i) => asItem(i, 'psu')?.wattage ?? null },
  ],
  case: [
    { key: 'formFactors', kind: 'select', read: (i) => asItem(i, 'case')?.formFactors ?? [] },
    { key: 'maxGpuLength', kind: 'min', unit: 'mm', read: (i) => asItem(i, 'case')?.maxGpuLengthMm ?? null },
    { key: 'maxCoolerHeight', kind: 'min', unit: 'mm', read: (i) => asItem(i, 'case')?.maxCoolerHeightMm ?? null },
    {
      key: 'volume',
      kind: 'max',
      unit: 'L',
      read: (i) => {
        const c = asItem(i, 'case')
        return c ? Math.round((c.widthMm * c.heightMm * c.depthMm) / 1_000_000) : null
      },
    },
  ],
  cooler: [
    { key: 'coolerType', kind: 'select', read: (i) => (asItem(i, 'cooler') ? [asItem(i, 'cooler')!.coolerType] : []) },
    { key: 'sockets', kind: 'select', read: (i) => asItem(i, 'cooler')?.sockets ?? [] },
    { key: 'height', kind: 'max', unit: 'mm', read: (i) => asItem(i, 'cooler')?.heightMm ?? null },
    { key: 'radiator', kind: 'min', unit: 'mm', read: (i) => asItem(i, 'cooler')?.radiatorSizeMm ?? null },
  ],
  fan: [
    { key: 'size', kind: 'select', read: (i) => (asItem(i, 'fan') ? [String(asItem(i, 'fan')!.sizeMm)] : []) },
    { key: 'maxRpm', kind: 'min', unit: 'RPM', read: (i) => asItem(i, 'fan')?.maxRpm ?? null },
  ],
  accessory: [],
}

export type FilterValues = Record<string, string>

/** True when the part satisfies every active filter value. Empty strings mean "not set". */
export function matchesFilters(item: CatalogItem, defs: readonly FilterDef[], values: FilterValues): boolean {
  for (const def of defs) {
    const wanted = values[def.key]
    if (!wanted) continue
    if (def.kind === 'select') {
      if (!def.read(item).includes(wanted)) return false
      continue
    }
    const limit = Number(wanted)
    if (!Number.isFinite(limit)) continue
    const actual = def.read(item)
    if (actual === null) return false
    if (def.kind === 'min' ? actual < limit : actual > limit) return false
  }
  return true
}

/** The distinct values a select filter offers, in the order they first appear. */
export function selectOptions(items: readonly CatalogItem[], def: FilterDef): string[] {
  if (def.kind !== 'select') return []
  return [...new Set(items.flatMap((i) => def.read(i)))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
}

export interface SortSpec {
  key: string
  read: (item: CatalogItem) => number | null
}

/** One headline specification per category, offered as an extra sort order. */
export const SPEC_SORT: Partial<Record<Category, SortSpec>> = {
  cpu: { key: 'cores', read: (i) => asItem(i, 'cpu')?.cores ?? null },
  gpu: { key: 'memory', read: (i) => asItem(i, 'gpu')?.memoryGB ?? null },
  ram: { key: 'capacity', read: (i) => { const r = asItem(i, 'ram'); return r ? r.modules * r.capacityPerModuleGB : null } },
  storage: { key: 'capacity', read: (i) => asItem(i, 'storage')?.capacityGB ?? null },
  psu: { key: 'wattage', read: (i) => asItem(i, 'psu')?.wattage ?? null },
  motherboard: { key: 'm2Slots', read: (i) => asItem(i, 'motherboard')?.m2Slots ?? null },
  case: { key: 'maxGpuLength', read: (i) => asItem(i, 'case')?.maxGpuLengthMm ?? null },
  cooler: { key: 'height', read: (i) => asItem(i, 'cooler')?.heightMm ?? null },
  fan: { key: 'maxRpm', read: (i) => asItem(i, 'fan')?.maxRpm ?? null },
}
