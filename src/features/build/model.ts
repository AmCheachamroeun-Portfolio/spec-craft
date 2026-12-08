import { getItem, type CatalogItem } from '../catalog/catalog'
import type { FanZone } from '../catalog/schemas'
import { uid } from '@/lib/utils'
import { DEFAULT_APPEARANCE } from './appearancePresets'
import { firstRadiatorZone, slotIndex, slotZone, zoneSlots, zoneSupportsRadiator } from './mounting'
import type { Appearance, Build, PartSlot } from './types'

export const MAX_RAM_KITS = 4
export const MAX_STORAGE = 10
export const MAX_ACCESSORIES = 4

export const DEFAULT_CASE_ID = 'corsair-4000d-airflow'

/** A new build starts with an empty case, as the builder is meant to feel like assembling from scratch. */
export function createEmptyBuild(
  name = 'New build',
  appearance: Appearance = DEFAULT_APPEARANCE,
  caseId: string | null = DEFAULT_CASE_ID,
): Build {
  const now = new Date().toISOString()
  return {
    id: uid(),
    name,
    createdAt: now,
    updatedAt: now,
    caseId,
    motherboardId: null,
    cpuId: null,
    gpuId: null,
    ramIds: [],
    storageIds: [],
    psuId: null,
    coolerId: null,
    coolerMount: null,
    fans: {},
    fanFlips: {},
    accessoryIds: [],
    priceOverrides: {},
    budgetUsd: null,
    appearance: structuredClone(appearance),
  }
}

export function touch(build: Build): Build {
  return { ...build, updatedAt: new Date().toISOString() }
}

export function radiatorOccupiesSlot(build: Build, slot: string, size: number): boolean {
  const cooler = getItem('cooler', build.coolerId)
  return Boolean(build.coolerMount && slotZone(slot) === build.coolerMount &&
    cooler?.coolerType === 'aio' && cooler.radiatorSizeMm && slotIndex(slot) * size < cooler.radiatorSizeMm)
}

export function canMountFan(build: Build, slot: string, fan: CatalogItem<'fan'>): boolean {
  const pcCase = getItem('case', build.caseId)
  const zone = slotZone(slot)
  if (!pcCase || !zoneSlots(pcCase, zone, fan.sizeMm).some((candidate) => candidate.id === slot)) return false
  if (radiatorOccupiesSlot(build, slot, fan.sizeMm)) return false
  return Object.entries(build.fans).every(([other, id]) =>
    other === slot || slotZone(other) !== zone || getItem('fan', id)?.sizeMm === fan.sizeMm)
}

export function setRadiatorMount(build: Build, zone: FanZone): Build {
  const pcCase = getItem('case', build.caseId)
  const cooler = getItem('cooler', build.coolerId)
  if (!pcCase || cooler?.coolerType !== 'aio' || !cooler.radiatorSizeMm ||
    !zoneSupportsRadiator(pcCase, zone, cooler.radiatorSizeMm) || build.coolerMount === zone) return build
  return touch(clearRadiatorSlots({ ...build, coolerMount: zone }))
}

/** Drops case fans that overlap the selected radiator. */
function clearRadiatorSlots(build: Build): Build {
  const fans = { ...build.fans }
  const fanFlips = { ...build.fanFlips }
  for (const [slot, id] of Object.entries(fans)) {
    const fan = getItem('fan', id)
    if (fan && radiatorOccupiesSlot(build, slot, fan.sizeMm)) {
      delete fans[slot]
      delete fanFlips[slot]
    }
  }
  return { ...build, fans, fanFlips }
}

/** Keeps the radiator mount consistent with the selected case and cooler. */
function reconcileCooler(build: Build): Build {
  const cooler = getItem('cooler', build.coolerId)
  if (!cooler || cooler.coolerType !== 'aio' || cooler.radiatorSizeMm === undefined) {
    return build.coolerMount === null ? build : { ...build, coolerMount: null }
  }
  const pcCase = getItem('case', build.caseId)
  if (!pcCase) return { ...build, coolerMount: null }
  const keep =
    build.coolerMount && zoneSupportsRadiator(pcCase, build.coolerMount, cooler.radiatorSizeMm)
  const mount: FanZone | null = keep
    ? build.coolerMount
    : firstRadiatorZone(pcCase, cooler.radiatorSizeMm)
  return clearRadiatorSlots({ ...build, coolerMount: mount })
}

/**
 * Drops fans the selected case cannot mount: a slot the case does not have, a size the zone does not
 * accept, a slot the radiator occupies, or a size that disagrees with an earlier fan in the same zone.
 * Their flip flags and per-fan colour overrides go with them. Returns the same build when nothing changes.
 */
export function reconcileFans(build: Build): Build {
  const entries = Object.entries(build.fans)
  if (entries.length === 0) return build
  let kept: Build = { ...build, fans: {}, fanFlips: {} }
  for (const [slot, id] of entries) {
    const fan = getItem('fan', id)
    if (!fan || !canMountFan(kept, slot, fan)) continue
    kept = {
      ...kept,
      fans: { ...kept.fans, [slot]: id },
      fanFlips: build.fanFlips[slot] ? { ...kept.fanFlips, [slot]: true } : kept.fanFlips,
    }
  }
  if (Object.keys(kept.fans).length === entries.length) return build
  const overrides = Object.fromEntries(
    Object.entries(build.appearance.rgb.fanOverrides).filter(([slot]) => kept.fans[slot]),
  )
  return { ...kept, appearance: { ...build.appearance, rgb: { ...build.appearance.rgb, fanOverrides: overrides } } }
}

/** Brings the radiator mount and the case fans back in line with the installed case and cooler. */
export function reconcileMounting(build: Build): Build {
  return reconcileFans(reconcileCooler(build))
}

export function setSingle(
  build: Build,
  category: 'case' | 'motherboard' | 'cpu' | 'gpu' | 'psu' | 'cooler',
  item: CatalogItem | null,
): Build {
  const id = item?.id ?? null
  const next: Build = { ...build }
  switch (category) {
    case 'case':
      next.caseId = id
      break
    case 'motherboard':
      next.motherboardId = id
      break
    case 'cpu':
      next.cpuId = id
      break
    case 'gpu':
      next.gpuId = id
      break
    case 'psu':
      next.psuId = id
      break
    case 'cooler':
      next.coolerId = id
      break
  }
  return touch(reconcileMounting(next))
}

export function addMulti(
  build: Build,
  category: 'ram' | 'storage' | 'accessory',
  item: CatalogItem,
): Build {
  if (category === 'ram' && build.ramIds.length < MAX_RAM_KITS)
    return touch({ ...build, ramIds: [...build.ramIds, item.id] })
  if (category === 'storage' && build.storageIds.length < MAX_STORAGE)
    return touch({ ...build, storageIds: [...build.storageIds, item.id] })
  if (category === 'accessory' && build.accessoryIds.length < MAX_ACCESSORIES)
    return touch({ ...build, accessoryIds: [...build.accessoryIds, item.id] })
  return build
}

/** Pure counterpart of the store's install action: places an item in its category. */
export function installItem(build: Build, item: CatalogItem): Build {
  switch (item.category) {
    case 'case':
    case 'motherboard':
    case 'cpu':
    case 'gpu':
    case 'psu':
    case 'cooler':
      return setSingle(build, item.category, item)
    case 'ram':
    case 'storage':
    case 'accessory':
      return addMulti(build, item.category, item)
    case 'fan':
      return build
  }
}

/** Replaces the item at an index of a multi-slot category, or removes it when `item` is null. */
export function replaceMulti(
  build: Build,
  category: 'ram' | 'storage' | 'accessory',
  index: number,
  item: CatalogItem | null,
): Build {
  const key = category === 'ram' ? 'ramIds' : category === 'storage' ? 'storageIds' : 'accessoryIds'
  const list = [...build[key]]
  if (index < 0 || index >= list.length) return build
  if (item) list[index] = item.id
  else list.splice(index, 1)
  return touch({ ...build, [key]: list })
}

export function setFan(build: Build, slotId: string, fan: CatalogItem | null): Build {
  const fans = { ...build.fans }
  const fanFlips = { ...build.fanFlips }
  if (fan) fans[slotId] = fan.id
  else {
    delete fans[slotId]
    delete fanFlips[slotId]
  }
  const appearance = { ...build.appearance }
  if (!fan && appearance.rgb.fanOverrides[slotId]) {
    const overrides = { ...appearance.rgb.fanOverrides }
    delete overrides[slotId]
    appearance.rgb = { ...appearance.rgb, fanOverrides: overrides }
  }
  return touch({ ...build, fans, fanFlips, appearance })
}

/**
 * Swaps every fan in one zone for the chosen model. Unlike filling single slots this lets a zone change
 * fan size, because the old fans are cleared first. The new fan count matches the old one, limited by
 * what the case offers at the new size.
 */
export function replaceZoneFans(build: Build, zone: FanZone, fan: CatalogItem<'fan'>): Build {
  const pcCase = getItem('case', build.caseId)
  if (!pcCase || !(pcCase.fanZones[zone]?.sizes ?? []).includes(fan.sizeMm)) return build
  const previous = Object.keys(build.fans).filter((slot) => slotZone(slot) === zone)
  const cleared = previous.reduce((current, slot) => setFan(current, slot, null), build)
  const wanted = Math.max(previous.length, 1)
  const slots = zoneSlots(pcCase, zone, fan.sizeMm)
    .map((slot) => slot.id)
    .filter((slot) => !radiatorOccupiesSlot(cleared, slot, fan.sizeMm))
    .slice(0, wanted)
  const next = slots.reduce(
    (current, slot) => (canMountFan(current, slot, fan) ? setFan(current, slot, fan) : current),
    cleared,
  )
  // Keep the airflow direction the person had chosen for slots that stay populated.
  const fanFlips = { ...next.fanFlips }
  for (const slot of slots) if (build.fanFlips[slot]) fanFlips[slot] = true
  return { ...next, fanFlips }
}

export function flipFan(build: Build, slotId: string): Build {
  if (!build.fans[slotId]) return build
  const fanFlips = { ...build.fanFlips }
  if (fanFlips[slotId]) delete fanFlips[slotId]
  else fanFlips[slotId] = true
  return touch({ ...build, fanFlips })
}

export function removeSlot(build: Build, slot: PartSlot): Build {
  if (slot === 'case' || slot === 'motherboard' || slot === 'cpu' || slot === 'gpu' || slot === 'psu' || slot === 'cooler')
    return setSingle(build, slot, null)
  const [kind, rest] = slot.split(':') as [string, string]
  if (kind === 'ram') return replaceMulti(build, 'ram', Number(rest), null)
  if (kind === 'storage') return replaceMulti(build, 'storage', Number(rest), null)
  if (kind === 'accessory') return replaceMulti(build, 'accessory', Number(rest), null)
  if (kind === 'fan') return setFan(build, rest, null)
  return build
}

export function clearParts(build: Build): Build {
  const fresh = createEmptyBuild(build.name, build.appearance, DEFAULT_CASE_ID)
  return {
    ...fresh,
    id: build.id,
    createdAt: build.createdAt,
    budgetUsd: build.budgetUsd,
    priceOverrides: build.priceOverrides,
  }
}

export function setPriceOverride(build: Build, id: string, usd: number | null): Build {
  const priceOverrides = { ...build.priceOverrides }
  if (usd === null) delete priceOverrides[id]
  else priceOverrides[id] = usd
  return touch({ ...build, priceOverrides })
}

export function installedCount(build: Build): number {
  return (
    [build.caseId, build.motherboardId, build.cpuId, build.gpuId, build.psuId, build.coolerId].filter(
      Boolean,
    ).length +
    build.ramIds.length +
    build.storageIds.length +
    Object.keys(build.fans).length +
    build.accessoryIds.length
  )
}

/** Copies a build with a fresh identity. */
export function cloneBuild(build: Build, name: string): Build {
  const now = new Date().toISOString()
  return { ...structuredClone(build), id: uid(), name, createdAt: now, updatedAt: now }
}
