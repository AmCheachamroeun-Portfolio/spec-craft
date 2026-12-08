import { BadgeCheck, CircleDashed, CircleDot, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { CatalogItem } from './catalog'
import { cn } from '@/lib/utils'

const ICON = { verified: BadgeCheck, partial: CircleDot, unverified: CircleDashed } as const
const TONE = {
  verified: 'text-ok',
  partial: 'text-warn',
  unverified: 'text-fg-muted',
} as const

/** Where a part's specifications come from, and whether anyone checked them. Never implies verification. */
export function VerificationNote({ item, className }: { item: CatalogItem; className?: string }) {
  const { t } = useTranslation()
  const Icon = ICON[item.verification]
  return (
    <div className={cn('text-[13px]', className)}>
      <p className={cn('flex items-center gap-1.5 font-medium', TONE[item.verification])}>
        <Icon size={15} aria-hidden />
        {t(`verify.status.${item.verification}`)}
      </p>
      <dl className="mt-1.5 space-y-0.5 text-xs text-fg-muted">
        <div className="flex justify-between gap-3">
          <dt>{t('verify.model')}</dt>
          <dd className="tabular text-right text-fg">{item.modelNumber ?? t('verify.notRecorded')}</dd>
        </div>
        {item.lastVerified ? (
          <div className="flex justify-between gap-3">
            <dt>{t('verify.checked')}</dt>
            <dd className="tabular text-right text-fg">{item.lastVerified}</dd>
          </div>
        ) : null}
      </dl>
      {item.specSource ? (
        <a
          href={item.specSource.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-accent hover:underline"
        >
          {item.specSource.label}
          <ExternalLink size={12} aria-hidden />
        </a>
      ) : null}
      <p className="mt-1.5 text-xs text-fg-subtle">
        {item.custom ? t('verify.customNote') : t(`verify.note.${item.verification}`)}
      </p>
    </div>
  )
}
