import type { Category } from '../catalog/schemas'
import type { CompatReport } from '../compat/engine'
import type { ResolvedParts } from './parts'

/**
 * Build completion checklist. Pure and deterministic: every state is derived from the compatibility
 * report, so the checklist can never disagree with the issues list.
 *
 * Steps follow the order in which a build is normally put together. A step is
 *  - `done`       the part is installed and has no blocking problem,
 *  - `todo`       the part is required and not installed yet,
 *  - `attention`  the part is installed (or checked) but has a blocking problem to resolve,
 *  - `optional`   the part is not required for this build.
 */

export const CHECKLIST_STEPS = [
  'case',
  'motherboard',
  'cpu',
  'cooler',
  'ram',
  'storage',
  'gpu',
  'psu',
  'fans',
  'compat',
  'power',
] as const
export type ChecklistStepId = (typeof CHECKLIST_STEPS)[number]
export type ChecklistState = 'done' | 'todo' | 'attention' | 'optional'

export interface ChecklistStep {
  id: ChecklistStepId
  state: ChecklistState
  /** Catalog category the step installs, when it is a hardware step. */
  category: Category | null
  required: boolean
}

export interface Checklist {
  steps: ChecklistStep[]
  /** Required steps that are done. */
  done: number
  /** Required steps in total. */
  total: number
  /** First required step that still needs work, in assembly order. */
  next: ChecklistStepId | null
  complete: boolean
}

const BLOCKING = new Set(['incompatible', 'insufficient'])

export function buildChecklist(parts: ResolvedParts, report: CompatReport): Checklist {
  const hardware = (
    id: ChecklistStepId,
    category: Category,
    installed: boolean,
    required = true,
  ): ChecklistStep => {
    const severity = report.byCategory[category]
    const state: ChecklistState = installed
      ? severity !== undefined && BLOCKING.has(severity)
        ? 'attention'
        : 'done'
      : required
        ? 'todo'
        : 'optional'
    return { id, state, category, required }
  }

  const needsGpu = Boolean(parts.cpu) && !parts.cpu?.integratedGraphics
  const hasHardware = Boolean(parts.case || parts.motherboard || parts.cpu)

  const steps: ChecklistStep[] = [
    hardware('case', 'case', Boolean(parts.case)),
    hardware('motherboard', 'motherboard', Boolean(parts.motherboard)),
    hardware('cpu', 'cpu', Boolean(parts.cpu)),
    hardware('cooler', 'cooler', Boolean(parts.cooler)),
    hardware('ram', 'ram', parts.rams.length > 0),
    hardware('storage', 'storage', parts.storages.length > 0),
    hardware('gpu', 'gpu', Boolean(parts.gpu), needsGpu),
    hardware('psu', 'psu', Boolean(parts.psu)),
    // Case fans are never required; a build works with the fans the cooler and case already provide.
    hardware('fans', 'fan', parts.fans.size > 0, false),
  ]

  const hardwareReady = steps.filter((s) => s.required).every((s) => s.state === 'done')
  const blocking = report.issues.some((i) => BLOCKING.has(i.severity))
  steps.push({
    id: 'compat',
    category: null,
    required: true,
    state: blocking ? 'attention' : hardwareReady ? 'done' : 'todo',
  })

  // Any power finding, including a warning about headroom or the card's recommended wattage, needs a look.
  const powerIssue = report.issues.some((i) => i.rule === 'psu-power')
  steps.push({
    id: 'power',
    category: null,
    required: true,
    state: !parts.psu || report.power.totalW === 0 ? 'todo' : powerIssue ? 'attention' : 'done',
  })

  const required = steps.filter((s) => s.required)
  const done = required.filter((s) => s.state === 'done').length
  const next = required.find((s) => s.state !== 'done')?.id ?? null
  return {
    steps: hasHardware
      ? steps
      : steps.map((s) => (s.state === 'done' ? { ...s, state: 'todo' } : s)),
    done,
    total: required.length,
    next,
    complete: next === null,
  }
}
