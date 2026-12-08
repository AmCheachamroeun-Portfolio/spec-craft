import type { ExportReport } from './report'

const STATUS_LABEL: Record<string, string> = {
  compatible: 'Compatible',
  warning: 'Compatible with warnings',
  incompatible: 'Incompatible',
  insufficient: 'Insufficient power',
  incomplete: 'Incomplete',
}

/** Tallest screenshot drawn on the page, in points. */
const MAX_SCREENSHOT_HEIGHT = 300

/**
 * Builds the PDF in English only. The bundled PDF fonts cannot draw Khmer, so the document is
 * always English regardless of the interface language; the app says so next to the export action.
 */
export async function buildPdf(report: ExportReport, screenshot: string | null): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  const margin = 44
  let y = margin

  const ensure = (needed: number) => {
    if (y + needed > height - margin) {
      doc.addPage()
      y = margin
    }
  }
  const money = (n: number | null) => (n === null ? 'n/a' : `$${n.toFixed(2)}`)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text(report.name, margin, y + 12)
  y += 28
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(110)
  doc.text(`SpecCraft  |  ${new Date(report.generatedAt).toLocaleDateString('en-US', { dateStyle: 'long' })}`, margin, y)
  y += 20
  doc.setTextColor(20)

  doc.setFontSize(11)
  doc.text(`Status: ${STATUS_LABEL[report.status] ?? report.status}`, margin, y)
  y += 16

  if (screenshot) {
    try {
      // Keep the capture's own aspect ratio (it is not 16:9) and cap its height so the parts list stays on page one.
      const { width: pixelsWide, height: pixelsHigh } = doc.getImageProperties(screenshot)
      const maxWidth = width - margin * 2
      const scale = Math.min(maxWidth / pixelsWide, MAX_SCREENSHOT_HEIGHT / pixelsHigh)
      const imgWidth = pixelsWide * scale
      const imgHeight = pixelsHigh * scale
      ensure(imgHeight + 8)
      doc.addImage(screenshot, 'PNG', margin + (maxWidth - imgWidth) / 2, y, imgWidth, imgHeight)
      y += imgHeight + 16
    } catch {
      // A failed screenshot must never block the export.
    }
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  ensure(24)
  doc.text('Parts', margin, y)
  y += 14
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  for (const line of report.lines) {
    const title = `${line.quantity > 1 ? `${line.quantity} x ` : ''}${line.name}`
    const wrapped = doc.splitTextToSize(`${title}  -  ${line.spec}`, width - margin * 2 - 90) as string[]
    ensure(wrapped.length * 12 + 6)
    doc.text(wrapped, margin, y)
    doc.text(money(line.subtotalUsd), width - margin, y, { align: 'right' })
    y += wrapped.length * 12 + 4
  }

  y += 6
  doc.setDrawColor(200)
  doc.line(margin, y, width - margin, y)
  y += 16
  doc.setFont('helvetica', 'bold')
  ensure(60)
  doc.text(`Total: ${money(report.totalUsd)}${report.unknownCount ? `  (+${report.unknownCount} part(s) without a price)` : ''}`, margin, y)
  y += 16
  doc.setFont('helvetica', 'normal')
  doc.text(`Estimated peak power: ${report.powerW} W  |  Recommended PSU: ${report.recommendedPsuW} W${report.psuW ? `  |  Installed: ${report.psuW} W` : ''}`, margin, y)
  y += 18

  if (report.issues.length > 0) {
    doc.setFont('helvetica', 'bold')
    ensure(24)
    doc.text('Compatibility notes', margin, y)
    y += 14
    doc.setFont('helvetica', 'normal')
    for (const issue of report.issues) {
      const wrapped = doc.splitTextToSize(`- ${issue.text}`, width - margin * 2) as string[]
      ensure(wrapped.length * 12 + 4)
      doc.text(wrapped, margin, y)
      y += wrapped.length * 12 + 2
    }
  }

  y += 10
  ensure(40)
  doc.setFontSize(8.5)
  doc.setTextColor(120)
  const note = doc.splitTextToSize(
    'Prices are illustrative estimates unless you entered your own, and are not live market prices. 3D models are representative, not exact product replicas. Check compatibility and prices with the manufacturer and retailers before buying.',
    width - margin * 2,
  ) as string[]
  doc.text(note, margin, y)

  return doc.output('blob')
}
