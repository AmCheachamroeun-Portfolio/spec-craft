import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { evaluateBuild } from '@/features/compat/engine'
import type { Build } from '@/features/build/types'
import { resolveParts } from '@/features/build/parts'
import { formatMoney, summarizePrices } from '@/features/pricing/pricing'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'

/** Derived views of the active build: resolved parts, compatibility report and price summary. */
export function useAnalysis() {
  return useBuildAnalysis(useBuild((s) => s.build))
}

export function useBuildAnalysis(build: Build) {
  const headroom = useSettings((s) => s.headroomPercent)
  const parts = useMemo(() => resolveParts(build), [build])
  const report = useMemo(() => evaluateBuild(build, headroom), [build, headroom])
  const prices = useMemo(() => summarizePrices(build, parts), [build, parts])
  return { build, parts, report, prices }
}

/** Formats a USD amount in the user's chosen display currency. */
export function useMoney(): (usd: number) => string {
  const currency = useSettings((s) => s.currency)
  const khrRate = useSettings((s) => s.khrRate)
  return (usd) => formatMoney(usd, currency, khrRate)
}

/** Translates an issue's message with its parameters; part names stay as catalog text. */
export function useIssueText() {
  const { t } = useTranslation()
  return (issue: { messageKey: string; params: Record<string, string | number> }) => {
    const params: Record<string, string | number> = { ...issue.params }
    if (typeof params['part'] === 'string') params['part'] = t(`categories.${params['part']}`)
    return t(issue.messageKey, params)
  }
}

/** Translates a specification value: yes/no, and enum values such as `nvme-ssd`; other values are shown as is. */
export function useSpecText() {
  const { t, i18n } = useTranslation()
  return (key: string, value: string): string => {
    if (value === 'yes') return t('common.yes')
    if (value === 'no') return t('common.no')
    const path = `specValue.${key}.${value}`
    return i18n.exists(path) ? t(path) : value
  }
}
