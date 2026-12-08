import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { buildFromPreset, PRESETS } from '@/features/presets/presets'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { useBuild } from '@/stores/build'
import { DEFAULT_SETTINGS, useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { AssemblyPanel } from './AssemblyPanel'

beforeEach(async () => {
  useSettings.setState({ ...DEFAULT_SETTINGS, language: 'en' })
  await i18n.changeLanguage('en')
  useBuild.getState().load(buildFromPreset(PRESETS[0]!))
  useView.setState({ assembly: { active: false, step: 0 }, beforeAssembly: null, selected: null })
})

function renderPanel() {
  return render(
    <MemoryRouter>
      <TooltipProvider>
        <AssemblyPanel />
      </TooltipProvider>
    </MemoryRouter>,
  )
}

describe('AssemblyPanel', () => {
  it('starts, walks forward through steps and restores the panel when ended', async () => {
    const user = userEvent.setup()
    useView.setState({ panel: 'glass' })
    renderPanel()
    await user.click(screen.getByRole('button', { name: /Start assembly guide/ }))
    expect(useView.getState().assembly).toEqual({ active: true, step: 0 })
    expect(useView.getState().panel).toBe('off')
    expect(screen.getByText('Step 1 of 12')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Next/ }))
    expect(screen.getByText('Step 2 of 12')).toBeInTheDocument()
    expect(useView.getState().selected).toBe('cpu')

    await user.click(screen.getByRole('button', { name: /End guide/ }))
    expect(useView.getState().assembly.active).toBe(false)
    expect(useView.getState().panel).toBe('glass')
  })

  it('closes the side panel on the last step only', () => {
    useView.getState().startAssembly()
    useView.getState().setAssemblyStep(11)
    expect(useView.getState().panel).toBe('glass')
    useView.getState().setAssemblyStep(5)
    expect(useView.getState().panel).toBe('off')
    useView.getState().stopAssembly()
  })
})
