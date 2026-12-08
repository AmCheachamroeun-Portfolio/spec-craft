import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import en from './locales/en.json'
import km from './locales/km.json'
import { catalog } from '@/features/catalog/catalog'
import { PRESETS } from '@/features/presets/presets'
import { GUIDES, GUIDE_SECTIONS } from '@/features/guides/guides'

type Tree = { [key: string]: string | Tree }

function flatten(tree: Tree, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === 'string') out.set(prefix + key, value)
    else for (const [k, v] of flatten(value, `${prefix}${key}.`)) out.set(k, v)
  }
  return out
}

const english = flatten(en as Tree)
const khmer = flatten(km as Tree)
const placeholders = (text: string) => [...text.matchAll(/{{(\w+)}}/g)].map((m) => m[1]).sort()

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return sourceFiles(path)
    return /\.(ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [path] : []
  })
}

describe('translations', () => {
  it('Khmer has exactly the same keys as English', () => {
    expect([...khmer.keys()].sort()).toEqual([...english.keys()].sort())
  })

  it('uses the same placeholders in both languages', () => {
    for (const [key, value] of english) expect(placeholders(khmer.get(key) ?? ''), key).toEqual(placeholders(value))
  })

  it('has no empty strings', () => {
    for (const [key, value] of english) expect(value.trim(), key).not.toBe('')
    for (const [key, value] of khmer) expect(value.trim(), key).not.toBe('')
  })

  it('defines every literal key used in the source', () => {
    const missing = new Set<string>()
    for (const file of sourceFiles(join(process.cwd(), 'src'))) {
      const text = readFileSync(file, 'utf8')
      for (const match of text.matchAll(/\bt\(\s*'([^']+)'/g)) if (!english.has(match[1]!)) missing.add(`${match[1]} (${file})`)
    }
    expect([...missing]).toEqual([])
  })

  it('defines every compatibility message key emitted by the engine', () => {
    const text = readFileSync(join(process.cwd(), 'src/features/compat/engine.ts'), 'utf8')
    const keys = [...text.matchAll(/'(compat\.[A-Za-z0-9]+)'/g)].map((m) => m[1]!)
    expect(keys.length).toBeGreaterThan(20)
    for (const key of keys) expect(english.has(key), key).toBe(true)
  })

  it('covers every dynamic key family', () => {
    for (const c of ['case', 'motherboard', 'cpu', 'ram', 'storage', 'gpu', 'psu', 'cooler', 'fan', 'accessory']) expect(english.has(`categories.${c}`), c).toBe(true)
    for (const s of ['compatible', 'warning', 'incompatible', 'insufficient', 'incomplete']) expect(english.has(`status.${s}`), s).toBe(true)
    for (const g of GUIDES) {
      expect(english.has(`guides.${g.slug}.title`)).toBe(true)
      expect(english.has(`guides.${g.slug}.summary`)).toBe(true)
      for (const s of GUIDE_SECTIONS) {
        expect(english.has(`guides.${g.slug}.${s}.h`), `${g.slug}.${s}.h`).toBe(true)
        expect(english.has(`guides.${g.slug}.${s}.t`), `${g.slug}.${s}.t`).toBe(true)
      }
    }
    for (const preset of ['arctic-white', 'midnight-black', 'ice-blue', 'warm-studio', 'stealth', 'custom']) expect(english.has(`look.preset.${preset}`), preset).toBe(true)
  })

  it('has a spec label for every specification row in the catalog', () => {
    // Import lazily so the catalog is only built once for this check.
    return import('@/features/catalog/specs').then(({ specRows }) => {
      const missing = new Set<string>()
      for (const item of catalog.items) for (const row of specRows(item)) if (!english.has(`spec.${row.key}`)) missing.add(row.key)
      expect([...missing]).toEqual([])
    })
  })

  it('ships ten presets', () => {
    expect(PRESETS).toHaveLength(10)
  })
})
