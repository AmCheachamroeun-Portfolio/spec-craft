// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { normalizeId, parseAvailability, parsePriceText, toUsd } from './normalize.ts'

describe('parsePriceText', () => {
  it('reads plain and thousands-separated amounts', () => {
    expect(parsePriceText('189')).toBe(189)
    expect(parsePriceText('189.99')).toBe(189.99)
    expect(parsePriceText('1,299.00')).toBe(1299)
    expect(parsePriceText('$1,299.50')).toBe(1299.5)
    expect(parsePriceText('USD 49.00')).toBe(49)
    expect(parsePriceText('400,000៛')).toBe(400000)
  })
  it('rejects ambiguous or non-numeric text instead of guessing', () => {
    expect(parsePriceText('1.299,00')).toBeNull()
    expect(parsePriceText('free')).toBeNull()
    expect(parsePriceText('')).toBeNull()
    expect(parsePriceText('12,34')).toBeNull()
    expect(parsePriceText('1e3')).toBeNull()
    expect(parsePriceText('-5')).toBeNull()
    expect(parsePriceText('0')).toBeNull()
    expect(parsePriceText('0.00')).toBeNull()
  })
})

describe('toUsd', () => {
  const perUsd = { USD: 1, KHR: 4000 }
  it('converts with the configured table and rounds to cents', () => {
    expect(toUsd(100, 'USD', perUsd)).toBe(100)
    expect(toUsd(400000, 'KHR', perUsd)).toBe(100)
    expect(toUsd(10000, 'khr', perUsd)).toBe(2.5)
  })
  it('refuses currencies without a configured rate or with broken input', () => {
    expect(toUsd(10, 'EUR', perUsd)).toBeNull()
    expect(toUsd(Number.NaN, 'USD', perUsd)).toBeNull()
    expect(toUsd(10, 'USD', { USD: 0 })).toBeNull()
  })
})

describe('parseAvailability', () => {
  it('understands schema.org URLs and common feed words', () => {
    expect(parseAvailability('https://schema.org/InStock')).toBe('in-stock')
    expect(parseAvailability('in_stock')).toBe('in-stock')
    expect(parseAvailability('https://schema.org/LimitedAvailability')).toBe('low-stock')
    expect(parseAvailability('sold out')).toBe('out-of-stock')
    expect(parseAvailability('PreOrder')).toBe('preorder')
    expect(parseAvailability(false)).toBe('out-of-stock')
  })
  it('falls back to unknown for anything else, including hostile strings', () => {
    expect(parseAvailability('javascript:alert(1)')).toBe('unknown')
    expect(parseAvailability(undefined)).toBe('unknown')
    expect(parseAvailability({})).toBe('unknown')
  })
})

describe('normalizeId', () => {
  it('ignores case and punctuation', () => {
    expect(normalizeId('100-100001015box')).toBe('100100001015BOX'.replace('100100', '100100'))
    expect(normalizeId(' nh-d15 ')).toBe('NHD15')
    expect(normalizeId('ab')).toBeNull()
    expect(normalizeId(null)).toBeNull()
  })
})
