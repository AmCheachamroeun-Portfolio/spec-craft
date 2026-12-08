import { useTranslation } from 'react-i18next'
import { useMemo } from 'react'
import { resolveParts } from '@/features/build/parts'
import { itemForSlot } from '@/features/viewport/labels'
import { useView } from '@/stores/view'
import { ClearanceHud } from './ClearanceHud'
import { useDisplayedBuild } from './preview'
import { inspectSlot } from './WarningLinks'

export function SceneStatus() {
  const { t } = useTranslation()
  const airflow = useView((state) => state.mode === 'airflow')
  const labels = useView((s) => s.labels)
  const selected = useView((s) => s.selected)
  const assembly = useView((s) => s.assembly.active)
  const clearanceView = useView((s) => s.clearanceView)
  const build = useDisplayedBuild()
  const parts = useMemo(() => resolveParts(build), [build])
  const slot = selected
  const item = labels && slot ? itemForSlot(parts, slot) : undefined
  if (!item && !clearanceView && !airflow) return null

  return (
    <div className="shrink-0 border-t border-line bg-surface">
      {item && slot && assembly ? (
        <p className="px-3 py-1.5 text-xs font-medium break-words">{item.name}</p>
      ) : null}
      {item && slot && !assembly ? (
        <button
          type="button"
          className="block w-full px-3 py-1.5 text-left text-xs font-medium break-words hover:bg-surface-2"
          onClick={() => inspectSlot(slot)}
        >
          {item.name}
        </button>
      ) : null}
      {airflow ? <div className="flex flex-wrap gap-x-3 gap-y-0.5 px-3 py-1.5 text-xs text-fg-muted">
        <span><span aria-hidden className="mr-1 inline-block size-2 rounded-full bg-[#5ac8fa]" />{t('studio.flowIntake')}</span>
        <span><span aria-hidden className="mr-1 inline-block size-2 rounded-full bg-[#ff9f0a]" />{t('studio.flowExhaust')}</span>
        <span>{t('studio.flowNote')}</span>
      </div> : null}
      {clearanceView ? <ClearanceHud /> : null}
    </div>
  )
}
