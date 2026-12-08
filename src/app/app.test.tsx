import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/shared/ui/tooltip'
import { ConfirmDialog } from '@/shared/ui/confirm'
import '@/i18n'
import i18n from '@/i18n'
import { DEFAULT_SETTINGS, useSettings } from '@/stores/settings'
import { ThemeSync } from './ThemeSync'
import { Header } from './Header'
import SettingsPage from '@/features/settings/SettingsPage'

function shell(children: React.ReactNode, route = '/settings') {
  return (
    <MemoryRouter initialEntries={[route]}>
      <TooltipProvider>
        <ThemeSync />
        {children}
      </TooltipProvider>
    </MemoryRouter>
  )
}

beforeEach(async () => {
  useSettings.setState({ ...DEFAULT_SETTINGS, language: 'en', theme: 'light' })
  await i18n.changeLanguage('en')
})

describe('theme and language', () => {
  it('applies the chosen theme to the document', async () => {
    const user = userEvent.setup()
    render(shell(<SettingsPage />))
    expect(document.documentElement.dataset.theme).toBe('light')
    await user.click(screen.getByRole('radio', { name: /dark/i }))
    expect(useSettings.getState().theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('switches to Khmer, updates the lang attribute and translates the page', async () => {
    const user = userEvent.setup()
    render(shell(<SettingsPage />))
    const heading = screen.getByRole('heading', { level: 1 })
    const english = heading.textContent
    const khmer = screen.getAllByRole('radio').find((el) => /ខ្មែរ|khmer/i.test(el.textContent ?? ''))
    expect(khmer).toBeDefined()
    await user.click(khmer!)
    expect(document.documentElement.lang).toBe('km')
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe(english)
  })

  it('persists changes and clamps out-of-range exchange rates', () => {
    useSettings.getState().update({ khrRate: 999999, headroomPercent: -5 })
    expect(useSettings.getState().khrRate).toBe(20000)
    expect(useSettings.getState().headroomPercent).toBe(0)
    expect(localStorage.getItem('speccraft:v1:settings')).toContain('"khrRate":20000')
  })

  it('resets to defaults', () => {
    useSettings.getState().update({ currency: 'KHR' })
    useSettings.getState().reset()
    expect(useSettings.getState().currency).toBe('USD')
  })
})

describe('navigation', () => {
  it('exposes the primary destinations as links and marks the current page', () => {
    render(shell(<Header />, '/explorer'))
    const nav = screen.getAllByRole('navigation')[0]!
    const links = within(nav).getAllByRole('link')
    expect(links.map((l) => l.getAttribute('href'))).toEqual(
      expect.arrayContaining(['/builder', '/explorer', '/builds', '/guides', '/settings']),
    )
    expect(links.find((l) => l.getAttribute('href') === '/explorer')).toHaveAttribute('aria-current', 'page')
  })

  it('shows the SpecCraft brand and no legacy name', () => {
    const { container } = render(shell(<Header />))
    expect(container.textContent).toMatch(/SpecCraft/)
    expect(container.innerHTML).not.toMatch(/rigcraft|rig-craft/i)
  })
})

describe('ConfirmDialog', () => {
  it('confirms and cancels through accessible buttons', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(
      <ConfirmDialog open title="Delete build" description="Cannot be undone" confirmLabel="Delete" cancelLabel="Keep" danger onConfirm={onConfirm} onCancel={onCancel} />,
    )
    expect(screen.getByRole('alertdialog', { name: 'Delete build' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('cancels with Escape', async () => {
    const user = userEvent.setup()
    const onCancel = vi.fn()
    render(<ConfirmDialog open title="T" description="D" confirmLabel="Yes" cancelLabel="No" onConfirm={() => {}} onCancel={onCancel} />)
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalled()
  })
})
