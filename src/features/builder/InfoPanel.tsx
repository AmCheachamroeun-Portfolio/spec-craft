import { useTranslation } from 'react-i18next'
import { Segmented } from '@/shared/ui/segmented'
import { AssemblyPanel } from '@/features/assembly/AssemblyPanel'
import { LookTab } from './LookTab'
import { PartTab } from './PartTab'
import { SummaryTab } from './SummaryTab'
import { useBuilderUi, type RightTab } from './ui'

/** Right panel: build summary, details of the selected part, and appearance. */
export function InfoPanel() {
  const { t } = useTranslation()
  const tab = useBuilderUi((s) => s.rightTab)
  const setTab = useBuilderUi((s) => s.setRightTab)
  const tabs: RightTab[] = ['summary', 'part', 'look', 'assemble']
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-line p-2.5">
        <Segmented
          label={t('info.tabs')}
          className="w-full [&>*]:flex-1"
          value={tab}
          onChange={setTab}
          options={tabs.map((value) => ({ value, label: t(`info.tab.${value}`) }))}
        />
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'summary' ? <SummaryTab /> : tab === 'part' ? <PartTab /> : tab === 'look' ? <LookTab /> : <AssemblyPanel />}
      </div>
    </div>
  )
}
