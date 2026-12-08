import { getItem, type CatalogItem } from '../catalog/catalog'
import type { FanZone } from '../catalog/schemas'
import type { Build, PartSlot } from './types'

/** Every installed catalog item, resolved once so the engines never re-query the catalog. */
export interface ResolvedParts {
  case?: CatalogItem<'case'>
  motherboard?: CatalogItem<'motherboard'>
  cpu?: CatalogItem<'cpu'>
  gpu?: CatalogItem<'gpu'>
  psu?: CatalogItem<'psu'>
  cooler?: CatalogItem<'cooler'>
  rams: CatalogItem<'ram'>[]
  storages: CatalogItem<'storage'>[]
  accessories: CatalogItem<'accessory'>[]
  /** Fans keyed by slot id such as `front-0`. */
  fans: Map<string, CatalogItem<'fan'>>
  coolerMount: FanZone | null
}

function defined<T>(value: T | undefined): value is T {
  return value !== undefined
}

export function resolveParts(build: Pick<Build, 'caseId' | 'motherboardId' | 'cpuId' | 'gpuId' | 'psuId' | 'coolerId' | 'ramIds' | 'storageIds' | 'accessoryIds' | 'fans' | 'coolerMount'>): ResolvedParts {
  const fans = new Map<string, CatalogItem<'fan'>>()
  for (const [slot, id] of Object.entries(build.fans)) {
    const fan = getItem('fan', id)
    if (fan) fans.set(slot, fan)
  }
  return {
    case: getItem('case', build.caseId),
    motherboard: getItem('motherboard', build.motherboardId),
    cpu: getItem('cpu', build.cpuId),
    gpu: getItem('gpu', build.gpuId),
    psu: getItem('psu', build.psuId),
    cooler: getItem('cooler', build.coolerId),
    rams: build.ramIds.map((id) => getItem('ram', id)).filter(defined),
    storages: build.storageIds.map((id) => getItem('storage', id)).filter(defined),
    accessories: build.accessoryIds.map((id) => getItem('accessory', id)).filter(defined),
    fans,
    coolerMount: build.coolerMount,
  }
}

export function totalRamModules(parts: ResolvedParts): number {
  return parts.rams.reduce((sum, kit) => sum + kit.modules, 0)
}

export function totalRamGB(parts: ResolvedParts): number {
  return parts.rams.reduce((sum, kit) => sum + kit.modules * kit.capacityPerModuleGB, 0)
}

/** How many parts of the build are installed, used for the progress indicator. */
export const REQUIRED_SLOTS = ['case', 'motherboard', 'cpu', 'ram', 'storage', 'psu', 'cooler'] as const

/** Maps a scene slot to the installed catalog item (undefined when the slot is empty). */
export function itemForSlot(parts: ResolvedParts, slot: PartSlot): CatalogItem | undefined {
  if (slot === 'case' || slot === 'motherboard' || slot === 'cpu' || slot === 'gpu' || slot === 'psu' || slot === 'cooler') {
    return parts[slot]
  }
  const [kind, rest = ''] = slot.split(':')
  if (kind === 'ram') return parts.rams[Number(rest)]
  if (kind === 'storage') return parts.storages[Number(rest)]
  if (kind === 'accessory') return parts.accessories[Number(rest)]
  if (kind === 'fan') return parts.fans.get(rest)
  return undefined
}
