import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { createEmptyBuild } from '@/features/build/model'
import { evaluateBuild } from '@/features/compat/engine'
import { useBuild } from '@/stores/build'
import { DEFAULT_SETTINGS, useSettings } from '@/stores/settings'
import { assemble, need } from '@/test-helpers'
import { Planner } from './Planner'

beforeEach(async () => {
  useSettings.setState({ ...DEFAULT_SETTINGS, language: 'en', currency: 'USD' })
  await i18n.changeLanguage('en')
  useBuild.getState().load(createEmptyBuild('Plan test'))
})

describe('Planner panel', () => {
  it('asks for a budget first and keeps the button disabled until there is one', () => {
    render(<Planner />)
    expect(screen.getByText(/Set a budget/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Plan builds' })).toBeDisabled()
  })

  it("shows compatible options and applies one as a single undoable step, keeping the person's own prices", async () => {
    const user = userEvent.setup()
    useBuild.getState().setBudget(1500)
    useBuild.getState().setPrice('amd-ryzen-5-5600', 111)
    render(<Planner />)
    await user.click(screen.getByRole('button', { name: 'Plan builds' }))
    const list = await screen.findByRole('list', { name: 'Plan a build' })
    const cards = within(list).getAllByRole('listitem', { name: '' })
    expect(cards.length).toBeGreaterThan(0)
    await user.click(within(list).getAllByRole('button', { name: 'Use this build' })[0]!)

    const applied = useBuild.getState().build
    expect(applied.priceOverrides['amd-ryzen-5-5600']).toBe(111)
    expect(applied.budgetUsd).toBe(1500)
    expect(['compatible', 'warning']).toContain(evaluateBuild(applied, 25).status)

    useBuild.getState().undo()
    expect(useBuild.getState().build.cpuId).toBeNull()
  })

  it('keeps a part the person chose', async () => {
    const user = userEvent.setup()
    const cpu = need('cpu', 'amd-ryzen-5-5600')
    useBuild.getState().install(cpu)
    useBuild.getState().setBudget(1500)
    render(<Planner />)
    await user.click(screen.getByRole('checkbox', { name: 'Processor' }))
    await user.click(screen.getByRole('button', { name: 'Plan builds' }))
    const list = await screen.findByRole('list', { name: 'Plan a build' })
    await user.click(within(list).getAllByRole('button', { name: 'Use this build' })[0]!)
    expect(useBuild.getState().build.cpuId).toBe(cpu.id)
  })

  it('explains a budget that is too low instead of showing a build', async () => {
    const user = userEvent.setup()
    useBuild.getState().setBudget(50)
    render(<Planner />)
    await user.click(screen.getByRole('button', { name: 'Plan builds' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      /No compatible build fits this budget/,
    )
    expect(screen.queryByRole('button', { name: 'Use this build' })).not.toBeInTheDocument()
  })

  it('is available in Khmer', async () => {
    await i18n.changeLanguage('km')
    render(<Planner />)
    expect(screen.getByRole('heading', { name: i18n.t('plan.title') })).toBeInTheDocument()
    expect(i18n.t('plan.title')).not.toBe('Plan a build')
  })

  it('finds upgrade steps within an extra budget and applies them as one undoable step', async () => {
    const user = userEvent.setup()
    useBuild.getState().load(
      assemble({
        case: 'corsair-4000d-airflow',
        motherboard: 'msi-b550m-pro-vdh-wifi',
        cpu: 'amd-ryzen-5-5600',
        gpu: 'nvidia-geforce-rtx-3060-ti-fe',
        ram: ['corsair-vengeance-lpx-16gb-ddr4-3200'],
        storage: ['crucial-mx500-500gb'],
        psu: 'corsair-cv550',
        cooler: 'thermalright-peerless-assassin-120-se',
      }),
    )
    render(<Planner />)
    await user.type(screen.getByLabelText(/Extra budget/), '400')
    await user.click(screen.getByRole('button', { name: 'Find upgrades' }))
    expect(await screen.findByText(/^Step 1:/)).toBeInTheDocument()
    const before = useBuild.getState().build
    await user.click(screen.getByRole('button', { name: 'Apply all steps' }))
    const after = useBuild.getState().build
    expect(after.id).toBe(before.id)
    expect(after.caseId).toBe(before.caseId)
    expect([after.cpuId, after.gpuId, after.ramIds[0], after.storageIds[0]]).not.toEqual([
      before.cpuId,
      before.gpuId,
      before.ramIds[0],
      before.storageIds[0],
    ])
    useBuild.getState().undo()
    expect(useBuild.getState().build.gpuId).toBe(before.gpuId)
  })

  it('says so when the extra budget is zero', async () => {
    const user = userEvent.setup()
    render(<Planner />)
    await user.click(screen.getByRole('button', { name: 'Find upgrades' }))
    expect(await screen.findByRole('status')).toHaveTextContent(/extra budget above zero/)
  })
})
