import type { ManualFile } from '../config.ts'

export interface ManualQuote {
  catalogId: string
  amount: number
  currency: string
  availability: ManualFile['entries'][number]['availability']
  sourceName: string
  sourceUrl: string
  observedAt: string
}

/** Hand-entered prices from `data/manual-prices.json`. Later entries for the same part replace earlier ones. */
export function manualQuotes(file: ManualFile): ManualQuote[] {
  const latest = new Map<string, ManualQuote>()
  for (const entry of file.entries) {
    const quote: ManualQuote = {
      catalogId: entry.id,
      amount: entry.amount,
      currency: entry.currency,
      availability: entry.availability,
      sourceName: entry.sourceName,
      sourceUrl: entry.sourceUrl,
      observedAt: `${entry.checkedOn}T00:00:00.000Z`,
    }
    const existing = latest.get(entry.id)
    if (!existing || existing.observedAt <= quote.observedAt) latest.set(entry.id, quote)
  }
  return [...latest.values()]
}
