import { useTranslation } from 'react-i18next'
import type { CatalogItem } from './catalog'

/** Keep representative dimensions visible while allowing the product name to wrap on its own. */
export function HardwareName({ item }: { item: CatalogItem }) {
  const { t } = useTranslation()
  const qualifier = ' (representative partner design)'
  const name = item.name.endsWith(qualifier) ? item.name.slice(0, -qualifier.length) : item.name
  return (
    <span className="block [overflow-wrap:anywhere]">
      {name}
      {name !== item.name ? (
        <span className="mt-0.5 block text-xs font-normal text-fg-muted">
          {t('explorer.representativeDesign')}
        </span>
      ) : null}
    </span>
  )
}
