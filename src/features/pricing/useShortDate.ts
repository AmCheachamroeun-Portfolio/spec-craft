import { useTranslation } from 'react-i18next'

/** Formats an ISO timestamp as a short local date. Invalid input renders as an empty string. */
export function useShortDate(): (iso: string) => string {
  const { i18n } = useTranslation()
  return (iso) => {
    const time = Date.parse(iso)
    return Number.isFinite(time)
      ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(new Date(time))
      : ''
  }
}
