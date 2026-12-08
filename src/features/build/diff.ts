import type { CatalogItem } from '../catalog/catalog'
import { evaluateBuild, type Severity } from '../compat/engine'
import { resolvePrice, type PriceOptions } from '../pricing/pricing'
import { resolveParts, totalRamGB, type ResolvedParts } from './parts'
import type { Build } from './types'

/**
 * Before-and-after comparison of two builds, for planned builds, upgrade paths and saved builds.
 * Everything here is arithmetic on published specifications and prices: no benchmark, bottleneck or
 * frame-rate figure is produced.
 */

export type DiffGroup = 'case' | 'motherboard' | 'cpu' | 'cooler' | 'gpu' | 'ram' | 'storage' | 'psu'

export const DIFF_GROUPS: readonly DiffGroup[] = ['case', 'motherboard', 'cpu', 'cooler', 'gpu', 'ram', 'storage', 'psu']

export interface DiffRow {
  group: DiffGroup
  before: string[]
  after: string[]
  changed: boolean
  beforeUsd: number | null
  afterUsd: number | null
}

export type MetricKey = 'cost' | 'power' | 'psuWatts' | 'ramGB' | 'storageGB' | 'gpuMemoryGB' | 'cpuThreads' | 'cpuCores'

export interface DiffMetric {
  key: MetricKey
  before: number | null
  after: number | null
  /** `null` when either side is unknown. */
  delta: number | null
}

export interface BuildDiff {
  rows: DiffRow[]
  metrics: DiffMetric[]
  statusBefore: Severity
  statusAfter: Severity
  changedCount: number
}

function itemsOf(parts: ResolvedParts, group: DiffGroup): CatalogItem[] {
  switch (group) {
    case 'case':
      return parts.case ? [parts.case] : []
    case 'motherboard':
      return parts.motherboard ? [parts.motherboard] : []
    case 'cpu':
      return parts.cpu ? [parts.cpu] : []
    case 'cooler':
      return parts.cooler ? [parts.cooler] : []
    case 'gpu':
      return parts.gpu ? [parts.gpu] : []
    case 'ram':
      return parts.rams
    case 'storage':
      return parts.storages
    case 'psu':
      return parts.psu ? [parts.psu] : []
  }
}

function priceOf(items: CatalogItem[], overrides: Build['priceOverrides'], options: PriceOptions): number | null {
  if (items.length === 0) return 0
  let total = 0
  for (const item of items) {
    const { unitUsd } = resolvePrice(item, overrides, options)
    if (unitUsd === null) return null
    total += unitUsd
  }
  return Math.round(total * 100) / 100
}

const storageGB = (parts: ResolvedParts) => parts.storages.reduce((sum, d) => sum + d.capacityGB, 0)

function metric(key: MetricKey, before: number | null, after: number | null): DiffMetric {
  return { key, before, after, delta: before === null || after === null ? null : Math.round((after - before) * 100) / 100 }
}

export function diffBuilds(before: Build, after: Build, headroomPercent?: number, options: PriceOptions = {}): BuildDiff {
  const a = resolveParts(before)
  const b = resolveParts(after)
  const rows: DiffRow[] = DIFF_GROUPS.map((group) => {
    const left = itemsOf(a, group)
    const right = itemsOf(b, group)
    const beforeIds = left.map((i) => i.id).join('|')
    const afterIds = right.map((i) => i.id).join('|')
    return {
      group,
      before: left.map((i) => i.name),
      after: right.map((i) => i.name),
      changed: beforeIds !== afterIds,
      beforeUsd: priceOf(left, before.priceOverrides, options),
      afterUsd: priceOf(right, after.priceOverrides, options),
    }
  })
  const sum = (values: (number | null)[]) => (values.some((v) => v === null) ? null : values.reduce<number>((s, v) => s + (v ?? 0), 0))
  const reportBefore = evaluateBuild(before, headroomPercent)
  const reportAfter = evaluateBuild(after, headroomPercent)
  return {
    rows,
    metrics: [
      metric('cost', sum(rows.map((r) => r.beforeUsd)), sum(rows.map((r) => r.afterUsd))),
      metric('power', reportBefore.power.totalW, reportAfter.power.totalW),
      metric('psuWatts', a.psu?.wattage ?? null, b.psu?.wattage ?? null),
      metric('ramGB', totalRamGB(a), totalRamGB(b)),
      metric('storageGB', storageGB(a), storageGB(b)),
      metric('gpuMemoryGB', a.gpu?.memoryGB ?? 0, b.gpu?.memoryGB ?? 0),
      metric('cpuThreads', a.cpu?.threads ?? null, b.cpu?.threads ?? null),
      metric('cpuCores', a.cpu?.cores ?? null, b.cpu?.cores ?? null),
    ],
    statusBefore: reportBefore.status,
    statusAfter: reportAfter.status,
    changedCount: rows.filter((r) => r.changed).length,
  }
}
