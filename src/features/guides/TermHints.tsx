import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { CatalogItem } from '@/features/catalog/catalog'
import type { AssemblyStepId } from '@/features/assembly/steps'
import { Section } from '@/shared/ui/section'
import { TERMS_BY_CATEGORY } from './glossary'

function mistakeStep(item: CatalogItem): AssemblyStepId {
  switch (item.category) {
    case 'cpu':
      return 'cpu'
    case 'ram':
      return 'memory'
    case 'storage':
      return item.formFactor === 'm2-2280' ? 'm2' : 'drives'
    case 'cooler':
      return item.coolerType === 'aio' ? 'liquidFans' : 'airCooler'
    case 'psu':
      return 'psu'
    case 'motherboard':
      return 'board'
    case 'gpu':
    case 'accessory':
      return 'gpu'
    case 'fan':
      return 'liquidFans'
    case 'case':
      return 'prepare'
  }
}

/** Plain-language explanations of the terms on a part's spec sheet, plus the mistake people most often make with it. */
export function TermHints({ item }: { item: CatalogItem }) {
  const { t } = useTranslation()
  const terms = TERMS_BY_CATEGORY[item.category]
  const step = mistakeStep(item)
  return (
    <Section title={t('glossary.hintsTitle')}>
      <details className="text-[13px]">
        <summary className="cursor-pointer text-fg-muted hover:text-fg">{t('glossary.hintsSummary', { count: terms.length })}</summary>
        <dl className="mt-2 space-y-2">
          {terms.map((term) => (
            <div key={term}>
              <dt className="font-medium">{t(`glossary.terms.${term}.name`)}</dt>
              <dd className="text-xs text-fg-muted">{t(`glossary.terms.${term}.def`)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-fg-subtle">
          <span className="font-medium text-fg-muted">{t('assembly.mistakeLabel')}</span> {t(`assembly.step.${step}.mistake`)}
        </p>
        <Link to="/guides/glossary" className="mt-2 inline-block text-xs text-accent-strong underline-offset-2 hover:underline">
          {t('glossary.open')}
        </Link>
      </details>
    </Section>
  )
}
