import type { CatalogItem } from '../catalog/catalog'
import { specSummary } from '../catalog/specs'
import type { CompatReport } from '../compat/engine'
import type { ResolvedParts } from '../build/parts'
import type { Build } from '../build/types'
import type { PriceSummary } from '../pricing/pricing'
import { fileSlug } from './serialize'

export interface ReportLine {
  category: string
  name: string
  manufacturer: string
  quantity: number
  spec: string
  unitUsd: number | null
  priceKind: 'reference' | 'user' | 'unknown'
  subtotalUsd: number | null
}

export interface ExportReport {
  name: string
  generatedAt: string
  status: CompatReport['status']
  lines: ReportLine[]
  totalUsd: number
  unknownCount: number
  budgetUsd: number | null
  powerW: number
  recommendedPsuW: number
  psuW: number | null
  issues: { severity: string; text: string }[]
}

/** Language-neutral content shared by every export format. Issue text is supplied by the caller. */
export function buildReport(
  build: Build,
  parts: ResolvedParts,
  report: CompatReport,
  prices: PriceSummary,
  issueText: (issue: CompatReport['issues'][number]) => string,
): ExportReport {
  const lines: ReportLine[] = prices.lines.map((line) => ({
    category: line.item.category,
    name: line.item.name,
    manufacturer: line.item.manufacturer,
    quantity: line.quantity,
    spec: specSummary(line.item as CatalogItem),
    unitUsd: line.unitUsd,
    priceKind: line.kind,
    subtotalUsd: line.subtotalUsd,
  }))
  return {
    name: build.name,
    generatedAt: new Date().toISOString(),
    status: report.status,
    lines,
    totalUsd: prices.totalUsd,
    unknownCount: prices.unknownCount,
    budgetUsd: prices.budgetUsd,
    powerW: report.power.totalW,
    recommendedPsuW: report.power.recommendedW,
    psuW: parts.psu?.wattage ?? null,
    issues: report.issues.filter((i) => i.severity !== 'incomplete').map((i) => ({ severity: i.severity, text: issueText(i) })),
  }
}

const csvCell = (value: string | number | null) => {
  if (value === null) return ''
  let text = String(value)
  // Cells starting with these characters can run as formulas when the file is opened in a spreadsheet.
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(report: ExportReport): string {
  const header = ['Category', 'Part', 'Manufacturer', 'Quantity', 'Unit price (USD)', 'Price source', 'Subtotal (USD)']
  const rows = report.lines.map((l) => [l.category, l.name, l.manufacturer, l.quantity, l.unitUsd, l.priceKind, l.subtotalUsd])
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n') + '\n'
}

export function toPlainText(report: ExportReport): string {
  const money = (n: number | null) => (n === null ? 'n/a' : `$${n.toFixed(2)}`)
  const out = [`${report.name}`, `Compatibility: ${report.status}`, '']
  for (const l of report.lines) out.push(`${l.quantity > 1 ? `${l.quantity} x ` : ''}${l.name} (${l.category}) - ${money(l.subtotalUsd)}`)
  out.push('', `Total: ${money(report.totalUsd)}${report.unknownCount ? ` (+${report.unknownCount} without a price)` : ''}`)
  out.push(`Estimated peak power: ${report.powerW} W, recommended PSU: ${report.recommendedPsuW} W`)
  out.push('Prices are illustrative unless you entered your own. Verify with retailers.')
  return out.join('\n')
}

export function downloadName(name: string, extension: string): string {
  return `speccraft-${fileSlug(name)}.${extension}`
}
