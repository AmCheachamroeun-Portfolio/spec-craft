import { z } from 'zod'
import { DEFAULT_APPEARANCE } from './appearancePresets'
import { FAN_ZONES } from '../catalog/schemas'

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a #rrggbb colour')
const catalogId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120)

export const FAN_SLOT_PATTERN = /^(front|top|rear|bottom|side)-\d{1,2}$/
export const fanSlotId = z.string().regex(FAN_SLOT_PATTERN)

export const RGB_EFFECTS = ['static', 'breathing', 'rainbow', 'cycle', 'gradient', 'wave', 'off'] as const
export type RgbEffect = (typeof RGB_EFFECTS)[number]

export const LIGHTING_PRESETS = ['studio', 'warm', 'cool', 'dim'] as const
export type LightingPreset = (typeof LIGHTING_PRESETS)[number]

export const BACKGROUNDS = ['graphite', 'paper', 'slate', 'sand', 'neutral', 'mist'] as const
export type Background = (typeof BACKGROUNDS)[number]

export const APPEARANCE_PRESET_IDS = [
  'arctic-white',
  'midnight-black',
  'ice-blue',
  'warm-studio',
  'stealth',
  'custom',
] as const
export type AppearancePresetId = (typeof APPEARANCE_PRESET_IDS)[number]

export const RGB_TARGETS = ['fans', 'ram', 'gpu', 'cooler'] as const
export type RgbTarget = (typeof RGB_TARGETS)[number]

export const DISPLAY_MODES = ['clock', 'text', 'image'] as const
export type DisplayMode = (typeof DISPLAY_MODES)[number]

/** Illustrative AIO pump display. Images live in IndexedDB under `imageId`, never in the build. */
export const displaySchema = z.object({
  enabled: z.boolean(),
  mode: z.enum(DISPLAY_MODES),
  text: z.string().max(24),
  background: hex,
  color: hex,
  brightness: z.number().min(0.1).max(1),
  hour12: z.boolean().optional(),
  imageId: z.string().regex(/^lcd-[a-z0-9-]{1,64}$/).optional(),
})
export type DisplaySettings = z.infer<typeof displaySchema>

export const GPU_MOUNTS = ['horizontal', 'vertical'] as const
export type GpuMount = (typeof GPU_MOUNTS)[number]

export const lightingProfileSchema = z.object({
  effect: z.enum(RGB_EFFECTS),
  palette: z.array(hex).min(1).max(4),
  brightness: z.number().min(0).max(1),
  speed: z.number().min(0.2).max(2),
  reverse: z.boolean().optional(),
})
export type LightingProfile = z.infer<typeof lightingProfileSchema>

const visualSlot = z.string().regex(/^(case|motherboard|cpu|gpu|psu|cooler|(?:ram|storage|accessory):\d{1,2}|fan:(?:front|top|rear|bottom|side)-\d{1,2})(?:\/[a-z0-9-]{1,20})?$/)
const lightingZoneSchema = z.object({ partId: catalogId, profile: lightingProfileSchema })
const appearanceStudioSchema = z.object({
  enabled: z.boolean().optional(),
  synchronized: z.boolean().optional(),
  global: lightingProfileSchema.optional(),
  zones: z.record(visualSlot, lightingZoneSchema).refine((value) => Object.keys(value).length <= 40).optional(),
  finishes: z.record(visualSlot, z.object({ partId: catalogId, color: hex })).refine((value) => Object.keys(value).length <= 40).optional(),
  glass: z.enum(['clear', 'tinted']).optional(),
  sidePanel: z.enum(['glass', 'ghost', 'off']).optional(),
  frontVisible: z.boolean().optional(),
  filterVisible: z.boolean().optional(),
  caseStrip: z.boolean().optional(),
  display: displaySchema.optional(),
  /** Vertical mounting is conceptual: no catalog case records a verified bracket or riser. */
  gpu: z.object({ mount: z.enum(GPU_MOUNTS), support: z.boolean().optional() }).optional(),
  /** `glow` is a conceptual light-through-sleeve look, not a claim that any PSU cable kit has LEDs. */
  cables: z.object({ visible: z.boolean(), primary: hex, accent: hex, combs: z.boolean(), glow: z.boolean().optional(), glowColor: hex.optional() }).optional(),
  cooling: z.object({
    running: z.boolean(),
    speed: z.number().min(0.15).max(1),
    individual: z.record(visualSlot, z.object({
      partId: catalogId, speed: z.number().min(0).max(1), reverseBlade: z.boolean().optional(),
    })).refine((value) => Object.keys(value).length <= 30).optional(),
    radiatorIntake: z.boolean().optional(),
  }).optional(),
  presentation: z.object({
    rotate: z.boolean(),
    speed: z.number().min(0.2).max(2),
    reverse: z.boolean(),
    floor: z.boolean(),
    panel: z.enum(['glass', 'ghost', 'off']).optional(),
    camera: z.enum(['iso', 'front', 'rear', 'left', 'right', 'top', 'interior', 'close']).optional(),
  }).optional(),
})
export type AppearanceStudio = z.infer<typeof appearanceStudioSchema>

export const appearanceSchema = z.object({
  presetId: z.enum(APPEARANCE_PRESET_IDS),
  caseColor: hex,
  lighting: z.enum(LIGHTING_PRESETS),
  background: z.enum(BACKGROUNDS),
  studio: appearanceStudioSchema.optional(),
  rgb: z.object({
    effect: z.enum(RGB_EFFECTS),
    intensity: z.number().min(0).max(1),
    colors: z.object({ fans: hex, ram: hex, gpu: hex, cooler: hex }),
    fanOverrides: z.record(fanSlotId, hex).refine((v) => Object.keys(v).length <= 20),
  }),
})
export type Appearance = z.infer<typeof appearanceSchema>

export const buildSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  caseId: catalogId.nullable(),
  motherboardId: catalogId.nullable(),
  cpuId: catalogId.nullable(),
  gpuId: catalogId.nullable(),
  ramIds: z.array(catalogId).max(4),
  storageIds: z.array(catalogId).max(10),
  psuId: catalogId.nullable(),
  coolerId: catalogId.nullable(),
  /** Case zone holding the radiator when the cooler is an AIO. */
  coolerMount: z.enum(FAN_ZONES).nullable(),
  fans: z.record(fanSlotId, catalogId).refine((v) => Object.keys(v).length <= 20),
  /** Slots whose airflow direction was flipped away from the zone default. */
  fanFlips: z.record(fanSlotId, z.boolean()).refine((v) => Object.keys(v).length <= 20),
  accessoryIds: z.array(catalogId).max(4),
  /** User-defined prices in USD, keyed by catalog id. */
  priceOverrides: z
    .record(catalogId, z.number().finite().min(0).max(1_000_000))
    .refine((v) => Object.keys(v).length <= 60),
  budgetUsd: z.number().finite().min(0).max(10_000_000).nullable(),
  appearance: appearanceSchema.default(() => structuredClone(DEFAULT_APPEARANCE)),
})
export type Build = z.infer<typeof buildSchema>

export type PartSlot =
  | 'case'
  | 'motherboard'
  | 'cpu'
  | 'gpu'
  | 'psu'
  | 'cooler'
  | `ram:${number}`
  | `storage:${number}`
  | `fan:${string}`
  | `accessory:${number}`

export const FAN_DEFAULT_DIRECTION = { front: 'intake', top: 'exhaust', rear: 'exhaust', bottom: 'intake', side: 'intake' } as const
export type FanDirection = 'intake' | 'exhaust'
