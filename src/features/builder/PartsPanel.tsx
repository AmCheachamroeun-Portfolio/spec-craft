import { HardwareName } from '@/features/catalog/HardwareName'
import { ArrowLeftRight, Plus, Redo2, Undo2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { type CatalogItem } from '@/features/catalog/catalog'
import { FAN_ZONES, type Category } from '@/features/catalog/schemas'
import type { Severity } from '@/features/compat/engine'
import { FAN_DEFAULT_DIRECTION, type PartSlot } from '@/features/build/types'
import { MAX_ACCESSORIES, MAX_RAM_KITS, MAX_STORAGE, radiatorOccupiesSlot } from '@/features/build/model'
import { slotZone, zoneMaxSlots, zoneSlots } from '@/features/build/mounting'
import { isUnavailable, resolvePrice } from '@/features/pricing/pricing'
import { AvailabilityLabel, OutdatedTag } from '@/features/pricing/PriceNote'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { IconButton } from '@/shared/ui/icon-button'
import { StatusIcon } from '@/shared/ui/status'
import { useBuild } from '@/stores/build'
import { useView } from '@/stores/view'
import { useAnalysis, useBuildAnalysis, useMoney } from './analysis'
import { CATEGORY_ICON, SLOT_ORDER } from './categories'
import { useDisplayedBuild, usePlannerPreview } from './previewState'
import { inspectSlot } from './warningSlots'
import { useBuilderUi } from './ui'

interface RowProps {
  category: Category
  slot: PartSlot
  item: CatalogItem
  status: Severity
  index: number | null
  readOnly: boolean
}

function PartRow({ category, slot, item, status, index, readOnly }: RowProps) {
  const { t } = useTranslation()
  const money = useMoney()
  const build = useBuild((s) => s.build)
  const selected = useView((s) => s.selected === slot)
  const Icon = CATEGORY_ICON[category]
  const { unitUsd, kind, freshness, availability } = resolvePrice(item, build.priceOverrides)
  const outdated = kind === 'collected' && freshness === 'outdated'
  const unavailable = isUnavailable(availability)
  return (
    <li className={cn('group relative flex items-center gap-1 rounded-panel pr-1 transition-colors', selected ? 'bg-accent-soft' : 'hover:bg-surface-2')}>
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-panel px-2.5 py-2.5 text-left"
        aria-pressed={selected}
        onClick={() => inspectSlot(slot)}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-control bg-surface-3 text-fg-muted">
          <Icon size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="eyebrow block">{t(`categories.${category}`)}</span>
          <span className="block text-[13px] font-medium">
            <HardwareName item={item} />
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span className="tabular block text-xs text-fg-muted">{unitUsd === null ? '—' : money(unitUsd)}</span>
          {outdated ? <OutdatedTag className="mt-0.5 inline-block" /> : null}
          {unavailable ? <AvailabilityLabel availability={availability} className="block" /> : null}
        </span>
        <StatusIcon status={status} />
      </button>
      {!readOnly ? (
        <span className="flex shrink-0 opacity-100 transition-opacity lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
          <IconButton
            label={t('parts.replace')}
            size="iconSm"
            onClick={() => useBuilderUi.getState().openPicker({ category, replaceIndex: index })}
          >
            <ArrowLeftRight size={14} />
          </IconButton>
          <IconButton
            label={t('parts.remove')}
            size="iconSm"
            onClick={() => useBuild.getState().remove(slot)}
          >
            <X size={14} />
          </IconButton>
        </span>
      ) : null}
    </li>
  )
}

function EmptyRow({ category, hint, disabled }: { category: Category; hint?: string; disabled?: boolean }) {
  const { t } = useTranslation()
  const Icon = CATEGORY_ICON[category]
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        onClick={() => useBuilderUi.getState().openPicker({ category, replaceIndex: null })}
        className="flex w-full items-center gap-3 rounded-panel border border-dashed border-line-strong px-2.5 py-2.5 text-left text-fg-muted transition-colors hover:border-accent-strong/60 hover:bg-surface-2 hover:text-fg disabled:pointer-events-none disabled:opacity-50"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-control bg-surface-2">
          <Icon size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="eyebrow block">{t(`categories.${category}`)}</span>
          <span className="block text-[13px] break-words">
            {hint ?? t('parts.choose', { part: t(`categories.${category}`).toLowerCase() })}
          </span>
        </span>
        <Plus size={15} aria-hidden />
      </button>
    </li>
  )
}

export function FanSection() {
  const { t } = useTranslation()
  const { build, parts, report } = useAnalysis()
  const pcCase = parts.case
  const selected = useView((s) => s.selected)
  if (!pcCase) return <EmptyRow category="fan" hint={t('parts.fansNeedCase')} disabled />
  const zones = FAN_ZONES.filter((zone) => zoneMaxSlots(pcCase, zone) > 0)
  const status = report.byCategory.fan ?? 'compatible'
  return (
    <li className="rounded-panel border border-line p-2.5">
      <div className="mb-2 flex items-center justify-between px-0.5">
        <span className="eyebrow">{t('categories.fan')}</span>
        {parts.fans.size > 0 ? <StatusIcon status={status} /> : null}
      </div>
      <div className="space-y-2.5">
        {zones.map((zone) => {
          const sizes = pcCase.fanZones[zone]?.sizes ?? []
          const installedSize = [...parts.fans].find(([slot]) => slotZone(slot) === zone)?.[1].sizeMm
          const count = installedSize ? zoneSlots(pcCase, zone, installedSize).length : zoneMaxSlots(pcCase, zone)
          const occupiedByRadiator = parts.cooler?.coolerType === 'aio' && build.coolerMount === zone
          return (
            <div key={zone}>
              <div className="mb-1 flex items-center justify-between px-0.5">
                <span className="text-xs font-medium text-fg-muted">
                  {t(`fans.zone.${zone}`)} · {t(`fans.direction.${FAN_DEFAULT_DIRECTION[zone]}`)}
                </span>
                {!occupiedByRadiator ? (
                  <span className="flex items-center gap-3">
                  {installedSize ? (
                    <button
                      type="button"
                      className="text-xs text-accent hover:underline pointer-coarse:min-h-9 pointer-coarse:px-1"
                      onClick={() => useBuilderUi.getState().openPicker({ category: 'fan', replaceIndex: null, fanSlot: `${zone}-0`, replaceZone: true })}
                    >
                      {t('fans.replaceZone')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="text-xs text-accent hover:underline pointer-coarse:min-h-9 pointer-coarse:px-1"
                    onClick={() => useBuilderUi.getState().openPicker({ category: 'fan', replaceIndex: null, fanSlot: `${zone}-0`, fillZone: true })}
                  >
                    {t('fans.fillZone')}
                  </button>
                  </span>
                ) : null}
              </div>
              <p className="mb-1 text-[11px] text-fg-subtle">{t('studio.fanCapacity', { count, sizes: sizes.join(' / ') })}</p>
              {occupiedByRadiator ? <p className="mb-1 text-xs text-fg-muted">{t('fans.radiatorHere')}</p> : null}
                <ul className="grid grid-cols-3 gap-1.5">
                  {Array.from({ length: count }, (_, i) => {
                    const slotId = `${zone}-${i}`
                    const fan = parts.fans.get(slotId)
                    const blocked = !fan && sizes.every((size) => !zoneSlots(pcCase, zone, size)[i] || radiatorOccupiesSlot(build, slotId, size))
                    const slot = `fan:${slotId}` as PartSlot
                    const isSelected = selected === slot
                    return (
                      <li key={slotId}>
                        <button
                          type="button"
                          disabled={blocked}
                          aria-label={fan ? `${t(`fans.zone.${zone}`)} ${i + 1}: ${fan.name}` : t('fans.addTo', { zone: t(`fans.zone.${zone}`), n: i + 1 })}
                          className={cn(
                            'flex h-14 w-full flex-col items-center justify-center rounded-control border text-xs transition-colors',
                            fan ? 'border-line bg-surface-2 text-fg hover:border-line-strong' : 'border-dashed border-line-strong text-fg-subtle hover:border-accent-strong/60 hover:text-fg',
                            isSelected && 'border-accent-strong bg-accent-soft',
                          )}
                          onClick={() => {
                            if (fan) {
                              useView.getState().select(slot)
                              useBuilderUi.getState().setRightTab('part')
                            } else useBuilderUi.getState().openPicker({ category: 'fan', replaceIndex: null, fanSlot: slotId })
                          }}
                        >
                          <span className="tabular font-medium">{i + 1}</span>
                          <span className="max-w-full truncate px-1 text-[11px] text-fg-muted">{fan ? `${fan.sizeMm} mm` : t(blocked ? 'studio.mountOccupied' : 'fans.empty')}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
            </div>
          )
        })}
      </div>
    </li>
  )
}

const SHORTCUT_MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl+'

/** Left panel: every slot of the build, grouped in assembly order. */
export function PartsPanel() {
  const { t } = useTranslation()
  const readOnly = Boolean(usePlannerPreview())
  const { parts, report, prices, build } = useBuildAnalysis(useDisplayedBuild())
  const status = (category: Category): Severity => report.byCategory[category] ?? 'compatible'
  const canUndo = useBuild((s) => s.history.past.length > 0)
  const canRedo = useBuild((s) => s.history.future.length > 0)

  const rows: React.ReactNode[] = []
  for (const category of SLOT_ORDER) {
    switch (category) {
      case 'case':
      case 'motherboard':
      case 'cpu':
      case 'gpu':
      case 'psu':
      case 'cooler': {
        const item = parts[category]
        if (!item && readOnly) break
        rows.push(
          item ? (
            <PartRow
              key={category}
              category={category}
              slot={category}
              item={item}
              status={status(category)}
              index={null}
              readOnly={readOnly}
            />
          ) : (
            <EmptyRow key={category} category={category} hint={category === 'gpu' && parts.cpu?.integratedGraphics ? t('parts.gpuOptional') : undefined} />
          ),
        )
        break
      }
      case 'ram':
      case 'storage':
      case 'accessory': {
        const list = category === 'ram' ? parts.rams : category === 'storage' ? parts.storages : parts.accessories
        const max = category === 'ram' ? MAX_RAM_KITS : category === 'storage' ? MAX_STORAGE : MAX_ACCESSORIES
        list.forEach((item, index) =>
          rows.push(
            <PartRow
              key={`${category}-${index}-${item.id}`}
              category={category}
              slot={`${category}:${index}` as PartSlot}
              item={item}
              status={status(category)}
              index={index}
              readOnly={readOnly}
            />,
          ),
        )
        if (!readOnly && list.length < max) {
          rows.push(
            <EmptyRow
              key={`${category}-add`}
              category={category}
              hint={list.length === 0 ? undefined : t('parts.addAnother', { part: t(`categories.${category}`).toLowerCase() })}
            />,
          )
        }
        break
      }
      case 'fan':
        if (!readOnly) rows.push(<FanSection key="fan" />)
        break
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold">{t('parts.title')}</h2>
        {!readOnly ? (
          <span className="flex items-center gap-0.5">
            <IconButton
              label={`${t('parts.undo')} (${SHORTCUT_MOD}Z)`}
              size="iconSm"
              disabled={!canUndo}
              onClick={() => useBuild.getState().undo()}
            >
              <Undo2 size={14} />
            </IconButton>
            <IconButton
              label={`${t('parts.redo')} (${SHORTCUT_MOD}⇧Z)`}
              size="iconSm"
              disabled={!canRedo}
              onClick={() => useBuild.getState().redo()}
            >
              <Redo2 size={14} />
            </IconButton>
          </span>
        ) : null}
        <span className="tabular text-xs text-fg-muted">
          {report.completion.filled}/{report.completion.total} · {prices.lines.length > 0 ? t('parts.installed', { count: prices.lines.reduce((n, l) => n + l.quantity, 0) }) : t('parts.none')}
        </span>
      </div>
      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2.5">{rows}</ul>
      {!readOnly ? (
        <div className="border-t border-line p-2.5">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            disabled={prices.lines.length === 0 && !build.coolerMount}
            onClick={() => useBuild.getState().clearAll()}
          >
            {t('parts.clearAll')}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

