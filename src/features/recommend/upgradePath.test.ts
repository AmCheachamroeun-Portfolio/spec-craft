import { describe, expect, it } from 'vitest'
import { evaluateBuild } from '../compat/engine'
import { assemble } from '@/test-helpers'
import { planUpgradePath, type UpgradePathRequest } from './upgradePath'

const NOW = Date.parse('2026-12-08T00:00:00Z')
const base = () =>
  assemble({
    case: 'corsair-4000d-airflow',
    motherboard: 'msi-b550m-pro-vdh-wifi',
    cpu: 'amd-ryzen-5-5600',
    gpu: 'nvidia-geforce-rtx-3060-ti-fe',
    ram: ['corsair-vengeance-lpx-16gb-ddr4-3200'],
    storage: ['crucial-mx500-500gb'],
    psu: 'corsair-cv550',
    cooler: 'thermalright-peerless-assassin-120-se',
  })
const request = (over: Partial<UpgradePathRequest> = {}): UpgradePathRequest => ({
  build: base(),
  extraBudgetUsd: 400,
  useCase: 'gaming-1080p',
  headroomPercent: 25,
  now: NOW,
  ...over,
})

describe('planUpgradePath', () => {
  it('never spends more than the extra budget and every step stays compatible', () => {
    const path = planUpgradePath(request())
    expect(path.status).toBe('ok')
    let spent = 0
    for (const step of path.steps) {
      spent += step.costUsd
      const status = evaluateBuild(step.build, 25).status
      expect(['compatible', 'warning']).toContain(status)
      expect(step.gain).toBeGreaterThan(0)
      expect(step.remainingUsd).toBeCloseTo(400 - spent, 2)
    }
    expect(spent).toBeLessThanOrEqual(400)
  })

  it('is deterministic and each step builds on the previous one', () => {
    const a = planUpgradePath(request())
    const b = planUpgradePath(request())
    expect(a.steps.map((s) => s.to.id)).toEqual(b.steps.map((s) => s.to.id))
    a.steps.forEach((step, index) => {
      if (index > 0) expect(step.scoreAfter).toBeGreaterThan(a.steps[index - 1]!.scoreAfter)
    })
  })

  it('refuses to plan from a build that is already incompatible', () => {
    const bad = assemble({ motherboard: 'msi-b550m-pro-vdh-wifi', cpu: 'amd-ryzen-5-7600' })
    expect(planUpgradePath(request({ build: bad })).status).toBe('build-incompatible')
  })

  it('reports no budget instead of inventing a path', () => {
    expect(planUpgradePath(request({ extraBudgetUsd: 0 })).status).toBe('no-budget')
  })

  it('reports nothing to upgrade when the budget is too small for any step', () => {
    const path = planUpgradePath(request({ extraBudgetUsd: 1 }))
    expect(path.status).toBe('nothing-to-upgrade')
    expect(path.steps).toEqual([])
  })

  it('adds a bigger power supply to a graphics upgrade when it is needed, and counts its cost', () => {
    const path = planUpgradePath(request({ extraBudgetUsd: 1500, maxSteps: 6 }))
    const withPsu = path.steps.find((s) => s.withPsu)
    if (withPsu) {
      expect(withPsu.withPsu!.to.category).toBe('psu')
      expect(withPsu.costUsd).toBeGreaterThan(0)
    }
    for (const step of path.steps) expect(blockingCount(step.build)).toBe(0)
  })
})

function blockingCount(build: ReturnType<typeof base>): number {
  return evaluateBuild(build, 25).issues.filter(
    (i) => i.severity === 'incompatible' || i.severity === 'insufficient',
  ).length
}
