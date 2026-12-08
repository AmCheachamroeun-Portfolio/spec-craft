import { useTranslation } from 'react-i18next'
import { buildReport, downloadName, toCsv, toPlainText } from '@/features/export/report'
import { copyText, downloadBlob, downloadDataUrl } from '@/features/export/download'
import { shareUrl, toExportJson } from '@/features/export/serialize'
import { notify } from '@/shared/ui/toast'
import { captureViewport } from '@/stores/view'
import { useIssueText, useAnalysis } from './analysis'

/** Export commands for the active build. Each one reports success or failure with a toast. */
export function useExportActions() {
  const { t } = useTranslation()
  const { build, parts, report, prices } = useAnalysis()
  const issueText = useIssueText()
  const make = () => buildReport(build, parts, report, prices, issueText)

  return {
    json: () => {
      downloadBlob(toExportJson(build), downloadName(build.name, 'json'), 'application/json')
      notify(t('export.done', { kind: 'JSON' }))
    },
    csv: () => {
      downloadBlob(toCsv(make()), downloadName(build.name, 'csv'), 'text/csv;charset=utf-8')
      notify(t('export.done', { kind: 'CSV' }))
    },
    pdf: async () => {
      try {
        const { buildPdf } = await import('@/features/export/pdf')
        const blob = await buildPdf(make(), captureViewport())
        downloadBlob(blob, downloadName(build.name, 'pdf'), 'application/pdf')
        notify(t('export.done', { kind: 'PDF' }))
      } catch {
        notify(t('export.failed'), 'error')
      }
    },
    copy: async () => {
      const ok = await copyText(toPlainText(make()))
      notify(ok ? t('export.copied') : t('export.copyFailed'), ok ? 'info' : 'error')
    },
    share: async () => {
      const url = shareUrl(build)
      if (!url) {
        notify(t('export.shareTooLarge'), 'error')
        return
      }
      const ok = await copyText(url)
      notify(ok ? t('export.linkCopied') : t('export.copyFailed'), ok ? 'info' : 'error')
    },
    image: () => {
      const url = captureViewport()
      if (!url) {
        notify(t('viewport.captureFailed'), 'error')
        return
      }
      downloadDataUrl(url, downloadName(build.name, 'png'))
      notify(t('export.done', { kind: 'PNG' }))
    },
  }
}
