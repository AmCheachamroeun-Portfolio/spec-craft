import { HardwareName } from '@/features/catalog/HardwareName'
import { ArrowLeft, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getItem, listAllItems, type CatalogItem } from '@/features/catalog/catalog'
import { useCustomVersion } from '@/features/catalog/useCustomParts'
import { specSummary } from '@/features/catalog/specs'
import type { Category } from '@/features/catalog/schemas'
import { evaluateCandidate } from '@/features/compat/candidates'
import { canMountFan, replaceZoneFans, setFan } from '@/features/build/model'
import { evaluateBuild, worstSeverity, type Severity } from '@/features/compat/engine'
import { resolvePrice } from '@/features/pricing/pricing'
import { AvailabilityLabel, OutdatedTag } from '@/features/pricing/PriceNote'
import type { Availability } from '@/features/pricing/priceSchema'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { Select, TextInput } from '@/shared/ui/field'
import { StatusIcon } from '@/shared/ui/status'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { slotZone, zoneSlots } from '@/features/build/mounting'
import { useIssueText, useMoney } from './analysis'
import { useBuilderUi } from './ui'
import { CATEGORY_ICON } from './categories'

type Sort = 'recommended' | 'priceAsc' | 'priceDesc' | 'name'

interface Row {
  item: CatalogItem
  severity: Severity
  reason: string | null
  price: number | null
  outdated: boolean
  availability: Availability
}

/** Chooser for one category. Every candidate is checked against the current build before it is shown. */
export function PartPicker() {
  const { t } = useTranslation()
  const picker = useBuilderUi((s) => s.picker)
  const close = useBuilderUi((s) => s.closePicker)
  const build = useBuild((s) => s.build)
  const headroom = useSettings((s) => s.headroomPercent)
  const money = useMoney()
  const issueText = useIssueText()
  const [query, setQuery] = useState('')
  const [maker, setMaker] = useState('all')
  const [sort, setSort] = useState<Sort>('recommended')
  const [onlyOk, setOnlyOk] = useState(false)
  const customVersion = useCustomVersion()

  const category: Category | null = picker?.category ?? null
  const fanSlot = picker?.fanSlot
  const replaceIndex = picker?.replaceIndex ?? null
  const replaceZone = Boolean(picker?.replaceZone)

  const rows = useMemo<Row[]>(() => {
    if (!category) return []
    const caseItem = getItem('case', build.caseId)
    let items = [...listAllItems(category)] as CatalogItem[]
    if (category === 'fan' && fanSlot && !caseItem) return []
    if (category === 'fan' && fanSlot && caseItem) {
      const zone = slotZone(fanSlot)
      const sizes = caseItem.fanZones[zone]?.sizes ?? []
      items = items.filter((item) =>
        item.category === 'fan' && sizes.includes(item.sizeMm) &&
        (replaceZone ? replaceZoneFans(build, zone, item) !== build : canMountFan(build, fanSlot, item)))
    }
    return items.map((item) => {
      let severity: Severity
      let reason: string | null
      if (category === 'fan' && fanSlot) {
        const report = evaluateBuild(
          replaceZone && item.category === 'fan' ? replaceZoneFans(build, slotZone(fanSlot), item) : setFan(build, fanSlot, item),
          headroom,
        )
        const relevant = report.issues.filter((i) => i.rule === 'fan-mount')
        severity = worstSeverity(relevant.map((i) => i.severity))
        reason = relevant[0] ? issueText(relevant[0]) : null
      } else {
        const result = evaluateCandidate(build, item, headroom, replaceIndex)
        severity = result.severity
        const first = result.issues.find((i) => i.severity === result.severity)
        reason = first ? issueText(first) : null
      }
      const priced = resolvePrice(item, build.priceOverrides)
      return { item, severity, reason, price: priced.unitUsd, outdated: priced.kind === 'collected' && priced.freshness === 'outdated', availability: priced.availability }
    })
    // issueText changes identity each render but is pure on language; build/headroom drive the result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, build, headroom, fanSlot, replaceIndex, replaceZone, customVersion])

  const makers = useMemo(() => [...new Set(rows.map((r) => r.item.manufacturer))].sort(), [rows])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    let list = rows.filter(
      (r) =>
        (maker === 'all' || r.item.manufacturer === maker) &&
        (!onlyOk || r.severity === 'compatible' || r.severity === 'warning') &&
        (!q || `${r.item.name} ${r.item.manufacturer} ${specSummary(r.item)}`.toLowerCase().includes(q)),
    )
    const byPrice = (a: Row, b: Row, dir: 1 | -1) => {
      if (a.price === null && b.price === null) return 0
      if (a.price === null) return 1
      if (b.price === null) return -1
      return (a.price - b.price) * dir
    }
    if (sort === 'priceAsc') list = [...list].sort((a, b) => byPrice(a, b, 1))
    else if (sort === 'priceDesc') list = [...list].sort((a, b) => byPrice(a, b, -1))
    else if (sort === 'name') list = [...list].sort((a, b) => a.item.name.localeCompare(b.item.name))
    else {
      const rank: Record<Severity, number> = { compatible: 0, warning: 1, insufficient: 2, incomplete: 3, incompatible: 4 }
      list = [...list].sort((a, b) => rank[a.severity] - rank[b.severity])
    }
    return list
  }, [rows, query, maker, sort, onlyOk])

  if (!category) return null
  const Icon = CATEGORY_ICON[category]

  const choose = (item: CatalogItem) => {
    const state = useBuild.getState()
    if (category === 'fan' && fanSlot && item.category === 'fan' && picker?.replaceZone) {
      state.replaceZoneFans(slotZone(fanSlot), item)
    } else if (category === 'fan' && fanSlot && item.category === 'fan' && picker?.fillZone) {
      const caseItem = getItem('case', state.build.caseId)
      const zone = slotZone(fanSlot)
      const targets = caseItem ? zoneSlots(caseItem, zone, item.sizeMm) : []
      state.installFans(targets.filter((slot) => !state.build.fans[slot.id] || slot.id === fanSlot).map((slot) => slot.id), item)
    } else if (category === 'fan' && fanSlot) state.setFanSlot(fanSlot, item)
    else if (replaceIndex !== null && (category === 'ram' || category === 'storage' || category === 'accessory'))
      state.replaceAt(category, replaceIndex, item)
    else state.install(item)
    close()
    const selected = useView.getState()
    if (category === 'fan' && fanSlot) selected.select(`fan:${fanSlot}`)
  }

  const currentIds = new Set(
    category === 'fan' && fanSlot
      ? [build.fans[fanSlot]].filter(Boolean)
      : [build.caseId, build.motherboardId, build.cpuId, build.gpuId, build.psuId, build.coolerId, ...build.ramIds, ...build.storageIds, ...build.accessoryIds].filter(Boolean),
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
        <Button variant="ghost" size="iconSm" aria-label={t('picker.back')} onClick={close}>
          <ArrowLeft size={16} />
        </Button>
        <Icon size={16} className="text-fg-muted" />
        <h2 className="min-w-0 flex-1 break-words text-sm font-semibold">
          {fanSlot ? t('picker.fanTitle', { slot: fanSlot.replace('-', ' ') }) : replaceIndex !== null ? t('picker.replace', { part: t(`categories.${category}`) }) : t('picker.choose', { part: t(`categories.${category}`) })}
        </h2>
      </div>

      <div className="space-y-2 border-b border-line px-3 py-3">
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" aria-hidden />
          <TextInput
            type="search"
            className="pl-8"
            placeholder={t('picker.search')}
            aria-label={t('picker.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Select aria-label={t('picker.maker')} value={maker} onChange={(e) => setMaker(e.target.value)}>
            <option value="all">{t('picker.allMakers')}</option>
            {makers.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
          <Select aria-label={t('picker.sort')} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="recommended">{t('picker.sortRecommended')}</option>
            <option value="priceAsc">{t('picker.sortPriceAsc')}</option>
            <option value="priceDesc">{t('picker.sortPriceDesc')}</option>
            <option value="name">{t('picker.sortName')}</option>
          </Select>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-fg-muted">
          <input type="checkbox" className="size-4 accent-[var(--accent-strong)]" checked={onlyOk} onChange={(e) => setOnlyOk(e.target.checked)} />
          {t('picker.onlyCompatible')}
        </label>
      </div>

      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto" aria-label={t('picker.results')}>
        {visible.length === 0 ? <li className="px-4 py-10 text-center text-sm text-fg-muted">{t('picker.empty')}</li> : null}
        {visible.map(({ item, severity, reason, price, outdated, availability }) => {
          const installed = currentIds.has(item.id)
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => choose(item)}
                className={cn('flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2 focus-visible:bg-surface-2', installed && 'bg-accent-soft')}
              >
                <span className="mt-0.5 shrink-0">
                  <StatusIcon status={severity} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium"><HardwareName item={item} /></span>
                  <span className="block break-words text-xs text-fg-muted">{specSummary(item)}</span>
                  {reason ? <span className="mt-1 block text-xs text-fg-subtle">{reason}</span> : null}
                </span>
                <span className="shrink-0 text-right">
                  <span className="tabular block text-[13px] text-fg-muted">{price === null ? t('price.unknown') : money(price)}</span>
                  {outdated ? <OutdatedTag className="mt-0.5 inline-block" /> : null}
                  <AvailabilityLabel availability={availability} className="block" />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
