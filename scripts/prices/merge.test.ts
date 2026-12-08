// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { emptyPriceFile, type PriceFile } from '../../src/features/pricing/priceSchema.ts'
import { HEARTBEAT_DAYS, mergeQuotes, pickBest } from './merge.ts'
import type { Quote } from './types.ts'

const NOW = new Date('2026-12-08T02:00:00.000Z')
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString()
const quote = (patch: Partial<Quote> = {}): Quote => ({
  catalogId: 'amd-ryzen-5-7600',
  sourceId: 'shop',
  sourceName: 'Shop',
  sourceUrl: 'https://shop.example/p',
  origin: 'feed',
  matchedBy: 'mpn',
  matchedName: 'AMD Ryzen 5 7600',
  amount: 180,
  currency: 'USD',
  priceUsd: 180,
  availability: 'in-stock',
  observedAt: NOW.toISOString(),
  priority: 0,
  ...patch,
})
const fileWith = (
  checkedDaysAgo: number,
  patch: Partial<PriceFile['entries'][string]> = {},
): PriceFile => ({
  ...emptyPriceFile(),
  generatedAt: daysAgo(checkedDaysAgo),
  lastSuccessfulRunAt: daysAgo(checkedDaysAgo),
  entries: {
    'amd-ryzen-5-7600': {
      priceUsd: 180,
      originalAmount: 180,
      originalCurrency: 'USD',
      availability: 'in-stock',
      sourceId: 'shop',
      sourceName: 'Shop',
      sourceUrl: 'https://shop.example/p',
      origin: 'feed',
      matchedBy: 'mpn',
      matchedName: 'AMD Ryzen 5 7600',
      checkedAt: daysAgo(checkedDaysAgo),
      changedAt: daysAgo(checkedDaysAgo + 3),
      ...patch,
    },
  },
})

describe('mergeQuotes', () => {
  it('adds a new price and stamps the file', () => {
    const result = mergeQuotes(emptyPriceFile(), [quote()], NOW)
    expect(result.dirty).toBe(true)
    expect(result.changes).toEqual([
      expect.objectContaining({ id: 'amd-ryzen-5-7600', kind: 'added', from: null, to: 180 }),
    ])
    expect(result.file.entries['amd-ryzen-5-7600']).toMatchObject({
      checkedAt: NOW.toISOString(),
      changedAt: NOW.toISOString(),
    })
    expect(result.file.lastSuccessfulRunAt).toBe(NOW.toISOString())
  })

  it('writes nothing when the price is unchanged and was checked recently', () => {
    const previous = fileWith(1)
    const result = mergeQuotes(previous, [quote()], NOW)
    expect(result.dirty).toBe(false)
    expect(result.file).toBe(previous)
    expect(result.changes[0]?.kind).toBe('unchanged')
  })

  it('re-confirms an unchanged price once the heartbeat is due, keeping changedAt', () => {
    const previous = fileWith(HEARTBEAT_DAYS)
    const result = mergeQuotes(previous, [quote()], NOW)
    expect(result.dirty).toBe(true)
    expect(result.changes[0]?.kind).toBe('reconfirmed')
    expect(result.file.entries['amd-ryzen-5-7600']).toMatchObject({
      checkedAt: NOW.toISOString(),
      changedAt: previous.entries['amd-ryzen-5-7600']?.changedAt,
    })
  })

  it('records a price or availability change with a new changedAt', () => {
    const cheaper = mergeQuotes(fileWith(1), [quote({ priceUsd: 170, amount: 170 })], NOW)
    expect(cheaper.changes[0]).toMatchObject({ kind: 'changed', from: 180, to: 170 })
    expect(cheaper.file.entries['amd-ryzen-5-7600']?.changedAt).toBe(NOW.toISOString())
    const oos = mergeQuotes(fileWith(1), [quote({ availability: 'out-of-stock' })], NOW)
    expect(oos.file.entries['amd-ryzen-5-7600']).toMatchObject({
      availability: 'out-of-stock',
      priceUsd: 180,
    })
  })

  it('leaves parts without a validated quote exactly as they were', () => {
    const previous = fileWith(3)
    const result = mergeQuotes(
      previous,
      [quote({ catalogId: 'corsair-rm750e', priceUsd: 100, amount: 100 })],
      NOW,
    )
    expect(result.file.entries['amd-ryzen-5-7600']).toBe(previous.entries['amd-ryzen-5-7600'])
    expect(Object.keys(result.file.entries)).toEqual(['amd-ryzen-5-7600', 'corsair-rm750e'])
  })

  it('returns the previous file untouched when there are no quotes at all', () => {
    const previous = fileWith(20)
    const result = mergeQuotes(previous, [], NOW)
    expect(result.dirty).toBe(false)
    expect(result.file).toBe(previous)
  })

  it('prefers an automatic quote over a manual one', () => {
    const manual = quote({
      origin: 'manual',
      matchedBy: 'manual',
      sourceId: 'manual',
      priceUsd: 150,
      amount: 150,
      priority: 99,
    })
    const result = mergeQuotes(emptyPriceFile(), [manual, quote()], NOW)
    expect(result.file.entries['amd-ryzen-5-7600']).toMatchObject({ priceUsd: 180, origin: 'feed' })
  })

  it('uses a manual price as a fallback and stamps it with the day it was checked', () => {
    const manual = quote({
      origin: 'manual',
      matchedBy: 'manual',
      sourceId: 'manual',
      observedAt: '2026-12-05T00:00:00.000Z',
    })
    const result = mergeQuotes(emptyPriceFile(), [manual], NOW)
    expect(result.file.entries['amd-ryzen-5-7600']).toMatchObject({
      origin: 'manual',
      checkedAt: '2026-12-05T00:00:00.000Z',
    })
  })

  it('never rolls a newer stored price back to an older manual one', () => {
    const previous = fileWith(1)
    const manual = quote({
      origin: 'manual',
      matchedBy: 'manual',
      sourceId: 'manual',
      priceUsd: 100,
      amount: 100,
      observedAt: daysAgo(10),
    })
    const result = mergeQuotes(previous, [manual], NOW)
    expect(result.dirty).toBe(false)
    expect(result.file.entries['amd-ryzen-5-7600']?.priceUsd).toBe(180)
  })
})

describe('pickBest', () => {
  it('prefers in-stock, then source priority, then the lower price', () => {
    const oos = quote({ sourceId: 'a', availability: 'out-of-stock', priceUsd: 100, priority: 0 })
    const stock2 = quote({ sourceId: 'b', priceUsd: 190, priority: 1 })
    const stock1 = quote({ sourceId: 'c', priceUsd: 195, priority: 0 })
    expect(pickBest([oos, stock2, stock1])?.sourceId).toBe('c')
    expect(pickBest([oos])?.sourceId).toBe('a')
    expect(pickBest([])).toBeUndefined()
  })
})
