import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { touch } from '@/features/build/model'
import type { Build } from '@/features/build/types'
import { displayToUsd } from '@/features/pricing/pricing'
import { planUpgradePath, type UpgradePath } from '@/features/recommend/upgradePath'
import { Button } from '@/shared/ui/button'
import { TextInput } from '@/shared/ui/field'
import { Section } from '@/shared/ui/section'
import { notify } from '@/shared/ui/toast'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useAnalysis, useIssueText, useMoney } from './analysis'
import type { UseCaseId } from '@/features/recommend/useCases'
import { evaluateBuild } from '@/features/compat/engine'
import { WarningLinks } from './WarningLinks'
import { BuildDiff } from './BuildDiff'

/** Keeps identity, fans, appearance and prices; takes only the upgraded parts. */
function applyParts(current: Build, planned: Build): Build {
  return touch({
    ...current,
    cpuId: planned.cpuId,
    gpuId: planned.gpuId,
    ramIds: planned.ramIds,
    storageIds: planned.storageIds,
    psuId: planned.psuId,
  })
}

/** Step-by-step upgrades inside an extra budget. The use case comes from the planner above it. */
export function UpgradePathPanel({ useCase }: { useCase: UseCaseId }) {
  const { t } = useTranslation()
  const { build, parts, report } = useAnalysis()
  const issueText = useIssueText()
  const money = useMoney()
  const currency = useSettings((s) => s.currency)
  const khrRate = useSettings((s) => s.khrRate)
  const headroom = useSettings((s) => s.headroomPercent)
  const [text, setText] = useState('')
  const [result, setResult] = useState<{
    build: Build
    path: UpgradePath
    useCase: UseCaseId
    headroom: number
    text: string
  } | null>(null)
  const path =
    result?.build === build &&
    result.useCase === useCase &&
    result.headroom === headroom &&
    result.text === text
      ? result.path
      : null

  const run = () => {
    const value = Number(text)
    const extra =
      text.trim() !== '' && Number.isFinite(value) && value > 0
        ? displayToUsd(value, currency, khrRate)
        : 0
    setResult({
      build,
      useCase,
      headroom,
      text,
      path: planUpgradePath({ build, extraBudgetUsd: extra, useCase, headroomPercent: headroom }),
    })
  }

  const last = path?.steps.at(-1)
  return (
    <Section title={t('upgradePath.title')}>
      <p className="text-xs text-fg-subtle">{t('upgradePath.intro')}</p>
      <label htmlFor="upgrade-extra" className="mt-3 mb-1 block text-xs font-medium text-fg-muted">
        {t('upgradePath.extra', { currency })}
      </label>
      <div className="flex gap-2">
        <TextInput
          id="upgrade-extra"
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && run()}
        />
        <Button size="sm" variant="secondary" className="shrink-0" onClick={run}>
          {t('upgradePath.run')}
        </Button>
      </div>
      {path && path.status !== 'ok' ? (
        <div className="mt-3 text-[13px] text-fg-muted">
          <p role="status">{t(`upgradePath.status.${path.status}`)}</p>
          {path.status === 'build-incompatible' ? (
            <ul className="mt-2 space-y-2">
              {report.issues
                .filter(
                  (issue) => issue.severity === 'incompatible' || issue.severity === 'insufficient',
                )
                .map((issue) => (
                  <li key={issue.id}>
                    {issueText(issue)}
                    <WarningLinks parts={parts} categories={issue.categories} />
                  </li>
                ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {path?.status === 'ok' ? (
        <>
          <ol className="mt-3 space-y-2">
            {path.steps.map((step, index) => {
              const before = index === 0 ? path.scoreBefore : path.steps[index - 1]!.scoreAfter
              const previousBuild = path.steps[index - 1]?.build ?? build
              const previousIssues = step.newWarnings
                ? evaluateBuild(previousBuild, headroom).issues
                : []
              const warnings = step.newWarnings
                ? evaluateBuild(step.build, headroom).issues.filter(
                    (issue) =>
                      issue.severity === 'warning' &&
                      !previousIssues.some((previous) => previous.id === issue.id),
                  )
                : []
              return (
                <li
                  key={`${step.category}-${step.to.id}`}
                  className="rounded-panel border border-line bg-surface-2/60 p-2.5 text-[13px]"
                >
                  <p className="font-medium">
                    {t('upgradePath.step', {
                      n: index + 1,
                      from: step.from.name,
                      to: step.to.name,
                    })}
                  </p>
                  {step.withPsu ? (
                    <p className="text-xs text-fg-muted">
                      {t('upgradePath.withPsu', { psu: step.withPsu.to.name })}
                    </p>
                  ) : null}
                  <p className="tabular text-xs text-fg-muted">
                    {t('upgradePath.cost', {
                      cost: money(step.costUsd),
                      remaining: money(step.remainingUsd),
                    })}
                  </p>
                  <p className="tabular text-xs text-fg-subtle">
                    {t('upgradePath.gain', { before, after: step.scoreAfter })}
                  </p>
                  {step.newWarnings > 0 ? (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-warn">
                        {t('upgradePath.warnings', { count: step.newWarnings })}
                      </summary>
                      <ul className="space-y-2 pt-1">
                        {warnings.map((issue) => (
                          <li key={issue.id}>
                            {issueText(issue)}
                            <WarningLinks parts={parts} categories={issue.categories} />
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </li>
              )
            })}
          </ol>
          {path.skippedUnknownPrice > 0 ? (
            <p className="mt-2 text-xs text-fg-subtle">
              {t('upgradePath.skipped', { count: path.skippedUnknownPrice })}
            </p>
          ) : null}
          {last ? (
            <details className="mt-3 text-xs">
              <summary className="cursor-pointer text-fg-muted hover:text-fg">{t('upgradePath.compare')}</summary>
              <BuildDiff before={build} after={applyParts(build, last.build)} beforeLabel={t('diff.current')} afterLabel={t('diff.upgraded')} />
            </details>
          ) : null}
          <Button
            className="mt-3"
            size="sm"
            variant="secondary"
            onClick={() => {
              if (!last) return
              const state = useBuild.getState()
              state.replaceBuild(applyParts(state.build, last.build))
              setResult(null)
              notify(t('upgradePath.applied'))
            }}
          >
            {t('upgradePath.apply')}
          </Button>
        </>
      ) : null}
      {path ? <p className="mt-2 text-xs text-fg-subtle">{t('upgradePath.note')}</p> : null}
    </Section>
  )
}
