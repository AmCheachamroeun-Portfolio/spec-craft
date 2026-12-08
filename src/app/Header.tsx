import { Menu, Monitor, Moon, Sun, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router-dom'
import { IconButton } from '@/shared/ui/icon-button'
import { Segmented } from '@/shared/ui/segmented'
import { cn } from '@/lib/utils'
import { useSettings } from '@/stores/settings'
import { Logo } from './Logo'

const NAV_ITEMS = [
  { to: '/builder', key: 'nav.builder' },
  { to: '/explorer', key: 'nav.explorer' },
  { to: '/builds', key: 'nav.builds' },
  { to: '/guides', key: 'nav.guides' },
  { to: '/compare', key: 'nav.compare' },
  { to: '/settings', key: 'nav.settings' },
] as const

function NavItems({ onNavigate, vertical }: { onNavigate?: () => void; vertical?: boolean }) {
  const { t } = useTranslation()
  return (
    <>
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'relative rounded-control px-3 text-[13px] font-medium transition-colors',
              vertical ? 'flex h-11 items-center' : 'inline-flex h-8 items-center',
              isActive ? 'bg-surface-2 text-fg' : 'text-fg-muted hover:bg-surface-2/60 hover:text-fg',
            )
          }
        >
          {t(item.key)}
        </NavLink>
      ))}
    </>
  )
}

export function ThemeSwitcher() {
  const { t } = useTranslation()
  const theme = useSettings((s) => s.theme)
  const update = useSettings((s) => s.update)
  return (
    <Segmented
      size="sm"
      label={t('settings.theme')}
      value={theme}
      onChange={(value) => update({ theme: value })}
      options={[
        { value: 'light', label: t('settings.themeLight'), icon: <Sun size={14} />, iconOnly: true },
        { value: 'system', label: t('settings.themeSystem'), icon: <Monitor size={14} />, iconOnly: true },
        { value: 'dark', label: t('settings.themeDark'), icon: <Moon size={14} />, iconOnly: true },
      ]}
    />
  )
}

export function LanguageSwitcher() {
  const { t } = useTranslation()
  const language = useSettings((s) => s.language)
  const update = useSettings((s) => s.update)
  return (
    <Segmented
      size="sm"
      label={t('settings.language')}
      value={language}
      onChange={(value) => update({ language: value })}
      options={[
        { value: 'en', label: 'EN' },
        { value: 'km', label: 'ខ្មែរ' },
      ]}
    />
  )
}

export function Header() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <header className="glass relative z-40 shrink-0 border-x-0 border-t-0 shadow-none">
      <div className="mx-auto flex h-[52px] items-center gap-4 px-3 sm:px-4">
        <NavLink to="/builder" aria-label={t('brand.name')} className="shrink-0 rounded-control">
          <Logo />
        </NavLink>
        <nav aria-label={t('nav.primary')} className="ml-3 hidden items-center gap-0.5 lg:flex">
          <NavItems />
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden sm:flex sm:items-center sm:gap-2">
            <ThemeSwitcher />
            <LanguageSwitcher />
          </div>
          <IconButton
            label={open ? t('nav.closeMenu') : t('nav.openMenu')}
            className="lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </IconButton>
        </div>
      </div>
      {open ? (
        <div className="border-t border-line bg-surface px-3 pb-3 lg:hidden">
          <nav aria-label={t('nav.primary')} className="flex flex-col pt-2">
            <NavItems vertical onNavigate={() => setOpen(false)} />
          </nav>
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 sm:hidden">
            <ThemeSwitcher />
            <LanguageSwitcher />
          </div>
          <p className="mt-3 text-xs text-fg-subtle">{t('brand.tagline')}</p>
        </div>
      ) : null}
    </header>
  )
}
