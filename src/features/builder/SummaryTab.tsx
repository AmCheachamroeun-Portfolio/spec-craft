import { Check, ChevronDown, Download, Link2, Save } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import type { CatalogItem } from '@/features/catalog/catalog'
import { suggestReplacements } from '@/features/compat/candidates'
import type { Issue } from '@/features/compat/engine'
import { priceCatalog } from '@/features/pricing/priceCatalog'
import { OutdatedTag } from '@/features/pricing/PriceNote'
import { useShortDate } from '@/features/pricing/useShortDate'
import { isUnavailable } from '@/features/pricing/pricing'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { TextInput } from '@/shared/ui/field'
import { KeyValue, Section } from '@/shared/ui/section'
import { StatusIcon, StatusLabel } from '@/shared/ui/status'
import { notify } from '@/shared/ui/toast'
import { useBuild } from '@/stores/build'
import { useLibrary } from '@/stores/library'
import { useSettings } from '@/stores/settings'
import { captureThumbnail } from '@/features/builds/thumbnail'
import { useAnalysis, useIssueText, useMoney } from './analysis'
import { Checklist } from './Checklist'
import { useExportActions } from './exportActions'
import { cableGuide } from '@/features/build/cables'
import { BudgetInput } from './BudgetInput'
import { WarningLinks } from './WarningLinks'
import { Upgrades } from './Upgrades'

function Suggestions({ issue }: { issue: Issue }) {
  const { t } = useTranslation()
  const { build } = useAnalysis()
  const headroom = useSettings((s) => s.headroomPercent)
  const [open, setOpen] = useState(false)
  const items = useMemo<CatalogItem[]>(() => (open ? suggestReplacements(build, issue, headroom, 3) : []), [open, build, issue, headroom])
  const category = issue.categories[0]
  if (!category || category === 'fan' || issue.rule === 'required-part') return null
  return (
    <div className="mt-2">
      <button type="button" className="text-xs text-accent hover:underline" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? t('issues.hideSuggestions') : t('issues.showSuggestions')}
      </button>
      {open ? (
        items.length === 0 ? (
          <p className="mt-1.5 text-xs text-fg-subtle">{t('issues.noSuggestions')}</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-control bg-surface-2 px-2.5 py-1.5"
              >
                <span className="min-w-0 text-xs break-words">{item.name}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  className="h-6 px-2 text-xs"
                  onClick={() => {
                    const state = useBuild.getState()
                    if (category === 'ram' || category === 'storage' || category === 'accessory') state.replaceAt(category, 0, item)
                    else state.install(item)
                  }}
                >
                  {t('issues.use')}
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : null}
    </div>
  )
}

function Issues() {
  const { t } = useTranslation()
  const { report, parts } = useAnalysis()
  const issueText = useIssueText()
  const issues = report.issues.filter((i) => i.severity !== 'incomplete')
  const missing = report.missing
  if (issues.length === 0 && missing.length === 0) return null
  return (
    <Section title={t('issues.title')}>
      <ul className="space-y-2">
        {issues.map((issue) => (
          <li key={issue.id} className="rounded-panel border border-line bg-surface-2/60 p-2.5">
            <div className="flex gap-2">
              <StatusIcon status={issue.severity} className="mt-0.5 shrink-0" />
              <div className="min-w-0 text-[13px]">
                <p>{issueText(issue)}</p>
                <WarningLinks parts={parts} categories={issue.categories} />
                <Suggestions issue={issue} />
              </div>
            </div>
          </li>
        ))}
        {missing.length > 0 ? (
          <li className="rounded-panel border border-dashed border-line-strong p-2.5 text-[13px] text-fg-muted">
            {t('issues.missing', { parts: missing.map((c) => t(`categories.${c}`).toLowerCase()).join(', ') })}
          </li>
        ) : null}
      </ul>
    </Section>
  )
}

function NotCheckedList() {
  const { t } = useTranslation()
  const { report } = useAnalysis()
  if (report.notChecked.length === 0) return null
  return (
    <Section title={t('issues.notCheckedTitle')}>
      <details className="text-[13px]">
        <summary className="cursor-pointer text-fg-muted hover:text-fg">
          {t('issues.checkCount', { count: report.notChecked.length })}
        </summary>
        <p className="mt-1.5 text-xs text-fg-subtle">{t('issues.notCheckedIntro')}</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-fg-muted">
          {report.notChecked.map((entry) => (
            <li key={entry.id}>{t(entry.messageKey)}</li>
          ))}
        </ul>
      </details>
    </Section>
  )
}

function CableGuide() {
  const { t } = useTranslation()
  const { parts } = useAnalysis()
  const steps = cableGuide(parts)
  if (steps.length === 0) return null
  return (
    <Section title={t('cables.title')}>
      <details className="text-[13px]">
        <summary className="cursor-pointer text-fg-muted hover:text-fg">
          {t('cables.stepCount', { count: steps.length })}
        </summary>
        <p className="mt-1.5 text-xs text-fg-subtle">{t('cables.intro')}</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs text-fg-muted">
          {steps.map((step) => (
            <li key={step.id}>{t(`cables.steps.${step.id}`, step.params)}</li>
          ))}
        </ul>
        <p className="mt-1.5 text-xs text-fg-subtle">{t('cables.note')}</p>
      </details>
    </Section>
  )
}

function Power() {
  const { t } = useTranslation()
  const { report, parts } = useAnalysis()
  const headroom = useSettings((s) => s.headroomPercent)
  const { power } = report
  const psu = parts.psu?.wattage ?? null
  const scale = Math.max(power.recommendedW, psu ?? 0, 1)
  return (
    <Section title={t('power.title')}>
      {power.totalW === 0 ? (
        <p className="text-[13px] text-fg-muted">{t('power.empty')}</p>
      ) : (
        <>
          <div className="relative h-2 overflow-hidden rounded-full bg-surface-3" role="img" aria-label={t('power.chart', { load: power.totalW, recommended: power.recommendedW, psu: psu ?? 0 })}>
            <div className="absolute inset-y-0 left-0 rounded-full bg-accent-strong" style={{ width: `${(power.totalW / scale) * 100}%` }} />
            {psu ? <div className="absolute inset-y-[-3px] w-0.5 bg-fg" style={{ left: `${Math.min(100, (psu / scale) * 100)}%` }} /> : null}
          </div>
          <dl className="mt-3">
            <KeyValue label={t('power.load')}>{power.totalW} W</KeyValue>
            <KeyValue label={t('power.recommended', { headroom })}>{power.recommendedW} W</KeyValue>
            <KeyValue label={t('power.installed')}>{psu ? `${psu} W` : '—'}</KeyValue>
          </dl>
          <details className="mt-2 text-[13px]">
            <summary className="cursor-pointer text-fg-muted hover:text-fg">{t('power.breakdown')}</summary>
            <dl className="mt-1.5">
              {power.lines.map((line) => (
                <KeyValue key={line.key} label={t(`power.lines.${line.key}`)}>
                  {line.watts} W
                </KeyValue>
              ))}
            </dl>
            <p className="mt-2 text-xs text-fg-subtle">{t('power.note')}</p>
          </details>
        </>
      )}
    </Section>
  )
}

function Price() {
  const { t } = useTranslation()
  const { prices } = useAnalysis()
  const money = useMoney()
  const shortDate = useShortDate()
  const lastRun = priceCatalog.lastSuccessfulRunAt
  const percent =
    prices.budgetUsd && prices.budgetUsd > 0
      ? Math.round((prices.totalUsd / prices.budgetUsd) * 100)
      : null

  return (
    <Section title={t('price.title')}>
      <div className="flex items-baseline justify-between">
        <span className="tabular text-2xl font-semibold tracking-tight">{money(prices.totalUsd)}</span>
        {prices.unknownCount > 0 ? <span className="text-xs text-warn">{t('price.unknownCount', { count: prices.unknownCount })}</span> : null}
      </div>
      <p className="mt-0.5 text-xs text-fg-subtle">
        {lastRun ? t('price.lastCollected', { date: shortDate(lastRun) }) : t('price.noneCollected')}
      </p>
      {lastRun && prices.lines.some((line) => line.kind === 'reference') ? (
        <p className="mt-0.5 text-xs text-fg-subtle">{t('price.referenceShort')}</p>
      ) : null}
      {prices.outdatedCount > 0 ? (
        <p className="mt-1 text-xs font-medium text-warn">{t('price.outdatedCount', { count: prices.outdatedCount })}</p>
      ) : null}
      {prices.unavailableCount > 0 ? (
        <p className="mt-1 text-xs font-medium text-bad">{t('price.unavailableCount', { count: prices.unavailableCount })}</p>
      ) : null}
      {prices.budgetUsd !== null && prices.remainingUsd !== null ? (
        <div className="mt-3">
          <div className="flex flex-wrap justify-between gap-x-2 text-xs text-fg-muted">
            <span>{t('price.budgetAmount', { amount: money(prices.budgetUsd) })}</span>
            {percent !== null ? (
              <span className="tabular">{t('price.budgetUsed', { percent })}</span>
            ) : null}
          </div>
          {percent !== null ? (
            <progress
              className={cn(
                'budget-meter mt-1 h-1.5 w-full',
                prices.overBudget && 'budget-meter-over',
              )}
              max={100}
              value={Math.min(100, percent)}
              aria-label={t('price.budgetUsed', { percent })}
            />
          ) : null}
          <p className={cn('text-[13px] font-medium', prices.overBudget ? 'text-bad' : 'text-ok')}>
            {prices.overBudget
              ? t('price.over', { amount: money(Math.abs(prices.remainingUsd)) })
              : t('price.remaining', { amount: money(prices.remainingUsd) })}
          </p>
        </div>
      ) : null}
      <BudgetInput />
      {prices.lines.length > 0 ? (
        <details className="mt-2 text-[13px]">
          <summary className="cursor-pointer text-fg-muted hover:text-fg">{t('price.breakdown')}</summary>
          <ul className="mt-1.5 divide-y divide-line">
            {prices.lines.map((line) => (
              <li key={line.key} className="flex items-baseline justify-between gap-3 py-1.5">
                <span className="min-w-0 break-words">
                  {line.quantity > 1 ? `${line.quantity} × ` : ''}
                  {line.item.name}
                </span>
                <span className="tabular shrink-0 text-fg-muted">
                  {line.subtotalUsd === null ? t('price.unknown') : money(line.subtotalUsd)}
                  {line.kind === 'user' ? <span className="ml-1 text-accent" title={t('price.yours')}>·</span> : null}
                  {line.kind === 'collected' && line.freshness === 'outdated' ? <OutdatedTag className="ml-1.5" /> : null}
                  {isUnavailable(line.availability) ? <span className="ml-1.5 text-[11px] font-medium text-bad">{t(`price.availability.${line.availability}`)}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Section>
  )
}

function Actions() {
  const { t } = useTranslation()
  const { build } = useAnalysis()
  const actions = useExportActions()
  const navigate = useNavigate()
  const [saved, setSaved] = useState(false)

  const save = () => {
    const ok = useLibrary.getState().save(build)
    if (!ok) {
      notify(t('builds.full'), 'error')
      return
    }
    void captureThumbnail(build).then((image) => {
      if (image) useLibrary.getState().setThumbnail(build, image)
    })
    setSaved(true)
    setTimeout(() => setSaved(false), 1800)
    notify(t('builds.saved'))
  }

  const item = 'flex cursor-default select-none items-center gap-2 rounded-control px-2.5 py-2 text-[13px] outline-none data-[highlighted]:bg-surface-3'
  return (
    <div className="flex gap-2 border-t border-line p-3">
      <Button variant="primary" className="flex-1" onClick={save}>
        {saved ? <Check size={15} /> : <Save size={15} />}
        {saved ? t('builds.savedShort') : t('builds.save')}
      </Button>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="secondary">
            <Download size={15} />
            {t('export.title')}
            <ChevronDown size={13} />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" side="top" sideOffset={6} className="z-[80] min-w-48 rounded-panel border border-line-strong bg-surface-3 p-1 shadow-float">
            <DropdownMenu.Item className={item} onSelect={() => void actions.pdf()}>{t('export.pdf')}</DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={actions.json}>{t('export.json')}</DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={actions.csv}>{t('export.csv')}</DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={actions.image}>{t('export.image')}</DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={() => void actions.copy()}>{t('export.copy')}</DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item className={item} onSelect={() => navigate('/print/shopping')}>{t('export.printShopping')}</DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={() => navigate('/print/checklist')}>{t('export.printChecklist')}</DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item className={item} onSelect={() => void actions.share()}>
              <Link2 size={14} />
              {t('export.share')}
            </DropdownMenu.Item>
            <p className="px-2.5 pb-1.5 pt-1 text-[11px] text-fg-subtle">{t('export.pdfEnglish')}</p>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </div>
  )
}

export function SummaryTab() {
  const { t } = useTranslation()
  const { report, build } = useAnalysis()
  const pct = Math.round((report.completion.filled / Math.max(1, report.completion.total)) * 100)
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Section title={t('summary.build')}>
          <label htmlFor="build-name" className="sr-only">
            {t('summary.name')}
          </label>
          <TextInput id="build-name" maxLength={80} value={build.name} onChange={(e) => useBuild.getState().rename(e.target.value)} className="text-sm font-medium" />
          <div className="mt-3 flex items-center justify-between">
            <StatusLabel status={report.status} />
            <span className="tabular text-xs text-fg-muted">{t('summary.progress', { filled: report.completion.filled, total: report.completion.total })}</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t('summary.progressLabel')}>
            <div className="h-full rounded-full bg-accent-strong transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
        </Section>
        <Issues />
        <Price />
        <Checklist />
        <NotCheckedList />
        <Power />
        <CableGuide />
        <Upgrades />
      </div>
      <Actions />
    </div>
  )
}
