import { describe, expect, it } from 'vitest'
import {
  displayToUsd, formatMoney, resolvePrice, roundCents, summarizePrices, unitPrice, usdToDisplay,
} from './pricing'
import { parsePriceCatalog } from './priceCatalog'
import type { PriceEntry } from './priceSchema'
import { resolveParts } from '@/features/build/parts'
import { assemble, need } from '@/test-helpers'
import { setPriceOverride } from '@/features/build/model'

describe('pricing', () => {
  const build = assemble({
    case: 'corsair-4000d-airflow',
    cpu: 'amd-ryzen-5-7600',
    ram: ['kingston-fury-beast-16gb-ddr5-5600', 'kingston-fury-beast-16gb-ddr5-5600'],
  })

  it('groups identical parts into quantity lines', () => {
    const summary = summarizePrices(build, resolveParts(build))
    const ram = summary.lines.find((l) => l.item.id === 'kingston-fury-beast-16gb-ddr5-5600')
    expect(ram?.quantity).toBe(2)
  })

  it('totals only known prices and counts the unknown ones', () => {
    const summary = summarizePrices(build, resolveParts(build))
    const known = summary.lines.reduce((s, l) => s + (l.subtotalUsd ?? 0), 0)
    expect(summary.totalUsd).toBeCloseTo(known, 2)
    expect(summary.unknownCount).toBe(
      summary.lines.filter((l) => l.subtotalUsd === null).reduce((s, l) => s + l.quantity, 0),
    )
  })

  it('a user override wins over the reference price and is labelled as such', () => {
    const cpu = need('cpu', 'amd-ryzen-5-7600')
    expect(unitPrice(cpu, { [cpu.id]: 123.45 })).toEqual({ unitUsd: 123.45, kind: 'user' })
    const next = setPriceOverride(build, cpu.id, 100)
    const line = summarizePrices(next, resolveParts(next)).lines.find((l) => l.item.id === cpu.id)
    expect(line?.kind).toBe('user')
    expect(line?.unitUsd).toBe(100)
  })

  it('tracks budget remaining and over-budget state', () => {
    const under = summarizePrices({ ...build, budgetUsd: 100000 }, resolveParts(build))
    expect(under.overBudget).toBe(false)
    expect(under.remainingUsd).toBeCloseTo(100000 - under.totalUsd, 2)
    const over = summarizePrices({ ...build, budgetUsd: 1 }, resolveParts(build))
    expect(over.overBudget).toBe(true)
    expect(summarizePrices(build, resolveParts(build)).remainingUsd).toBeNull()
  })

  it('rounds to cents and converts currencies both ways', () => {
    expect(roundCents(1.005 + 0.0001)).toBe(1.01)
    expect(usdToDisplay(10, 'KHR', 4000)).toBe(40000)
    expect(usdToDisplay(10, 'USD', 4000)).toBe(10)
    expect(displayToUsd(40000, 'KHR', 4000)).toBe(10)
  })

  it('formats USD and Khmer riel', () => {
    expect(formatMoney(1299, 'USD', 4100)).toBe('$1,299')
    expect(formatMoney(12.5, 'USD', 4100)).toBe('$12.50')
    expect(formatMoney(10, 'KHR', 4100)).toBe('41,000 ៛')
  })

  describe('collected prices', () => {
    const NOW = Date.parse('2026-12-08T00:00:00Z')
    const cpu = need('cpu', 'amd-ryzen-5-7600')
    const entry = (over: Partial<PriceEntry> = {}): PriceEntry => ({
      priceUsd: 199,
      originalAmount: 199,
      originalCurrency: 'USD',
      availability: 'in-stock',
      sourceId: 'test-shop',
      sourceName: 'Test Shop',
      sourceUrl: 'https://shop.example/ryzen-5-7600',
      origin: 'feed',
      matchedBy: 'mpn',
      matchedName: 'AMD Ryzen 5 7600',
      checkedAt: '2026-12-07T00:00:00Z',
      changedAt: '2026-12-01T00:00:00Z',
      ...over,
    })
    const catalogWith = (e: PriceEntry) =>
      parsePriceCatalog({ schemaVersion: 1, generatedAt: null, lastSuccessfulRunAt: null, entries: { [cpu.id]: e } })

    it('uses the collected price over the bundled reference', () => {
      const info = resolvePrice(cpu, {}, { prices: catalogWith(entry()), now: NOW })
      expect(info).toMatchObject({ unitUsd: 199, kind: 'collected', freshness: 'fresh', availability: 'in-stock' })
    })

    it('a user override still wins and the collected entry stays visible', () => {
      const info = resolvePrice(cpu, { [cpu.id]: 150 }, { prices: catalogWith(entry()), now: NOW })
      expect(info.unitUsd).toBe(150)
      expect(info.kind).toBe('user')
      expect(info.entry?.priceUsd).toBe(199)
    })

    it('falls back to the reference price when nothing was collected', () => {
      const info = resolvePrice(cpu, {}, { prices: parsePriceCatalog(null), now: NOW })
      expect(info.kind).toBe(cpu.price.amountUsd === null ? 'unknown' : 'reference')
      expect(info.entry).toBeNull()
      expect(info.availability).toBe('unknown')
    })

    it('ignores a malformed catalog instead of throwing', () => {
      const bad = parsePriceCatalog({ schemaVersion: 1, entries: { [cpu.id]: { priceUsd: 0 } } })
      expect(resolvePrice(cpu, {}, { prices: bad, now: NOW }).kind).not.toBe('collected')
      expect(unitPrice(cpu, {}, { prices: parsePriceCatalog('nope'), now: NOW }).unitUsd).toBe(cpu.price.amountUsd)
    })

    it('marks old collected prices as outdated but still uses them', () => {
      const old = catalogWith(entry({ checkedAt: '2026-10-01T00:00:00Z' }))
      const info = resolvePrice(cpu, {}, { prices: old, now: NOW })
      expect(info.freshness).toBe('outdated')
      expect(info.unitUsd).toBe(199)
    })

    it('counts outdated and unavailable parts in the summary, but never overridden ones', () => {
      const parts = resolveParts(build)
      const stale = catalogWith(entry({ checkedAt: '2026-10-01T00:00:00Z', availability: 'out-of-stock' }))
      const summary = summarizePrices(build, parts, { prices: stale, now: NOW })
      expect(summary.outdatedCount).toBe(1)
      expect(summary.unavailableCount).toBe(1)
      const overridden = setPriceOverride(build, cpu.id, 120)
      const after = summarizePrices(overridden, resolveParts(overridden), { prices: stale, now: NOW })
      expect(after.outdatedCount).toBe(0)
      expect(after.lines.find((l) => l.item.id === cpu.id)?.unitUsd).toBe(120)
    })
  })
})
