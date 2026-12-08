import { listItems, type CatalogItem } from '../catalog/catalog'
import type { Category } from '../catalog/schemas'
import { getItem } from '../catalog/catalog'
import { createEmptyBuild, installItem } from '../build/model'
import { resolveParts } from '../build/parts'
import type { Build } from '../build/types'
import { evaluateBuild, type CompatReport, type Issue, type Severity } from '../compat/engine'
import {
  isUnavailable,
  resolvePrice,
  summarizePrices,
  type PriceInfo,
  type PriceOptions,
} from '../pricing/pricing'
import { fitScore, USE_CASE_PROFILES, type UseCaseId, type UseCaseProfile } from './useCases'
import {
  casePasses,
  DEFAULT_REQUIREMENTS,
  effectiveRules,
  gpuPasses,
  meetsRules,
  preferenceAdjustment,
  storageGBOf,
  type EffectiveRules,
  type PlanRequirements,
} from './requirements'
import { totalRamGB } from '../build/parts'

/**
 * Deterministic build planner.
 *
 * Given a budget and a use case, it searches the bundled catalog for complete builds that the
 * compatibility engine accepts, scores them with the use-case profile (specification targets, no
 * benchmarks) and returns up to three alternatives. It never calls a network or a model, and the same
 * request always returns the same plan.
 *
 * Hard rules:
 *  - a build with any incompatible or insufficient-information finding is never returned;
 *  - the total never exceeds the budget; parts with no known price are never chosen;
 *  - parts the collected data lists as out of stock or discontinued are skipped unless asked for;
 *  - parts the person locked are kept exactly as they are.
 */

export const PLAN_CATEGORIES = [
  'case',
  'motherboard',
  'cpu',
  'ram',
  'cooler',
  'gpu',
  'storage',
  'psu',
] as const
export type PlanCategory = (typeof PLAN_CATEGORIES)[number]

export type PlanKind = 'best-fit' | 'balanced' | 'lowest-cost'

export interface PlanRequest {
  budgetUsd: number
  useCase: UseCaseId
  headroomPercent: number
  /** Hard minimums and preferences beyond the use case. Anything left out means "no preference". */
  requirements?: Partial<PlanRequirements>
  /** Existing build. Categories in `locked` are kept; every other part is chosen by the planner. */
  base?: Build
  locked?: readonly PlanCategory[]
  /** Offer parts the collected data lists as out of stock or discontinued. Default false. */
  allowUnavailable?: boolean
  /** Skip parts whose collected price is outdated instead of flagging them. Default false. */
  excludeOutdated?: boolean
  prices?: PriceOptions['prices']
  now?: number
}

export interface PlanReason {
  key: string
  params: Record<string, string | number>
}

export interface PlanOption {
  /** Roles this build fills; one build can be both the balanced and the lowest-cost pick. */
  kinds: PlanKind[]
  build: Build
  totalUsd: number
  remainingUsd: number
  /** 0 to 100 specification fit for the use case. This is not a performance figure. */
  score: number
  reportStatus: Severity
  warningCount: number
  /** Chosen or locked parts priced from collected data that has gone stale. */
  outdatedCount: number
  /** Parts with no known price (only possible for locked parts); they are not in the total. */
  unknownPriceCount: number
  unavailableCount: number
  /** Installed parts whose specifications have not been fully verified against a manufacturer source. */
  unverifiedParts: number
  partCount: number
  /** Checks the compatibility engine could not make for this build, so a "compatible" result has gaps. */
  notCheckedCount: number
  /** Specification fit per 100 USD spent. A price-to-specification measure, not performance per dollar. */
  fitPer100Usd: number | null
  reasons: PlanReason[]
}

export type PlanStatus =
  'ok' | 'budget-too-low' | 'locked-incompatible' | 'locked-over-budget' | 'no-valid-configuration'

export interface ExclusionCounts {
  unknownPrice: number
  unavailable: number
  outdated: number
  /** Candidate rejections by the compatibility engine, summed over every partial build tried. */
  incompatible: number
  insufficient: number
  overBudget: number
  /** Rejected by a hard requirement (case size, minimum memory or storage, graphics card needs). */
  requirement: number
}

export interface PlanDiagnostics {
  excluded: Partial<Record<PlanCategory, ExclusionCounts>>
  /** Cheapest total of any valid configuration found when the budget was ignored. */
  minimumBudgetUsd: number | null
  /** Findings in the locked parts themselves, when that is why no plan exists. */
  lockedIssues: Issue[]
  lockedTotalUsd: number
  /** First category for which no compatible part remained, when no configuration exists at all. */
  blockedAt: PlanCategory | null
}

export interface Plan {
  status: PlanStatus
  options: PlanOption[]
  diagnostics: PlanDiagnostics
}

const BEAM_WIDTH = 160
/** Cost weights for the three beams: pure fit, a balanced trade-off and a strong cost bias. */
const LAMBDAS = [0, 0.6, 2.5] as const
const WARNING_PENALTY = 2
const BALANCED_MIN_SHARE = 0.85
const LOWEST_COST_MIN_SHARE = 0.6

interface State {
  build: Build
  costUsd: number
  score: number
  warnings: number
  signature: string
}

const signatureOf = (build: Build): string =>
  [
    build.caseId,
    build.motherboardId,
    build.cpuId,
    build.coolerId,
    build.gpuId,
    build.psuId,
    build.ramIds.join('+'),
    build.storageIds.join('+'),
  ].join('|')

const emptyCounts = (): ExclusionCounts => ({
  unknownPrice: 0,
  unavailable: 0,
  outdated: 0,
  incompatible: 0,
  insufficient: 0,
  overBudget: 0,
  requirement: 0,
})

const blockingIssues = (report: CompatReport): Issue[] =>
  report.issues.filter((i) => i.severity === 'incompatible' || i.severity === 'insufficient')

const warningCount = (report: CompatReport): number =>
  report.issues.filter((i) => i.severity === 'warning').length

function lockedKeysOf(request: PlanRequest): Set<PlanCategory> {
  const base = request.base
  const out = new Set<PlanCategory>()
  if (!base) return out
  for (const category of request.locked ?? []) {
    const present =
      (category === 'case' && base.caseId) ||
      (category === 'motherboard' && base.motherboardId) ||
      (category === 'cpu' && base.cpuId) ||
      (category === 'cooler' && base.coolerId) ||
      (category === 'psu' && base.psuId) ||
      (category === 'ram' && base.ramIds.length > 0) ||
      (category === 'storage' && base.storageIds.length > 0) ||
      // Locking "no graphics card" is meaningful: it asks the planner to stay on integrated graphics.
      category === 'gpu'
    if (present) out.add(category)
  }
  return out
}

/** The starting build: empty apart from the locked parts and the person's own price overrides. */
function startingBuild(request: PlanRequest, locked: Set<PlanCategory>): Build {
  const base = request.base
  let build = createEmptyBuild(base?.name ?? 'Planned build', base?.appearance, null)
  build = {
    ...build,
    priceOverrides: { ...(base?.priceOverrides ?? {}) },
    budgetUsd: request.budgetUsd,
  }
  if (!base) return build
  const install = (category: Category, id: string | null) => {
    const item = id ? getItem(category, id) : undefined
    if (item) build = installItem(build, item)
  }
  if (locked.has('case')) install('case', base.caseId)
  if (locked.has('motherboard')) install('motherboard', base.motherboardId)
  if (locked.has('cpu')) install('cpu', base.cpuId)
  if (locked.has('gpu')) install('gpu', base.gpuId)
  if (locked.has('ram')) for (const id of base.ramIds) install('ram', id)
  if (locked.has('storage')) for (const id of base.storageIds) install('storage', id)
  if (locked.has('cooler')) install('cooler', base.coolerId)
  if (locked.has('psu')) install('psu', base.psuId)
  return build
}

interface Search {
  states: State[]
  blockedAt: PlanCategory | null
}

class Planner {
  private readonly profile: UseCaseProfile
  private readonly req: PlanRequirements
  private readonly rules: EffectiveRules
  private readonly priceOptions: PriceOptions
  private readonly infoCache = new Map<string, PriceInfo>()
  readonly excluded: Partial<Record<PlanCategory, ExclusionCounts>> = {}

  private readonly request: PlanRequest
  private readonly start: Build
  private readonly locked: Set<PlanCategory>

  constructor(request: PlanRequest, start: Build, locked: Set<PlanCategory>) {
    this.request = request
    this.start = start
    this.locked = locked
    this.profile = USE_CASE_PROFILES[request.useCase]
    this.req = { ...DEFAULT_REQUIREMENTS, ...request.requirements }
    this.rules = effectiveRules(this.profile, this.req)
    this.priceOptions = {
      ...(request.prices ? { prices: request.prices } : {}),
      now: request.now ?? Date.now(),
    }
  }

  info(item: CatalogItem): PriceInfo {
    let cached = this.infoCache.get(item.id)
    if (!cached) {
      cached = resolvePrice(item, this.start.priceOverrides, this.priceOptions)
      this.infoCache.set(item.id, cached)
    }
    return cached
  }

  private counts(category: PlanCategory): ExclusionCounts {
    return (this.excluded[category] ??= emptyCounts())
  }

  private readonly candidateCache = new Map<PlanCategory, { item: CatalogItem; price: number }[]>()

  /** Candidates that pass the price and availability filters. Compatibility is checked per state. */
  private candidates(category: PlanCategory): { item: CatalogItem; price: number }[] {
    const cached = this.candidateCache.get(category)
    if (cached) return cached
    const out: { item: CatalogItem; price: number }[] = []
    const counts = this.counts(category)
    for (const item of listItems(category) as readonly CatalogItem[]) {
      const info = this.info(item)
      if (info.unitUsd === null) {
        counts.unknownPrice += 1
        continue
      }
      if (!this.request.allowUnavailable && isUnavailable(info.availability)) {
        counts.unavailable += 1
        continue
      }
      if (
        this.request.excludeOutdated &&
        info.kind === 'collected' &&
        info.freshness === 'outdated'
      ) {
        counts.outdated += 1
        continue
      }
      // Hand-entered parts are never chosen automatically.
      if (item.custom) continue
      if (
        (item.category === 'case' && !casePasses(item as CatalogItem<'case'>, this.rules)) ||
        (item.category === 'gpu' && !gpuPasses(item as CatalogItem<'gpu'>, this.rules))
      ) {
        counts.requirement += 1
        continue
      }
      out.push({ item, price: info.unitUsd })
    }
    out.sort((a, b) => a.price - b.price || a.item.id.localeCompare(b.item.id))
    this.candidateCache.set(category, out)
    return out
  }

  lockedCost(): { total: number; unknown: number } {
    const parts = resolveParts(this.start)
    const summary = summarizePrices(this.start, parts, this.priceOptions)
    return { total: summary.totalUsd, unknown: summary.unknownCount }
  }

  private scoreOf(build: Build, report: CompatReport): number {
    const parts = resolveParts(build)
    return (
      fitScore(parts, this.profile).total +
      preferenceAdjustment({ parts, report, profile: this.profile, req: this.req })
    )
  }

  hardRules(): EffectiveRules {
    return this.rules
  }

  search(budgetUsd: number, lambda: number, width: number): Search {
    const steps = PLAN_CATEGORIES.filter((c) => !this.locked.has(c))
    const options = new Map(steps.map((c) => [c, this.candidates(c)]))
    // Cheapest possible price of everything still to come, so branches that cannot finish are cut early.
    const minAfter: number[] = steps.map((_, i) =>
      steps
        .slice(i + 1)
        .reduce(
          (sum, c) =>
            sum + (c === 'gpu' ? 0 : (options.get(c)?.[0]?.price ?? Number.POSITIVE_INFINITY)),
          0,
        ),
    )
    const scale = Number.isFinite(budgetUsd) && budgetUsd > 0 ? budgetUsd : 1000
    const initial = this.lockedCost()
    let states: State[] = [
      {
        build: this.start,
        costUsd: initial.total,
        score: this.scoreOf(this.start, evaluateBuild(this.start, this.request.headroomPercent)),
        warnings: 0,
        signature: signatureOf(this.start),
      },
    ]
    let blockedAt: PlanCategory | null = null

    steps.forEach((category, index) => {
      if (states.length === 0) return
      const counts = this.counts(category)
      const next: State[] = []
      const pool = options.get(category) ?? []
      for (const state of states) {
        const tryItem = (item: CatalogItem | null, price: number) => {
          if (state.costUsd + price + (minAfter[index] ?? 0) > budgetUsd) {
            counts.overBudget += 1
            return
          }
          const build = item ? installItem(state.build, item) : state.build
          const report = evaluateBuild(build, this.request.headroomPercent)
          const blocking = blockingIssues(report)
          if (blocking.length > 0) {
            if (blocking.some((i) => i.severity === 'incompatible')) counts.incompatible += 1
            else counts.insufficient += 1
            return
          }
          const placed = resolveParts(build)
          if (
            (category === 'ram' && totalRamGB(placed) < this.rules.minRamGB) ||
            (category === 'storage' && storageGBOf(placed) < this.rules.minStorageGB)
          ) {
            counts.requirement += 1
            return
          }
          next.push({
            build,
            costUsd: state.costUsd + price,
            score: this.scoreOf(build, report),
            warnings: warningCount(report),
            signature: signatureOf(build),
          })
        }
        for (const { item, price } of pool) tryItem(item, price)
        // Integrated graphics: a processor that has them may run without a graphics card.
        const cpu = state.build.cpuId ? getItem('cpu', state.build.cpuId) : undefined
        if (category === 'gpu' && cpu?.integratedGraphics && !this.rules.discreteGpu) tryItem(null, 0)
      }
      if (next.length === 0) {
        blockedAt = category
        states = []
        return
      }
      const rank = (s: State) =>
        s.score - WARNING_PENALTY * s.warnings - (lambda * s.costUsd * 100) / scale
      next.sort(
        (a, b) =>
          rank(b) - rank(a) || a.costUsd - b.costUsd || a.signature.localeCompare(b.signature),
      )
      states = next.slice(0, width)
    })

    return { states, blockedAt }
  }
}

interface Finished {
  state: State
  report: CompatReport
  adjusted: number
}

function finish(request: PlanRequest, states: State[], rules: EffectiveRules): Finished[] {
  const out: Finished[] = []
  const seen = new Set<string>()
  for (const state of states) {
    if (seen.has(state.signature)) continue
    seen.add(state.signature)
    const report = evaluateBuild(state.build, request.headroomPercent)
    if (report.status !== 'compatible' && report.status !== 'warning') continue
    if (!meetsRules(resolveParts(state.build), rules)) continue
    out.push({ state, report, adjusted: state.score - WARNING_PENALTY * state.warnings })
  }
  return out
}

function reasonsFor(
  request: PlanRequest,
  build: Build,
  report: CompatReport,
  remainingUsd: number,
  locked: Set<PlanCategory>,
): PlanReason[] {
  const parts = resolveParts(build)
  const profile = USE_CASE_PROFILES[request.useCase]
  const reasons: PlanReason[] = []
  if (locked.size > 0) {
    reasons.push({ key: 'plan.reason.locked', params: { count: locked.size } })
  }
  if (parts.cpu && parts.motherboard) {
    reasons.push({
      key: 'plan.reason.platform',
      params: { cpu: parts.cpu.name, board: parts.motherboard.name, socket: parts.cpu.socket },
    })
  }
  if (parts.gpu) {
    reasons.push({
      key: 'plan.reason.gpu',
      params: { gpu: parts.gpu.name, gb: parts.gpu.memoryGB, target: profile.targets.gpuMemoryGB },
    })
  } else if (parts.cpu?.integratedGraphics) {
    reasons.push({ key: 'plan.reason.integratedGraphics', params: { cpu: parts.cpu.name } })
  }
  const ramGB = parts.rams.reduce((s, k) => s + k.modules * k.capacityPerModuleGB, 0)
  reasons.push({ key: 'plan.reason.ram', params: { gb: ramGB, target: profile.targets.ramGB } })
  const storageGB = parts.storages.reduce((s, d) => s + d.capacityGB, 0)
  reasons.push({
    key: 'plan.reason.storage',
    params: { gb: storageGB, target: profile.targets.storageGB },
  })
  if (parts.psu) {
    reasons.push({
      key: 'plan.reason.psu',
      params: { watts: parts.psu.wattage, estimate: report.power.totalW },
    })
  }
  const req = { ...DEFAULT_REQUIREMENTS, ...request.requirements }
  if (req.cpuVendor !== 'any' && parts.cpu) {
    reasons.push({
      key: parts.cpu.vendor === req.cpuVendor ? 'plan.reason.cpuVendorMet' : 'plan.reason.cpuVendorMiss',
      params: { vendor: req.cpuVendor.toUpperCase() },
    })
  }
  if (req.gpuVendor !== 'any' && parts.gpu) {
    reasons.push({
      key: parts.gpu.vendor === req.gpuVendor ? 'plan.reason.gpuVendorMet' : 'plan.reason.gpuVendorMiss',
      params: { vendor: req.gpuVendor === 'nvidia' ? 'NVIDIA' : req.gpuVendor.toUpperCase() },
    })
  }
  if (profile.style.lowPower || req.efficiency === 'high') {
    reasons.push({ key: 'plan.reason.lowPower', params: { watts: report.power.totalW } })
  }
  if ((profile.style.quiet || req.noise === 'quiet') && parts.cooler) {
    reasons.push({ key: 'plan.reason.quiet', params: { cooler: parts.cooler.name } })
  }
  if (profile.style.driveBays && parts.case) {
    reasons.push({
      key: 'plan.reason.bays',
      params: { bays: parts.case.bays35 + parts.case.bays25, case: parts.case.name },
    })
  }
  reasons.push({
    key: 'plan.reason.remaining',
    params: { usd: Math.round(remainingUsd * 100) / 100 },
  })
  return reasons
}

function toOption(
  request: PlanRequest,
  finished: Finished,
  kinds: PlanKind[],
  locked: Set<PlanCategory>,
): PlanOption {
  const { state, report } = finished
  const prices = summarizePrices(state.build, resolveParts(state.build), {
    ...(request.prices ? { prices: request.prices } : {}),
    ...(request.now !== undefined ? { now: request.now } : {}),
  })
  const remainingUsd = Math.round((request.budgetUsd - prices.totalUsd) * 100) / 100
  const resolved = resolveParts(state.build)
  // The shown figure is the pure specification fit; preference points only influence the ranking.
  const fit = fitScore(resolved, USE_CASE_PROFILES[request.useCase]).total
  const installed = [
    resolved.case,
    resolved.motherboard,
    resolved.cpu,
    resolved.cooler,
    resolved.gpu,
    ...resolved.rams,
    ...resolved.storages,
    resolved.psu,
  ].filter((item): item is NonNullable<typeof item> => item !== undefined)
  return {
    kinds,
    build: state.build,
    totalUsd: prices.totalUsd,
    remainingUsd,
    score: Math.round(fit * 10) / 10,
    unverifiedParts: installed.filter((item) => item.verification !== 'verified').length,
    partCount: installed.length,
    notCheckedCount: report.notChecked.length,
    fitPer100Usd: prices.totalUsd > 0 ? Math.round((fit / prices.totalUsd) * 1000) / 10 : null,
    reportStatus: report.status,
    warningCount: state.warnings,
    outdatedCount: prices.outdatedCount,
    unknownPriceCount: prices.unknownCount,
    unavailableCount: prices.unavailableCount,
    reasons: reasonsFor(request, state.build, report, remainingUsd, locked),
  }
}

function emptyDiagnostics(planner: Planner | null): PlanDiagnostics {
  return {
    excluded: planner?.excluded ?? {},
    minimumBudgetUsd: null,
    lockedIssues: [],
    lockedTotalUsd: 0,
    blockedAt: null,
  }
}

/** Plans builds for a budget and use case. See the module comment for the guarantees. */
export function planBuilds(request: PlanRequest): Plan {
  // A budget that is not a finite number would make every "over budget" comparison false, so nothing
  // would ever be rejected. Refuse it instead of returning builds with no real limit.
  if (!Number.isFinite(request.budgetUsd)) {
    return { status: 'budget-too-low', options: [], diagnostics: emptyDiagnostics(null) }
  }
  const locked = lockedKeysOf(request)
  const start = startingBuild(request, locked)
  const planner = new Planner(request, start, locked)
  const rules = planner.hardRules()
  const diagnostics = emptyDiagnostics(planner)

  const lockedReport = evaluateBuild(start, request.headroomPercent)
  const lockedBlocking = blockingIssues(lockedReport)
  if (lockedBlocking.length > 0) {
    diagnostics.lockedIssues = lockedBlocking
    return { status: 'locked-incompatible', options: [], diagnostics }
  }
  const lockedCost = planner.lockedCost()
  diagnostics.lockedTotalUsd = lockedCost.total
  if (lockedCost.total > request.budgetUsd) {
    return { status: 'locked-over-budget', options: [], diagnostics }
  }

  const pool = new Map<string, Finished>()
  for (const lambda of LAMBDAS) {
    const { states } = planner.search(request.budgetUsd, lambda, BEAM_WIDTH)
    for (const entry of finish(request, states, rules)) pool.set(entry.state.signature, entry)
  }
  const finals = [...pool.values()]

  if (finals.length === 0) {
    // Work out whether more money would help: search again with no budget limit.
    const open = planner.search(Number.POSITIVE_INFINITY, 2.5, 60)
    const openFinals = finish(request, open.states, rules)
    if (openFinals.length > 0) {
      diagnostics.minimumBudgetUsd = Math.min(...openFinals.map((f) => f.state.costUsd))
      return { status: 'budget-too-low', options: [], diagnostics }
    }
    diagnostics.blockedAt = open.blockedAt
    return { status: 'no-valid-configuration', options: [], diagnostics }
  }

  const byFit = (a: Finished, b: Finished) =>
    b.adjusted - a.adjusted ||
    a.state.costUsd - b.state.costUsd ||
    a.state.signature.localeCompare(b.state.signature)
  const bestFit = [...finals].sort(byFit)[0]!
  const balancedPool = finals.filter((f) => f.adjusted >= BALANCED_MIN_SHARE * bestFit.adjusted)
  const balanced = [...balancedPool].sort(
    (a, b) =>
      b.adjusted / Math.max(b.state.costUsd, 1) - a.adjusted / Math.max(a.state.costUsd, 1) ||
      byFit(a, b),
  )[0]!
  const cheapPool = finals.filter((f) => f.adjusted >= LOWEST_COST_MIN_SHARE * bestFit.adjusted)
  const lowest = [...cheapPool].sort((a, b) => a.state.costUsd - b.state.costUsd || byFit(a, b))[0]!

  const picks: [PlanKind, Finished][] = [
    ['best-fit', bestFit],
    ['balanced', balanced],
    ['lowest-cost', lowest],
  ]
  const merged = new Map<string, { finished: Finished; kinds: PlanKind[] }>()
  for (const [kind, finished] of picks) {
    const existing = merged.get(finished.state.signature)
    if (existing) existing.kinds.push(kind)
    else merged.set(finished.state.signature, { finished, kinds: [kind] })
  }
  const options = [...merged.values()].map(({ finished, kinds }) =>
    toOption(request, finished, kinds, locked),
  )
  return { status: 'ok', options, diagnostics }
}
