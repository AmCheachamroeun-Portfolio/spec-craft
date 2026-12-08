import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useBuild } from '@/stores/build'
import { CATEGORY_ICON } from '@/features/builder/categories'
import { Glossary } from './GlossaryPage'
import { GUIDE_SECTIONS, GUIDES } from './guides'

function Index() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight">{t('nav.guides')}</h1>
        <p className="mt-1 max-w-2xl text-fg-muted">{t('guides.intro')}</p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {GUIDES.map((guide) => {
          const Icon = CATEGORY_ICON[guide.category]
          return (
            <li key={guide.slug}>
              <Link
                to={`/guides/${guide.slug}`}
                className="flex h-full flex-col rounded-panel border border-line bg-surface p-4 transition-colors hover:border-line-strong"
              >
                <span className="flex items-center gap-2 text-fg-subtle">
                  <Icon size={16} aria-hidden />
                </span>
                <span className="mt-3 text-[15px] font-semibold leading-snug">{t(`guides.${guide.slug}.title`)}</span>
                <span className="mt-1 text-[13px] text-fg-muted">{t(`guides.${guide.slug}.summary`)}</span>
              </Link>
            </li>
          )
        })}
        <li>
          <Link
            to="/guides/glossary"
            className="flex h-full flex-col rounded-panel border border-line bg-surface p-4 transition-colors hover:border-line-strong"
          >
            <span className="flex items-center gap-2 text-fg-subtle">
              <BookOpen size={16} aria-hidden />
            </span>
            <span className="mt-3 text-[15px] font-semibold leading-snug">{t('glossary.title')}</span>
            <span className="mt-1 text-[13px] text-fg-muted">{t('glossary.summary')}</span>
          </Link>
        </li>
      </ul>
    </div>
  )
}

const ASSEMBLY_LINKS = {
  cpu: 'cpu', gpu: 'gpu', memory: 'memory', storage: 'drives', psu: 'psu',
  cooling: 'airCooler', airflow: 'liquidFans', case: 'prepare', assembly: 'board',
} as const

function Article({ slug }: { slug: string }) {
  const { t } = useTranslation()
  const liquid = useBuild((s) => s.build.coolerMount !== null)
  const index = GUIDES.findIndex((g) => g.slug === slug)
  const guide = GUIDES[index]
  if (!guide) return <Navigate to="/guides" replace />
  const prev = GUIDES[index - 1]
  const next = GUIDES[index + 1]
  const assemblyStep = slug === 'cooling' && liquid ? 'liquidFans' : ASSEMBLY_LINKS[guide.slug]
  return (
    <article className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Link to="/guides" className="inline-flex items-center gap-1.5 text-[13px] text-fg-muted hover:text-fg">
        <ArrowLeft size={14} aria-hidden />
        {t('nav.guides')}
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{t(`guides.${slug}.title`)}</h1>
      <p className="mt-2 text-[15px] text-fg-muted">{t(`guides.${slug}.summary`)}</p>
      <div className="mt-8 space-y-7">
        {GUIDE_SECTIONS.map((s) => (
          <section key={s}>
            <h2 className="text-[15px] font-semibold">{t(`guides.${slug}.${s}.h`)}</h2>
            <p className="mt-1.5 leading-relaxed text-fg-muted">{t(`guides.${slug}.${s}.t`)}</p>
          </section>
        ))}
      </div>
      <div className="mt-10 flex flex-wrap gap-2">
        <Link
          to={`/explorer?c=${guide.category}${guide.category === 'ram' ? '&fits=1' : ''}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-control border border-line bg-surface-2 px-3.5 text-[13px] font-medium hover:bg-surface-3"
        >
          <BookOpen size={15} aria-hidden />
          {t(guide.category === 'ram' ? 'guides.exploreFits' : 'guides.explore')}
        </Link>
        <Link
          to={`/builder?inspect=${guide.category}`}
          className="inline-flex h-9 items-center rounded-control bg-primary px-3.5 text-[13px] font-medium text-primary-fg hover:opacity-90"
        >
          {t('guides.inspectBuild')}
        </Link>
        <Link
          to={`/builder?assembly=${assemblyStep}`}
          className="inline-flex min-h-9 items-center rounded-control border border-line bg-surface-2 px-3.5 text-[13px] font-medium hover:bg-surface-3"
        >
          {t('guides.installIn3d')}
        </Link>
      </div>
      <nav aria-label={t('guides.pager')} className="mt-10 flex justify-between gap-4 border-t border-line pt-4 text-[13px]">
        {prev ? (
          <Link to={`/guides/${prev.slug}`} className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg">
            <ArrowLeft size={14} aria-hidden />
            {t(`guides.${prev.slug}.title`)}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link to={`/guides/${next.slug}`} className="inline-flex items-center gap-1.5 text-fg-muted hover:text-fg">
            {t(`guides.${next.slug}.title`)}
            <ArrowRight size={14} aria-hidden />
          </Link>
        ) : null}
      </nav>
    </article>
  )
}

export default function GuidesPage() {
  const { slug } = useParams()
  return <div className="h-full overflow-y-auto">{slug === 'glossary' ? <Glossary /> : slug ? <Article slug={slug} /> : <Index />}</div>
}
