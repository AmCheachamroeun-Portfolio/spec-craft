import { ArrowLeft, Printer } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router-dom'
import { buildAssemblySteps } from '@/features/assembly/steps'
import { useAnalysis, useIssueText } from '@/features/builder/analysis'
import { formatMoney } from '@/features/pricing/pricing'
import { StatusLabel } from '@/shared/ui/status'
import { Button } from '@/shared/ui/button'
import { useSettings } from '@/stores/settings'
import { buildReport } from './report'

const KINDS = ['shopping', 'checklist'] as const
type Kind = (typeof KINDS)[number]

const isKind = (value: string | undefined): value is Kind => KINDS.some((kind) => kind === value)

function Box() {
  return <span aria-hidden className="mt-0.5 inline-block size-3.5 shrink-0 rounded-[3px] border border-fg-muted" />
}

function ShoppingList() {
  const { t } = useTranslation()
  const { build, parts, report, prices } = useAnalysis()
  const currency = useSettings((s) => s.currency)
  const khrRate = useSettings((s) => s.khrRate)
  const issueText = useIssueText()
  const { lines, issues, status } = buildReport(build, parts, report, prices, issueText)
  const money = (usd: number | null) => (usd === null ? t('price.unknown') : formatMoney(usd, currency, khrRate))
  return (
    <>
      {lines.length === 0 ? (
        <p className="text-[13px]">{t('print.empty')}</p>
      ) : (
        <table className="print-parts w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-line-strong text-left text-xs text-fg-muted">
              <th className="w-6 py-1.5" scope="col">
                <span className="sr-only">{t('print.bought')}</span>
              </th>
              <th className="py-1.5" scope="col">{t('print.part')}</th>
              <th className="py-1.5" scope="col">{t('print.category')}</th>
              <th className="py-1.5 text-right" scope="col">{t('print.price')}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={`${line.name}-${index}`} className="border-b border-line align-top break-inside-avoid">
                <td className="py-1.5"><Box /></td>
                <td className="py-1.5">
                  {line.quantity > 1 ? `${line.quantity} × ` : ''}
                  {line.name}
                  <span className="block text-xs text-fg-subtle">
                    {line.manufacturer} · {line.spec}
                  </span>
                </td>
                <td className="py-1.5">{t(`categories.${line.category}`)}</td>
                <td className="tabular py-1.5 text-right">
                  {money(line.subtotalUsd)}
                  {line.quantity > 1 && line.unitUsd !== null ? (
                    <span className="block text-xs">
                      {t('print.unitPrice', { amount: money(line.unitUsd) })}
                    </span>
                  ) : null}
                  <span className="block text-xs text-fg-subtle">
                    {t(`print.priceKind.${line.priceKind}`)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="pt-2 text-right font-medium">{t('print.total')}</td>
              <td className="tabular pt-2 text-right font-semibold">{money(prices.totalUsd)}</td>
            </tr>
          </tfoot>
        </table>
      )}
      {prices.unknownCount > 0 ? (
        <p className="mt-2 text-xs text-fg-muted">
          {t('price.unknownCount', { count: prices.unknownCount })}
        </p>
      ) : null}
      {prices.outdatedCount ? (
        <p className="mt-1 text-xs text-fg-muted">
          {t('price.outdatedCount', { count: prices.outdatedCount })}
        </p>
      ) : null}
      <p className="mt-3 text-xs text-fg-subtle">{t('print.priceNote')}</p>
      <section className="mt-4">
        <h2 className="mb-1 text-sm font-semibold">{t('issues.title')}</h2>
        <StatusLabel status={status} />
        {issues.length ? (
          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">
            {issues.map((issue, index) => (
              <li key={index} className="break-inside-avoid">
                {issue.text}
              </li>
            ))}
          </ul>
        ) : null}
        {report.missing.length ? (
          <p className="mt-1 text-xs">
            {t('issues.missing', {
              parts: report.missing.map((c) => t(`categories.${c}`)).join(', '),
            })}
          </p>
        ) : null}
      </section>
    </>
  )
}

function Checklist() {
  const { t } = useTranslation()
  const { parts } = useAnalysis()
  const steps = buildAssemblySteps(parts)
  return (
    <>
      <ol className="space-y-3">
        {steps.map((step) => (
          <li key={step.id} className="break-inside-avoid">
            <div className="flex gap-2">
              <Box />
              <div>
                <p className="text-[13px] font-semibold">
                  {step.index + 1}. {t(`assembly.step.${step.id}.title`)}
                  {!step.applies ? <span className="ml-2 text-xs font-normal text-fg-subtle">({t('print.skip')})</span> : null}
                </p>
                {step.applies ? (
                  <>
                    <p className="text-xs text-fg-muted">{t(`assembly.step.${step.id}.body`)}</p>
                    {step.notes.length > 0 ? (
                      <ul className="mt-1 list-disc pl-4 text-xs text-fg-muted">
                        {step.notes.map((note) => (
                          <li key={note.key}>{t(`assembly.note.${note.key}`, note.params)}</li>
                        ))}
                      </ul>
                    ) : null}
                    {step.cables.length > 0 ? (
                      <ul className="mt-1 list-disc pl-4 text-xs text-fg-muted">
                        {step.cables.map((row) => (
                          <li key={row.id}>{t(`cables.steps.${row.id}`, row.params)}</li>
                        ))}
                      </ul>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-fg-subtle">{t('assembly.disclaimer')}</p>
    </>
  )
}

/** Plain, printer-friendly pages for the active build. The app shell is hidden by print styles. */
export default function PrintPage() {
  const { t, i18n } = useTranslation()
  const { kind } = useParams()
  const { build } = useAnalysis()
  if (!isKind(kind)) return <Navigate to="/builder" replace />
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date())
  return (
    <div className="print-page h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link to="/builder" className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted hover:text-fg">
            <ArrowLeft size={14} /> {t('print.back')}
          </Link>
          <Button variant="primary" onClick={() => window.print()}>
            <Printer size={15} /> {t('print.print')}
          </Button>
        </div>
        <h1 className="text-xl font-semibold tracking-tight">{t(`print.title.${kind}`, { name: build.name })}</h1>
        <p className="mb-4 mt-1 text-xs text-fg-subtle">{t('print.generated', { date })}</p>
        {kind === 'shopping' ? <ShoppingList /> : <Checklist />}
      </div>
    </div>
  )
}
