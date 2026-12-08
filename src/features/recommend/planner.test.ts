import { describe, expect, it } from 'vitest'
import { resolveParts } from '../build/parts'
import { evaluateBuild } from '../compat/engine'
import { parsePriceCatalog } from '../pricing/priceCatalog'
import type { PriceEntry } from '../pricing/priceSchema'
import { summarizePrices } from '../pricing/pricing'
import { assemble } from '@/test-helpers'
import { planBuilds, type PlanRequest } from './planner'

const NOW = Date.parse('2026-12-08T00:00:00Z')
const request = (over: Partial<PlanRequest> = {}): PlanRequest => ({
  budgetUsd: 1500,
  useCase: 'gaming-1080p',
  headroomPercent: 25,
  now: NOW,
  ...over,
})

describe('planBuilds', () => {
  it('returns complete, compatible builds inside the budget for every use case', () => {
    for (const useCase of ['gaming-1080p', 'office', 'development', 'video-editing'] as const) {
      const plan = planBuilds(request({ useCase, budgetUsd: 1800 }))
      expect(plan.status, useCase).toBe('ok')
      expect(plan.options.length).toBeGreaterThan(0)
      for (const option of plan.options) {
        const report = evaluateBuild(option.build, 25)
        expect(['compatible', 'warning']).toContain(report.status)
        expect(
          report.issues.filter(
            (i) => i.severity === 'incompatible' || i.severity === 'insufficient',
          ),
        ).toEqual([])
        expect(option.totalUsd).toBeLessThanOrEqual(1800)
        expect(option.remainingUsd).toBeCloseTo(1800 - option.totalUsd, 2)
        expect(option.unknownPriceCount).toBe(0)
      }
    }
  })

  it('is deterministic', () => {
    const a = planBuilds(request())
    const b = planBuilds(request())
    const ids = (p: typeof a) =>
      p.options.map((o) => [
        o.kinds,
        o.build.cpuId,
        o.build.gpuId,
        o.build.motherboardId,
        o.totalUsd,
      ])
    expect(ids(a)).toEqual(ids(b))
  })

  it('offers best-fit, balanced and lowest-cost roles, with the cheapest option no dearer than the others', () => {
    const plan = planBuilds(request({ budgetUsd: 2500 }))
    const kinds = plan.options.flatMap((o) => o.kinds).sort()
    expect(kinds).toEqual(['balanced', 'best-fit', 'lowest-cost'])
    const cheapest = plan.options.find((o) => o.kinds.includes('lowest-cost'))!
    const best = plan.options.find((o) => o.kinds.includes('best-fit'))!
    expect(cheapest.totalUsd).toBeLessThanOrEqual(best.totalUsd)
    expect(best.score).toBeGreaterThanOrEqual(cheapest.score)
  })

  it('spends more of a bigger budget on the graphics card for gaming than for office work', () => {
    const gaming = planBuilds(request({ useCase: 'gaming-1080p', budgetUsd: 2500 })).options.find((o) =>
      o.kinds.includes('best-fit'),
    )!
    const office = planBuilds(request({ useCase: 'office', budgetUsd: 2500 })).options.find((o) =>
      o.kinds.includes('best-fit'),
    )!
    expect(gaming.build.gpuId).not.toBeNull()
    expect(office.totalUsd).toBeLessThanOrEqual(gaming.totalUsd)
  })

  it('says how much is needed when the budget is too low, and never returns a build over it', () => {
    const plan = planBuilds(request({ budgetUsd: 100 }))
    expect(plan.status).toBe('budget-too-low')
    expect(plan.options).toEqual([])
    expect(plan.diagnostics.minimumBudgetUsd).toBeGreaterThan(100)
  })

  describe('locked parts', () => {
    const base = assemble({
      case: 'corsair-4000d-airflow',
      motherboard: 'msi-b550m-pro-vdh-wifi',
      cpu: 'amd-ryzen-5-5600',
      gpu: 'nvidia-geforce-rtx-3060-ti-fe',
    })

    it('keeps locked parts exactly and plans compatible parts around them', () => {
      const plan = planBuilds(
        request({ base, locked: ['cpu', 'motherboard', 'gpu'], budgetUsd: 1200 }),
      )
      expect(plan.status).toBe('ok')
      for (const option of plan.options) {
        expect(option.build.cpuId).toBe('amd-ryzen-5-5600')
        expect(option.build.motherboardId).toBe('msi-b550m-pro-vdh-wifi')
        expect(option.build.gpuId).toBe('nvidia-geforce-rtx-3060-ti-fe')
        expect(option.build.caseId).not.toBeNull()
        const parts = resolveParts(option.build)
        expect(parts.rams.every((r) => r.memoryType === 'DDR4')).toBe(true)
      }
    })

    it('reports locked parts that cannot work together instead of planning', () => {
      const bad = assemble({ motherboard: 'msi-b550m-pro-vdh-wifi', cpu: 'amd-ryzen-5-7600' })
      const plan = planBuilds(request({ base: bad, locked: ['cpu', 'motherboard'] }))
      expect(plan.status).toBe('locked-incompatible')
      expect(plan.options).toEqual([])
      expect(plan.diagnostics.lockedIssues.some((i) => i.rule === 'cpu-socket')).toBe(true)
    })

    it('reports locked parts that already exceed the budget', () => {
      const plan = planBuilds(
        request({ base, locked: ['cpu', 'motherboard', 'gpu'], budgetUsd: 200 }),
      )
      expect(plan.status).toBe('locked-over-budget')
      expect(plan.diagnostics.lockedTotalUsd).toBeGreaterThan(200)
    })

    it("honours the person's own price for a locked part", () => {
      const priced = { ...base, priceOverrides: { 'nvidia-geforce-rtx-3060-ti-fe': 5000 } }
      const plan = planBuilds(request({ base: priced, locked: ['gpu'], budgetUsd: 1000 }))
      expect(plan.status).toBe('locked-over-budget')
    })
  })

  describe('collected prices', () => {
    const entry = (over: Partial<PriceEntry>): PriceEntry => ({
      priceUsd: 100,
      originalAmount: 100,
      originalCurrency: 'USD',
      availability: 'in-stock',
      sourceId: 'test',
      sourceName: 'Test',
      sourceUrl: 'https://shop.example/x',
      origin: 'feed',
      matchedBy: 'mpn',
      matchedName: 'x',
      checkedAt: '2026-12-07T00:00:00Z',
      changedAt: '2026-12-01T00:00:00Z',
      ...over,
    })
    const catalogOf = (entries: Record<string, PriceEntry>) =>
      parsePriceCatalog({ schemaVersion: 1, generatedAt: null, lastSuccessfulRunAt: null, entries })

    it('skips parts that are out of stock', () => {
      const baseline = planBuilds(request({ budgetUsd: 3000 }))
      const best = baseline.options.find((o) => o.kinds.includes('best-fit'))!
      const gpu = best.build.gpuId!
      const prices = catalogOf({ [gpu]: entry({ availability: 'out-of-stock', priceUsd: 50 }) })
      const plan = planBuilds(request({ budgetUsd: 3000, prices }))
      expect(plan.options.every((o) => o.build.gpuId !== gpu)).toBe(true)
      expect(plan.diagnostics.excluded.gpu?.unavailable).toBe(1)
      const allowed = planBuilds(request({ budgetUsd: 3000, prices, allowUnavailable: true }))
      expect(allowed.options.some((o) => o.build.gpuId === gpu && o.unavailableCount > 0)).toBe(
        true,
      )
    })

    it('flags outdated prices, or skips them on request', () => {
      const baseline = planBuilds(request({ useCase: 'gaming-1440p', budgetUsd: 3000 }))
      const gpu = baseline.options.find((o) => o.kinds.includes('best-fit'))!.build.gpuId!
      const prices = catalogOf({
        [gpu]: entry({ checkedAt: '2026-10-01T00:00:00Z', priceUsd: 450 }),
      })
      const flagged = planBuilds(request({ useCase: 'gaming-1440p', budgetUsd: 3000, prices }))
      expect(flagged.options.some((o) => o.build.gpuId === gpu && o.outdatedCount === 1)).toBe(true)
      const skipped = planBuilds(request({ useCase: 'gaming-1440p', budgetUsd: 3000, prices, excludeOutdated: true }))
      expect(skipped.options.every((o) => o.build.gpuId !== gpu)).toBe(true)
      expect(skipped.diagnostics.excluded.gpu?.outdated).toBe(1)
    })

    it('uses the collected price for the budget check', () => {
      const plan = planBuilds(request({ budgetUsd: 1500 }))
      for (const option of plan.options) {
        const parts = resolveParts(option.build)
        expect(summarizePrices(option.build, parts, { now: NOW }).totalUsd).toBeCloseTo(
          option.totalUsd,
          2,
        )
      }
    })
  })

  it('never recommends parts without a known price', () => {
    const plan = planBuilds(request({ budgetUsd: 5000 }))
    const unpriced = 'amd-ryzen-7-5800x3d'
    expect(plan.options.every((o) => o.build.cpuId !== unpriced)).toBe(true)
    expect(plan.diagnostics.excluded.cpu?.unknownPrice).toBeGreaterThan(0)
  })
})
