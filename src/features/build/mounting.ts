/**
 * Mounting and positioning architecture (pure data, no Three.js).
 *
 * Units: millimetres. Conventions used everywhere in the scene:
 *  - Case frame: origin on the floor at the centre of the footprint, +Y up, +Z towards the front
 *    of the case, +X towards the viewer's right when looking at the front. The glass side panel is
 *    on -X, so the motherboard tray sits on the +X side.
 *  - Board frame: origin at the centre of the motherboard PCB's component-side surface, +X towards
 *    the front of the case, +Y up, +Z out of the board (towards the glass panel). The board group
 *    is rotated -90 degrees about Y so that board +Z maps to case -X.
 *  - Board layout points are written as (u, v): millimetres from the rear I/O edge and from the
 *    top edge of the board. `toBoard` converts them to board-frame coordinates.
 */
import type { CatalogItem } from '../catalog/catalog'
import type { BoardFormFactor, FanSize, FanZone } from '../catalog/schemas'

export type Vec3 = readonly [number, number, number]

export const PCB_THICKNESS = 1.6
export const SLOT_PITCH = 20.32

export interface BoardSpec {
  width: number
  height: number
  /** CPU socket centre. */
  socket: readonly [number, number]
  /** DIMM slot centres in order from the CPU outwards (slot 0 is nearest the socket). */
  dimms: readonly (readonly [number, number])[]
  /** Vertical centre of the primary PCIe x16 slot, measured from the top edge. */
  pcieV: number
  /** M.2 slot centres (drives lie along the u axis). */
  m2: readonly (readonly [number, number])[]
  chipset: readonly [number, number, number]
  expansionSlotsBelow: number
}

function atxLike(width: number, expansionSlotsBelow: number): BoardSpec {
  const dimmU = (i: number) => 168 + i * 8.5
  return {
    width,
    height: 244,
    socket: [105, 70],
    dimms: [0, 1, 2, 3].map((i) => [dimmU(i), 92] as const),
    pcieV: 184,
    m2: [
      [118, 138],
      [118, 212],
      [width - 78, 150],
      [width - 78, 196],
    ],
    chipset: [width - 52, 214, 40],
    expansionSlotsBelow,
  }
}

export const BOARD_SPECS: Record<BoardFormFactor, BoardSpec> = {
  ATX: atxLike(305, 5),
  mATX: atxLike(244, 4),
  ITX: {
    width: 170,
    height: 170,
    socket: [88, 56],
    dimms: [0, 1].map((i) => [138 + i * 8.5, 70] as const),
    pcieV: 150,
    m2: [
      [96, 112],
      [96, 24],
    ],
    chipset: [140, 142, 30],
    expansionSlotsBelow: 3,
  },
}

export function toBoard(spec: BoardSpec, u: number, v: number): readonly [number, number] {
  return [u - spec.width / 2, spec.height / 2 - v]
}

export interface Placement {
  position: Vec3
  /** Rotation about Y in radians. */
  rotationY: number
}

const PANEL_INSET = 3

/** Where the motherboard group sits inside a case. */
export function boardPlacement(pcCase: CatalogItem<'case'>, ff: BoardFormFactor): Placement {
  const spec = BOARD_SPECS[ff]
  const trayX = -pcCase.widthMm / 2 + PANEL_INSET + pcCase.maxCoolerHeightMm + 4
  const topY = pcCase.heightMm - pcCase.boardTopGap
  const rearZ = -pcCase.depthMm / 2 + pcCase.boardRearGap
  return {
    position: [trayX, topY - spec.height / 2, rearZ + spec.width / 2],
    rotationY: -Math.PI / 2,
  }
}

export interface FanSlot {
  id: string
  zone: FanZone
  index: number
  size: FanSize
  /** Fan centre in the case frame. */
  position: Vec3
  /** Unit vector pointing from the case towards the outside through this slot. */
  outward: Vec3
}

const ZONE_OUTWARD: Record<FanZone, Vec3> = {
  front: [0, 0, 1],
  top: [0, 1, 0],
  rear: [0, 0, -1],
  bottom: [0, -1, 0],
  side: [-1, 0, 0],
}

export function zoneFanCount(spanMm: number, size: FanSize): number {
  return Math.max(0, Math.floor(spanMm / size))
}

/** Slot centres for one zone at a given fan size. */
export function zoneSlots(pcCase: CatalogItem<'case'>, zone: FanZone, size: FanSize): FanSlot[] {
  const spec = pcCase.fanZones[zone]
  if (!spec || !spec.sizes.includes(size)) return []
  const count = zoneFanCount(spec.span, size)
  const slots: FanSlot[] = []
  for (let index = 0; index < count; index += 1) {
    const along = spec.start + index * size + size / 2
    let position: Vec3
    if (zone === 'front') {
      position = [spec.offsetX, along, pcCase.depthMm / 2 - spec.inset]
    } else if (zone === 'top') {
      position = [spec.offsetX, pcCase.heightMm - spec.inset, -pcCase.depthMm / 2 + along]
    } else if (zone === 'bottom') {
      position = [spec.offsetX, spec.inset, -pcCase.depthMm / 2 + along]
    } else if (zone === 'side') {
      position = [-pcCase.widthMm / 2 + spec.inset, along, spec.offsetX]
    } else {
      position = [spec.offsetX, along, -pcCase.depthMm / 2 + spec.inset]
    }
    slots.push({ id: `${zone}-${index}`, zone, index, size, position, outward: ZONE_OUTWARD[zone] })
  }
  return slots
}

/** Largest fan size a zone supports, used to show every possible slot in the UI. */
export function zoneMaxSlots(pcCase: CatalogItem<'case'>, zone: FanZone): number {
  const spec = pcCase.fanZones[zone]
  if (!spec) return 0
  return Math.max(...spec.sizes.map((size) => zoneFanCount(spec.span, size)))
}

export function slotZone(slotId: string): FanZone {
  return slotId.split('-')[0] as FanZone
}

export function slotIndex(slotId: string): number {
  return Number(slotId.split('-')[1])
}

/** Fan slots occupied by a radiator of the given size in a zone (index 0..n-1). */
export function radiatorFanLayout(radiatorMm: number): { size: FanSize; count: number } | null {
  if (radiatorMm % 120 === 0) return { size: 120, count: radiatorMm / 120 }
  if (radiatorMm % 140 === 0) return { size: 140, count: radiatorMm / 140 }
  return null
}

export function zoneSupportsRadiator(
  pcCase: CatalogItem<'case'>,
  zone: FanZone,
  radiatorMm: number,
): boolean {
  return pcCase.fanZones[zone]?.radiators.includes(radiatorMm) ?? false
}

export function firstRadiatorZone(
  pcCase: CatalogItem<'case'>,
  radiatorMm: number,
): FanZone | null {
  // Prefer the roof (common exhaust radiator spot), then the front.
  for (const zone of ['top', 'front', 'rear', 'side', 'bottom'] as const)
    if (zoneSupportsRadiator(pcCase, zone, radiatorMm)) return zone
  return null
}

export interface PsuPlacement {
  /** Centre of the PSU bounding box in the case frame. */
  position: Vec3
  size: Vec3
}

export const PSU_SIZES: Record<'ATX' | 'SFX', Vec3> = {
  // width (x), height (y), length (z)
  ATX: [150, 86, 160],
  SFX: [125, 63.5, 100],
}

export function psuPlacement(pcCase: CatalogItem<'case'>, ff: 'ATX' | 'SFX'): PsuPlacement {
  const size = PSU_SIZES[ff]
  const floor = 8
  return {
    position: [0, floor + size[1] / 2, -pcCase.depthMm / 2 + 6 + size[2] / 2],
    size,
  }
}

export interface DriveMount {
  kind: '2.5' | '3.5'
  /** Centre of the drive in the case frame. */
  position: Vec3
}

/** Flat footprint of a drive lying on the shroud: width across the case, length front-to-back, thickness. */
export const DRIVE_FOOTPRINT = {
  '2.5': { width: 69.85, length: 100.2, thickness: 7 },
  '3.5': { width: 101.6, length: 147, thickness: 26.1 },
} as const

/**
 * Representative drive positions on top of the PSU shroud. Drives lie flat with their length along
 * the depth of the case and are packed side by side from the glass side; when a row is full the
 * next drive starts a second layer. Bays are listed 3.5-inch first, then 2.5-inch.
 */
export function driveMounts(pcCase: CatalogItem<'case'>): DriveMount[] {
  const kinds: ('2.5' | '3.5')[] = [
    ...Array<'3.5'>(pcCase.bays35).fill('3.5'),
    ...Array<'2.5'>(pcCase.bays25).fill('2.5'),
  ]
  const surface = pcCase.shroudHeightMm + 1.3
  const zCentre = -pcCase.depthMm / 2 + 3 + 116
  const left = -pcCase.widthMm / 2 + 10
  const right = pcCase.widthMm / 2 - 10
  const mounts: DriveMount[] = []
  let cursor = left
  let layerY = surface
  let layerHeight = 0
  for (const kind of kinds) {
    const f = DRIVE_FOOTPRINT[kind]
    if (cursor + f.width > right) {
      cursor = left
      layerY += layerHeight + 2
      layerHeight = 0
    }
    mounts.push({ kind, position: [cursor + f.width / 2, layerY + f.thickness / 2, zCentre] })
    cursor += f.width + 4
    layerHeight = Math.max(layerHeight, f.thickness)
  }
  return mounts
}

/** RAM slot assignment: fill order that mirrors manufacturer guidance (A2/B2 first). */
export function ramSlotOrder(slotCount: number): number[] {
  return slotCount >= 4 ? [1, 3, 0, 2] : Array.from({ length: slotCount }, (_, i) => i)
}

/** Maximum value a part may be moved when exploded, in mm along the board normal (board frame +Z). */
export const EXPLODE = {
  board: 70,
  cpu: 38,
  cooler: 150,
  ram: 85,
  gpu: 140,
  m2: 55,
  accessory: 110,
  psuDown: 110,
  driveLift: 60,
  fanOut: 90,
} as const

/** Height of the card's lower edge above its mounting plane, in mm. */
export const GPU_Z0 = 4

/** Thickness of the cooler body in the graphics card model; shared with the 3D model. */
export const gpuThicknessMm = (slotWidth: number) => Math.max(slotWidth * SLOT_PITCH - 6, 22)

/** Distance the card floats above the board so it clears memory modules (tallest bundled kit is below 50 mm). */
export const VERTICAL_GPU_STANDOFF = 62
/** Backplate and glass-side margin added to the card thickness. */
const VERTICAL_GPU_MARGIN = 8

export interface VerticalGpuFit {
  /** Standoff + card thickness + margin, in mm. */
  required: number
  /** Space from the board surface to the side panel, derived from the case's published cooler-height limit. */
  available: number
  margin: number
}

/**
 * Vertical mounting is a conceptual configuration: no catalog case records a verified vertical bracket
 * or riser. The depth check uses the same published limit as air-cooler clearance, so it is an
 * approximation of the board-to-panel space, not a manufacturer fit statement.
 */
export function verticalGpuFit(pcCase: CatalogItem<'case'>, gpu: CatalogItem<'gpu'>): VerticalGpuFit {
  const required = Math.round(VERTICAL_GPU_STANDOFF + gpuThicknessMm(gpu.slotWidth) + VERTICAL_GPU_MARGIN)
  const available = pcCase.maxCoolerHeightMm + 4
  return { required, available, margin: available - required }
}

/** The requested mount, or horizontal when the request cannot be represented. */
export function effectiveGpuMount(
  requested: 'horizontal' | 'vertical' | undefined,
  pcCase: CatalogItem<'case'> | undefined,
  gpu: CatalogItem<'gpu'> | undefined,
): 'horizontal' | 'vertical' {
  if (requested !== 'vertical' || !pcCase || !gpu) return 'horizontal'
  return verticalGpuFit(pcCase, gpu).margin >= 0 ? 'vertical' : 'horizontal'
}
