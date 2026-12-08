import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { resolveParts } from '@/features/build/parts'
import { touch } from '@/features/build/model'
import type { Build } from '@/features/build/types'
import {
  planBuilds,
  PLAN_CATEGORIES,
  type Plan,
  type PlanCategory,
  type PlanOption,
} from '@/features/recommend/planner'
import { USE_CASES, isUseCase, type UseCaseId } from '@/features/recommend/useCases'
import { DEFAULT_REQUIREMENTS, type PlanRequirements } from '@/features/recommend/requirements'
import { BuildDiff } from './BuildDiff'
import { Button } from '@/shared/ui/button'
import { Field, Select, TextInput } from '@/shared/ui/field'
import { Section } from '@/shared/ui/section'
import { StatusLabel } from '@/shared/ui/status'
import { notify } from '@/shared/ui/toast'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useAnalysis, useIssueText, useMoney } from './analysis'
import { UpgradePathPanel } from './UpgradePathPanel'

const hasPart = (build: Build, category: PlanCategory): boolean => {
  switch (category) {
    case 'case':
      return build.caseId !== null
    case 'motherboard':
      return build.motherboardId !== null
    case 'cpu':
      return build.cpuId !== null
    case 'gpu':
      return build.gpuId !== null
    case 'cooler':
      return build.coolerId !== null
    case 'psu':
      return build.psuId !== null
    case 'ram':
      return build.ramIds.length > 0
    case 'storage':
      return build.storageIds.length > 0
  }
}

/** Keeps the person's identity, appearance, fans and prices; takes only the planned parts. */
function applyPlanned(current: Build, planned: Build): Build {
  return touch({
    ...current,
    caseId: planned.caseId,
    motherboardId: planned.motherboardId,
    cpuId: planned.cpuId,
    gpuId: planned.gpuId,
    ramIds: planned.ramIds,
    storageIds: planned.storageIds,
    psuId: planned.psuId,
    coolerId: planned.coolerId,
    coolerMount: planned.coolerMount,
    fans: {},
    fanFlips: {},
  })
}

function OptionCard({ option, current }: { option: PlanOption; current: Build }) {
  const { t } = useTranslation()
  const money = useMoney()
  const parts = useMemo(() => resolveParts(option.build), [option.build])
  const names = [
    parts.case,
    parts.motherboard,
    parts.cpu,
    parts.cooler,
    parts.gpu,
    ...parts.rams,
    ...parts.storages,
    parts.psu,
  ].filter((item): item is NonNullable<typeof item> => item !== undefined)
  return (
    <li className="rounded-panel border border-line bg-surface-2/60 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold">
            {option.kinds.map((kind) => t(`plan.kind.${kind}`)).join(' · ')}
          </p>
          <p className="tabular text-xs text-fg-muted">
            {t('plan.total', {
              total: money(option.totalUsd),
              remaining: money(option.remainingUsd),
            })}
          </p>
          <p className="tabular text-xs text-fg-subtle">
            {t('plan.score', { score: option.score })}
          </p>
        </div>
        <StatusLabel status={option.reportStatus} className="shrink-0 text-xs" />
      </div>
      {option.warningCount > 0 ? (
        <p className="mt-1.5 text-xs text-warn">
          {t('plan.warnings', { count: option.warningCount })}
        </p>
      ) : null}
      {option.outdatedCount > 0 ? (
        <p className="mt-1.5 text-xs text-warn">
          {t('price.outdatedCount', { count: option.outdatedCount })}
        </p>
      ) : null}
      {option.unverifiedParts > 0 ? (
        <p className="mt-1.5 text-xs text-fg-muted">
          {t('plan.unverified', { count: option.unverifiedParts, total: option.partCount })}
        </p>
      ) : null}
      {option.notCheckedCount > 0 ? (
        <p className="mt-1.5 text-xs text-fg-muted">{t('plan.notChecked', { count: option.notCheckedCount })}</p>
      ) : null}
      {option.fitPer100Usd !== null ? (
        <p className="tabular mt-1.5 text-xs text-fg-subtle">{t('plan.value', { value: option.fitPer100Usd })}</p>
      ) : null}
      {option.unknownPriceCount > 0 ? (
        <p className="mt-1.5 text-xs text-warn">
          {t('plan.unknownPrice', { count: option.unknownPriceCount })}
        </p>
      ) : null}
      <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-fg-muted">
        {option.reasons.map((reason, index) => {
          const params: Record<string, string | number> = { ...reason.params }
          if (typeof params.usd === 'number') params.amount = money(params.usd)
          return <li key={index}>{t(reason.key, params)}</li>
        })}
      </ul>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-fg-muted hover:text-fg">{t('plan.parts')}</summary>
        <ul className="mt-1 space-y-0.5 text-fg-muted">
          {names.map((item, index) => (
            <li key={`${item.id}-${index}`} className="truncate">
              {item.name}
            </li>
          ))}
        </ul>
      </details>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-fg-muted hover:text-fg">{t('plan.compare')}</summary>
        <BuildDiff before={current} after={applyPlanned(current, option.build)} beforeLabel={t('diff.current')} afterLabel={t('diff.planned')} />
      </details>
      <Button
        size="sm"
        variant="secondary"
        className="mt-2.5"
        onClick={() => {
          const state = useBuild.getState()
          state.replaceBuild(applyPlanned(state.build, option.build))
          notify(t('plan.applied'))
        }}
      >
        {t('plan.apply')}
      </Button>
    </li>
  )
}

/** Deterministic planner: a budget and a use case in, up to three verified compatible builds out. */
export function Planner() {
  const { t } = useTranslation()
  const { build } = useAnalysis()
  const headroom = useSettings((s) => s.headroomPercent)
  const money = useMoney()
  const issueText = useIssueText()
  const [useCase, setUseCase] = useState<UseCaseId>('gaming-1080p')
  const [kept, setKept] = useState<PlanCategory[]>([])
  const [skipOutdated, setSkipOutdated] = useState(false)
  const [req, setReq] = useState<PlanRequirements>(DEFAULT_REQUIREMENTS)
  const [ramText, setRamText] = useState('')
  const [storageText, setStorageText] = useState('')
  const setR = <K extends keyof PlanRequirements>(key: K, value: PlanRequirements[K]) => setReq((r) => ({ ...r, [key]: value }))
  const toNumber = (text: string) => {
    const n = Number(text)
    return text.trim() !== '' && Number.isFinite(n) && n > 0 ? n : 0
  }
  const [plan, setPlan] = useState<Plan | null>(null)
  const installed = PLAN_CATEGORIES.filter((category) => hasPart(build, category))
  const keptNow = kept.filter((category) => installed.includes(category))
  const budget = build.budgetUsd

  const run = () => {
    if (budget === null || budget <= 0) return
    setPlan(
      planBuilds({
        budgetUsd: budget,
        useCase,
        headroomPercent: headroom,
        base: build,
        locked: keptNow,
        excludeOutdated: skipOutdated,
        requirements: { ...req, minRamGB: toNumber(ramText), minStorageGB: toNumber(storageText) },
      }),
    )
  }

  return (
    <>
      <Section title={t('plan.title')}>
        <p className="text-xs text-fg-subtle">{t('plan.intro')}</p>
        <label htmlFor="plan-use" className="mt-3 mb-1 block text-xs font-medium text-fg-muted">
          {t('plan.useCase')}
        </label>
        <Select
          id="plan-use"
          value={useCase}
          onChange={(e) => isUseCase(e.target.value) && setUseCase(e.target.value)}
        >
          {USE_CASES.map((id) => (
            <option key={id} value={id}>
              {t(`plan.useCases.${id}`)}
            </option>
          ))}
        </Select>
        <details className="mt-3 rounded-control border border-line p-2.5">
          <summary className="cursor-pointer text-[13px] font-medium">{t('plan.req.title')}</summary>
          <p className="mt-1.5 text-xs text-fg-subtle">{t('plan.req.intro')}</p>
          <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-2.5">
            <Field label={t('plan.req.ram')}>{(id) => <TextInput id={id} inputMode="numeric" placeholder="0" value={ramText} onChange={(e) => setRamText(e.target.value)} />}</Field>
            <Field label={t('plan.req.storage')}>{(id) => <TextInput id={id} inputMode="numeric" placeholder="0" value={storageText} onChange={(e) => setStorageText(e.target.value)} />}</Field>
            <Field label={t('plan.req.cpuVendor')}>
              {(id) => (
                <Select id={id} value={req.cpuVendor} onChange={(e) => setR('cpuVendor', e.target.value as PlanRequirements['cpuVendor'])}>
                  <option value="any">{t('plan.req.any')}</option>
                  <option value="amd">AMD</option>
                  <option value="intel">Intel</option>
                </Select>
              )}
            </Field>
            <Field label={t('plan.req.gpuVendor')}>
              {(id) => (
                <Select id={id} value={req.gpuVendor} onChange={(e) => setR('gpuVendor', e.target.value as PlanRequirements['gpuVendor'])}>
                  <option value="any">{t('plan.req.any')}</option>
                  <option value="nvidia">NVIDIA</option>
                  <option value="amd">AMD</option>
                  <option value="intel">Intel</option>
                </Select>
              )}
            </Field>
            <Field label={t('plan.req.caseSize')}>
              {(id) => (
                <Select id={id} value={req.caseSize} onChange={(e) => setR('caseSize', e.target.value as PlanRequirements['caseSize'])}>
                  {(['any', 'compact', 'mid', 'full'] as const).map((v) => (
                    <option key={v} value={v}>
                      {t(`plan.req.size.${v}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('plan.req.cooling')}>
              {(id) => (
                <Select id={id} value={req.cooling} onChange={(e) => setR('cooling', e.target.value as PlanRequirements['cooling'])}>
                  {(['any', 'air', 'aio'] as const).map((v) => (
                    <option key={v} value={v}>
                      {t(`plan.req.coolingOption.${v}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('plan.req.rgb')}>
              {(id) => (
                <Select id={id} value={req.rgb} onChange={(e) => setR('rgb', e.target.value as PlanRequirements['rgb'])}>
                  {(['any', 'prefer', 'avoid'] as const).map((v) => (
                    <option key={v} value={v}>
                      {t(`plan.req.rgbOption.${v}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('plan.req.noise')}>
              {(id) => (
                <Select id={id} value={req.noise} onChange={(e) => setR('noise', e.target.value as PlanRequirements['noise'])}>
                  <option value="any">{t('plan.req.any')}</option>
                  <option value="quiet">{t('plan.req.quiet')}</option>
                </Select>
              )}
            </Field>
            <Field label={t('plan.req.efficiency')}>
              {(id) => (
                <Select id={id} value={req.efficiency} onChange={(e) => setR('efficiency', e.target.value as PlanRequirements['efficiency'])}>
                  <option value="any">{t('plan.req.any')}</option>
                  <option value="high">{t('plan.req.high')}</option>
                </Select>
              )}
            </Field>
            <Field label={t('plan.req.upgrade')}>
              {(id) => (
                <Select id={id} value={req.upgradeFlexibility} onChange={(e) => setR('upgradeFlexibility', e.target.value as PlanRequirements['upgradeFlexibility'])}>
                  <option value="any">{t('plan.req.any')}</option>
                  <option value="high">{t('plan.req.high')}</option>
                </Select>
              )}
            </Field>
          </div>
          <p className="mt-2 text-xs text-fg-subtle">{t('plan.req.note')}</p>
        </details>
        <fieldset className="mt-3">
          <legend className="mb-1 text-xs font-medium text-fg-muted">{t('plan.keep')}</legend>
          {installed.length === 0 ? (
            <p className="text-xs text-fg-subtle">{t('plan.keepNone')}</p>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              {installed.map((category) => (
                <label key={category} className="flex items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--accent-strong)]"
                    checked={keptNow.includes(category)}
                    onChange={(e) =>
                      setKept((current) =>
                        e.target.checked
                          ? [...current, category]
                          : current.filter((c) => c !== category),
                      )
                    }
                  />
                  {t(`categories.${category}`)}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <label className="mt-3 flex items-center gap-2 text-[13px]">
          <input
            type="checkbox"
            className="size-4 accent-[var(--accent-strong)]"
            checked={skipOutdated}
            onChange={(e) => setSkipOutdated(e.target.checked)}
          />
          {t('plan.skipOutdated')}
        </label>
        {budget === null || budget <= 0 ? (
          <p className="mt-3 text-xs text-fg-subtle">{t('plan.needBudget')}</p>
        ) : null}
        <Button
          className="mt-3"
          size="sm"
          variant="primary"
          disabled={budget === null || budget <= 0}
          onClick={run}
        >
          {t('plan.run')}
        </Button>

        {plan && plan.status !== 'ok' ? (
          <div
            role="status"
            className="mt-3 rounded-panel border border-line bg-surface-2/60 p-3 text-[13px]"
          >
            <p>
              {t(`plan.status.${plan.status}`, {
                minimum:
                  plan.diagnostics.minimumBudgetUsd === null
                    ? ''
                    : money(plan.diagnostics.minimumBudgetUsd),
                total: money(plan.diagnostics.lockedTotalUsd),
                category: plan.diagnostics.blockedAt
                  ? t(`categories.${plan.diagnostics.blockedAt}`)
                  : '',
              })}
            </p>
            {plan.status === 'locked-incompatible' ? (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-fg-muted">
                {plan.diagnostics.lockedIssues.map((issue) => (
                  <li key={issue.id}>{issueText(issue)}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {plan?.status === 'ok' ? (
          <ul className="mt-3 space-y-2" aria-label={t('plan.title')}>
            {plan.options.map((option) => (
              <OptionCard key={option.kinds.join('-')} option={option} current={build} />
            ))}
          </ul>
        ) : null}
        {plan ? <p className="mt-2 text-xs text-fg-subtle">{t('plan.note')}</p> : null}
      </Section>
      <UpgradePathPanel useCase={useCase} />
    </>
  )
}
