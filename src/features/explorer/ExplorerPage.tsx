import { HardwareName } from '@/features/catalog/HardwareName'
import { ArrowLeft, ExternalLink, GitCompareArrows, Heart, ListFilter, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CATEGORY_ICON, SLOT_ORDER } from '@/features/builder/categories'
import { useMoney, useSpecText } from '@/features/builder/analysis'
import { catalog, deleteCustomItem, getAnyItem, getItem, listAllItems, type CatalogItem } from '@/features/catalog/catalog'
import { useCustomVersion } from '@/features/catalog/useCustomParts'
import { VerificationNote } from '@/features/catalog/VerificationNote'
import { CATEGORIES, type Category } from '@/features/catalog/schemas'
import { specRows, specSummary } from '@/features/catalog/specs'
import { evaluateCandidate } from '@/features/compat/candidates'
import { useIssueText } from '@/features/builder/analysis'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { Field, Select, TextInput } from '@/shared/ui/field'
import { KeyValue } from '@/shared/ui/section'
import { StatusLabel } from '@/shared/ui/status'
import { notify } from '@/shared/ui/toast'
import { CollectedPriceNote } from '@/features/pricing/PriceNote'
import { displayToUsd, resolvePrice } from '@/features/pricing/pricing'
import { useCollection } from '@/stores/collection'
import { CustomPartForm } from './CustomPartForm'
import { FILTERS, matchesFilters, selectOptions, SPEC_SORT, type FilterValues } from './filters'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'

const PartPreview = lazy(() => import('@/features/viewport/PartPreview'))

const MAX_COMPARE = 3
type Sort = 'name' | 'priceAsc' | 'priceDesc' | 'specDesc' | 'specAsc'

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
  const [filters, setFilters] = useState<FilterValues>({})
  const [priceMin, setPriceMin] = useState('')
  const [priceMax, setPriceMax] = useState('')
  const onlyFits = params.get('fits') === '1'
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [onlyVerified, setOnlyVerified] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [form, setForm] = useState<{ template?: CatalogItem; editing?: CatalogItem } | null>(null)
  const currency = useSettings((s) => s.currency)
  const khrRate = useSettings((s) => s.khrRate)
  const favorites = useCollection((s) => s.favorites)
  const recent = useCollection((s) => s.recent)
  const customVersion = useCustomVersion()

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const items = useMemo(() => [...listAllItems(category)] as CatalogItem[], [category, customVersion])
  const makers = useMemo(() => [...new Set(items.map((i) => i.manufacturer))].sort(), [items])
  const filterDefs = FILTERS[category]
  const specSort = SPEC_SORT[category]
  const activeFilterCount =
    Object.values(filters).filter(Boolean).length +
    [priceMin, priceMax].filter((v) => v.trim() !== '').length +
    [onlyFits, onlyFavorites, onlyVerified].filter(Boolean).length

  const fits = useMemo(() => {
    const map = new Map<string, ReturnType<typeof evaluateCandidate>>()
    if (category === 'fan') return map
    for (const item of items) map.set(item.id, evaluateCandidate(build, item, headroom))
    return map
  }, [items, build, headroom, category])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const toUsd = (text: string): number | null => {
      if (text.trim() === '') return null
      const value = Number(text)
      return Number.isFinite(value) && value >= 0 ? displayToUsd(value, currency, khrRate) : null
    }
    const minUsd = toUsd(priceMin)
    const maxUsd = toUsd(priceMax)
    const list = items.filter((item) => {
      if (maker !== 'all' && item.manufacturer !== maker) return false
      if (q !== '' && !`${item.name} ${item.manufacturer} ${item.modelNumber ?? ''}`.toLowerCase().includes(q)) return false
      if (!matchesFilters(item, filterDefs, filters)) return false
      const price = listPrice(item)
      if ((minUsd !== null || maxUsd !== null) && price === null) return false
      if (minUsd !== null && price !== null && price < minUsd) return false
      if (maxUsd !== null && price !== null && price > maxUsd) return false
      if (onlyFits && fits.get(item.id)?.severity === 'incompatible') return false
      if (onlyFavorites && !favorites.includes(item.id)) return false
      if (onlyVerified && item.verification === 'unverified') return false
      return true
    })
    const byNumber = (a: number | null, b: number | null, dir: 1 | -1) => (a === null ? 1 : b === null ? -1 : (a - b) * dir)
    return list.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'specDesc' || sort === 'specAsc')
        return specSort ? byNumber(specSort.read(a), specSort.read(b), sort === 'specAsc' ? 1 : -1) : 0
      return byNumber(listPrice(a), listPrice(b), sort === 'priceAsc' ? 1 : -1)
    })
  }, [items, query, maker, sort, filters, filterDefs, priceMin, priceMax, onlyFits, onlyFavorites, onlyVerified, fits, favorites, currency, khrRate, specSort])

  const recentItems = useMemo(
    () => recent.map((id) => getAnyItem(id)).filter((item): item is CatalogItem => Boolean(item)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [recent, customVersion],
  )

  const selected = selectedId ? (getItem(category, selectedId) as CatalogItem | undefined) : undefined
  const selectedPrice = selected ? resolvePrice(selected, {}) : null
  const markViewed = useCollection((s) => s.markViewed)
  useEffect(() => {
    if (selected) markViewed(selected.id)
  }, [selected, markViewed])

  const setCategory = (next: Category) => {
    setParams(onlyFits ? { c: next, fits: '1' } : { c: next })
    setCompare([])
    setMaker('all')
    setQuery('')
    setFilters({})
    setPriceMin('')
    setPriceMax('')
    setForm(null)
  }
  const setOnlyFits = (enabled: boolean) => {
    const next = new URLSearchParams(params)
    if (enabled) next.set('fits', '1')
    else next.delete('fits')
    setParams(next, { replace: true })
  }
  const clearFilters = () => {
    setFilters({})
    setPriceMin('')
    setPriceMax('')
    setOnlyFits(false)
    setOnlyFavorites(false)
    setOnlyVerified(false)
    setMaker('all')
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
      <h1 className="sr-only">{t('nav.explorer')}</h1>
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
                    'flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-[13px] font-medium transition-colors pointer-coarse:py-3',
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
          <div className="relative min-w-40 flex-1 basis-full sm:basis-auto">
            <Search size={14} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
            <TextInput
              aria-label={t('picker.search')}
              placeholder={t('picker.search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-8"
            />
          </div>
          <Select
            aria-label={t('picker.maker')}
            value={maker}
            onChange={(e) => setMaker(e.target.value)}
            className="w-auto min-w-[7.5rem] flex-1 basis-[calc(50%-0.25rem)] sm:w-40 sm:flex-initial sm:basis-auto"
          >
            <option value="all">{t('picker.allMakers')}</option>
            {makers.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('picker.sort')}
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="w-auto min-w-[7.5rem] flex-1 basis-[calc(50%-0.25rem)] sm:w-44 sm:flex-initial sm:basis-auto"
          >
            <option value="name">{t('picker.sortName')}</option>
            <option value="priceAsc">{t('picker.sortPriceAsc')}</option>
            <option value="priceDesc">{t('picker.sortPriceDesc')}</option>
            {specSort ? <option value="specDesc">{t('picker.sortSpecDesc', { spec: t(`spec.${specSort.key}`) })}</option> : null}
            {specSort ? <option value="specAsc">{t('picker.sortSpecAsc', { spec: t(`spec.${specSort.key}`) })}</option> : null}
          </Select>
          <Button variant="secondary" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)}>
            <ListFilter size={15} aria-hidden />
            {t('explorer.filters')}
            {activeFilterCount > 0 ? <span className="tabular rounded-full bg-accent-soft px-1.5 text-xs">{activeFilterCount}</span> : null}
          </Button>
          <Button variant="secondary" onClick={() => setForm({})}>
            <Plus size={15} aria-hidden />
            {t('custom.add')}
          </Button>
        </div>
        {showFilters ? (
          <div
            className="grid max-h-[min(42dvh,22rem)] shrink-0 gap-3 overflow-y-auto border-b border-line bg-surface-2 p-3 sm:grid-cols-2 xl:grid-cols-4"
            role="group"
            aria-label={t('explorer.filters')}
          >
            {filterDefs.map((def) =>
              def.kind === 'select' ? (
                <Field key={def.key} label={t(`spec.${def.key}`)}>
                  {(id) => (
                    <Select id={id} value={filters[def.key] ?? ''} onChange={(e) => setFilters((f) => ({ ...f, [def.key]: e.target.value }))}>
                      <option value="">{t('explorer.any')}</option>
                      {selectOptions(items, def).map((o) => (
                        <option key={o} value={o}>
                          {specText(def.key, o)}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              ) : (
                <Field key={def.key} label={t(def.kind === 'min' ? 'explorer.atLeast' : 'explorer.atMost', { spec: t(`spec.${def.key}`) }) + (def.unit ? ` (${def.unit})` : '')}>
                  {(id) => <TextInput id={id} inputMode="decimal" value={filters[def.key] ?? ''} onChange={(e) => setFilters((f) => ({ ...f, [def.key]: e.target.value }))} />}
                </Field>
              ),
            )}
            <Field label={`${t('explorer.priceMin')} (${currency})`}>{(id) => <TextInput id={id} inputMode="decimal" value={priceMin} onChange={(e) => setPriceMin(e.target.value)} />}</Field>
            <Field label={`${t('explorer.priceMax')} (${currency})`}>{(id) => <TextInput id={id} inputMode="decimal" value={priceMax} onChange={(e) => setPriceMax(e.target.value)} />}</Field>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-2 sm:col-span-2">
              {category !== 'fan' ? (
                <label className="flex items-center gap-1.5 text-[13px]">
                  <input type="checkbox" className="size-3.5 accent-[var(--color-accent-strong)]" checked={onlyFits} onChange={(e) => setOnlyFits(e.target.checked)} />
                  {t('explorer.hideIncompatible')}
                </label>
              ) : null}
              <label className="flex items-center gap-1.5 text-[13px]">
                <input type="checkbox" className="size-3.5 accent-[var(--color-accent-strong)]" checked={onlyFavorites} onChange={(e) => setOnlyFavorites(e.target.checked)} />
                {t('explorer.onlyFavorites')}
              </label>
              <label className="flex items-center gap-1.5 text-[13px]">
                <input type="checkbox" className="size-3.5 accent-[var(--color-accent-strong)]" checked={onlyVerified} onChange={(e) => setOnlyVerified(e.target.checked)} />
                {t('explorer.onlyVerified')}
              </label>
              <Button variant="ghost" size="sm" onClick={clearFilters} disabled={activeFilterCount === 0 && maker === 'all'}>
                <X size={14} aria-hidden />
                {t('explorer.clearFilters')}
              </Button>
            </div>
          </div>
        ) : null}
        {recentItems.length > 0 ? (
          <div className="flex items-center gap-2 overflow-x-auto border-b border-line px-3 py-2" aria-label={t('explorer.recent')} role="group">
            <span className="eyebrow shrink-0">{t('explorer.recent')}</span>
            {recentItems.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setParams(
                    onlyFits
                      ? { c: item.category, item: item.id, fits: '1' }
                      : { c: item.category, item: item.id },
                  )
                  setForm(null)
                }}
                className="shrink-0 rounded-full border border-line px-2.5 py-0.5 text-xs text-fg-muted hover:border-line-strong hover:text-fg"
              >
                {item.name}
              </button>
            ))}
            <button type="button" onClick={() => useCollection.getState().clearRecent()} className="shrink-0 text-xs text-fg-subtle hover:text-fg">
              {t('explorer.clearRecent')}
            </button>
          </div>
        ) : null}
        <p className="px-4 pt-3 text-xs text-fg-subtle" aria-live="polite">
          {t('picker.results', { count: visible.length })}
        </p>
        <ul className="grid flex-1 content-start gap-2 overflow-y-auto p-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.length === 0 ? <li className="col-span-full p-6 text-center text-fg-muted">{t('picker.empty')}</li> : null}
          {visible.map((item) => {
            const CategoryIcon = CATEGORY_ICON[item.category]
            const fit = fits.get(item.id)
            const active = item.id === selectedId
            const inCompare = compare.includes(item.id)
            return (
              <li
                key={item.id}
                className={cn(
                  'rounded-panel border bg-surface transition-colors',
                  active ? 'border-accent-strong' : 'border-line hover:border-line-strong',
                )}
              >
                <button
                  type="button"
                  onClick={() => {
                    setForm(null)
                    select(item.id)
                  }}
                  className={cn('block w-full p-3 text-left', active && 'bg-accent-soft')}
                  aria-pressed={active}
                >
                  <span
                    className="mb-2 flex h-11 items-center rounded-control bg-surface-2 px-3 text-fg-muted"
                    aria-hidden
                  >
                    <CategoryIcon size={22} strokeWidth={1.5} />
                  </span>
                  <span className="eyebrow block">
                    {item.manufacturer}
                    {item.custom ? ` · ${t('custom.tag')}` : ''}
                  </span>
                  <span className="mt-0.5 block text-sm leading-snug font-semibold">
                    <HardwareName item={item} />
                  </span>
                  <span className="tabular mt-1 block text-xs text-fg-muted">
                    {specSummary(item)}
                  </span>
                  <span className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span className="tabular text-[13px] font-medium">
                      {listPrice(item) === null ? t('price.unknown') : money(listPrice(item)!)}
                    </span>
                    {fit ? (
                      <StatusLabel status={fit.severity} className="text-xs text-fg-muted" />
                    ) : null}
                  </span>
                </button>
                <div className="flex items-center justify-between border-t border-line px-3 py-1.5">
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
                  <button
                    type="button"
                    onClick={() => useCollection.getState().toggleFavorite(item.id)}
                    aria-pressed={favorites.includes(item.id)}
                    aria-label={favorites.includes(item.id) ? t('explorer.unfavorite', { name: item.name }) : t('explorer.favorite', { name: item.name })}
                    className={cn('relative rounded p-1 after:absolute after:-inset-0.5 after:content-[""] hover:bg-surface-2', favorites.includes(item.id) ? 'text-accent' : 'text-fg-subtle')}
                  >
                    <Heart size={14} aria-hidden fill={favorites.includes(item.id) ? 'currentColor' : 'none'} />
                  </button>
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
      {form ? (
        <aside aria-label={t('custom.title')} className="fixed inset-x-0 bottom-0 top-12 z-30 overflow-y-auto bg-bg lg:static lg:z-auto lg:w-[26rem] lg:shrink-0 lg:border-l lg:border-line lg:bg-surface">
          <CustomPartForm
            category={category}
            template={form.template}
            editing={form.editing}
            onCancel={() => setForm(null)}
            onDone={(id) => {
              setForm(null)
              select(id)
            }}
          />
        </aside>
      ) : selected ? (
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
              <h2 className="mt-1 text-lg leading-snug font-semibold">
                <HardwareName item={selected} />
              </h2>
              <p className="text-[13px] text-fg-muted">{selected.manufacturer}</p>
              <p className="mt-2 text-[13px] text-fg-muted">{selected.description}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" aria-pressed={favorites.includes(selected.id)} onClick={() => useCollection.getState().toggleFavorite(selected.id)}>
                  <Heart size={14} aria-hidden fill={favorites.includes(selected.id) ? 'currentColor' : 'none'} />
                  {favorites.includes(selected.id) ? t('explorer.favorited') : t('explorer.addFavorite')}
                </Button>
                <Button size="sm" onClick={() => setForm({ template: selected })}>
                  {t('custom.duplicate')}
                </Button>
                {selected.custom ? (
                  <>
                    <Button size="sm" onClick={() => setForm({ editing: selected })}>
                      <Pencil size={14} aria-hidden />
                      {t('custom.edit')}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        deleteCustomItem(selected.id)
                        select(null)
                        notify(t('custom.deleted', { name: selected.name }))
                      }}
                    >
                      <Trash2 size={14} aria-hidden />
                      {t('parts.remove')}
                    </Button>
                  </>
                ) : null}
              </div>
            </div>

            <div>
              <p className="eyebrow mb-1.5">{t('verify.title')}</p>
              <VerificationNote item={selected} />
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
              {selected.referenceUrl ? (
                <a
                  href={selected.referenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] text-accent hover:underline"
                >
                  {selected.referenceUrlKind === 'product' ? t('part.productPage') : t('part.manufacturerSite')}
                  <ExternalLink size={13} aria-hidden />
                </a>
              ) : null}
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
