import type { CatalogItem } from '@/features/catalog/catalog'
import { itemForSlot, resolveParts, type ResolvedParts } from './parts'
import type {
  Appearance,
  AppearanceStudio,
  DisplaySettings,
  Build,
  LightingProfile,
  PartSlot,
  RgbTarget,
} from './types'

export const DEFAULT_COOLING: NonNullable<AppearanceStudio['cooling']> = {
  running: false,
  speed: 0.52,
}
export const DEFAULT_CABLES: NonNullable<AppearanceStudio['cables']> = { visible: false, primary: '#292c32', accent: '#292c32', combs: true }
export const DEFAULT_DISPLAY: DisplaySettings = {
  enabled: false,
  mode: 'clock',
  text: 'SpecCraft',
  background: '#0b0d11',
  color: '#e8f1ff',
  brightness: 0.8,
}
export const DEFAULT_PRESENTATION: NonNullable<AppearanceStudio['presentation']> = {
  rotate: true,
  speed: 1,
  reverse: false,
  floor: true,
}
export const FINISHES = [null, '#27292f', '#eef0f4', '#a4acb7', '#66707c'] as const

export const LIGHTING_PALETTES = {
  white: ['#f6f7ff'],
  ice: ['#90d9ff', '#dcecff'],
  amber: ['#ffac65', '#ffe0a6'],
  cyberpunk: ['#775eff', '#e650a8', '#53c8df'],
  emerald: ['#43dcaa', '#b3ffde'],
  crimson: ['#ed3d55', '#ff8570'],
  sunset: ['#b54eda', '#ff8552', '#ffcc81'],
  mono: ['#b8c8d9', '#edf1f7'],
  pastel: ['#cdbbff', '#9de4df', '#ffbdce'],
  spectrum: ['#fa6474', '#ffcd70', '#60e1a5', '#658aff'],
  stealth: ['#ffffff'],
} satisfies Record<string, string[]>
export type LightingPresetKey = keyof typeof LIGHTING_PALETTES

export function lightingPreset(key: LightingPresetKey): LightingProfile {
  return {
    palette: [...LIGHTING_PALETTES[key]],
    effect: key === 'stealth' ? 'off' : key === 'spectrum' ? 'wave' : 'static',
    brightness: key === 'white' || key === 'pastel' ? 0.55 : 0.64,
    speed: 0.65,
  }
}

export function lampKind(item: CatalogItem) {
  return item.led?.kind ?? ('rgb' in item && item.rgb ? 'rgb' : 'none')
}

export type ZoneName =
  'main' | 'pump' | 'radiator' | 'front-ring' | 'rear-ring' | 'hub' | 'strip' | 'side-strip'

export function lampSupported(item: CatalogItem, zone: ZoneName = 'main'): boolean {
  if (zone === 'strip') return item.category === 'case'
  return (
    lampKind(item) !== 'none' &&
    (item.led?.zones?.some((value) => value === zone) ?? zone !== 'side-strip')
  )
}

export interface LightingZone {
  key: string
  slot: PartSlot
  zone: ZoneName
  item: CatalogItem
  target: RgbTarget
}

export function installedSlots(parts: ResolvedParts): PartSlot[] {
  const single = (['case', 'motherboard', 'cpu', 'gpu', 'psu', 'cooler'] as const).filter(
    (slot) => parts[slot],
  )
  return [
    ...single,
    ...parts.rams.map((_, index): PartSlot => `ram:${index}`),
    ...parts.accessories.map((_, index): PartSlot => `accessory:${index}`),
    ...Array.from(parts.fans.keys(), (slot): PartSlot => `fan:${slot}`),
  ]
}

export function lightingZones(build: Build): LightingZone[] {
  const parts = resolveParts(build)
  return installedSlots(parts).flatMap((slot) => {
    const item = itemForSlot(parts, slot)
    if (!item) return []
    const zones: ZoneName[] =
      item.category === 'case'
        ? build.appearance.studio?.caseStrip
          ? ['strip']
          : []
        : item.category === 'fan'
          ? ['front-ring', 'rear-ring', 'hub', 'side-strip']
          : item.category === 'cooler' && item.coolerType === 'aio'
            ? ['pump', 'radiator']
            : ['main']
    const target =
      item.category === 'fan'
        ? 'fans'
        : item.category === 'gpu' || item.category === 'ram' || item.category === 'cooler'
          ? item.category
          : 'fans'
    return zones
      .filter((zone) => lampSupported(item, zone))
      .map((zone) => ({
        key: `${slot}/${zone}`,
        slot,
        zone,
        item,
        target,
      }))
  })
}

export function legacyLight(
  appearance: Appearance,
  target: RgbTarget = 'fans',
  fanSlot?: string,
): LightingProfile {
  const rgb = appearance.rgb
  return {
    effect: rgb.effect,
    palette: [(fanSlot ? rgb.fanOverrides[fanSlot] : undefined) ?? rgb.colors[target]],
    brightness: rgb.intensity,
    speed: 1,
  }
}

export function globalLight(appearance: Appearance) {
  return appearance.studio?.global ?? legacyLight(appearance)
}

export function independentLight(
  appearance: Appearance,
  zone: Pick<LightingZone, 'key' | 'item' | 'target' | 'slot'>,
): LightingProfile {
  const local = appearance.studio?.zones?.[zone.key]
  if (local?.partId === zone.item.id) return local.profile
  const fanSlot = zone.slot.startsWith('fan:') ? zone.slot.slice(4) : undefined
  if (fanSlot && appearance.rgb.fanOverrides[fanSlot])
    return legacyLight(appearance, zone.target, fanSlot)
  return appearance.studio?.global ?? legacyLight(appearance, zone.target, fanSlot)
}

/**
 * Display settings are copied without the source's local image: that image belongs to one build in this
 * browser. The destination keeps its own image (if any); otherwise an image mode falls back to the clock.
 */
function displayFor(source: DisplaySettings, destination: Build): DisplaySettings {
  const own = destination.appearance.studio?.display?.imageId
  return {
    ...structuredClone(source),
    imageId: own,
    mode: source.mode === 'image' && !own ? 'clock' : source.mode,
  }
}

export function copyCompatibleAppearance(source: Appearance, destination: Build): Appearance {
  if (!source.studio) {
    // Nothing studio-related to copy, but the destination's own AIO display (and its local image) is not
    // part of an appearance and must survive the paste.
    const own = destination.appearance.studio?.display
    const copy = structuredClone(source)
    return own ? { ...copy, studio: { display: structuredClone(own) } } : copy
  }
  const parts = resolveParts(destination)
  const slots = new Map(installedSlots(parts).map((slot) => [slot, itemForSlot(parts, slot)?.id]))
  const compatible = (slot: string, id: string) => slots.get(slot.split('/')[0] as PartSlot) === id
  const candidate = { ...destination, appearance: source }
  const lights = new Map(lightingZones(candidate).map((zone) => [zone.key, zone.item.id]))
  const cooling = source.studio.cooling
  return {
    ...structuredClone(source),
    studio: {
      ...structuredClone(source.studio),
      // Copied display settings merge into the destination's own image; with none copied, the destination's
      // own display (and its local image) is kept rather than dropped.
      ...(source.studio.display
        ? { display: displayFor(source.studio.display, destination) }
        : destination.appearance.studio?.display
          ? { display: structuredClone(destination.appearance.studio.display) }
          : {}),
      zones: Object.fromEntries(
        Object.entries(source.studio.zones ?? {}).filter(
          ([key, value]) => lights.get(key) === value.partId,
        ),
      ),
      finishes: Object.fromEntries(
        Object.entries(source.studio.finishes ?? {}).filter(([slot, value]) =>
          compatible(slot, value.partId),
        ),
      ),
      ...(cooling
        ? {
            cooling: {
              ...cooling,
              radiatorIntake:
                slots.has('cooler') && destination.coolerMount ? cooling.radiatorIntake : undefined,
              individual: Object.fromEntries(
                Object.entries(cooling.individual ?? {}).filter(([slot, value]) =>
                  compatible(slot, value.partId),
                ),
              ),
            },
          }
        : {}),
    },
    rgb: {
      ...structuredClone(source.rgb),
      fanOverrides: Object.fromEntries(
        Object.entries(source.rgb.fanOverrides).filter(([slot]) => destination.fans[slot]),
      ),
    },
  }
}
