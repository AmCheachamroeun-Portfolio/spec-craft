import { z } from 'zod'
import { MODEL_BUILDERS } from './modelBuilders'

export const CATEGORIES = [
  'case',
  'motherboard',
  'cpu',
  'gpu',
  'ram',
  'storage',
  'psu',
  'cooler',
  'fan',
  'accessory',
] as const
export type Category = (typeof CATEGORIES)[number]

export const SOCKETS = ['AM4', 'AM5', 'LGA1700', 'LGA1851'] as const
export type Socket = (typeof SOCKETS)[number]

export const MEMORY_TYPES = ['DDR4', 'DDR5'] as const
export type MemoryType = (typeof MEMORY_TYPES)[number]

export const BOARD_FORM_FACTORS = ['ATX', 'mATX', 'ITX'] as const
export type BoardFormFactor = (typeof BOARD_FORM_FACTORS)[number]

export const PSU_FORM_FACTORS = ['ATX', 'SFX'] as const
export type PsuFormFactor = (typeof PSU_FORM_FACTORS)[number]

export const FAN_ZONES = ['front', 'top', 'rear', 'bottom', 'side'] as const
export type FanZone = (typeof FAN_ZONES)[number]

/** Links open in the person's browser, so only web addresses are accepted (never javascript: or data:). */
const webUrl = z.url({ protocol: /^https?$/ })

const num = z.number().finite()
const positive = z.number().finite().positive()

const idSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'ids must be kebab-case')

const priceSchema = z.object({
  amountUsd: z.number().finite().nonnegative().nullable(),
  /** `verified` is reserved for prices checked against a named source on `referenceDate`. */
  status: z.enum(['illustrative', 'verified']).default('illustrative'),
  source: z.string().min(1).default('SpecCraft illustrative estimate (not a live market price)'),
  referenceDate: z.iso.date().nullable().default(null),
})

const modelSchema = z.object({
  builder: z.enum(MODEL_BUILDERS),
  /** Every bundled model is a procedural representation, never the exact retail product. */
  representative: z.literal(true).default(true),
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])).default({}),
})

export const VERIFICATION_STATUSES = ['verified', 'partial', 'unverified'] as const
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number]

/** Where the specifications of a part come from. Absent means no source has been recorded. */
const specSourceSchema = z.object({
  label: z.string().min(2),
  url: webUrl,
})

const baseShape = {
  id: idSchema,
  name: z.string().min(2),
  manufacturer: z.string().min(2),
  /** Exact manufacturer model or part number. `null` means it has not been recorded; it is never guessed. */
  modelNumber: z.string().min(2).nullable().default(null),
  description: z.string().min(8),
  price: priceSchema,
  /**
   * `verified`: every specification was checked against `specSource` on `lastVerified`.
   * `partial`: some, but not all, were checked. `unverified`: nothing was checked (the default).
   */
  verification: z.enum(VERIFICATION_STATUSES).default('unverified'),
  specSource: specSourceSchema.nullable().default(null),
  lastVerified: z.iso.date().nullable().default(null),
  /** True for parts the person entered themselves. They are stored on this device only. */
  custom: z.boolean().default(false),
  /** Optional deep link; when absent the loader falls back to the manufacturer website. */
  productUrl: webUrl.nullable().default(null),
  model: modelSchema,
  /** An explicit capability record can supersede the older representative RGB flag. */
  led: z.object({
    kind: z.enum(['none', 'single', 'rgb', 'argb']),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    zones: z.array(z.enum(['main', 'pump', 'radiator', 'front-ring', 'rear-ring', 'hub', 'side-strip'])).max(6).optional(),
    source: specSourceSchema.refine((source) => source.url.startsWith('https://')).optional(),
  }).refine((led) => led.kind !== 'single' || Boolean(led.color), 'single-color LEDs require a color').optional(),
}

export const cpuSchema = z.object({
  ...baseShape,
  category: z.literal('cpu'),
  vendor: z.enum(['amd', 'intel']),
  socket: z.enum(SOCKETS),
  family: z.string().min(2),
  cores: z.number().int().positive(),
  threads: z.number().int().positive(),
  coreLayout: z.string().optional(),
  baseClockGhz: positive,
  boostClockGhz: positive,
  /** AMD TDP or Intel Processor Base Power. */
  tdpW: positive,
  /** AMD PPT or Intel Maximum Turbo Power. */
  maxPowerW: positive,
  memoryTypes: z.array(z.enum(MEMORY_TYPES)).min(1),
  officialMemorySpeedMTs: z.partialRecord(z.enum(MEMORY_TYPES), positive).default({}),
  maxMemoryGB: positive,
  integratedGraphics: z.boolean(),
  pcieGeneration: z.union([z.literal(3), z.literal(4), z.literal(5)]),
})

export const motherboardSchema = z.object({
  ...baseShape,
  category: z.literal('motherboard'),
  socket: z.enum(SOCKETS),
  chipset: z.string().min(2),
  formFactor: z.enum(BOARD_FORM_FACTORS),
  memoryType: z.enum(MEMORY_TYPES),
  memorySlots: z.number().int().positive(),
  maxMemoryGB: positive,
  m2Slots: z.number().int().nonnegative(),
  sataPorts: z.number().int().nonnegative(),
  /** CPU families the manufacturer lists as supported. Absent means "not verified". */
  supportedCpuFamilies: z.array(z.string()).optional(),
  /** Supported families that commonly need a BIOS update on boards shipped before release. */
  biosUpdateFamilies: z.array(z.string()).default([]),
  wifi: z.boolean().default(false),
})

export const ramSchema = z.object({
  ...baseShape,
  category: z.literal('ram'),
  memoryType: z.enum(MEMORY_TYPES),
  modules: z.number().int().positive(),
  capacityPerModuleGB: positive,
  speedMTs: positive,
  casLatency: positive,
  heightMm: positive.optional(),
  rgb: z.boolean().default(false),
})

export const storageSchema = z.object({
  ...baseShape,
  category: z.literal('storage'),
  storageType: z.enum(['nvme-ssd', 'sata-ssd', 'hdd']),
  formFactor: z.enum(['m2-2280', '2.5', '3.5']),
  interface: z.enum(['nvme', 'sata']),
  capacityGB: positive,
  pcieGeneration: z.union([z.literal(3), z.literal(4), z.literal(5)]).optional(),
  seqReadMBs: positive.optional(),
  seqWriteMBs: positive.optional(),
})

export const GPU_CONNECTORS = ['6-pin', '8-pin', '12-pin', '16-pin'] as const
export type GpuConnector = (typeof GPU_CONNECTORS)[number]

export const gpuSchema = z.object({
  ...baseShape,
  category: z.literal('gpu'),
  vendor: z.enum(['nvidia', 'amd', 'intel']),
  chip: z.string().min(2),
  memoryGB: positive,
  memoryType: z.string().min(3),
  /** Total graphics power / total board power as published by the vendor. */
  tgpW: positive,
  recommendedPsuW: positive,
  powerConnectors: z.array(z.enum(GPU_CONNECTORS)).min(1),
  lengthMm: positive,
  heightMm: positive,
  slotWidth: positive,
  dimensionBasis: z.enum(['founders-edition', 'reference', 'partner-listed', 'representative']),
  rgb: z.boolean().default(false),
})

export const psuSchema = z.object({
  ...baseShape,
  category: z.literal('psu'),
  wattage: positive,
  formFactor: z.enum(PSU_FORM_FACTORS),
  efficiency: z.string().min(3),
  modular: z.enum(['full', 'semi', 'none']),
  /** True when the PSU ships with a native 16-pin (12VHPWR / 12V-2x6) cable. */
  native16Pin: z.boolean(),
  /** Housing length. Absent when no verified length is recorded; the case check is then skipped. */
  lengthMm: positive.optional(),
})

const fanSizeSchema = z.union([z.literal(120), z.literal(140)])
export type FanSize = z.infer<typeof fanSizeSchema>

const zoneSchema = z.object({
  sizes: z.array(fanSizeSchema).min(1),
  /** Usable length (mm) along the zone axis; decides how many fans of a given size fit. */
  span: positive,
  radiators: z.array(positive).default([]),
  /** Distance from the outer panel to the fan centre plane. */
  inset: num.default(14),
  /** Start of the zone measured along its axis from the case floor / rear panel. */
  start: num.default(0),
  /** Lateral offset from the case centre line. */
  offsetX: num.default(0),
})
export type FanZoneSpec = z.infer<typeof zoneSchema>

export const caseSchema = z.object({
  ...baseShape,
  category: z.literal('case'),
  formFactors: z.array(z.enum(BOARD_FORM_FACTORS)).min(1),
  psuFormFactors: z.array(z.enum(PSU_FORM_FACTORS)).min(1),
  widthMm: positive,
  heightMm: positive,
  depthMm: positive,
  maxGpuLengthMm: positive,
  maxCoolerHeightMm: positive,
  /** Longest power supply the case lists. Absent means the limit has not been recorded. */
  maxPsuLengthMm: positive.optional(),
  expansionSlots: z.number().int().positive(),
  bays35: z.number().int().nonnegative(),
  bays25: z.number().int().nonnegative(),
  /** Gap between the case roof and the top edge of the motherboard. */
  boardTopGap: positive,
  /** Gap between the rear panel and the motherboard I/O edge. */
  boardRearGap: positive,
  shroudHeightMm: positive.default(110),
  fanZones: z.object({
    front: zoneSchema.optional(),
    top: zoneSchema.optional(),
    rear: zoneSchema.optional(),
    bottom: zoneSchema.optional(),
    side: zoneSchema.optional(),
  }),
})

export const coolerSchema = z.object({
  ...baseShape,
  category: z.literal('cooler'),
  coolerType: z.enum(['air', 'aio']),
  sockets: z.array(z.enum(SOCKETS)).min(1),
  heightMm: positive.optional(),
  radiatorSizeMm: positive.optional(),
  radiatorThicknessMm: positive.optional(),
  fanSizeMm: positive,
  fanCount: z.number().int().positive(),
  /** Manufacturer cooling-capacity claim, where published. */
  ratedTdpW: positive.optional(),
  ramClearanceMm: positive.optional(),
  rgb: z.boolean().default(false),
})

export const fanSchema = z.object({
  ...baseShape,
  category: z.literal('fan'),
  sizeMm: fanSizeSchema,
  thicknessMm: positive.default(25),
  maxRpm: positive,
  powerW: positive,
  rgb: z.boolean().default(false),
})

export const accessorySchema = z.object({
  ...baseShape,
  category: z.literal('accessory'),
  accessoryType: z.enum(['pcie-wifi']),
  powerW: positive,
})

export const componentSchema = z.discriminatedUnion('category', [
  cpuSchema,
  motherboardSchema,
  ramSchema,
  storageSchema,
  gpuSchema,
  psuSchema,
  caseSchema,
  coolerSchema,
  fanSchema,
  accessorySchema,
])

export type Cpu = z.infer<typeof cpuSchema>
export type Motherboard = z.infer<typeof motherboardSchema>
export type Ram = z.infer<typeof ramSchema>
export type Storage = z.infer<typeof storageSchema>
export type Gpu = z.infer<typeof gpuSchema>
export type Psu = z.infer<typeof psuSchema>
export type PcCase = z.infer<typeof caseSchema>
export type Cooler = z.infer<typeof coolerSchema>
export type Fan = z.infer<typeof fanSchema>
export type Accessory = z.infer<typeof accessorySchema>
export type Component = z.infer<typeof componentSchema>

export interface CategoryMap {
  case: PcCase
  motherboard: Motherboard
  cpu: Cpu
  gpu: Gpu
  ram: Ram
  storage: Storage
  psu: Psu
  cooler: Cooler
  fan: Fan
  accessory: Accessory
}

export const manufacturersSchema = z.record(
  z.string(),
  z.object({ website: z.url() }),
)
