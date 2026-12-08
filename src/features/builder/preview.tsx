import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/button'
import { StatusLabel } from '@/shared/ui/status'
import { notify } from '@/shared/ui/toast'
import { useBuildAnalysis, useMoney } from './analysis'
import { useBuild } from '@/stores/build'
import type { PlannerPreview } from './ui'
import { endPreview } from './previewState'

export function PreviewBar({ preview }: { preview: PlannerPreview }) {
  const { t } = useTranslation()
  const { report, prices } = useBuildAnalysis(preview.build)
  const money = useMoney()
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-line bg-accent-soft px-3 py-1.5">
      <div className="min-w-0 flex-1 text-xs" role="status">
        <p className="font-semibold">{t('plan.previewTitle')}</p>
        <div className="flex flex-wrap items-center gap-x-2">
          <StatusLabel status={report.status} />
          <span className="tabular">{money(prices.totalUsd)}</span>
          {prices.lines.some((line) => line.kind === 'reference') ? (
            <span>{t('price.referenceShort')}</span>
          ) : null}
          {prices.unknownCount ? (
            <span>{t('price.unknownCount', { count: prices.unknownCount })}</span>
          ) : null}
          {prices.outdatedCount ? (
            <span>{t('price.outdatedCount', { count: prices.outdatedCount })}</span>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" onClick={endPreview}>
          {t('settings.cancel')}
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            const state = useBuild.getState()
            endPreview()
            if (state.build !== preview.base) return
            state.replaceBuild(preview.build)
            notify(t('plan.applied'))
          }}
        >
          {t('plan.apply')}
        </Button>
      </div>
    </div>
  )
}
