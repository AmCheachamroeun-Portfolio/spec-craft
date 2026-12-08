import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { decodeShare } from '@/features/export/serialize'
import { notify } from '@/shared/ui/toast'
import { useBuild } from '@/stores/build'

/**
 * Opens a build from a `?b=` share link. The payload is validated like any import, ids the catalog
 * does not know are dropped, and the link is removed from the address bar afterwards.
 */
export function SharedBuildLoader() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const payload = params.get('b')

  useEffect(() => {
    if (!payload) return
    const result = decodeShare(payload)
    if (result.ok) {
      useBuild.getState().load(result.build)
      notify(result.dropped.length > 0 ? t('import.sharedPartial', { count: result.dropped.length }) : t('import.shared'))
    } else {
      notify(t(`import.error.${result.error}`), 'error')
    }
    navigate('/builder', { replace: true })
  }, [payload, navigate, t])

  return null
}
