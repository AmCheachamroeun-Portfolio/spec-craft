import { useTranslation } from 'react-i18next'
import type { ResolvedParts } from '@/features/build/parts'
import type { PartSlot } from '@/features/build/types'
import type { Category } from '@/features/catalog/schemas'
import { itemForSlot } from '@/features/viewport/labels'
import { useView } from '@/stores/view'
import { useBuilderUi } from './ui'

export function slotsInCategory(parts: ResolvedParts, category: Category): PartSlot[] {
  switch (category) {
    case 'ram':
      return parts.rams.map((_, index): PartSlot => `ram:${index}`)
    case 'storage':
      return parts.storages.map((_, index): PartSlot => `storage:${index}`)
    case 'accessory':
      return parts.accessories.map((_, index): PartSlot => `accessory:${index}`)
    case 'fan':
      return Array.from(parts.fans.keys(), (slot): PartSlot => `fan:${slot}`)
    default:
      return parts[category] ? [category] : []
  }
}

export function inspectSlot(slot: PartSlot) {
  const view = useView.getState()
  if (view.assembly.active) view.stopAssembly()
  if (view.isolated && view.isolated !== slot) view.isolate(null)
  if (view.hiddenSlots.includes(slot)) view.toggleHidden(slot)
  if (slot !== 'case' && view.mode === 'assembled' && view.panel === 'glass') view.setMode('panel-off')
  view.select(slot)
  useView.setState({ mobileTab: 'details', rightOpen: true, sheetExpanded: true })
  const ui = useBuilderUi.getState()
  ui.closePicker()
  ui.setRightTab('part')
}

export function WarningLinks({
  parts,
  categories,
  onInspect = inspectSlot,
}: {
  parts: ResolvedParts
  categories: Category[]
  onInspect?: (slot: PartSlot) => void
}) {
  const { t } = useTranslation()
  const slots = categories.flatMap((category) => slotsInCategory(parts, category))
  if (slots.length === 0) return null
  return (
    <div
      className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1"
      role="group"
      aria-label={t('issues.affectedParts')}
    >
      {slots.map((slot) => {
        const item = itemForSlot(parts, slot)
        if (!item) return null
        const index = slot.split(':')[1]
        const label = t(`categories.${item.category}`)
        return (
          <button
            type="button"
            key={slot}
            title={item.name}
            onClick={() => onInspect(slot)}
            className="rounded-control bg-surface-3 px-2 py-1 text-xs text-fg hover:underline"
          >
            {label}
            {index === undefined ? '' : ` · ${/^\d+$/.test(index) ? Number(index) + 1 : index}`}
          </button>
        )
      })}
    </div>
  )
}
