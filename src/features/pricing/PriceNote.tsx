import { ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useShortDate } from './useShortDate'
import { STALE_AFTER_DAYS, type Freshness } from './freshness'
import { isUnavailable, type PriceInfo } from './pricing'
import type { Availability } from './priceSchema'

/** Small "Outdated" tag. Colour is never the only signal: the word is always shown. */
export function OutdatedTag({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'rounded-full bg-warn/15 px-1.5 py-px text-[11px] font-medium text-warn',
        className,
      )}
    >
      {t('price.outdated')}
    </span>
  )
}

/** Availability label, or null when nothing useful is known. */
export function AvailabilityLabel({
  availability,
  className,
}: {
  availability: Availability
  className?: string
}) {
  const { t } = useTranslation()
  if (availability === 'unknown') return null
  return (
    <span
      className={cn(
        'text-[11px]',
        isUnavailable(availability) ? 'font-medium text-bad' : 'text-fg-subtle',
        className,
      )}
    >
      {t(`price.availability.${availability}`)}
    </span>
  )
}

/**
 * Explains where a price came from: the retailer, when it was last checked, whether it is stale and
 * whether the part can be bought. Renders nothing for user and reference prices, which have their own
 * wording in the editor.
 */
export function CollectedPriceNote({
  info,
  freshness,
}: {
  info: PriceInfo
  freshness?: Freshness | null
}) {
  const { t } = useTranslation()
  const date = useShortDate()
  const { entry } = info
  if (!entry) return null
  const outdated = (freshness ?? info.freshness) === 'outdated'
  return (
    <div className="mt-2 space-y-1 rounded-lg bg-surface-2 px-2.5 py-2 text-xs text-fg-muted">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>{t('price.source', { name: entry.sourceName })}</span>
        <a
          href={entry.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-accent hover:underline"
        >
          {t('price.viewSource')}
          <ExternalLink size={12} aria-hidden />
        </a>
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>{t('price.checked', { date: date(entry.checkedAt) })}</span>
        {outdated ? <OutdatedTag /> : null}
        <AvailabilityLabel availability={entry.availability} />
      </p>
      {outdated ? (
        <p className="text-warn">{t('price.outdatedHint', { days: STALE_AFTER_DAYS })}</p>
      ) : null}
      <p className="text-fg-subtle">{t('price.collectedNote')}</p>
    </div>
  )
}
