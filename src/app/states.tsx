import { Loader2, TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/button'

export function PageLoading() {
  const { t } = useTranslation()
  return (
    <div role="status" className="flex h-full items-center justify-center gap-2 text-fg-muted">
      <Loader2 className="animate-spin" size={18} aria-hidden />
      <span>{t('states.loading')}</span>
    </div>
  )
}

export function RouteError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const { t } = useTranslation()
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-24 text-center">
      <TriangleAlert className="text-warn" aria-hidden />
      <h1 className="text-lg font-semibold">{t('errors.pageTitle')}</h1>
      <p className="text-fg-muted">{t('errors.pageBody')}</p>
      <code className="max-w-full truncate rounded-control bg-surface-2 px-2 py-1 text-xs text-fg-subtle">
        {error.message}
      </code>
      <Button variant="primary" onClick={onRetry}>
        {t('errors.retry')}
      </Button>
    </div>
  )
}
