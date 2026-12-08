import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { createEmptyBuild } from '@/features/build/model'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { useBuild } from '@/stores/build'
import { DEFAULT_SETTINGS, useSettings } from '@/stores/settings'
import { need } from '@/test-helpers'
import BuilderPage from './BuilderPage'
import { useBuilderUi } from './ui'

function renderBuilder() {
  return render(
    <MemoryRouter initialEntries={['/builder']}>
      <TooltipProvider>
        <BuilderPage />
      </TooltipProvider>
    </MemoryRouter>,
  )
}

beforeEach(async () => {
  useSettings.setState({ ...DEFAULT_SETTINGS, language: 'en' })
  await i18n.changeLanguage('en')
  useBuild.getState().load(createEmptyBuild('Test build'))
  useBuilderUi.setState({ picker: null, rightTab: 'summary' })
})

describe('builder: undo, redo and the checklist', () => {
  it('enables undo after an edit and restores the previous build when clicked', async () => {
    const user = userEvent.setup()
    renderBuilder()
    const undo = screen.getByRole('button', { name: /^Undo/ })
    expect(undo).toBeDisabled()

    useBuild.getState().install(need('cpu', 'amd-ryzen-5-5600'))
    expect(await screen.findByRole('button', { name: /^Undo/ })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: /^Undo/ }))
    expect(useBuild.getState().build.cpuId).toBeNull()
    expect(screen.getByRole('button', { name: /^Redo/ })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: /^Redo/ }))
    expect(useBuild.getState().build.cpuId).toBe('amd-ryzen-5-5600')
  })

  it('undoes and redoes with the keyboard, but leaves text fields alone', async () => {
    const user = userEvent.setup()
    renderBuilder()
    useBuild.getState().install(need('cpu', 'amd-ryzen-5-5600'))
    await user.keyboard('{Control>}z{/Control}')
    expect(useBuild.getState().build.cpuId).toBeNull()
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}')
    expect(useBuild.getState().build.cpuId).toBe('amd-ryzen-5-5600')

    const name = await screen.findByLabelText('Build name')
    await user.click(name)
    await user.keyboard('{Control>}z{/Control}')
    expect(useBuild.getState().build.cpuId).toBe('amd-ryzen-5-5600')
  })

  it('shows the next checklist step and opens the part chooser from it', async () => {
    const user = userEvent.setup()
    renderBuilder()
    await screen.findByText('Checklist')
    const current = document.querySelector('[aria-current="step"]') as HTMLElement
    expect(current).not.toBeNull()
    expect(within(current).getByText('Install the motherboard')).toBeInTheDocument()
    await user.click(within(current).getByRole('button', { name: 'Choose' }))
    expect(useBuilderUi.getState().picker).toMatchObject({
      category: 'motherboard',
      replaceIndex: null,
    })
  })

  it('translates the checklist into Khmer', async () => {
    useSettings.setState({ language: 'km' })
    await i18n.changeLanguage('km')
    renderBuilder()
    expect(await screen.findByText('បញ្ជីត្រួតពិនិត្យ')).toBeInTheDocument()
  })
})

describe('builder: page heading', () => {
  it('has a single level-1 heading that names the page in English and Khmer', async () => {
    const view = renderBuilder()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(i18n.t('nav.builder'))
    view.unmount()

    useSettings.setState({ language: 'km' })
    await i18n.changeLanguage('km')
    renderBuilder()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(i18n.t('nav.builder'))
    expect(i18n.t('nav.builder')).not.toBe('Builder')
  })
})
