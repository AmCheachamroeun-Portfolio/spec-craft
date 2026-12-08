import { X } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useMoney, useSpecText } from '@/features/builder/analysis'
import { appearanceFacts, differingFacts, type AppearanceFactId } from '@/features/build/appearanceFacts'
import { copyCompatibleAppearance } from '@/features/build/customization'
import { resolveParts } from '@/features/build/parts'
import type { Build } from '@/features/build/types'
import { catalog, getAnyItem, listAllItems, type CatalogItem } from '@/features/catalog/catalog'
import { CATEGORIES, type Category } from '@/features/catalog/schemas'
import { specRows } from '@/features/catalog/specs'
import { evaluateBuild } from '@/features/compat/engine'
import { resolvePrice, summarizePrices } from '@/features/pricing/pricing'
import { buildFromPreset, PRESETS } from '@/features/presets/presets'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { Select } from '@/shared/ui/field'
import { notify } from '@/shared/ui/toast'
import { Segmented } from '@/shared/ui/segmented'
import { StatusLabel } from '@/shared/ui/status'
import { useBuild } from '@/stores/build'
import { useLibrary } from '@/stores/library'
import { useSettings } from '@/stores/settings'

const MAX = 3
type Mode = 'parts' | 'builds'

function ids(value: string | null): string[] {
  return (value ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, MAX)
}

/** A comparison table: first column labels, one column per compared thing. */
function Table({ caption, head, rows }: { caption: string; head: { key: string; title: string; subtitle?: string; thumbnail?: string; onRemove?: () => void }[]; rows: { label: string; cells: string[]; swatches?: string[][]; differs: boolean }[] }) {
  const { t } = useTranslation()
  return (
    <div className="overflow-x-auto rounded-panel border border-line bg-surface">
      <table className="w-full min-w-[32rem] border-collapse text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line align-top">
            <th scope="col" className="w-40 p-3 text-left font-normal text-fg-subtle">
              <span className="sr-only">{t('compare.attribute')}</span>
            </th>
            {head.map((h) => (
              <th key={h.key} scope="col" className="p-3 text-left">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold leading-snug">{h.title}</div>
                    {h.subtitle ? <div className="mt-0.5 text-xs font-normal text-fg-muted">{h.subtitle}</div> : null}
                    {h.thumbnail ? <img src={h.thumbnail} alt="" className="mt-2 aspect-[8/5] w-full max-w-48 rounded-control border border-line object-cover" /> : null}
                  </div>
                  {h.onRemove ? (
                    <Button size="iconSm" variant="ghost" aria-label={t('compare.remove', { name: h.title })} onClick={h.onRemove}>
                      <X size={14} />
                    </Button>
                  ) : null}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className={cn('border-b border-line last:border-b-0', row.differs && 'bg-accent-soft/50')}>
              <th scope="row" className="p-3 text-left font-normal text-fg-muted">
                {row.label}
                {row.differs ? <span className="sr-only"> ({t('compare.differs')})</span> : null}
              </th>
              {row.cells.map((cell, i) => (
                <td key={i} className="tabular p-3 align-top">
                  {row.swatches?.[i]?.map((color) => (
                    <span key={color} aria-hidden className="mr-1 inline-block size-3 rounded-full border border-line-strong align-middle" style={{ background: color }} />
                  ))}
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function PartsCompare({ category, selected, setParams }: { category: Category; selected: CatalogItem[]; setParams: (next: URLSearchParams) => void }) {
  const { t } = useTranslation()
  const money = useMoney()
  const options = listAllItems(category) as readonly CatalogItem[]
  const specText = useSpecText()

  const rows = useMemo(() => {
    const keys: string[] = []
    const perItem = selected.map((item) => {
      const map = new Map<string, string>()
      for (const row of specRows(item)) {
        if (!keys.includes(row.key)) keys.push(row.key)
        map.set(row.key, row.value)
      }
      return map
    })
    const specs = keys.map((key) => {
      const cells = perItem.map((m) => (m.has(key) ? specText(key, m.get(key)!) : '—'))
      return { label: t(`spec.${key}`), cells, differs: new Set(cells).size > 1 }
    })
    const priceCells = selected.map((i) => {
      const { unitUsd } = resolvePrice(i, {})
      return unitUsd === null ? t('price.unknown') : money(unitUsd)
    })
    return [{ label: t('part.price'), cells: priceCells, differs: new Set(priceCells).size > 1 }, ...specs]
    
  }, [selected, money, t, specText])

  const update = (list: string[]) => setParams(new URLSearchParams({ mode: 'parts', c: category, parts: list.join(',') }))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-fg-muted">
          <span className="mb-1 block">{t('compare.category')}</span>
          <Select
            value={category}
            onChange={(e) => setParams(new URLSearchParams({ mode: 'parts', c: e.target.value }))}
            className="w-48"
          >
            {CATEGORIES.filter((c) => c !== 'fan' || catalog.byCategory.fan.length > 0).map((c) => (
              <option key={c} value={c}>
                {t(`categories.${c}`)}
              </option>
            ))}
          </Select>
        </label>
        <label className="text-xs font-medium text-fg-muted">
          <span className="mb-1 block">{t('compare.addPart')}</span>
          <Select
            value=""
            disabled={selected.length >= MAX}
            onChange={(e) => e.target.value && update([...selected.map((i) => i.id), e.target.value])}
            className="w-72"
          >
            <option value="">{selected.length >= MAX ? t('compare.full', { count: MAX }) : t('compare.choose')}</option>
            {options
              .filter((o) => !selected.some((s) => s.id === o.id))
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
          </Select>
        </label>
      </div>
      {selected.length < 2 ? (
        <p className="rounded-panel border border-dashed border-line-strong p-8 text-center text-[13px] text-fg-muted">{t('compare.needTwo')}</p>
      ) : (
        <Table
          caption={t('compare.partsTable')}
          head={selected.map((item) => ({
            key: item.id,
            title: item.name,
            subtitle: item.manufacturer,
            onRemove: () => update(selected.filter((s) => s.id !== item.id).map((s) => s.id)),
          }))}
          rows={rows}
        />
      )}
    </div>
  )
}

interface Candidate {
  key: string
  label: string
  build: Build
}

function BuildsCompare({ selectedKeys, setParams }: { selectedKeys: string[]; setParams: (next: URLSearchParams) => void }) {
  const { t, i18n } = useTranslation()
  const money = useMoney()
  const headroom = useSettings((s) => s.headroomPercent)
  const active = useBuild((s) => s.build)
  const saved = useLibrary((s) => s.builds)
  const km = i18n.language === 'km'

  const candidates = useMemo<Candidate[]>(
    () => [
      { key: 'current', label: `${t('compare.current')}: ${active.name}`, build: active },
      ...saved.map((s) => ({ key: s.build.id, label: s.build.name, build: s.build })),
      ...PRESETS.map((p) => ({ key: `preset:${p.id}`, label: `${t('compare.preset')}: ${km ? p.nameKm : p.name}`, build: buildFromPreset(p, km ? p.nameKm : p.name) })),
    ],
    [active, saved, km, t],
  )
  const chosen = selectedKeys.map((k) => candidates.find((c) => c.key === k)).filter((c): c is Candidate => Boolean(c))

  const analysed = useMemo(
    () =>
      chosen.map((c) => {
        const parts = resolveParts(c.build)
        return { c, parts, report: evaluateBuild(c.build, headroom), prices: summarizePrices(c.build, parts) }
      }),
    [chosen, headroom],
  )

  const rows = useMemo(() => {
    const names = (items: (CatalogItem | undefined)[]) => items.filter(Boolean).map((i) => i!.name).join(', ') || '—'
    const make = (label: string, cells: string[]) => ({ label, cells, differs: new Set(cells).size > 1 })
    return [
      make(t('compare.status'), analysed.map((a) => t(`status.${a.report.status}`))),
      make(t('compare.total'), analysed.map((a) => (a.prices.lines.length ? money(a.prices.totalUsd) : '—'))),
      make(t('compare.load'), analysed.map((a) => (a.report.power.totalW ? `${a.report.power.totalW} W` : '—'))),
      make(t('compare.recommendedPsu'), analysed.map((a) => (a.report.power.recommendedW ? `${a.report.power.recommendedW} W` : '—'))),
      make(t('compare.issues'), analysed.map((a) => String(a.report.issues.filter((i) => i.severity !== 'incomplete').length))),
      make(t('categories.case'), analysed.map((a) => names([a.parts.case]))),
      make(t('categories.motherboard'), analysed.map((a) => names([a.parts.motherboard]))),
      make(t('categories.cpu'), analysed.map((a) => names([a.parts.cpu]))),
      make(t('categories.cooler'), analysed.map((a) => names([a.parts.cooler]))),
      make(t('categories.ram'), analysed.map((a) => names(a.parts.rams))),
      make(t('categories.gpu'), analysed.map((a) => names([a.parts.gpu]))),
      make(t('categories.storage'), analysed.map((a) => names(a.parts.storages))),
      make(t('categories.psu'), analysed.map((a) => names([a.parts.psu]))),
    ]
  }, [analysed, money, t])

  const update = (keys: string[]) => setParams(new URLSearchParams({ mode: 'builds', builds: keys.join(',') }))

  return (
    <div className="space-y-4">
      <label className="block text-xs font-medium text-fg-muted">
        <span className="mb-1 block">{t('compare.addBuild')}</span>
        <Select
          value=""
          disabled={chosen.length >= MAX}
          onChange={(e) => e.target.value && update([...chosen.map((c) => c.key), e.target.value])}
          className="max-w-sm"
        >
          <option value="">{chosen.length >= MAX ? t('compare.full', { count: MAX }) : t('compare.choose')}</option>
          {candidates
            .filter((c) => !chosen.some((s) => s.key === c.key))
            .map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
        </Select>
      </label>
      {chosen.length < 2 ? (
        <p className="rounded-panel border border-dashed border-line-strong p-8 text-center text-[13px] text-fg-muted">{t('compare.needTwoBuilds')}</p>
      ) : (
        <Table
          caption={t('compare.buildsTable')}
          head={analysed.map((a) => ({
            key: a.c.key,
            title: a.c.build.name,
            onRemove: () => update(chosen.filter((c) => c.key !== a.c.key).map((c) => c.key)),
          }))}
          rows={rows}
        />
      )}
      {chosen.length >= 2 ? (
        <AppearanceCompare
          items={chosen.map((c) => ({
            key: c.key,
            build: c.build,
            thumbnail: saved.find((entry) => entry.build.id === c.key)?.thumbnail,
          }))}
        />
      ) : null}
      {chosen.length >= 2 ? (
        <div className="flex flex-wrap gap-4">
          {analysed.map((a) => (
            <div key={a.c.key} className="text-[13px]">
              <span className="mr-2 text-fg-muted">{a.c.build.name}</span>
              <StatusLabel status={a.report.status} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** Appearance side by side: saved thumbnails (no extra renderers), a facts table and an apply action. */
function AppearanceCompare({ items }: { items: { key: string; build: Build; thumbnail?: string }[] }) {
  const { t } = useTranslation()
  const facts = useMemo(() => items.map((entry) => appearanceFacts(entry.build.appearance)), [items])
  const different = useMemo(() => differingFacts(facts), [facts])
  const translate = (id: AppearanceFactId, value: string): string => {
    switch (id) {
      case 'effect':
        return t(`look.effects.${value}`)
      case 'glass':
        return t(value === 'tinted' ? 'studio.tintedGlass' : 'studio.clearGlass')
      case 'sidePanel':
        return t(`viewport.panelStates.${value}`)
      case 'cables':
        return t(`compare.appearanceValue.${value === 'glow' ? 'glowing' : value === 'shown' ? 'shown' : 'hidden'}`)
      case 'gpuMount': {
        const [mount, support] = value.split('+')
        return `${t(mount === 'vertical' ? 'studio.gpuVertical' : 'studio.gpuHorizontal')}${support ? ` · ${t('studio.gpuSupport')}` : ''}`
      }
      case 'cooling':
        return t(value === 'running' ? 'compare.appearanceValue.running' : 'compare.appearanceValue.stopped')
      case 'display':
        return value === 'off' ? t('compare.appearanceValue.off') : t(`studio.displayModes.${value}`)
      case 'background':
        return t(`look.backgrounds.${value}`)
      case 'caseColor':
        return value.toUpperCase()
      case 'palette':
        return value ? '' : '—'
      default:
        return value
    }
  }
  const rows = facts[0]?.map((fact) => ({
    label: t(`compare.appearanceFact.${fact.id}`),
    cells: facts.map((list) => translate(fact.id, list.find((entry) => entry.id === fact.id)?.value ?? '')),
    swatches: facts.map((list) => list.find((entry) => entry.id === fact.id)?.colors ?? []),
    differs: different.has(fact.id),
  })) ?? []
  return (
    <section className="space-y-3" aria-labelledby="appearance-compare">
      <div>
        <h2 id="appearance-compare" className="text-lg font-semibold tracking-tight">{t('compare.appearanceTitle')}</h2>
        <p className="mt-1 text-[13px] text-fg-muted">{t('compare.appearanceNote')}</p>
      </div>
      <Table
        caption={t('compare.appearanceTable')}
        head={items.map((entry) => ({ key: entry.key, title: entry.build.name, thumbnail: entry.thumbnail }))}
        rows={rows}
      />
      <div className="flex flex-wrap gap-2">
        {items
          .filter((entry) => entry.key !== 'current')
          .map((entry) => (
            <Button
              key={entry.key}
              size="sm"
              onClick={() => {
                const state = useBuild.getState()
                state.setAppearance(() => copyCompatibleAppearance(entry.build.appearance, state.build))
                notify(t('compare.appearanceApplied', { name: entry.build.name }))
              }}
            >
              {t('compare.applyAppearance', { name: entry.build.name })}
            </Button>
          ))}
      </div>
    </section>
  )
}

export default function ComparePage() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const mode: Mode = params.get('mode') === 'builds' || params.has('builds') ? 'builds' : 'parts'

  const partIds = ids(params.get('parts'))
  const first = partIds.map((id) => getAnyItem(id)).find(Boolean)
  const cParam = params.get('c')
  const category: Category = (CATEGORIES as readonly string[]).includes(cParam ?? '') ? (cParam as Category) : (first?.category ?? 'cpu')
  const selectedParts = partIds
    .map((id) => getAnyItem(id))
    .filter((i): i is CatalogItem => Boolean(i) && i!.category === category)

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t('nav.compare')}</h1>
            <p className="mt-1 text-fg-muted">{t('compare.intro')}</p>
          </div>
          <Segmented
            label={t('compare.mode')}
            value={mode}
            onChange={(next) => setParams(new URLSearchParams({ mode: next }))}
            options={[
              { value: 'parts', label: t('compare.parts') },
              { value: 'builds', label: t('compare.builds') },
            ]}
          />
        </header>
        {mode === 'parts' ? (
          <PartsCompare category={category} selected={selectedParts} setParams={setParams} />
        ) : (
          <BuildsCompare selectedKeys={(params.get('builds') ?? '').split(',').filter(Boolean).slice(0, MAX)} setParams={setParams} />
        )}
      </div>
    </div>
  )
}
