import { radiatorOccupiesSlot } from '@/features/build/model'
import type { Build } from '../build/types'
import {
  resolveParts,
  totalRamGB,
  totalRamModules,
  type ResolvedParts,
} from '../build/parts'
import {
  BOARD_SPECS,
  slotIndex,
  slotZone,
  zoneFanCount,
  zoneSupportsRadiator,
} from '../build/mounting'
import type { Category, FanZone } from '../catalog/schemas'
import { estimatePower, type PowerEstimate } from '../power/power'

export type Severity = 'compatible' | 'warning' | 'incompatible' | 'insufficient' | 'incomplete'
export type IssueSeverity = Exclude<Severity, 'compatible'>

export type RuleId =
  | 'cpu-socket'
  | 'cpu-support'
  | 'memory-type'
  | 'memory-capacity'
  | 'case-form-factor'
  | 'gpu-length'
  | 'gpu-slots'
  | 'cooler-height'
  | 'cooler-socket'
  | 'cooler-rating'
  | 'cooler-ram'
  | 'radiator'
  | 'psu-form-factor'
  | 'psu-length'
  | 'psu-power'
  | 'psu-connector'
  | 'storage-m2'
  | 'storage-sata'
  | 'storage-bays'
  | 'fan-mount'
  | 'expansion'
  | 'required-part'

export type IssueParams = Record<string, string | number>

export interface Issue {
  id: string
  rule: RuleId
  severity: IssueSeverity
  /** Categories involved; the first is the best candidate to replace. */
  categories: Category[]
  messageKey: string
  params: IssueParams
}

export interface CompatReport {
  status: Severity
  issues: Issue[]
  byCategory: Partial<Record<Category, Severity>>
  missing: Category[]
  power: PowerEstimate
  /** Number of the seven required slots that are filled (plus a GPU when needed). */
  completion: { filled: number; total: number }
  /**
   * Checks SpecCraft cannot make because the catalog holds no verified data for them. A build with
   * none of these still is not proven to fit: they are the gaps behind a "compatible" result.
   */
  notChecked: NotChecked[]
}

export type NotCheckedId =
  | 'psu-dimensions'
  | 'psu-cables'
  | 'storage-lanes'
  | 'memory-support-list'
  | 'radiator-gpu'

export interface NotChecked {
  id: NotCheckedId
  categories: Category[]
  messageKey: string
}

function notCheckedFor(parts: ResolvedParts): NotChecked[] {
  const out: NotChecked[] = []
  // The length check runs only when both the power supply length and the case limit are recorded.
  if (parts.psu && parts.case && (parts.psu.lengthMm === undefined || parts.case.maxPsuLengthMm === undefined)) {
    out.push({ id: 'psu-dimensions', categories: ['psu', 'case'], messageKey: 'compat.notChecked.psuDimensions' })
  }
  if (parts.gpu && parts.case && parts.cooler?.coolerType === 'aio' && parts.coolerMount === 'front') {
    out.push({ id: 'radiator-gpu', categories: ['cooler', 'gpu'], messageKey: 'compat.notChecked.radiatorGpu' })
  }
  if (parts.psu && (parts.gpu || parts.storages.length > 0)) {
    out.push({ id: 'psu-cables', categories: ['psu'], messageKey: 'compat.notChecked.psuCables' })
  }
  if (parts.motherboard && parts.storages.length > 0) {
    out.push({ id: 'storage-lanes', categories: ['motherboard', 'storage'], messageKey: 'compat.notChecked.storageLanes' })
  }
  if (parts.motherboard && parts.rams.length > 0) {
    out.push({ id: 'memory-support-list', categories: ['motherboard', 'ram'], messageKey: 'compat.notChecked.memorySupportList' })
  }
  return out
}

const SEVERITY_RANK: Record<Severity, number> = {
  compatible: 0,
  warning: 1,
  insufficient: 2,
  incomplete: 3,
  incompatible: 4,
}

export function worstSeverity(values: readonly Severity[]): Severity {
  return values.reduce<Severity>(
    (worst, value) => (SEVERITY_RANK[value] > SEVERITY_RANK[worst] ? value : worst),
    'compatible',
  )
}

interface Ctx {
  build: Build
  parts: ResolvedParts
  power: PowerEstimate
}

type Rule = (ctx: Ctx) => Issue[]

function issue(
  rule: RuleId,
  severity: IssueSeverity,
  categories: Category[],
  messageKey: string,
  params: IssueParams = {},
): Issue {
  // The id is finished in evaluateBuild, which numbers repeats within one report. No shared state.
  return { id: `${rule}:${messageKey}`, rule, severity, categories, messageKey, params }
}

const TIGHT_MARGIN_MM = 10

/** Millimetre margins come from catalog decimals (357.6) and must not show float noise (2.3999999999999773). */
const roundMm = (value: number) => Math.round(value * 10) / 10

const cpuSocketRule: Rule = ({ parts: { cpu, motherboard } }) => {
  if (!cpu || !motherboard || cpu.socket === motherboard.socket) return []
  return [
    issue('cpu-socket', 'incompatible', ['cpu', 'motherboard'], 'compat.socketMismatch', {
      cpu: cpu.name,
      cpuSocket: cpu.socket,
      board: motherboard.name,
      boardSocket: motherboard.socket,
    }),
  ]
}

const cpuSupportRule: Rule = ({ parts: { cpu, motherboard } }) => {
  if (!cpu || !motherboard || cpu.socket !== motherboard.socket) return []
  const families = motherboard.supportedCpuFamilies
  if (!families) {
    return [
      issue('cpu-support', 'insufficient', ['motherboard', 'cpu'], 'compat.cpuSupportUnknown', {
        board: motherboard.name,
        chipset: motherboard.chipset,
      }),
    ]
  }
  if (!families.includes(cpu.family)) {
    return [
      issue('cpu-support', 'incompatible', ['motherboard', 'cpu'], 'compat.cpuNotSupported', {
        cpu: cpu.name,
        board: motherboard.name,
        chipset: motherboard.chipset,
      }),
    ]
  }
  if (motherboard.biosUpdateFamilies.includes(cpu.family)) {
    return [
      issue('cpu-support', 'warning', ['motherboard', 'cpu'], 'compat.biosUpdate', {
        cpu: cpu.name,
        board: motherboard.name,
      }),
    ]
  }
  return []
}

const memoryRule: Rule = ({ parts }) => {
  const { motherboard, cpu, rams } = parts
  const out: Issue[] = []
  if (motherboard) {
    for (const kit of rams) {
      if (kit.memoryType !== motherboard.memoryType) {
        out.push(
          issue('memory-type', 'incompatible', ['ram', 'motherboard'], 'compat.memoryTypeMismatch', {
            ram: kit.name,
            ramType: kit.memoryType,
            board: motherboard.name,
            boardType: motherboard.memoryType,
          }),
        )
      }
    }
  }
  if (cpu) {
    for (const kit of rams) {
      if (!cpu.memoryTypes.includes(kit.memoryType)) {
        out.push(
          issue('memory-type', 'incompatible', ['ram', 'cpu'], 'compat.cpuMemoryType', {
            cpu: cpu.name,
            ramType: kit.memoryType,
          }),
        )
      }
    }
  }
  if (motherboard && rams.length > 0) {
    const modules = totalRamModules(parts)
    if (modules > motherboard.memorySlots) {
      out.push(
        issue('memory-capacity', 'incompatible', ['ram', 'motherboard'], 'compat.memorySlots', {
          modules,
          slots: motherboard.memorySlots,
          board: motherboard.name,
        }),
      )
    }
    const capacity = totalRamGB(parts)
    const limit = Math.min(motherboard.maxMemoryGB, cpu?.maxMemoryGB ?? motherboard.maxMemoryGB)
    if (capacity > limit) {
      out.push(
        issue('memory-capacity', 'incompatible', ['ram', 'motherboard'], 'compat.memoryCapacity', {
          capacity,
          max: limit,
        }),
      )
    }
    const first = rams[0]
    if (
      rams.length > 1 &&
      first &&
      rams.some(
        (kit) =>
          kit.speedMTs !== first.speedMTs || kit.capacityPerModuleGB !== first.capacityPerModuleGB,
      )
    ) {
      out.push(issue('memory-capacity', 'warning', ['ram'], 'compat.memoryMixed'))
    }
  }
  return out
}

const caseFormFactorRule: Rule = ({ parts: { case: pcCase, motherboard } }) => {
  if (!pcCase || !motherboard || pcCase.formFactors.includes(motherboard.formFactor)) return []
  return [
    issue('case-form-factor', 'incompatible', ['motherboard', 'case'], 'compat.formFactorMismatch', {
      board: motherboard.name,
      formFactor: motherboard.formFactor,
      case: pcCase.name,
    }),
  ]
}

function availableGpuSlots(parts: ResolvedParts): number | null {
  const { case: pcCase, motherboard } = parts
  if (!pcCase) return null
  const boardLimit = motherboard ? BOARD_SPECS[motherboard.formFactor].expansionSlotsBelow : 5
  return Math.min(pcCase.expansionSlots, boardLimit)
}

const gpuRule: Rule = ({ parts }) => {
  const { gpu, case: pcCase } = parts
  if (!gpu) return []
  const out: Issue[] = []
  if (pcCase) {
    const margin = pcCase.maxGpuLengthMm - gpu.lengthMm
    if (margin < 0) {
      out.push(
        issue('gpu-length', 'incompatible', ['gpu', 'case'], 'compat.gpuTooLong', {
          gpu: gpu.name,
          length: gpu.lengthMm,
          max: pcCase.maxGpuLengthMm,
          case: pcCase.name,
        }),
      )
    } else if (margin < TIGHT_MARGIN_MM) {
      out.push(
        issue('gpu-length', 'warning', ['gpu', 'case'], 'compat.gpuTight', {
          gpu: gpu.name,
          length: gpu.lengthMm,
          max: pcCase.maxGpuLengthMm,
          margin: roundMm(margin),
          case: pcCase.name,
        }),
      )
    }
    const slots = availableGpuSlots(parts)
    if (slots !== null && gpu.slotWidth > slots) {
      out.push(
        issue('gpu-slots', 'incompatible', ['gpu', 'case'], 'compat.gpuSlots', {
          gpu: gpu.name,
          slots: gpu.slotWidth,
          available: slots,
        }),
      )
    }
  }
  if (gpu.dimensionBasis === 'representative') {
    out.push(
      issue('gpu-length', 'warning', ['gpu'], 'compat.gpuRepresentative', {
        gpu: gpu.name,
        length: gpu.lengthMm,
      }),
    )
  }
  return out
}

const coolerRule: Rule = ({ parts }) => {
  const { cooler, cpu, case: pcCase, rams } = parts
  if (!cooler) return []
  const out: Issue[] = []
  if (cpu && !cooler.sockets.includes(cpu.socket)) {
    out.push(
      issue('cooler-socket', 'incompatible', ['cooler', 'cpu'], 'compat.coolerSocket', {
        cooler: cooler.name,
        socket: cpu.socket,
      }),
    )
  }
  if (cooler.coolerType === 'air' && cooler.heightMm !== undefined && pcCase) {
    const margin = pcCase.maxCoolerHeightMm - cooler.heightMm
    if (margin < 0) {
      out.push(
        issue('cooler-height', 'incompatible', ['cooler', 'case'], 'compat.coolerTooTall', {
          cooler: cooler.name,
          height: cooler.heightMm,
          max: pcCase.maxCoolerHeightMm,
          case: pcCase.name,
        }),
      )
    } else if (margin < 5) {
      out.push(
        issue('cooler-height', 'warning', ['cooler', 'case'], 'compat.coolerTight', {
          cooler: cooler.name,
          height: cooler.heightMm,
          max: pcCase.maxCoolerHeightMm,
          margin: roundMm(margin),
          case: pcCase.name,
        }),
      )
    }
  }
  if (cooler.ratedTdpW !== undefined && cpu && cooler.ratedTdpW < cpu.tdpW) {
    out.push(
      issue('cooler-rating', 'warning', ['cooler', 'cpu'], 'compat.coolerRating', {
        cooler: cooler.name,
        rating: cooler.ratedTdpW,
        cpu: cpu.name,
        tdp: cpu.tdpW,
      }),
    )
  }
  if (cooler.coolerType === 'air' && cooler.ramClearanceMm !== undefined) {
    for (const kit of rams) {
      if (kit.heightMm === undefined) {
        out.push(
          issue('cooler-ram', 'insufficient', ['ram', 'cooler'], 'compat.ramHeightUnknown', {
            ram: kit.name,
            cooler: cooler.name,
            clearance: cooler.ramClearanceMm,
          }),
        )
      } else if (kit.heightMm > cooler.ramClearanceMm) {
        out.push(
          issue('cooler-ram', 'warning', ['ram', 'cooler'], 'compat.ramClearance', {
            ram: kit.name,
            height: kit.heightMm,
            cooler: cooler.name,
            clearance: cooler.ramClearanceMm,
          }),
        )
      }
    }
  }
  return out
}

const radiatorRule: Rule = ({ build, parts }) => {
  const { cooler, case: pcCase } = parts
  if (!cooler || cooler.coolerType !== 'aio' || !pcCase || cooler.radiatorSizeMm === undefined)
    return []
  const size = cooler.radiatorSizeMm
  const mount = build.coolerMount
  if (!mount || !zoneSupportsRadiator(pcCase, mount, size)) {
    return [
      issue('radiator', 'incompatible', ['cooler', 'case'], 'compat.radiatorUnsupported', {
        cooler: cooler.name,
        size,
        case: pcCase.name,
      }),
    ]
  }
  const conflicts = Array.from(parts.fans).filter(([slot, fan]) => radiatorOccupiesSlot(build, slot, fan.sizeMm))
  return conflicts.length ? [
    issue('radiator', 'warning', ['fan', 'cooler'], 'compat.radiatorFanConflict', {
      zone: mount, count: conflicts.length,
    }),
  ] : []
}

const psuRule: Rule = ({ parts, power }) => {
  const { psu, case: pcCase, gpu } = parts
  if (!psu) return []
  const out: Issue[] = []
  if (pcCase && !pcCase.psuFormFactors.includes(psu.formFactor)) {
    if (psu.formFactor === 'SFX' && pcCase.psuFormFactors.includes('ATX')) {
      out.push(
        issue('psu-form-factor', 'warning', ['psu', 'case'], 'compat.psuNeedsAdapter', {
          psu: psu.name,
          case: pcCase.name,
        }),
      )
    } else {
      out.push(
        issue('psu-form-factor', 'incompatible', ['psu', 'case'], 'compat.psuFormFactor', {
          psu: psu.name,
          formFactor: psu.formFactor,
          case: pcCase.name,
        }),
      )
    }
  }
  if (pcCase && psu.lengthMm !== undefined && pcCase.maxPsuLengthMm !== undefined) {
    const margin = pcCase.maxPsuLengthMm - psu.lengthMm
    if (margin < 0) {
      out.push(
        issue('psu-length', 'incompatible', ['psu', 'case'], 'compat.psuTooLong', {
          psu: psu.name,
          length: psu.lengthMm,
          case: pcCase.name,
          max: pcCase.maxPsuLengthMm,
        }),
      )
    } else if (margin < TIGHT_MARGIN_MM) {
      out.push(
        issue('psu-length', 'warning', ['psu', 'case'], 'compat.psuLengthTight', {
          psu: psu.name,
          length: psu.lengthMm,
          margin: roundMm(margin),
          case: pcCase.name,
          max: pcCase.maxPsuLengthMm,
        }),
      )
    }
  }
  if (power.totalW > 0) {
    if (psu.wattage < power.totalW) {
      out.push(
        issue('psu-power', 'incompatible', ['psu'], 'compat.psuUnderpowered', {
          psu: psu.name,
          watts: psu.wattage,
          load: power.totalW,
        }),
      )
    } else if (psu.wattage < power.recommendedW) {
      out.push(
        issue('psu-power', 'warning', ['psu'], 'compat.psuHeadroom', {
          psu: psu.name,
          watts: psu.wattage,
          recommended: power.recommendedW,
        }),
      )
    }
  }
  if (gpu && psu.wattage < gpu.recommendedPsuW) {
    out.push(
      issue('psu-power', 'warning', ['psu', 'gpu'], 'compat.psuGpuRecommendation', {
        gpu: gpu.name,
        recommended: gpu.recommendedPsuW,
        psu: psu.name,
        watts: psu.wattage,
      }),
    )
  }
  if (gpu && gpu.powerConnectors.includes('16-pin') && !psu.native16Pin) {
    out.push(
      issue('psu-connector', 'warning', ['psu', 'gpu'], 'compat.gpuConnector16', {
        gpu: gpu.name,
        psu: psu.name,
      }),
    )
  }
  return out
}

const storageRule: Rule = ({ parts }) => {
  const { storages, motherboard, case: pcCase } = parts
  if (storages.length === 0) return []
  const out: Issue[] = []
  const nvme = storages.filter((drive) => drive.interface === 'nvme').length
  const sata = storages.filter((drive) => drive.interface === 'sata')
  if (motherboard) {
    if (nvme > motherboard.m2Slots) {
      out.push(
        issue('storage-m2', 'incompatible', ['storage', 'motherboard'], 'compat.m2Slots', {
          count: nvme,
          slots: motherboard.m2Slots,
          board: motherboard.name,
        }),
      )
    }
    if (sata.length > motherboard.sataPorts) {
      out.push(
        issue('storage-sata', 'incompatible', ['storage', 'motherboard'], 'compat.sataPorts', {
          count: sata.length,
          ports: motherboard.sataPorts,
          board: motherboard.name,
        }),
      )
    }
  }
  if (pcCase) {
    const hdd = sata.filter((drive) => drive.formFactor === '3.5').length
    const ssd = sata.filter((drive) => drive.formFactor === '2.5').length
    if (hdd > pcCase.bays35) {
      out.push(
        issue('storage-bays', 'incompatible', ['storage', 'case'], 'compat.driveBays35', {
          count: hdd,
          bays: pcCase.bays35,
          case: pcCase.name,
        }),
      )
    }
    const freeLarge = Math.max(0, pcCase.bays35 - hdd)
    if (ssd > pcCase.bays25 + freeLarge) {
      out.push(
        issue('storage-bays', 'incompatible', ['storage', 'case'], 'compat.driveBays25', {
          count: ssd,
          bays: pcCase.bays25 + freeLarge,
          case: pcCase.name,
        }),
      )
    } else if (ssd > pcCase.bays25) {
      out.push(
        issue('storage-bays', 'warning', ['storage', 'case'], 'compat.driveBays25Adapter', {
          count: ssd,
          bays: pcCase.bays25,
        }),
      )
    }
  }
  return out
}

const fanRule: Rule = ({ parts }) => {
  const { case: pcCase, fans } = parts
  if (!pcCase || fans.size === 0) return []
  const out: Issue[] = []
  const sizesByZone = new Map<FanZone, Set<number>>()
  for (const [slot, fan] of fans) {
    const zone = slotZone(slot)
    const spec = pcCase.fanZones[zone]
    if (!spec || !spec.sizes.includes(fan.sizeMm) || slotIndex(slot) >= zoneFanCount(spec.span, fan.sizeMm)) {
      out.push(
        issue('fan-mount', 'incompatible', ['fan', 'case'], 'compat.fanSizeUnsupported', {
          fan: fan.name,
          size: fan.sizeMm,
          zone,
          case: pcCase.name,
        }),
      )
    }
    const set = sizesByZone.get(zone) ?? new Set<number>()
    set.add(fan.sizeMm)
    sizesByZone.set(zone, set)
  }
  for (const [zone, sizes] of sizesByZone) {
    if (sizes.size > 1)
      out.push(issue('fan-mount', 'incompatible', ['fan'], 'compat.fanMixedSizes', { zone }))
  }
  return out
}

const expansionRule: Rule = ({ parts }) => {
  const { gpu, accessories, case: pcCase, motherboard } = parts
  if (accessories.length === 0) return []
  const out: Issue[] = []
  if (motherboard?.formFactor === 'ITX' && gpu) {
    out.push(
      issue('expansion', 'incompatible', ['accessory', 'motherboard'], 'compat.itxSinglePcie', {
        board: motherboard.name,
      }),
    )
  } else if (pcCase) {
    const used = (gpu ? Math.ceil(gpu.slotWidth) : 0) + accessories.length
    const available = availableGpuSlots(parts) ?? pcCase.expansionSlots
    if (used > Math.max(available, pcCase.expansionSlots - 1)) {
      out.push(
        issue('expansion', 'incompatible', ['accessory', 'case'], 'compat.expansionSlots', {
          used,
          available: pcCase.expansionSlots,
        }),
      )
    }
  }
  return out
}

const RULES: readonly Rule[] = [
  cpuSocketRule,
  cpuSupportRule,
  memoryRule,
  caseFormFactorRule,
  gpuRule,
  coolerRule,
  radiatorRule,
  psuRule,
  storageRule,
  fanRule,
  expansionRule,
]

/** Required parts and whether each is present. The GPU is only required without integrated graphics. */
export function requiredCategories(parts: ResolvedParts): { category: Category; present: boolean }[] {
  const list: { category: Category; present: boolean }[] = [
    { category: 'case', present: !!parts.case },
    { category: 'motherboard', present: !!parts.motherboard },
    { category: 'cpu', present: !!parts.cpu },
    { category: 'ram', present: parts.rams.length > 0 },
    { category: 'storage', present: parts.storages.length > 0 },
    { category: 'psu', present: !!parts.psu },
    { category: 'cooler', present: !!parts.cooler },
  ]
  if (parts.cpu && !parts.cpu.integratedGraphics) list.push({ category: 'gpu', present: !!parts.gpu })
  return list
}

export function evaluateBuild(build: Build, headroomPercent?: number): CompatReport {
  const parts = resolveParts(build)
  const power = estimatePower(parts, headroomPercent)
  const ctx: Ctx = { build, parts, power }
  const issues = RULES.flatMap((rule) => rule(ctx))

  const required = requiredCategories(parts)
  const missing = required.filter((entry) => !entry.present).map((entry) => entry.category)
  for (const category of missing) {
    issues.push(issue('required-part', 'incomplete', [category], 'compat.missingPart', { part: category }))
  }

  const seen = new Map<string, number>()
  for (const entry of issues) {
    const n = (seen.get(entry.id) ?? 0) + 1
    seen.set(entry.id, n)
    entry.id = `${entry.id}:${n}`
  }

  const byCategory: Partial<Record<Category, Severity>> = {}
  const installed: Category[] = []
  if (parts.case) installed.push('case')
  if (parts.motherboard) installed.push('motherboard')
  if (parts.cpu) installed.push('cpu')
  if (parts.gpu) installed.push('gpu')
  if (parts.rams.length) installed.push('ram')
  if (parts.storages.length) installed.push('storage')
  if (parts.psu) installed.push('psu')
  if (parts.cooler) installed.push('cooler')
  if (parts.fans.size) installed.push('fan')
  if (parts.accessories.length) installed.push('accessory')
  for (const category of installed) byCategory[category] = 'compatible'
  for (const entry of issues) {
    for (const category of entry.categories) {
      byCategory[category] = worstSeverity([byCategory[category] ?? 'compatible', entry.severity])
    }
  }

  const real = issues.filter((entry) => entry.severity !== 'incomplete')
  let status: Severity
  if (real.some((entry) => entry.severity === 'incompatible')) status = 'incompatible'
  else if (missing.length > 0) status = 'incomplete'
  else if (real.some((entry) => entry.severity === 'insufficient')) status = 'insufficient'
  else if (real.some((entry) => entry.severity === 'warning')) status = 'warning'
  else status = 'compatible'

  return {
    status,
    issues,
    byCategory,
    missing,
    power,
    completion: { filled: required.length - missing.length, total: required.length },
    notChecked: notCheckedFor(parts),
  }
}

/** Counts issues by severity for compact summaries. */
export function countIssues(report: CompatReport): Record<IssueSeverity, number> {
  const counts: Record<IssueSeverity, number> = {
    warning: 0,
    incompatible: 0,
    insufficient: 0,
    incomplete: 0,
  }
  for (const entry of report.issues) counts[entry.severity] += 1
  return counts
}
