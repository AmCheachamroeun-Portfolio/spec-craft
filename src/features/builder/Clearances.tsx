import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { CatalogItem } from '@/features/catalog/catalog'
import { clearancesFor, type ClearanceRow } from '@/features/compat/clearances'
import { cn } from '@/lib/utils'
import { Section } from '@/shared/ui/section'
import { useAnalysis } from './analysis'

function describe(row: ClearanceRow, t: TFunction) {
  if (row.margin === null) return { text: t('clearance.unknown'), tone: 'text-fg-subtle' }
  const slots = row.unit === 'slots'
  if (row.margin < 0) {
    return {
      text: t(slots ? 'clearance.overSlots' : 'clearance.over', { margin: Math.abs(row.margin) }),
      tone: 'text-bad',
    }
  }
  if (row.margin === 0) return { text: t('clearance.exact'), tone: 'text-warn' }
  return {
    text: t(slots ? 'clearance.fitsSlots' : 'clearance.fits', { margin: row.margin }),
    tone: row.margin < 10 && !slots ? 'text-warn' : 'text-ok',
  }
}

/** Dimensions of the selected part against the limits of the installed case, straight from the catalog. */
export function Clearances({ item }: { item: CatalogItem }) {
  const { t } = useTranslation()
  const { parts, build } = useAnalysis()
  const rows = clearancesFor(item, parts, build.appearance.studio?.gpu?.mount)
  if (rows.length === 0) return null
  return (
    <Section title={t('clearance.title')}>
      <ul className="space-y-2 text-[13px]">
        {rows.map((row, index) => {
          const { text, tone } = describe(row, t)
          return (
            <li key={`${row.id}-${index}`}>
              <p className="font-medium">
                {t(`clearance.${row.id}`)}
                {row.subject ? (
                  <span className="ml-1 font-normal text-fg-muted">{row.subject}</span>
                ) : null}
              </p>
              <p className="tabular text-xs text-fg-muted">
                {row.value !== null && row.limit !== null
                  ? t('clearance.line', {
                      value: row.value,
                      limit: row.limit,
                      unit: t(`clearance.units.${row.unit}`),
                    })
                  : t('clearance.unknown')}
              </p>
              <p className={cn('text-xs font-medium', tone)}>{text}</p>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-xs text-fg-subtle">{t('clearance.note')}</p>
    </Section>
  )
}
