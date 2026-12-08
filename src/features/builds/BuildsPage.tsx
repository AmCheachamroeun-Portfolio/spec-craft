import { Copy, Cpu, FilePlus2, Pencil, Star, Trash2, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { cloneBuild, createEmptyBuild } from '@/features/build/model'
import { resolveParts } from '@/features/build/parts'
import type { Build } from '@/features/build/types'
import { evaluateBuild } from '@/features/compat/engine'
import { parseBuildJson } from '@/features/export/serialize'
import { displayToUsd, formatMoney, summarizePrices } from '@/features/pricing/pricing'
import { matchPresetsToBudget } from '@/features/recommend/recommend'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { ConfirmDialog } from '@/shared/ui/confirm'
import { Select, TextInput } from '@/shared/ui/field'
import { Segmented } from '@/shared/ui/segmented'
import { StatusLabel } from '@/shared/ui/status'
import { notify } from '@/shared/ui/toast'
import { BUILD_CATEGORIES, MAX_NOTES_CHARS, useLibrary, type BuildCategory, type SavedBuild } from '@/stores/library'
import { useSettings } from '@/stores/settings'
import { BUILD_SORTS, DEFAULT_BUILD_FILTER, filterBuilds, type BuildFilter } from './filter'
import { useOpenBuild } from './useOpenBuild'

const MAX_COMPARE = 3

function useBuildFacts(build: Build) {
  const headroom = useSettings((s) => s.headroomPercent)
  return useMemo(() => {
    const parts = resolveParts(build)
    return {
      report: evaluateBuild(build, headroom),
      prices: summarizePrices(build, parts),
    }
  }, [build, headroom])
}

function Facts({ build }: { build: Build }) {
  const { t } = useTranslation()
  const currency = useSettings((s) => s.currency)
  const khrRate = useSettings((s) => s.khrRate)
  const { report, prices } = useBuildFacts(build)
  return (
    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <StatusLabel status={report.status} />
      <span className="tabular text-[13px] text-fg-muted">
        {report.power.totalW > 0 ? `${report.power.totalW} W · ` : ''}
        {prices.lines.length > 0 ? formatMoney(prices.totalUsd, currency, khrRate) : t('price.unknown')}
      </span>
    </div>
  )
}

function Thumb({ src, alt }: { src?: string; alt: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="grid aspect-[16/10] place-items-center overflow-hidden rounded-control border border-line bg-surface-3">
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <Cpu aria-hidden className="text-fg-subtle" size={28} strokeWidth={1.5} />
      )}
    </div>
  )
}

function SavedCard({
  entry,
  compact,
  selected,
  canSelect,
  onSelect,
  onOpen,
  onDelete,
}: {
  entry: SavedBuild
  compact: boolean
  selected: boolean
  canSelect: boolean
  onSelect: (checked: boolean) => void
  onOpen: () => void
  onDelete: () => void
}) {
  const { t, i18n } = useTranslation()
  const rename = useLibrary((s) => s.rename)
  const duplicate = useLibrary((s) => s.duplicate)
  const setMeta = useLibrary((s) => s.setMeta)
  const [notesDraft, setNotesDraft] = useState(entry.notes ?? '')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(entry.build.name)
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(entry.build.updatedAt))

  const commit = () => {
    rename(entry.build.id, draft)
    setEditing(false)
  }

  return (
    <li
      className={cn(
        'rounded-panel border bg-surface p-3 transition-colors',
        compact &&
          'grid grid-cols-[minmax(72px,29%)_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[160px_minmax(0,1fr)] sm:gap-4',
        selected ? 'border-accent-strong' : 'border-line',
      )}
    >
      <Thumb
        key={entry.thumbnail}
        src={entry.thumbnail}
        alt={t('builds.thumbAlt', { name: entry.build.name })}
      />
      <div className="min-w-0">
        <div className={cn('flex flex-wrap items-start gap-x-2 gap-y-1', !compact && 'mt-3')}>
          {editing ? (
            <form
              className="flex-1"
              onSubmit={(e) => {
                e.preventDefault()
                commit()
              }}
            >
              <TextInput
                autoFocus
                aria-label={t('summary.name')}
                value={draft}
                maxLength={80}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
              />
            </form>
          ) : (
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold break-words">{entry.build.name}</h3>
              <p className="text-xs text-fg-subtle">{t('builds.updated', { date })}</p>
            </div>
          )}
          <Button
            size="icon"
            variant="ghost"
            aria-pressed={Boolean(entry.favorite)}
            aria-label={entry.favorite ? t('builds.unfavorite') : t('builds.favorite')}
            title={entry.favorite ? t('builds.unfavorite') : t('builds.favorite')}
            onClick={() => setMeta(entry.build.id, { favorite: !entry.favorite })}
          >
            <Star size={15} className={entry.favorite ? 'fill-current text-warn' : ''} />
          </Button>
          <label className="flex shrink-0 items-center gap-1.5 text-xs text-fg-muted">
            <input
              type="checkbox"
              className="size-3.5 accent-[var(--color-accent-strong)]"
              checked={selected}
              disabled={!selected && !canSelect}
              onChange={(e) => onSelect(e.target.checked)}
            />
            {t('builds.compare')}
          </label>
        </div>
        <Facts build={entry.build} />
        <details className="mt-2 text-[13px]">
          <summary className="cursor-pointer text-fg-muted hover:text-fg">
            {entry.category ? t(`builds.categories.${entry.category}`) : t('builds.organize')}
          </summary>
          <div className="mt-1.5">
            <div>
              <label className="sr-only" htmlFor={`category-${entry.build.id}`}>
                {t('builds.category')}
              </label>
              <Select
                id={`category-${entry.build.id}`}
                value={entry.category ?? ''}
                onChange={(e) =>
                  setMeta(entry.build.id, {
                    category: (e.target.value || null) as BuildCategory | null,
                  })
                }
              >
                <option value="">{t('builds.noCategory')}</option>
                {BUILD_CATEGORIES.map((id) => (
                  <option key={id} value={id}>
                    {t(`builds.categories.${id}`)}
                  </option>
                ))}
              </Select>
            </div>
            <details className="mt-2 text-[13px]">
              <summary className="cursor-pointer text-fg-muted hover:text-fg">
                {entry.notes ? t('builds.notesFilled') : t('builds.notes')}
              </summary>
              <textarea
                aria-label={t('builds.notes')}
                className="mt-1.5 min-h-20 w-full rounded-control border border-line bg-surface-2 p-2 text-[13px]"
                maxLength={MAX_NOTES_CHARS}
                placeholder={t('builds.notesPlaceholder')}
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={() =>
                  notesDraft !== (entry.notes ?? '') &&
                  setMeta(entry.build.id, { notes: notesDraft })
                }
              />
            </details>
            {entry.lastOpenedAt ? (
              <p className="mt-1.5 text-xs text-fg-subtle">
                {t('builds.lastOpened', {
                  date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
                    new Date(entry.lastOpenedAt),
                  ),
                })}
              </p>
            ) : null}
          </div>
        </details>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Button variant="primary" size="sm" className="flex-1" onClick={onOpen}>
            {t('builds.open')}
          </Button>
          <Button
            size="icon"
            variant="secondary"
            aria-label={t('builds.rename')}
            title={t('builds.rename')}
            onClick={() => {
              setDraft(entry.build.name)
              setEditing(true)
            }}
          >
            <Pencil size={14} />
          </Button>
          <Button
            size="icon"
            variant="secondary"
            aria-label={t('builds.duplicate')}
            title={t('builds.duplicate')}
            onClick={() => !duplicate(entry.build.id) && notify(t('builds.full'), 'error')}
          >
            <Copy size={14} />
          </Button>
          <Button
            size="icon"
            variant="danger"
            aria-label={t('builds.delete')}
            title={t('builds.delete')}
            onClick={onDelete}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      </div>
    </li>
  )
}

function Heading({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="eyebrow">{children}</h2>
      {action}
    </div>
  )
}

export default function BuildsPage() {
  const { t, i18n } = useTranslation()
  const builds = useLibrary((s) => s.builds)
  const recovered = useLibrary((s) => s.recovered)
  const skipped = useLibrary((s) => s.skipped)
  const dismissRecovered = useLibrary((s) => s.dismissRecovered)
  const storageError = useLibrary((s) => s.storageError)
  const remove = useLibrary((s) => s.remove)
  const { open, dialog } = useOpenBuild()
  const [selected, setSelected] = useState<string[]>([])
  const [layout, setLayout] = useState<'list' | 'grid' | null>(null)
  const activeLayout = layout ?? (builds.length <= 3 ? 'list' : 'grid')
  const [filter, setFilter] = useState<BuildFilter>(DEFAULT_BUILD_FILTER)
  const visibleBuilds = useMemo(() => filterBuilds(builds, filter), [builds, filter])
  const [deleting, setDeleting] = useState<SavedBuild | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const km = i18n.language === 'km'
  const currency = useSettings((s) => s.currency)
  const khrRate = useSettings((s) => s.khrRate)
  const headroom = useSettings((s) => s.headroomPercent)
  const [budgetText, setBudgetText] = useState('')
  const budgetUsd = useMemo(() => {
    const value = Number(budgetText)
    return budgetText.trim() !== '' && Number.isFinite(value) && value > 0 ? displayToUsd(value, currency, khrRate) : null
  }, [budgetText, currency, khrRate])
  const presetMatches = useMemo(() => matchPresetsToBudget(budgetUsd, headroom), [budgetUsd, headroom])

  const importFile = async (file: File) => {
    if (file.size > 256 * 1024) {
      notify(t('import.error.tooLarge'), 'error')
      return
    }
    const result = parseBuildJson(await file.text())
    if (!result.ok) {
      notify(t(`import.error.${result.error}`), 'error')
      return
    }
    const saved = useLibrary.getState().save(result.build)
    if (!saved) {
      notify(t('builds.full'), 'error')
      return
    }
    notify(result.dropped.length ? t('import.sharedPartial', { count: result.dropped.length }) : t('builds.imported'))
  }

  const toggle = (id: string, checked: boolean) =>
    setSelected((current) => (checked ? [...current, id] : current.filter((value) => value !== id)))

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t('nav.builds')}</h1>
            <p className="mt-1 text-fg-muted">{t('builds.intro')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label={t('builds.importFile')}
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void importFile(file)
                e.target.value = ''
              }}
            />
            <Button onClick={() => fileInput.current?.click()}>
              <Upload size={15} />
              {t('builds.import')}
            </Button>
            <Button variant="primary" onClick={() => open(createEmptyBuild(t('builds.newName')))}>
              <FilePlus2 size={15} />
              {t('builds.new')}
            </Button>
          </div>
        </header>

        {recovered ? (
          <p role="status" className="mb-6 flex items-center justify-between gap-3 rounded-panel border border-warn/40 bg-warn/10 px-4 py-3 text-[13px]">
            <span>{skipped > 0 ? t('builds.recoveredSome', { count: skipped }) : t('builds.recovered')}</span>
            <Button size="sm" variant="ghost" onClick={dismissRecovered}>
              {t('builds.dismiss')}
            </Button>
          </p>
        ) : null}
        {storageError ? (
          <p role="alert" className="mb-6 rounded-panel border border-bad/40 bg-bad/10 px-4 py-3 text-[13px] text-bad">
            {t('settings.storageError')}
          </p>
        ) : null}

        <Heading
          action={
            selected.length >= 2 ? (
              <Link
                to={`/compare?builds=${selected.join(',')}`}
                className="inline-flex h-8 items-center rounded-control bg-primary px-3 text-[13px] font-medium text-primary-fg hover:opacity-90"
              >
                {t('builds.compareSelected', { count: selected.length })}
              </Link>
            ) : null
          }
        >
          {t('builds.savedHeading')} · {builds.length}
        </Heading>
        {builds.length > 0 ? (
          <Segmented
            className="mb-3"
            label={t('builds.cardLayout')}
            value={activeLayout}
            onChange={setLayout}
            options={[
              { value: 'list', label: t('builds.listView') },
              { value: 'grid', label: t('builds.gridView') },
            ]}
          />
        ) : null}
        {builds.length > 1 ? (
          <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]">
            <TextInput
              type="search"
              aria-label={t('builds.search')}
              placeholder={t('builds.search')}
              value={filter.query}
              onChange={(e) => setFilter({ ...filter, query: e.target.value })}
            />
            <Select
              aria-label={t('builds.category')}
              value={filter.category}
              onChange={(e) => setFilter({ ...filter, category: e.target.value as BuildFilter['category'] })}
            >
              <option value="all">{t('builds.allCategories')}</option>
              {BUILD_CATEGORIES.map((id) => (
                <option key={id} value={id}>
                  {t(`builds.categories.${id}`)}
                </option>
              ))}
            </Select>
            <Select aria-label={t('builds.sort')} value={filter.sort} onChange={(e) => setFilter({ ...filter, sort: e.target.value as BuildFilter['sort'] })}>
              {BUILD_SORTS.map((id) => (
                <option key={id} value={id}>
                  {t(`builds.sorts.${id}`)}
                </option>
              ))}
            </Select>
            <Button variant={filter.favoritesOnly ? 'accent' : 'secondary'} aria-pressed={filter.favoritesOnly} onClick={() => setFilter({ ...filter, favoritesOnly: !filter.favoritesOnly })}>
              <Star size={14} /> {t('builds.favoritesOnly')}
            </Button>
          </div>
        ) : null}
        {builds.length > 0 && visibleBuilds.length === 0 ? (
          <p className="rounded-panel border border-dashed border-line-strong px-6 py-8 text-center text-[13px] text-fg-muted">{t('builds.noMatches')}</p>
        ) : null}
        {builds.length === 0 ? (
          <div className="rounded-panel border border-dashed border-line-strong px-6 py-10 text-center">
            <p className="font-medium">{t('builds.emptyTitle')}</p>
            <p className="mx-auto mt-1 max-w-md text-[13px] text-fg-muted">{t('builds.emptyBody')}</p>
          </div>
        ) : (
          <ul
            className={cn(
              'grid gap-3',
              activeLayout === 'grid' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'max-w-4xl',
            )}
          >
            {visibleBuilds.map((entry) => (
              <SavedCard
                key={entry.build.id}
                entry={entry}
                compact={activeLayout === 'list'}
                selected={selected.includes(entry.build.id)}
                canSelect={selected.length < MAX_COMPARE}
                onSelect={(checked) => toggle(entry.build.id, checked)}
                onOpen={() => {
                  useLibrary.getState().markOpened(entry.build.id)
                  open(entry.build)
                }}
                onDelete={() => setDeleting(entry)}
              />
            ))}
          </ul>
        )}

        <div className="mt-12">
          <Heading>{t('builds.presets')}</Heading>
          <p className="-mt-1 mb-4 max-w-2xl text-[13px] text-fg-muted">{t('builds.presetsIntro')}</p>
          <div className="mb-4 max-w-xs">
            <label htmlFor="preset-budget" className="mb-1 block text-xs font-medium text-fg-muted">
              {t('builds.budgetFilter', { currency })}
            </label>
            <TextInput
              id="preset-budget"
              inputMode="decimal"
              placeholder={t('builds.budgetPlaceholder')}
              value={budgetText}
              onChange={(e) => setBudgetText(e.target.value)}
            />
            {budgetUsd !== null ? (
              <p className="mt-1.5 text-xs text-fg-subtle" role="status">
                {presetMatches.some((m) => m.withinBudget) ? t('builds.budgetNote') : t('builds.budgetNone')}
              </p>
            ) : null}
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {presetMatches.map(({ preset, build, withinBudget }) => {
              return (
                <li key={preset.id} className={cn('flex flex-col rounded-panel border bg-surface p-4', budgetUsd !== null && !withinBudget ? 'border-line opacity-60' : 'border-line')}>
                  <h3 className="text-sm font-semibold">{km ? preset.nameKm : preset.name}</h3>
                  <p className="mt-1 flex-1 text-[13px] text-fg-muted">{km ? preset.summaryKm : preset.summary}</p>
                  <Facts build={build} />
                  {withinBudget ? <p className="mt-1.5 text-xs font-medium text-ok">{t('builds.withinBudget')}</p> : null}
                  <Button className="mt-3" size="sm" onClick={() => open(cloneBuild(build, km ? preset.nameKm : preset.name))}>
                    {t('builds.useAsStart')}
                  </Button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>

      {dialog}
      <ConfirmDialog
        open={deleting !== null}
        title={t('builds.deleteTitle', { name: deleting?.build.name ?? '' })}
        description={t('builds.deleteBody')}
        confirmLabel={t('builds.delete')}
        cancelLabel={t('settings.cancel')}
        danger
        onConfirm={() => {
          if (deleting) {
            remove(deleting.build.id)
            setSelected((current) => current.filter((id) => id !== deleting.build.id))
          }
          setDeleting(null)
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}
