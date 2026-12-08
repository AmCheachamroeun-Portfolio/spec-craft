// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fxFileSchema, manualFileSchema, parseSources, readJson } from './config.ts'
import { priceFileSchema } from '../../src/features/pricing/priceSchema.ts'
import { loadCatalogRefs } from './run.ts'

const root = resolve(fileURLToPath(import.meta.url), '../../..')
const data = (name: string) => readJson(join(root, 'data', name))

describe('configuration files', () => {
  it('the committed configuration is valid and every mapped part exists in the catalog', () => {
    const ids = new Set(loadCatalogRefs().map((item) => item.id))
    const sources = parseSources(data('price-sources.json'))
    fxFileSchema.parse(data('fx-rates.json'))
    const manual = manualFileSchema.parse(data('manual-prices.json'))
    for (const source of sources.sources)
      for (const id of Object.keys(source.products)) expect(ids.has(id), id).toBe(true)
    for (const entry of manual.entries) expect(ids.has(entry.id), entry.id).toBe(true)
    expect(
      priceFileSchema.safeParse(readJson(join(root, 'src/features/pricing/data/prices.json')))
        .success,
    ).toBe(true)
  })

  it('no source is enabled unless its permission is recorded (the shipped file enables none)', () => {
    const sources = parseSources(data('price-sources.json'))
    for (const source of sources.sources.filter((s) => s.enabled))
      expect(source.permission).toBeDefined()
    expect(sources.sources.filter((s) => s.enabled)).toHaveLength(0)
  })

  it('the example file parses, maps real catalog ids, and is entirely disabled', () => {
    const ids = new Set(loadCatalogRefs().map((item) => item.id))
    const example = parseSources(data('price-sources.example.json'))
    expect(example.sources.every((s) => !s.enabled)).toBe(true)
    for (const source of example.sources)
      for (const id of Object.keys(source.products)) expect(ids.has(id)).toBe(true)
  })

  it('refuses to enable a source without a recorded permission', () => {
    const example = data('price-sources.example.json') as { sources: Record<string, unknown>[] }
    const [first] = example.sources
    const rest = { ...first! }
    delete rest.permission
    expect(() => parseSources({ ...example, sources: [{ ...rest, enabled: true }] })).toThrow(
      /without a recorded permission/,
    )
  })

  it('refuses duplicate ids, non-https URLs and product-page sources without a page URL', () => {
    const example = data('price-sources.example.json') as { sources: Record<string, unknown>[] }
    expect(() =>
      parseSources({ ...example, sources: [example.sources[0], example.sources[0]] }),
    ).toThrow(/duplicate/)
    const insecure = { ...example.sources[0], homepage: 'http://retailer.example/' }
    expect(() => parseSources({ ...example, sources: [insecure] })).toThrow()
    const pages = example.sources[1] as { products: Record<string, object> }
    const noUrl = { ...pages, products: { 'noctua-nh-d15': { mpn: 'NH-D15' } } }
    expect(() => parseSources({ ...example, sources: [noUrl] })).toThrow(/needs a url/)
  })

  it('the hardware catalog yields one ref per part', () => {
    const refs = loadCatalogRefs()
    expect(refs.length).toBeGreaterThanOrEqual(80)
    expect(new Set(refs.map((r) => r.id)).size).toBe(refs.length)
  })
})

describe('command line', () => {
  const run = (args: string[], pricesPath?: string) =>
    spawnSync(
      process.execPath,
      [
        join(root, 'scripts/prices/run.ts'),
        ...args,
        ...(pricesPath ? ['--prices', pricesPath] : []),
      ],
      { cwd: root, encoding: 'utf8', timeout: 30_000 },
    )

  it('--check validates configuration and exits 0', () => {
    const result = run(['--check'])
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('"event":"check.ok"')
  })

  it('--dry-run with no sources makes no changes and exits 0', () => {
    const d = mkdtempSync(join(tmpdir(), 'speccraft-cli-'))
    const copy = join(d, 'prices.json')
    copyFileSync(join(root, 'src/features/pricing/data/prices.json'), copy)
    const before = readFileSync(copy, 'utf8')
    const result = run(['--dry-run'], copy)
    expect(result.status).toBe(0)
    expect(result.stdout).toContain('run.nothing-to-write')
    expect(readFileSync(copy, 'utf8')).toBe(before)
  })

  it('exits 1 and does not touch a corrupt price file', () => {
    const d = mkdtempSync(join(tmpdir(), 'speccraft-cli-'))
    const copy = join(d, 'prices.json')
    writeFileSync(
      copy,
      '{"schemaVersion":1,"generatedAt":null,"lastSuccessfulRunAt":null,"entries":{"amd-ryzen-5-7600":{"priceUsd":0}}}',
    )
    const before = readFileSync(copy, 'utf8')
    const result = run([], copy)
    expect(result.status).toBe(1)
    expect(result.stdout).toContain('run.fatal')
    expect(readFileSync(copy, 'utf8')).toBe(before)
  })

  it('rejects unknown arguments', () => {
    expect(run(['--nope']).status).toBe(1)
  })
})
