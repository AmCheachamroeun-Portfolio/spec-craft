import { describe, expect, it } from 'vitest'
import { getItem, listItems, saveCustomItem, deleteCustomItem } from '../catalog/catalog'
import { resolveParts, totalRamGB } from '../build/parts'
import { planBuilds, type PlanRequest } from './planner'
import { caseSizeOf, DEFAULT_REQUIREMENTS, effectiveRules, meetsRules, storageGBOf } from './requirements'
import { normalizeUseCase, USE_CASES, USE_CASE_PROFILES } from './useCases'

const NOW = Date.parse('2026-12-08T00:00:00Z')
const request = (over: Partial<PlanRequest> = {}): PlanRequest => ({
  budgetUsd: 4000,
  useCase: 'general',
  headroomPercent: 25,
  now: NOW,
  ...over,
})

describe('use case profiles', () => {
  it('defines the sixteen profiles with weights that sum to one', () => {
    expect(USE_CASES).toHaveLength(16)
    for (const id of USE_CASES) {
      const { weights } = USE_CASE_PROFILES[id]
      expect(weights.cpu + weights.gpu + weights.ram + weights.storage, id).toBeCloseTo(1, 5)
    }
  })

  it('gives profiles different priorities, not only different names', () => {
    const gaming = USE_CASE_PROFILES['gaming-4k']
    const office = USE_CASE_PROFILES.office
    const server = USE_CASE_PROFILES['home-server']
    expect(gaming.weights.gpu).toBeGreaterThan(office.weights.gpu)
    expect(gaming.required.discreteGpu).toBe(true)
    expect(server.weights.storage).toBeGreaterThan(gaming.weights.storage)
    expect(USE_CASE_PROFILES.quiet.style.quiet).toBeGreaterThan(0)
    expect(USE_CASE_PROFILES.compact.style.compactCase).toBe(true)
  })

  it('maps the older profile ids onto current ones', () => {
    expect(normalizeUseCase('gaming')).toBe('gaming-1080p')
    expect(normalizeUseCase('content')).toBe('video-editing')
    expect(normalizeUseCase('nonsense')).toBeNull()
  })

  it('plans a compatible build inside the budget for every profile and respects its hard rules', () => {
    for (const useCase of USE_CASES) {
      const plan = planBuilds(request({ useCase }))
      expect(plan.status, useCase).toBe('ok')
      const rules = effectiveRules(USE_CASE_PROFILES[useCase], DEFAULT_REQUIREMENTS)
      for (const option of plan.options) {
        expect(option.totalUsd, useCase).toBeLessThanOrEqual(4000)
        expect(meetsRules(resolveParts(option.build), rules), useCase).toBe(true)
        expect(option.partCount).toBeGreaterThan(0)
      }
    }
  })

  it('always offers a separate graphics card for profiles that require one', () => {
    for (const useCase of ['budget-gaming', 'gaming-1440p', 'gaming-4k', 'rendering-3d', 'ai-ml'] as const) {
      const plan = planBuilds(request({ useCase }))
      expect(plan.status, useCase).toBe('ok')
      for (const option of plan.options) expect(option.build.gpuId, useCase).not.toBeNull()
    }
  })
})

describe('custom requirements', () => {
  it('never returns a build below the requested memory or storage', () => {
    const plan = planBuilds(request({ requirements: { minRamGB: 64, minStorageGB: 2000 } }))
    expect(plan.status).toBe('ok')
    for (const option of plan.options) {
      const parts = resolveParts(option.build)
      expect(totalRamGB(parts)).toBeGreaterThanOrEqual(64)
      expect(storageGBOf(parts)).toBeGreaterThanOrEqual(2000)
    }
    expect(Object.values(plan.diagnostics.excluded).some((c) => (c?.requirement ?? 0) > 0)).toBe(true)
  })

  it('only offers cases of the requested size', () => {
    const plan = planBuilds(request({ requirements: { caseSize: 'compact' } }))
    expect(plan.status).toBe('ok')
    for (const option of plan.options) {
      const pcCase = getItem('case', option.build.caseId)!
      expect(caseSizeOf(pcCase)).toBe('compact')
    }
  })

  it('reports that no build exists when the requirements cannot be met', () => {
    const plan = planBuilds(request({ requirements: { minRamGB: 4096 } }))
    expect(plan.options).toEqual([])
    expect(plan.status).not.toBe('ok')
  })

  it('does not exceed the budget when preferences are set', () => {
    const plan = planBuilds(
      request({ budgetUsd: 1800, requirements: { cpuVendor: 'amd', gpuVendor: 'nvidia', rgb: 'prefer', noise: 'quiet', upgradeFlexibility: 'high' } }),
    )
    for (const option of plan.options) expect(option.totalUsd).toBeLessThanOrEqual(1800)
  })

  it('moves a preference toward its vendor when the cost is the same', () => {
    const amd = planBuilds(request({ useCase: 'office', requirements: { cpuVendor: 'amd' } }))
    const intel = planBuilds(request({ useCase: 'office', requirements: { cpuVendor: 'intel' } }))
    const best = (plan: typeof amd) => getItem('cpu', plan.options.find((o) => o.kinds.includes('best-fit'))!.build.cpuId)!
    expect(best(amd).vendor).toBe('amd')
    expect(best(intel).vendor).toBe('intel')
  })

  it('never chooses a custom part by itself', () => {
    const template = listItems('gpu')[0]!
    const raw: Record<string, unknown> = { ...template }
    delete raw.referenceUrl
    delete raw.referenceUrlKind
    const saved = saveCustomItem({
      ...raw,
      id: 'custom-test-gpu',
      name: 'Custom test GPU',
      memoryGB: 48,
      price: { amountUsd: 1, status: 'illustrative', source: 'test', referenceDate: null },
    })
    expect(saved.ok).toBe(true)
    try {
      const plan = planBuilds(request({ useCase: 'ai-ml' }))
      expect(plan.options.every((o) => o.build.gpuId !== 'custom-test-gpu')).toBe(true)
    } finally {
      deleteCustomItem('custom-test-gpu')
    }
  })

  it('marks unverified specifications on every option', () => {
    const plan = planBuilds(request())
    for (const option of plan.options) expect(option.unverifiedParts).toBeLessThanOrEqual(option.partCount)
  })
})
