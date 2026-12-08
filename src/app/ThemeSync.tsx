import { useEffect } from 'react'
import { applyLanguage } from '@/i18n'
import { useSettings } from '@/stores/settings'

/** Applies theme and language to the document and follows OS theme changes in "system" mode. */
export function ThemeSync() {
  const theme = useSettings((s) => s.theme)
  const language = useSettings((s) => s.language)

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = theme === 'system' ? (query.matches ? 'dark' : 'light') : theme
      document.documentElement.dataset.theme = resolved
    }
    apply()
    if (theme !== 'system') return
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [theme])

  useEffect(() => applyLanguage(language), [language])
  return null
}
