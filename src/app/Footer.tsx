import { useTranslation } from 'react-i18next'
import { LogoMark } from './Logo'

export function Footer() {
  const { t } = useTranslation()
  return (
    <footer className="shrink-0 border-t border-line px-4 py-3 text-xs text-fg-subtle">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <span className="inline-flex items-center gap-1.5">
          <LogoMark size={14} />
          {t('brand.name')} · {t('brand.tagline')}
        </span>
        <span>{t('footer.notice')}</span>
      </div>
    </footer>
  )
}
