import { useTranslation } from 'react-i18next'
import { clearancesFor } from '@/features/compat/clearances'
import { itemForSlot } from '@/features/viewport/labels'
import { cn } from '@/lib/utils'
import { useView } from '@/stores/view'
import { useAnalysis } from './analysis'

/**
 * Clearance view: shows how the selected graphics card or air cooler measures up against the case
 * limits, using published catalog dimensions only. It is a measured comparison, not a 3D fit simulation.
 */
export function ClearanceHud() {
  const { t } = useTranslation()
  const enabled = useView((s) => s.clearanceView)
  const selected = useView((s) => s.selected)
  const { parts } = useAnalysis()
  if (!enabled) return null
  const item = selected ? itemForSlot(parts, selected) : undefined
  const rows = item ? clearancesFor(item, parts) : []

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-16 z-10 flex justify-center px-3 min-[440px]:bottom-3">
      <div className="glass pointer-events-auto w-full max-w-sm rounded-xl p-3 shadow-float" role="status">
        <p className="text-xs font-semibold">{t('clearance.hudTitle')}</p>
        {rows.length === 0 ? (
          <p className="mt-1 text-xs text-fg-muted">{item ? t('clearance.hudNone') : t('clearance.hudSelect')}</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {rows.map((row, index) => {
              const known = row.value !== null && row.limit !== null && row.limit > 0
              const ratio = known ? Math.min(1.15, (row.value as number) / (row.limit as number)) : 0
              const over = known && (row.margin as number) < 0
              const tight = known && !over && (row.unit === 'mm' ? (row.margin as number) < 10 : (row.margin as number) === 0)
              return (
                <li key={`${row.id}-${index}`} className="text-xs">
                  <div className="flex justify-between gap-2">
                    <span>
                      {t(`clearance.${row.id}`)}
                      {row.subject ? ` (${row.subject})` : ''}
                    </span>
                    <span className="tabular text-fg-muted">
                      {known ? `${row.value} / ${row.limit} ${row.unit === 'mm' ? 'mm' : ''}`.trim() : t('clearance.unknown')}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                    <div
                      className={cn('h-full rounded-full', over ? 'bg-bad' : tight ? 'bg-warn' : 'bg-ok')}
                      style={{ width: `${Math.min(100, ratio * 100)}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
