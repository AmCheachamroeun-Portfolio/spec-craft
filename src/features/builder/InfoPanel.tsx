import { lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Segmented } from '@/shared/ui/segmented'
import { AssemblyPanel } from '@/features/assembly/AssemblyPanel'
import { PageLoading } from '@/app/states'
import { usePlannerPreview } from './previewState'
import { LookTab } from './LookTab'
import { PartTab } from './PartTab'
import { SummaryTab } from './SummaryTab'
import { useBuilderUi, type RightTab } from './ui'

const Planner = lazy(() => import('./Planner').then(({ Planner }) => ({ default: Planner })))

/** Right panel: build summary, details of the selected part, and appearance. */
export function InfoPanel() {
  const { t } = useTranslation()
  const tab = useBuilderUi((s) => s.rightTab)
  const setTab = useBuilderUi((s) => s.setRightTab)
  const preview = usePlannerPreview()
  const [plannerOpened, setPlannerOpened] = useState(false)
  if (tab === 'planner' && !plannerOpened) setPlannerOpened(true)
  const tabs: RightTab[] = preview
    ? ['planner', 'part']
    : ['summary', 'planner', 'part', 'look', 'assemble']
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        className="builder-info-nav border-b border-line p-2.5"
        data-compact-hide={tab === 'planner' || tab === 'look' || Boolean(preview)}
      >
        <Segmented
          label={t('info.tabs')}
          className="w-full flex-wrap [&>*]:h-auto [&>*]:min-h-7 [&>*]:flex-1 [&>*]:px-1.5 [&>*]:py-1 [&>*]:text-xs"
          value={tab}
          onChange={setTab}
          options={tabs.map((value) => ({
            value,
            label: t(`info.tab.${value}`),
            className: value === 'planner' || value === 'look' ? 'hidden min-[1120px]:inline-flex' : undefined,
          }))}
        />
      </div>
      <div className="min-h-0 flex-1">
        <div className="h-full overflow-y-auto" hidden={tab !== 'planner'}>
          {plannerOpened ? (
            <Suspense fallback={<PageLoading />}>
              <Planner />
            </Suspense>
          ) : null}
        </div>
        {tab === 'part' ? <PartTab /> : null}
        {!preview && tab === 'summary' ? <SummaryTab /> : null}
        {!preview && tab === 'look' ? <LookTab /> : null}
        {!preview && tab === 'assemble' ? <AssemblyPanel /> : null}
      </div>
    </div>
  )
}
