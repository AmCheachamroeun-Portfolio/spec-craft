import { useTranslation } from 'react-i18next'
import type { ResolvedParts } from '@/features/build/parts'
import type { PartSlot } from '@/features/build/types'
import type { Category } from '@/features/catalog/schemas'
import { itemForSlot } from '@/features/viewport/labels'
import { inspectSlot, slotsInCategory } from './warningSlots'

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
