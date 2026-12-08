import { useMemo } from 'react'
import { resolveParts } from '@/features/build/parts'
import { itemForSlot } from '@/features/viewport/labels'
import { useView } from '@/stores/view'
import { ClearanceHud } from './ClearanceHud'
import { useDisplayedBuild } from './preview'
import { inspectSlot } from './WarningLinks'

export function SceneStatus() {
  const labels = useView((s) => s.labels)
  const selected = useView((s) => s.selected)
  const assembly = useView((s) => s.assembly.active)
  const clearanceView = useView((s) => s.clearanceView)
  const build = useDisplayedBuild()
  const parts = useMemo(() => resolveParts(build), [build])
  const slot = selected
  const item = labels && slot ? itemForSlot(parts, slot) : undefined
  if (!item && !clearanceView) return null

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
      {clearanceView ? <ClearanceHud /> : null}
    </div>
  )
}
