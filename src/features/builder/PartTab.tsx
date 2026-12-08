import { HardwareName } from '@/features/catalog/HardwareName'
import { ArrowLeftRight, ExternalLink, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { specRows } from '@/features/catalog/specs'
import { FAN_DEFAULT_DIRECTION, type PartSlot } from '@/features/build/types'
import { slotZone } from '@/features/build/mounting'
import { displayToUsd, resolvePrice, usdToDisplay } from '@/features/pricing/pricing'
import { CollectedPriceNote } from '@/features/pricing/PriceNote'
import type { CatalogItem } from '@/features/catalog/catalog'
import { itemForSlot } from '@/features/viewport/labels'
import { Button } from '@/shared/ui/button'
import { TextInput } from '@/shared/ui/field'
import { KeyValue, Section } from '@/shared/ui/section'
import { StatusLabel } from '@/shared/ui/status'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { useBuildAnalysis, useIssueText, useSpecText } from './analysis'
import { VerificationNote } from '@/features/catalog/VerificationNote'
import { CATEGORY_ICON } from './categories'
import { TermHints } from '@/features/guides/TermHints'
import { ReplacementOptions } from './ReplacementOptions'
import { Clearances } from './Clearances'
import { useBuilderUi } from './ui'
import { useDisplayedBuild, usePlannerPreview } from './previewState'

function PriceEditor({ item }: { item: CatalogItem }) {
  const { t } = useTranslation()
  const { id, price } = item
  const { status, source, referenceDate: date } = price
  const currency = useSettings((s) => s.currency)
  const khrRate = useSettings((s) => s.khrRate)
  const override = useBuild((s) => s.build.priceOverrides[id])
  const info = resolvePrice(item, {})
  const [draft, setDraft] = useState<string | null>(null)
  const shown = override === undefined ? '' : String(Math.round(usdToDisplay(override, currency, khrRate) * 100) / 100)
  const baseUsd = info.unitUsd
  const reference = baseUsd === null ? t('price.unknown') : `${Math.round(usdToDisplay(baseUsd, currency, khrRate) * 100) / 100} ${currency}`
  const collected = info.kind === 'collected'

  const commit = (text: string) => {
    setDraft(null)
    const value = Number(text)
    if (text.trim() === '' || !Number.isFinite(value) || value < 0) useBuild.getState().setPrice(id, null)
    else useBuild.getState().setPrice(id, displayToUsd(value, currency, khrRate))
  }

  return (
    <div>
      <label htmlFor="price-override" className="mb-1 block text-xs font-medium text-fg-muted">
        {t('part.yourPrice', { currency })}
      </label>
      <div className="flex gap-2">
        <TextInput
          id="price-override"
          inputMode="decimal"
          placeholder={reference}
          value={draft ?? shown}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && commit((e.target as HTMLInputElement).value)}
        />
        {override !== undefined ? (
          <Button variant="ghost" onClick={() => useBuild.getState().setPrice(id, null)}>
            {t('part.resetPrice')}
          </Button>
        ) : null}
      </div>
      <p className="mt-1.5 text-xs text-fg-subtle">
        {override !== undefined
          ? t('part.priceYours')
          : collected
            ? t('price.collectedShort')
            : status === 'verified'
              ? t('part.priceVerified', { date: date ?? '' })
              : t('part.priceIllustrative')}
        {override === undefined && !collected ? ` ${source}` : ''}
      </p>
      <CollectedPriceNote info={info} />
    </div>
  )
}

export function PartTab() {
  const { t } = useTranslation()
  const selected = useView((s) => s.selected)
  const { parts, report, build } = useBuildAnalysis(useDisplayedBuild())
  const preview = usePlannerPreview()
  const issueText = useIssueText()
  const specText = useSpecText()
  const item = selected ? itemForSlot(parts, selected) : undefined

  if (!selected || !item) {
    return (
      <div className="grid h-full place-items-center p-8 text-center">
        <div className="max-w-56">
          <p className="text-sm font-medium">{t('part.emptyTitle')}</p>
          <p className="mt-1.5 text-[13px] text-fg-muted">{t('part.emptyBody')}</p>
        </div>
      </div>
    )
  }

  const Icon = CATEGORY_ICON[item.category]
  const related = report.issues.filter((i) => i.severity !== 'incomplete' && i.categories.includes(item.category))
  const status = report.byCategory[item.category] ?? 'compatible'
  const rows = specRows(item)

  const [, indexText] = selected.split(':')
  const index = indexText !== undefined && /^\d+$/.test(indexText) ? Number(indexText) : null
  const fanSlot = selected.startsWith('fan:') ? selected.slice(4) : null

  return (
    <div className="h-full overflow-y-auto">
      <Section title={t(`categories.${item.category}`)}>
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-panel bg-surface-3 text-fg-muted">
            <Icon size={18} />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] leading-snug font-semibold">
              <HardwareName item={item} />
            </h3>
            <p className="text-xs text-fg-muted">{item.manufacturer}</p>
          </div>
        </div>
        <p className="mt-3 text-[13px] text-fg-muted">{item.description}</p>
        <div className="mt-3">
          <StatusLabel status={status} />
        </div>
        {related.length > 0 ? (
          <ul className="mt-2 space-y-1.5 text-[13px] text-fg-muted">
            {related.map((i) => (
              <li key={i.id}>{issueText(i)}</li>
            ))}
          </ul>
        ) : null}
        {!preview ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {fanSlot ? (
              <>
                <Button size="sm" onClick={() => useBuild.getState().toggleFanDirection(fanSlot)}>
                  <RotateCw size={14} />
                  {t('part.flipFan')}
                </Button>
                <Button
                  size="sm"
                  onClick={() =>
                    useBuilderUi
                      .getState()
                      .openPicker({ category: 'fan', replaceIndex: null, fanSlot })
                  }
                >
                  <ArrowLeftRight size={14} />
                  {t('parts.replace')}
                </Button>
              </>
            ) : (
              <Button
                size="sm"
                onClick={() =>
                  useBuilderUi
                    .getState()
                    .openPicker({ category: item.category, replaceIndex: index })
                }
              >
                <ArrowLeftRight size={14} />
                {t('parts.replace')}
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => useBuilderUi.getState().setRightTab('look')}>{t('studio.customize')}</Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => {
                useBuild.getState().remove(selected as PartSlot)
                useView.getState().select(null)
              }}
            >
              <Trash2 size={14} />
              {t('parts.remove')}
            </Button>
          </div>
        ) : null}
        {fanSlot ? (
          <p className="mt-3 text-xs text-fg-subtle">
            {t('part.fanDirection', {
              direction: t(`fans.direction.${(FAN_DEFAULT_DIRECTION[slotZone(fanSlot)] === 'intake') !== Boolean(build.fanFlips[fanSlot]) ? 'intake' : 'exhaust'}`),
            })}
          </p>
        ) : null}
      </Section>

      <Clearances item={item} />

      <Section title={t('part.specs')}>
        <dl>
          {rows.map((row) => (
            <KeyValue key={row.key} label={t(`spec.${row.key}`)}>
              {specText(row.key, row.value)}
            </KeyValue>
          ))}
        </dl>
      </Section>

      <ReplacementOptions item={item} index={index} />

      <TermHints item={item} />

      {!preview ? (
        <Section title={t('part.price')}>
          <PriceEditor item={item} />
        </Section>
      ) : null}

      <Section title={t('verify.title')}>
        <VerificationNote item={item} />
      </Section>

      <Section title={t('part.about')}>
        <p className="text-xs text-fg-muted">{t('part.modelNote')}</p>
        {item.referenceUrl ? (
          <>
            <a
              href={item.referenceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-[13px] text-accent hover:underline"
            >
              {item.referenceUrlKind === 'product' ? t('part.productPage') : t('part.manufacturerSite')}
              <ExternalLink size={13} aria-hidden />
            </a>
            <p className="mt-1.5 text-xs text-fg-subtle">{t('part.linkNote')}</p>
          </>
        ) : null}
      </Section>
    </div>
  )
}
