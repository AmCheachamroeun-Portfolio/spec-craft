import { ArrowLeft } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { TextInput } from '@/shared/ui/field'
import { GLOSSARY_TERMS } from './glossary'

export function Glossary() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const terms = useMemo(() => {
    const q = query.trim().toLowerCase()
    return GLOSSARY_TERMS.filter((id) => q === '' || `${t(`glossary.terms.${id}.name`)} ${t(`glossary.terms.${id}.def`)}`.toLowerCase().includes(q))
  }, [query, t])
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Link to="/guides" className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        {t('nav.guides')}
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{t('glossary.title')}</h1>
      <p className="mt-2 text-[15px] text-fg-muted">{t('glossary.intro')}</p>
      <div className="mt-5 max-w-sm">
        <TextInput type="search" aria-label={t('glossary.search')} placeholder={t('glossary.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {terms.length === 0 ? (
        <p className="mt-6 text-[13px] text-fg-muted">{t('glossary.none')}</p>
      ) : (
        <dl className="mt-6 space-y-5">
          {terms.map((id) => (
            <div key={id} id={id}>
              <dt className="text-[15px] font-semibold">{t(`glossary.terms.${id}.name`)}</dt>
              <dd className="mt-1 leading-relaxed text-fg-muted">{t(`glossary.terms.${id}.def`)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
