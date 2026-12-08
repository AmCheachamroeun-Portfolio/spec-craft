// @vitest-environment node
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { emptyPriceFile, type PriceFile } from '../../src/features/pricing/priceSchema.ts'
import { readPriceFile, serializePriceFile, writePriceFileAtomically } from './store.ts'

const ids = new Set(['amd-ryzen-5-7600'])
const good: PriceFile = {
  ...emptyPriceFile(),
  generatedAt: '2026-12-08T00:00:00.000Z',
  lastSuccessfulRunAt: '2026-12-08T00:00:00.000Z',
  entries: {
    'amd-ryzen-5-7600': {
      priceUsd: 189,
      originalAmount: 189,
      originalCurrency: 'USD',
      availability: 'in-stock',
      sourceId: 'shop',
      sourceName: 'Shop',
      sourceUrl: 'https://shop.example/p',
      origin: 'feed',
      matchedBy: 'mpn',
      matchedName: 'AMD Ryzen 5 7600',
      checkedAt: '2026-12-08T00:00:00.000Z',
      changedAt: '2026-12-08T00:00:00.000Z',
    },
  },
}
const dir = () => mkdtempSync(join(tmpdir(), 'speccraft-prices-'))

describe('price file store', () => {
  it('writes atomically, round-trips and leaves no temp file behind', () => {
    const d = dir()
    const path = join(d, 'prices.json')
    writePriceFileAtomically(path, good, ids)
    expect(readPriceFile(path)).toEqual(good)
    expect(readFileSync(path, 'utf8').endsWith('\n')).toBe(true)
    expect(readdirSync(d)).toEqual(['prices.json'])
  })

  it('refuses invalid content and keeps the existing file byte for byte', () => {
    const d = dir()
    const path = join(d, 'prices.json')
    writePriceFileAtomically(path, good, ids)
    const before = readFileSync(path, 'utf8')
    for (const priceUsd of [0, -1, Number.NaN, null]) {
      const bad = {
        ...good,
        entries: {
          'amd-ryzen-5-7600': {
            ...good.entries['amd-ryzen-5-7600']!,
            priceUsd: priceUsd as number,
          },
        },
      }
      expect(() => writePriceFileAtomically(path, bad, ids)).toThrow()
    }
    const insecure = {
      ...good,
      entries: {
        'amd-ryzen-5-7600': {
          ...good.entries['amd-ryzen-5-7600']!,
          sourceUrl: 'javascript:alert(1)',
        },
      },
    }
    expect(() => writePriceFileAtomically(path, insecure, ids)).toThrow()
    expect(readFileSync(path, 'utf8')).toBe(before)
    expect(readdirSync(d)).toEqual(['prices.json'])
  })

  it('refuses entries for parts that are not in the hardware catalog', () => {
    const path = join(dir(), 'prices.json')
    expect(() => writePriceFileAtomically(path, good, new Set(['something-else']))).toThrow(
      /unknown catalog id/,
    )
    expect(existsSync(path)).toBe(false)
  })

  it('throws on an unreadable or invalid existing file instead of treating it as empty', () => {
    const path = join(dir(), 'prices.json')
    writeFileSync(
      path,
      '{"schemaVersion":1,"generatedAt":null,"lastSuccessfulRunAt":null,"entries":{"a":{"priceUsd":0}}}',
    )
    expect(() => readPriceFile(path)).toThrow(/invalid/)
    writeFileSync(path, 'not json')
    expect(() => readPriceFile(path)).toThrow()
  })

  it('serialises deterministically', () => {
    expect(serializePriceFile(good)).toBe(serializePriceFile(structuredClone(good)))
  })
})
