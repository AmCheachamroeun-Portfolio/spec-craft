import type { ResolvedParts } from '@/features/build/parts'
import { cableGuide, type CableStep } from '@/features/build/cables'
import { ramSlotOrder } from '@/features/build/mounting'
import type { PartSlot } from '@/features/build/types'

/**
 * The 12-step assembly walkthrough. Steps follow the order most builders use: parts that are easiest
 * to fit while the motherboard is still on the desk go first, then the board goes into the case.
 *
 * The guide is educational. It adapts to the parts in the build (socket, memory, drives, connectors,
 * cooler type) but never models cable routing, tool access or a particular manufacturer's manual.
 */
export const ASSEMBLY_STEP_IDS = [
  'prepare',
  'cpu',
  'memory',
  'm2',
  'airCooler',
  'psu',
  'board',
  'gpu',
  'drives',
  'liquidFans',
  'cables',
  'finish',
] as const
export type AssemblyStepId = (typeof ASSEMBLY_STEP_IDS)[number]

/** Index of the step in which the motherboard (with everything already on it) moves into the case. */
export const BOARD_INSTALL_STEP = ASSEMBLY_STEP_IDS.indexOf('board')

export interface AssemblyNote {
  /** Key under `assembly.note.`. */
  key: string
  params: Record<string, string | number>
  tone: 'info' | 'warn'
}

export interface AssemblyStep {
  id: AssemblyStepId
  index: number
  /** False when the build has nothing to install in this step; the guide says so instead of hiding it. */
  applies: boolean
  /** Slots that appear in the 3D view during this step. */
  slots: PartSlot[]
  notes: AssemblyNote[]
  /** Cable guide rows, only for the `cables` step. */
  cables: CableStep[]
}

const isM2 = (formFactor: string) => formFactor === 'm2-2280'

/** The step in which a slot's part appears. Unknown slots appear from the start. */
export function stepIndexOfSlot(slot: PartSlot, parts: ResolvedParts): number {
  if (slot === 'case' || slot === 'motherboard') return 0
  if (slot === 'cpu') return 1
  if (slot.startsWith('ram:')) return 2
  if (slot.startsWith('storage:')) {
    const drive = parts.storages[Number(slot.slice(8))]
    return drive && isM2(drive.formFactor) ? 3 : 8
  }
  if (slot === 'cooler') return parts.cooler?.coolerType === 'aio' ? 9 : 4
  if (slot === 'psu') return 5
  if (slot === 'gpu' || slot.startsWith('accessory:')) return 7
  if (slot.startsWith('fan:')) return 9
  return 0
}

/** Whether a slot is shown at the given step. */
export function slotShownAtStep(slot: PartSlot, parts: ResolvedParts, step: number): boolean {
  return stepIndexOfSlot(slot, parts) <= step
}

/** Until this step ends the board and the parts mounted on it sit beside the case. */
export function boardIsOutside(step: number): boolean {
  return step < BOARD_INSTALL_STEP
}

export function buildAssemblySteps(parts: ResolvedParts): AssemblyStep[] {
  const m2Drives = parts.storages.map((drive, index) => ({ drive, index })).filter((entry) => isM2(entry.drive.formFactor))
  const bayDrives = parts.storages.map((drive, index) => ({ drive, index })).filter((entry) => !isM2(entry.drive.formFactor))
  const totalModules = parts.rams.reduce((sum, kit) => sum + kit.modules, 0)
  const cables = cableGuide(parts)
  const aio = parts.cooler?.coolerType === 'aio'
  const fanSlots: PartSlot[] = [...parts.fans.keys()].map((id) => `fan:${id}` as const)

  const notes = (id: AssemblyStepId): AssemblyNote[] => {
    const out: AssemblyNote[] = []
    const add = (key: string, params: AssemblyNote['params'] = {}, tone: AssemblyNote['tone'] = 'info') => out.push({ key, params, tone })
    switch (id) {
      case 'prepare':
        if (parts.motherboard) add('boardFormFactor', { formFactor: parts.motherboard.formFactor })
        if (parts.case) add('caseName', { name: parts.case.name })
        break
      case 'cpu':
        if (parts.cpu) {
          add('cpuSocket', { cpu: parts.cpu.name, socket: parts.cpu.socket })
          add(parts.cpu.socket === 'AM4' ? 'cpuPinsOnChip' : 'cpuPinsOnBoard', { socket: parts.cpu.socket })
        }
        break
      case 'memory':
        if (parts.rams.length > 0) {
          const slots = parts.motherboard?.memorySlots ?? 0
          add('memoryKit', { modules: totalModules, type: parts.rams[0]!.memoryType })
          if (slots >= 4 && totalModules > 0 && totalModules < slots) {
            add('memoryOrder', { first: ramSlotOrder(slots).slice(0, totalModules).map((n) => n + 1).join(', ') })
          }
          if (slots > 0 && totalModules > slots) add('memoryTooMany', { modules: totalModules, slots }, 'warn')
        }
        break
      case 'm2':
        if (m2Drives.length > 0) {
          const slots = parts.motherboard?.m2Slots
          add('m2Count', { count: m2Drives.length })
          if (slots !== undefined && m2Drives.length > slots) add('m2TooMany', { count: m2Drives.length, slots }, 'warn')
        }
        break
      case 'airCooler':
        if (parts.cooler && !aio) add('airCoolerName', { cooler: parts.cooler.name })
        break
      case 'psu':
        if (parts.psu) {
          add('psuForm', { form: parts.psu.formFactor, watts: parts.psu.wattage })
          if (parts.psu.modular !== 'none') add('psuModular', { modular: parts.psu.modular })
        }
        break
      case 'board':
        if (parts.motherboard) add('standoffs', { formFactor: parts.motherboard.formFactor })
        break
      case 'gpu':
        if (parts.gpu) {
          add('gpuConnectors', { gpu: parts.gpu.name, connectors: parts.gpu.powerConnectors.join(', ') })
          if (parts.psu && parts.gpu.powerConnectors.some((c) => c === '16-pin' || c === '12-pin') && !parts.psu.native16Pin) {
            add('gpuAdapter', { gpu: parts.gpu.name }, 'warn')
          }
        }
        if (parts.accessories.length > 0) add('accessories', { count: parts.accessories.length })
        break
      case 'drives':
        if (bayDrives.length > 0) add('bayDrives', { count: bayDrives.length })
        break
      case 'liquidFans':
        if (aio && parts.cooler) add('radiator', { size: parts.cooler.radiatorSizeMm ?? 0, zone: parts.coolerMount ?? '' })
        if (parts.fans.size > 0) add('fanDirections', { count: parts.fans.size })
        break
      case 'cables':
        if (cables.length > 0) add('cableCount', { count: cables.length })
        break
      case 'finish':
        add('firstBoot')
        break
    }
    return out
  }

  const slotsFor = (id: AssemblyStepId): PartSlot[] => {
    switch (id) {
      case 'prepare':
        return [...(parts.case ? (['case'] as const) : []), ...(parts.motherboard ? (['motherboard'] as const) : [])]
      case 'cpu':
        return parts.cpu ? ['cpu'] : []
      case 'memory':
        return parts.rams.map((_, index) => `ram:${index}` as const)
      case 'm2':
        return m2Drives.map((entry) => `storage:${entry.index}` as const)
      case 'airCooler':
        return parts.cooler && !aio ? ['cooler'] : []
      case 'psu':
        return parts.psu ? ['psu'] : []
      case 'board':
        return parts.motherboard ? ['motherboard'] : []
      case 'gpu':
        return [...(parts.gpu ? (['gpu'] as const) : []), ...parts.accessories.map((_, index) => `accessory:${index}` as const)]
      case 'drives':
        return bayDrives.map((entry) => `storage:${entry.index}` as const)
      case 'liquidFans':
        return [...(aio ? (['cooler'] as const) : []), ...fanSlots]
      default:
        return []
    }
  }

  return ASSEMBLY_STEP_IDS.map((id, index) => {
    const slots = slotsFor(id)
    return {
      id,
      index,
      applies: id === 'cables' ? cables.length > 0 : id === 'finish' || id === 'prepare' ? true : slots.length > 0,
      slots,
      notes: notes(id),
      cables: id === 'cables' ? cables : [],
    }
  })
}

/** Which slot the cable guide row points at, so the 3D view can highlight the connector's end. */
export function cableTargetSlot(step: CableStep, parts: ResolvedParts): PartSlot | null {
  switch (step.id) {
    case 'motherboard-power':
    case 'cpu-power':
    case 'cooler-header':
    case 'aio-pump':
      return parts.motherboard ? 'motherboard' : null
    case 'gpu-power':
      return parts.gpu ? 'gpu' : null
    case 'sata-drives': {
      const index = parts.storages.findIndex((drive) => drive.interface === 'sata')
      return index >= 0 ? (`storage:${index}` as const) : null
    }
    case 'case-fans': {
      const first = [...parts.fans.keys()][0]
      return first ? (`fan:${first}` as const) : null
    }
  }
}
