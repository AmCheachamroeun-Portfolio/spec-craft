import { useTranslation } from 'react-i18next'
import { specRows } from '@/features/catalog/specs'
import { clearancesFor } from '@/features/compat/clearances'
import { itemForSlot } from '@/features/viewport/labels'
import { cn } from '@/lib/utils'
import { useView } from '@/stores/view'
import { useBuildAnalysis } from './analysis'
import { useDisplayedBuild } from './previewState'

/**
 * Clearance view: shows how the selected graphics card or air cooler measures up against the case
 * limits, using published catalog dimensions only. It is a measured comparison, not a 3D fit simulation.
 */
export function ClearanceHud() {
  const { t } = useTranslation()
  const enabled = useView((s) => s.clearanceView)
  const selected = useView((s) => s.selected)
  const displayed = useDisplayedBuild()
  const { parts } = useBuildAnalysis(displayed)
  if (!enabled) return null
  const item = selected ? itemForSlot(parts, selected) : undefined
  const rows = item ? clearancesFor(item, parts, displayed.appearance.studio?.gpu?.mount) : []
  const measurements = item ? specRows(item).filter(({ key }) =>
    ['dimensions', 'length', 'height', 'slotWidth', 'radiator', 'radiatorThickness', 'psuLength', 'size', 'thickness'].includes(key),
  ) : []

  return (
    <details open className="max-h-24 overflow-auto px-3 py-1 text-xs">
      <summary className="cursor-pointer font-semibold">{t('clearance.hudTitle')}</summary>
      {measurements.length ? <div className="mt-1">
        <p className="text-fg-subtle">{t('studio.measurements')}</p>
        <dl className="flex flex-wrap gap-x-3 gap-y-1">
          {measurements.map((entry) => <div key={entry.key} className="flex gap-1">
            <dt className="text-fg-muted">{t(`spec.${entry.key}`)}</dt><dd>{entry.value}</dd>
          </div>)}
        </dl>
      </div> : null}
      {rows.length === 0 && measurements.length === 0 ? (
        <p className="mt-1 text-xs text-fg-muted">
          {item ? t('clearance.hudNone') : t('clearance.hudSelect')}
        </p>
      ) : (
        <ul className="mt-2 space-y-2">
          {rows.map((row, index) => {
            const known = row.value !== null && row.limit !== null && row.limit > 0
            const ratio = known ? Math.min(1.15, (row.value as number) / (row.limit as number)) : 0
            const over = known && (row.margin as number) < 0
            const tight =
              known &&
              !over &&
              (row.unit === 'mm' ? (row.margin as number) < 10 : (row.margin as number) === 0)
            return (
              <li key={`${row.id}-${index}`} className="text-xs">
                <div className="flex justify-between gap-2">
                  <span>
                    {t(`clearance.${row.id}`)}
                    {row.subject ? ` (${row.subject})` : ''}
                  </span>
                  <span className="tabular text-fg-muted">
                    {known
                      ? `${row.value} / ${row.limit} ${row.unit === 'mm' ? 'mm' : ''}`.trim()
                      : t('clearance.unknown')}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  <div
                    className={cn(
                      'h-full rounded-full',
                      over ? 'bg-bad' : tight ? 'bg-warn' : 'bg-ok',
                    )}
                    style={{ width: `${Math.min(100, ratio * 100)}%` }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </details>
  )
}
