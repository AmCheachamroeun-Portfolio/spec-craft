import { z } from 'zod'
import { FAN_ZONES } from '../catalog/schemas'

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected a #rrggbb colour')
const catalogId = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120)

export const FAN_SLOT_PATTERN = /^(front|top|rear)-\d{1,2}$/
export const fanSlotId = z.string().regex(FAN_SLOT_PATTERN)

export const RGB_EFFECTS = ['static', 'breathing', 'rainbow', 'off'] as const
export type RgbEffect = (typeof RGB_EFFECTS)[number]

export const LIGHTING_PRESETS = ['studio', 'warm', 'cool', 'dim'] as const
export type LightingPreset = (typeof LIGHTING_PRESETS)[number]

export const BACKGROUNDS = ['graphite', 'paper', 'slate', 'sand'] as const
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

export const appearanceSchema = z.object({
  presetId: z.enum(APPEARANCE_PRESET_IDS),
  caseColor: hex,
  lighting: z.enum(LIGHTING_PRESETS),
  background: z.enum(BACKGROUNDS),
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
  appearance: appearanceSchema,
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

export const FAN_DEFAULT_DIRECTION = { front: 'intake', top: 'exhaust', rear: 'exhaust' } as const
export type FanDirection = 'intake' | 'exhaust'
