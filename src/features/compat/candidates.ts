import { getItem, listItems, type CatalogItem } from '../catalog/catalog'
import type { Category } from '../catalog/schemas'
import { installItem, replaceMulti } from '../build/model'
import type { Build } from '../build/types'
import { unitPrice } from '../pricing/pricing'
import { evaluateBuild, worstSeverity, type Issue, type Severity } from './engine'

export interface CandidateResult {
  /** Worst severity among the issues that involve the candidate's category. */
  severity: Severity
  issues: Issue[]
}

const MULTI = new Set<Category>(['ram', 'storage', 'accessory'])

/** Build as it would look after installing `item`, replacing `replaceIndex` for multi-slot categories. */
export function simulate(build: Build, item: CatalogItem, replaceIndex: number | null = null): Build {
  if (replaceIndex !== null && MULTI.has(item.category)) {
    return replaceMulti(build, item.category as 'ram', replaceIndex, item)
  }
  return installItem(build, item)
}

/**
 * Evaluates what installing `item` would do to the rest of the build. Only issues that involve the
 * item's own category count, so existing problems elsewhere do not tar an unrelated candidate.
 */
export function evaluateCandidate(
  build: Build,
  item: CatalogItem,
  headroomPercent: number,
  replaceIndex: number | null = null,
): CandidateResult {
  const report = evaluateBuild(simulate(build, item, replaceIndex), headroomPercent)
  const issues = report.issues.filter(
    (issue) => issue.severity !== 'incomplete' && issue.categories.includes(item.category),
  )
  return { severity: worstSeverity(issues.map((issue) => issue.severity)), issues }
}

/**
 * Suggests catalog parts that would clear a given issue without making the build worse.
 * Candidates are ranked by how close their price is to the part being replaced (when known).
 */
export function suggestReplacements(
  build: Build,
  issue: Issue,
  headroomPercent: number,
  limit = 3,
): CatalogItem[] {
  const category = issue.categories[0]
  if (!category || category === 'fan') return []
  const before = evaluateBuild(build, headroomPercent)
  const beforeBad = before.issues.filter((i) => i.severity !== 'incomplete').length
  const currentIds = ({
    case: [build.caseId],
    motherboard: [build.motherboardId],
    cpu: [build.cpuId],
    gpu: [build.gpuId],
    psu: [build.psuId],
    cooler: [build.coolerId],
    ram: build.ramIds,
    storage: build.storageIds,
    accessory: build.accessoryIds,
    fan: [],
  } as Record<Category, (string | null)[]>)[category].filter((id): id is string => id !== null)
  const currentPrice = (() => {
    const id = currentIds[0]
    const item = id ? getItem(category, id) : undefined
    return item ? unitPrice(item, build.priceOverrides).unitUsd : null
  })()

  const results: { item: CatalogItem; score: number }[] = []
  for (const item of listItems(category)) {
    if (currentIds.includes(item.id)) continue
    const next = simulate(build, item, MULTI.has(category) ? 0 : null)
    const report = evaluateBuild(next, headroomPercent)
    const stillSame = report.issues.some((i) => i.rule === issue.rule && i.severity !== 'incomplete')
    const total = report.issues.filter((i) => i.severity !== 'incomplete').length
    if (stillSame || total > beforeBad) continue
    const price = unitPrice(item, build.priceOverrides).unitUsd
    const distance = currentPrice !== null && price !== null ? Math.abs(price - currentPrice) : 1e6
    results.push({ item, score: total * 1e7 + distance })
  }
  return results
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((entry) => entry.item)
}
