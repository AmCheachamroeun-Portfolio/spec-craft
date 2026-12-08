import type { ResolvedParts } from '@/features/build/parts'
import type { PartSlot } from '@/features/build/types'
import type { Category } from '@/features/catalog/schemas'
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
  if (slot !== 'case' && view.mode === 'assembled' && view.panel === 'glass')
    view.setMode('panel-off')
  view.select(slot)
  useView.setState({ mobileTab: 'details', rightOpen: true, sheetExpanded: true })
  const ui = useBuilderUi.getState()
  ui.closePicker()
  ui.setRightTab('part')
}
