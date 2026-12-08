import { describe, expect, it } from 'vitest'
import { evaluateBuild } from '../compat/engine'
import { createEmptyBuild } from '../build/model'
import { USE_CASES } from './useCases'
import { planBuilds, type PlanRequest } from './planner'
import { assemble } from '@/test-helpers'

const NOW = Date.parse('2026-12-08T00:00:00Z')
const req = (over: Partial<PlanRequest> = {}): PlanRequest => ({
  budgetUsd: 1500,
  useCase: 'general',
  headroomPercent: 25,
  now: NOW,
  ...over,
})

const blocking = (build: Parameters<typeof evaluateBuild>[0]) =>
  evaluateBuild(build, 25).issues.filter(
    (i) => i.severity === 'incompatible' || i.severity === 'insufficient',
  )

describe('planner invariants across every use case', () => {
  for (const useCase of USE_CASES) {
    it(`${useCase}: every option is complete, compatible and inside the budget`, () => {
      for (const budgetUsd of [900, 1600, 4000]) {
        const plan = planBuilds(req({ useCase, budgetUsd }))
        if (plan.status !== 'ok') {
          expect(plan.options).toEqual([])
          continue
        }
        for (const option of plan.options) {
          expect(blocking(option.build), `${useCase}@${budgetUsd}`).toEqual([])
          expect(option.totalUsd).toBeLessThanOrEqual(budgetUsd)
          expect(option.build.budgetUsd).toBe(budgetUsd)
          expect(evaluateBuild(option.build, 25).missing).toEqual([])
        }
      }
    })
  }
})

describe('planner edge budgets', () => {
  it('reports budget-too-low with a minimum that actually works', () => {
    const plan = planBuilds(req({ budgetUsd: 50 }))
    expect(plan.status).toBe('budget-too-low')
    expect(plan.options).toEqual([])
    const minimum = plan.diagnostics.minimumBudgetUsd
    expect(minimum).not.toBeNull()
    expect(minimum!).toBeGreaterThan(50)
    expect(planBuilds(req({ budgetUsd: Math.ceil(minimum!) })).status).toBe('ok')
  })

  it('never returns options for a zero or negative budget', () => {
    for (const budgetUsd of [0, -100]) {
      const plan = planBuilds(req({ budgetUsd }))
      expect(plan.status).not.toBe('ok')
      expect(plan.options).toEqual([])
    }
  })

  it('handles a very large budget without exceeding it and stays deterministic', () => {
    const a = planBuilds(req({ budgetUsd: 1_000_000 }))
    const b = planBuilds(req({ budgetUsd: 1_000_000 }))
    expect(a.status).toBe('ok')
    expect(a.options.map((o) => o.build.cpuId)).toEqual(b.options.map((o) => o.build.cpuId))
    for (const option of a.options) expect(option.totalUsd).toBeLessThanOrEqual(1_000_000)
  })

  it('does not return a plan for a non-finite budget', () => {
    for (const budgetUsd of [Number.NaN, Number.NEGATIVE_INFINITY]) {
      const plan = planBuilds(req({ budgetUsd }))
      expect(plan.options).toEqual([])
    }
  })

  it('keeps a locked part and refuses when the locked part alone is incompatible', () => {
    const base = assemble({
      case: 'corsair-4000d-airflow',
      motherboard: 'msi-pro-b650m-a-wifi',
      cpu: 'intel-core-i5-12400',
    })
    const plan = planBuilds(req({ base, locked: ['motherboard', 'cpu'] }))
    expect(plan.status).toBe('locked-incompatible')
    expect(plan.diagnostics.lockedIssues.length).toBeGreaterThan(0)
  })

  it('keeps every locked part exactly in each option', () => {
    const base = assemble({
      case: 'corsair-4000d-airflow',
      cpu: 'amd-ryzen-5-7600',
      motherboard: 'msi-pro-b650m-a-wifi',
    })
    const plan = planBuilds(req({ base, locked: ['cpu', 'motherboard', 'case'], budgetUsd: 2000 }))
    expect(plan.status).toBe('ok')
    for (const option of plan.options) {
      expect(option.build.cpuId).toBe('amd-ryzen-5-7600')
      expect(option.build.motherboardId).toBe('msi-pro-b650m-a-wifi')
      expect(option.build.caseId).toBe('corsair-4000d-airflow')
    }
  })

  it('reports locked-over-budget when the locked parts already cost more than the budget', () => {
    const base = assemble({
      case: 'corsair-4000d-airflow',
      cpu: 'amd-ryzen-9-7950x',
      motherboard: 'msi-pro-b650m-a-wifi',
    })
    expect(
      planBuilds(req({ base, locked: ['cpu', 'motherboard', 'case'], budgetUsd: 100 })).status,
    ).toBe('locked-over-budget')
  })

  it('carries the base build appearance and price overrides into planned options', () => {
    const base = createEmptyBuild('Mine')
    base.appearance.caseColor = '#112233'
    base.priceOverrides = { 'amd-ryzen-5-7600': 1 }
    const plan = planBuilds(req({ base, budgetUsd: 2000 }))
    expect(plan.status).toBe('ok')
    for (const option of plan.options) {
      expect(option.build.appearance.caseColor).toBe('#112233')
      expect(option.build.priceOverrides['amd-ryzen-5-7600']).toBe(1)
    }
  })

  it('does not mutate the base build it was given', () => {
    const base = assemble({ case: 'corsair-4000d-airflow', cpu: 'amd-ryzen-5-7600' })
    const before = JSON.stringify(base)
    planBuilds(req({ base, locked: ['case'] }))
    expect(JSON.stringify(base)).toBe(before)
  })
})
