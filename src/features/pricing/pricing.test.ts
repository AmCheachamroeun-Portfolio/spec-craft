import { describe, expect, it } from 'vitest'
import {
  displayToUsd, formatMoney, roundCents, summarizePrices, unitPrice, usdToDisplay,
} from './pricing'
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
})
