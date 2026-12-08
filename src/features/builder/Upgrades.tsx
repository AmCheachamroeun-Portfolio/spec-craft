import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { suggestUpgrades, type Upgrade } from '@/features/recommend/recommend'
import { Button } from '@/shared/ui/button'
import { Section } from '@/shared/ui/section'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useAnalysis, useMoney } from './analysis'

function swap(upgrade: Upgrade): void {
  const state = useBuild.getState()
  if (
    upgrade.replaceIndex !== null &&
    (upgrade.category === 'ram' || upgrade.category === 'storage')
  )
    state.replaceAt(upgrade.category, upgrade.replaceIndex, upgrade.candidate)
  else state.install(upgrade.candidate)
}

/** One step-up per category, chosen by the deterministic rules in `suggestUpgrades`. */
export function Upgrades() {
  const { t } = useTranslation()
  const { build, report } = useAnalysis()
  const headroom = useSettings((s) => s.headroomPercent)
  const money = useMoney()
  const upgrades = useMemo(() => suggestUpgrades(build, headroom), [build, headroom])
  // Only worth showing once there is something to upgrade and the build is not broken.
  if (report.status === 'incompatible' || upgrades.length === 0) return null
  return (
    <Section title={t('upgrades.title')}>
      <ul className="space-y-1.5">
        {upgrades.map((upgrade) => (
          <li
            key={upgrade.category}
            className="rounded-panel border border-line bg-surface-2/60 p-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 text-[13px]">
                <p className="truncate font-medium">{upgrade.candidate.name}</p>
                <p className="text-xs text-fg-muted">
                  {t(`upgrades.basis.${upgrade.basis}`, upgrade.params)}
                </p>
                <p className="tabular mt-0.5 text-xs text-fg-subtle">
                  {upgrade.priceDeltaUsd === null
                    ? t('price.unknown')
                    : `${upgrade.priceDeltaUsd < 0 ? '−' : '+'}${money(Math.abs(upgrade.priceDeltaUsd))}`}
                  {upgrade.overBudget ? (
                    <span className="ml-1.5 text-bad">{t('upgrades.over')}</span>
                  ) : null}
                </p>
                {upgrade.newWarnings > 0 ? (
                  <p className="mt-0.5 text-xs text-warn">
                    {t('upgrades.addsWarnings', { count: upgrade.newWarnings })}
                  </p>
                ) : null}
              </div>
              <Button
                size="sm"
                variant="secondary"
                className="h-6 shrink-0 px-2 text-xs"
                onClick={() => swap(upgrade)}
              >
                {t('upgrades.swap')}
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-fg-subtle">{t('upgrades.note')}</p>
    </Section>
  )
}
