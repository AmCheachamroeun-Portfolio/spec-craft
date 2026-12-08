import { ArrowLeft, ExternalLink, GitCompareArrows, Plus, Search } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CATEGORY_ICON, SLOT_ORDER } from '@/features/builder/categories'
import { useMoney, useSpecText } from '@/features/builder/analysis'
import { catalog, getItem, listItems, type CatalogItem } from '@/features/catalog/catalog'
import { CATEGORIES, type Category } from '@/features/catalog/schemas'
import { specRows, specSummary } from '@/features/catalog/specs'
import { evaluateCandidate } from '@/features/compat/candidates'
import { useIssueText } from '@/features/builder/analysis'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { Select, TextInput } from '@/shared/ui/field'
import { KeyValue } from '@/shared/ui/section'
import { StatusLabel } from '@/shared/ui/status'
import { notify } from '@/shared/ui/toast'
import { CollectedPriceNote } from '@/features/pricing/PriceNote'
import { resolvePrice } from '@/features/pricing/pricing'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'

const PartPreview = lazy(() => import('@/features/viewport/PartPreview'))

const MAX_COMPARE = 3
type Sort = 'name' | 'priceAsc' | 'priceDesc'

function isCategory(value: string | null): value is Category {
  return value !== null && (CATEGORIES as readonly string[]).includes(value)
}

const listPrice = (item: CatalogItem): number | null => resolvePrice(item, {}).unitUsd

export default function ExplorerPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const money = useMoney()
  const issueText = useIssueText()
  const build = useBuild((s) => s.build)
  const headroom = useSettings((s) => s.headroomPercent)

  const category: Category = isCategory(params.get('c')) ? (params.get('c') as Category) : 'cpu'
  const selectedId = params.get('item')
  const [query, setQuery] = useState('')
  const [maker, setMaker] = useState('all')
  const [sort, setSort] = useState<Sort>('name')
  const [compare, setCompare] = useState<string[]>([])

  const items = useMemo(() => [...listItems(category)] as CatalogItem[], [category])
  const makers = useMemo(() => [...new Set(items.map((i) => i.manufacturer))].sort(), [items])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = items.filter(
      (item) =>
        (maker === 'all' || item.manufacturer === maker) &&
        (q === '' || `${item.name} ${item.manufacturer}`.toLowerCase().includes(q)),
    )
    const price = listPrice
    return list.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      const pa = price(a)
      const pb = price(b)
      if (pa === null) return 1
      if (pb === null) return -1
      return sort === 'priceAsc' ? pa - pb : pb - pa
    })
  }, [items, query, maker, sort])

  const fits = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateCandidate>>()
    if (category === 'fan') return map
    for (const item of items) map.set(item.id, evaluateCandidate(build, item, headroom))
    return map
  }, [items, build, headroom, category])

  const selected = selectedId ? (getItem(category, selectedId) as CatalogItem | undefined) : undefined
  const selectedPrice = selected ? resolvePrice(selected, {}) : null

  const setCategory = (next: Category) => {
    setParams({ c: next })
    setCompare([])
    setMaker('all')
    setQuery('')
  }
  const select = (id: string | null) => {
    const next = new URLSearchParams(params)
    next.set('c', category)
    if (id) next.set('item', id)
    else next.delete('item')
    setParams(next, { replace: true })
  }

  const specText = useSpecText()

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Category rail */}
      <nav aria-label={t('explorer.categories')} className="shrink-0 border-b border-line bg-surface lg:w-52 lg:border-b-0 lg:border-r">
        <ul className="flex gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-visible lg:p-3">
          {SLOT_ORDER.map((c) => {
            const Icon = CATEGORY_ICON[c]
            const active = c === category
            return (
              <li key={c} className="shrink-0">
                <button
                  type="button"
                  aria-current={active ? 'true' : undefined}
                  onClick={() => setCategory(c)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-[13px] font-medium transition-colors',
                    active ? 'bg-surface-3 text-fg' : 'text-fg-muted hover:bg-surface-2 hover:text-fg',
                  )}
                >
                  <Icon size={16} aria-hidden />
                  <span className="whitespace-nowrap">{t(`categories.${c}`)}</span>
                  <span className="tabular ml-auto hidden text-xs text-fg-subtle lg:inline">{catalog.byCategory[c].length}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      {/* List */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col" aria-label={t('explorer.results')}>
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">
          <div className="relative min-w-40 flex-1">
            <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
            <TextInput
              aria-label={t('picker.search')}
              placeholder={t('picker.search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select aria-label={t('picker.maker')} value={maker} onChange={(e) => setMaker(e.target.value)} className="w-40">
            <option value="all">{t('picker.allMakers')}</option>
            {makers.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
          <Select aria-label={t('picker.sort')} value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-44">
            <option value="name">{t('picker.sortName')}</option>
            <option value="priceAsc">{t('picker.sortPriceAsc')}</option>
            <option value="priceDesc">{t('picker.sortPriceDesc')}</option>
          </Select>
        </div>
        <p className="px-4 pt-3 text-xs text-fg-subtle" aria-live="polite">
          {t('picker.results', { count: visible.length })}
        </p>
        <ul className="grid flex-1 content-start gap-2 overflow-y-auto p-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.length === 0 ? <li className="col-span-full p-6 text-center text-fg-muted">{t('picker.empty')}</li> : null}
          {visible.map((item) => {
            const fit = fits.get(item.id)
            const active = item.id === selectedId
            const inCompare = compare.includes(item.id)
            return (
              <li key={item.id} className={cn('rounded-panel border bg-surface transition-colors', active ? 'border-accent-strong' : 'border-line hover:border-line-strong')}>
                <button type="button" onClick={() => select(item.id)} className="block w-full p-3 text-left" aria-pressed={active}>
                  <span className="eyebrow block">{item.manufacturer}</span>
                  <span className="mt-0.5 block text-sm font-semibold leading-snug">{item.name}</span>
                  <span className="tabular mt-1 block text-xs text-fg-muted">{specSummary(item)}</span>
                  <span className="mt-2 flex items-center justify-between gap-2">
                    <span className="tabular text-[13px] font-medium">
                      {listPrice(item) === null ? t('price.unknown') : money(listPrice(item)!)}
                    </span>
                    {fit && fit.severity !== 'compatible' ? <StatusLabel status={fit.severity} className="text-xs" /> : fit ? <StatusLabel status="compatible" className="text-xs" /> : null}
                  </span>
                </button>
                <div className="border-t border-line px-3 py-1.5">
                  <label className="flex items-center gap-1.5 text-xs text-fg-muted">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-[var(--color-accent-strong)]"
                      checked={inCompare}
                      disabled={!inCompare && compare.length >= MAX_COMPARE}
                      onChange={(e) => setCompare((cur) => (e.target.checked ? [...cur, item.id] : cur.filter((id) => id !== item.id)))}
                    />
                    {t('builds.compare')}
                  </label>
                </div>
              </li>
            )
          })}
        </ul>
        {compare.length >= 2 ? (
          <div className="flex items-center justify-between gap-3 border-t border-line bg-surface px-4 py-2.5">
            <span className="text-[13px] text-fg-muted">{t('explorer.selectedCount', { count: compare.length })}</span>
            <Link
              to={`/compare?parts=${compare.join(',')}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-control bg-primary px-3 text-[13px] font-medium text-primary-fg hover:opacity-90"
            >
              <GitCompareArrows size={14} aria-hidden />
              {t('nav.compare')}
            </Link>
          </div>
        ) : null}
      </section>

      {/* Detail: side panel on large screens, full overlay on small ones */}
      {selected ? (
        <aside
          aria-label={t('explorer.details')}
          className="fixed inset-x-0 bottom-0 top-12 z-30 flex flex-col overflow-y-auto bg-bg lg:static lg:z-auto lg:w-[26rem] lg:shrink-0 lg:border-l lg:border-line lg:bg-surface"
        >
          <div className="flex items-center gap-2 border-b border-line p-3 lg:hidden">
            <Button variant="ghost" size="sm" onClick={() => select(null)}>
              <ArrowLeft size={15} />
              {t('picker.back')}
            </Button>
          </div>
          <div className="viewport-surface h-64 shrink-0" data-bg="graphite">
            <Suspense fallback={<div className="grid h-full place-items-center text-[13px] text-fg-muted">{t('states.loading')}</div>}>
              <PartPreview item={selected} />
            </Suspense>
          </div>
          <div className="space-y-5 p-4">
            <div>
              <p className="eyebrow">{t(`categories.${selected.category}`)}</p>
              <h2 className="mt-1 text-lg font-semibold leading-snug">{selected.name}</h2>
              <p className="text-[13px] text-fg-muted">{selected.manufacturer}</p>
              <p className="mt-2 text-[13px] text-fg-muted">{selected.description}</p>
            </div>

            {fits.get(selected.id) ? (
              <div>
                <p className="eyebrow mb-1.5">{t('explorer.fitTitle')}</p>
                <StatusLabel status={fits.get(selected.id)!.severity} />
                <ul className="mt-1.5 space-y-1 text-[13px] text-fg-muted">
                  {fits.get(selected.id)!.issues.map((issue) => (
                    <li key={issue.id + issue.messageKey}>{issueText(issue)}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <dl>
              {specRows(selected).map((row) => (
                <KeyValue key={row.key} label={t(`spec.${row.key}`)}>
                  {specText(row.key, row.value)}
                </KeyValue>
              ))}
            </dl>

            <div>
              <p className="tabular text-xl font-semibold">
                {selectedPrice?.unitUsd == null ? t('price.unknown') : money(selectedPrice.unitUsd)}
              </p>
              <p className="text-xs text-fg-subtle">
                {selectedPrice?.kind === 'collected'
                  ? t('price.collectedShort')
                  : selected.price.status === 'verified' && selected.price.referenceDate
                    ? t('part.priceVerified', { date: selected.price.referenceDate })
                    : t('part.priceIllustrative')}
              </p>
              {selectedPrice ? <CollectedPriceNote info={selectedPrice} /> : null}
            </div>

            <div className="flex flex-wrap gap-2">
              {selected.category !== 'fan' ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    useBuild.getState().install(selected)
                    notify(t('explorer.added', { name: selected.name }))
                  }}
                >
                  <Plus size={15} />
                  {t('explorer.addToBuild')}
                </Button>
              ) : null}
              <Button onClick={() => void navigate('/builder')}>{t('explorer.openBuilder')}</Button>
            </div>

            <div>
              <a
                href={selected.referenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[13px] text-accent hover:underline"
              >
                {selected.referenceUrlKind === 'product' ? t('part.productPage') : t('part.manufacturerSite')}
                <ExternalLink size={13} aria-hidden />
              </a>
              <p className="mt-1.5 text-xs text-fg-subtle">{t('part.modelNote')}</p>
            </div>
          </div>
        </aside>
      ) : (
        <aside className="hidden w-[26rem] shrink-0 place-items-center border-l border-line bg-surface p-8 text-center text-[13px] text-fg-muted lg:grid">
          {t('explorer.pickOne')}
        </aside>
      )}
    </div>
  )
}
