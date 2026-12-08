import { HardwareName } from '@/features/catalog/HardwareName'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { CatalogItem } from '@/features/catalog/catalog'
import { compatibleReplacements } from '@/features/recommend/replacements'
import { Button } from '@/shared/ui/button'
import { Section } from '@/shared/ui/section'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useDisplayedBuild, usePlannerPreview } from './previewState'
import { useMoney } from './analysis'

/** Compatible alternatives for the selected part, by price closeness. Never ranked by performance. */
export function ReplacementOptions({ item, index }: { item: CatalogItem; index: number | null }) {
  const { t } = useTranslation()
  const build = useDisplayedBuild()
  const preview = usePlannerPreview()
  const headroom = useSettings((s) => s.headroomPercent)
  const money = useMoney()
  const options = useMemo(
    () => compatibleReplacements(build, item, index, headroom),
    [build, item, index, headroom],
  )
  if (options.length === 0 || item.custom) return null
  return (
    <Section title={t('replace.title')}>
      <ul className="space-y-1.5">
        {options.map(({ candidate, priceDeltaUsd, newWarnings }) => (
          <li
            key={candidate.id}
            className="flex items-start justify-between gap-2 rounded-panel border border-line bg-surface-2/60 p-2.5"
          >
            <div className="min-w-0 text-[13px]">
              <div className="font-medium">
                <HardwareName item={candidate} />
              </div>
              <p className="tabular text-xs text-fg-subtle">
                {priceDeltaUsd === null
                  ? t('price.unknown')
                  : `${priceDeltaUsd < 0 ? '−' : '+'}${money(Math.abs(priceDeltaUsd))}`}
                {newWarnings > 0 ? (
                  <span className="ml-1.5 text-warn">
                    {t('replace.warnings', { count: newWarnings })}
                  </span>
                ) : null}
              </p>
            </div>
            {!preview ? (
              <Button
                size="sm"
                variant="secondary"
                className="h-6 shrink-0 px-2 text-xs"
                onClick={() => {
                  const state = useBuild.getState()
                  if (
                    index !== null &&
                    (candidate.category === 'ram' ||
                      candidate.category === 'storage' ||
                      candidate.category === 'accessory')
                  ) {
                    state.replaceAt(candidate.category, index, candidate)
                  } else state.install(candidate)
                }}
              >
                {t('replace.swap')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-fg-subtle">{t('replace.note')}</p>
    </Section>
  )
}
