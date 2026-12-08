import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { diffBuilds, type DiffMetric } from '@/features/build/diff'
import type { Build } from '@/features/build/types'
import { cn } from '@/lib/utils'
import { StatusLabel } from '@/shared/ui/status'
import { useSettings } from '@/stores/settings'
import { useMoney } from './analysis'

const unitOf: Partial<Record<DiffMetric['key'], string>> = {
  power: 'W',
  psuWatts: 'W',
  ramGB: 'GB',
  storageGB: 'GB',
  gpuMemoryGB: 'GB',
}

/** Before-and-after table for two builds. Only specifications, prices and estimated power are compared. */
export function BuildDiff({ before, after, beforeLabel, afterLabel }: { before: Build; after: Build; beforeLabel: string; afterLabel: string }) {
  const { t } = useTranslation()
  const money = useMoney()
  const headroom = useSettings((s) => s.headroomPercent)
  const diff = useMemo(() => diffBuilds(before, after, headroom), [before, after, headroom])

  const show = (metric: DiffMetric, value: number | null): string => {
    if (value === null) return t('price.unknown')
    if (metric.key === 'cost') return money(value)
    return `${new Intl.NumberFormat('en-US').format(value)}${unitOf[metric.key] ? ` ${unitOf[metric.key]}` : ''}`
  }
  const change = (metric: DiffMetric): string => {
    if (metric.delta === null) return '—'
    if (metric.delta === 0) return t('diff.same')
    const sign = metric.delta > 0 ? '+' : '−'
    const abs = Math.abs(metric.delta)
    return `${sign}${metric.key === 'cost' ? money(abs) : new Intl.NumberFormat('en-US').format(abs)}${unitOf[metric.key] && metric.key !== 'cost' ? ` ${unitOf[metric.key]}` : ''}`
  }

  return (
    <div className="mt-2 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 text-fg-muted">
        <span>
          {beforeLabel}: <StatusLabel status={diff.statusBefore} className="text-xs" />
        </span>
        <span>
          {afterLabel}: <StatusLabel status={diff.statusAfter} className="text-xs" />
        </span>
      </div>
      <table className="w-full table-fixed border-collapse text-left">
        <caption className="sr-only">{t('diff.parts')}</caption>
        <thead>
          <tr className="text-fg-subtle">
            <th scope="col" className="w-20 py-1 font-medium">{t('diff.part')}</th>
            <th scope="col" className="py-1 font-medium">{beforeLabel}</th>
            <th scope="col" className="py-1 font-medium">{afterLabel}</th>
          </tr>
        </thead>
        <tbody>
          {diff.rows.map((row) => (
            <tr key={row.group} className={cn('border-t border-line align-top', row.changed && 'bg-accent-soft/40')}>
              <th scope="row" className="py-1 pr-2 font-medium text-fg-muted">
                {t(`categories.${row.group}`)}
              </th>
              <td className="py-1 pr-2 text-fg-muted">{row.before.length ? row.before.join(', ') : '—'}</td>
              <td className="py-1 text-fg">
                {row.after.length ? row.after.join(', ') : '—'}
                {row.changed ? <span className="sr-only"> ({t('diff.changed')})</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 gap-y-1">
        <dt className="sr-only">{t('diff.measure')}</dt>
        {diff.metrics.map((metric) => (
          <div key={metric.key} className="contents">
            <dt className="text-fg-muted">{t(`diff.metric.${metric.key}`)}</dt>
            <dd className="tabular text-right text-fg-muted">{show(metric, metric.before)}</dd>
            <dd className="tabular text-right text-fg">{show(metric, metric.after)}</dd>
            <dd className="tabular w-20 text-right font-medium">{change(metric)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-fg-subtle">{t('diff.note')}</p>
    </div>
  )
}
