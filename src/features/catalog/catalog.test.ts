import { describe, expect, it } from 'vitest'
import { catalog, rawCatalogFiles, validateCatalog } from './catalog'
import { CATEGORIES, manufacturersSchema } from './schemas'
import manufacturers from './data/manufacturers.json'

const clone = <T,>(value: T): T => structuredClone(value)

describe('catalog', () => {
  it('validates and covers every category', () => {
    for (const category of CATEGORIES) expect(catalog.byCategory[category].length).toBeGreaterThan(0)
  })

  it('has unique ids and a resolvable reference link for every item', () => {
    const ids = catalog.items.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const item of catalog.items) {
      expect(item.referenceUrl).toMatch(/^https:\/\//)
      expect(['product', 'manufacturer']).toContain(item.referenceUrlKind)
    }
  })

  it('never claims a price was verified without a source date', () => {
    for (const item of catalog.items) {
      const { amountUsd, status, referenceDate } = item.price
      expect(amountUsd === null || amountUsd >= 0).toBe(true)
      if (status === 'verified') expect(referenceDate).not.toBeNull()
      if (referenceDate === null) expect(status).toBe('illustrative')
    }
  })

  it('references only manufacturers that exist in the manufacturer table', () => {
    for (const item of catalog.items) expect(Object.keys(manufacturers)).toContain(item.manufacturer)
  })

  it('rejects duplicate ids', () => {
    const files = clone(rawCatalogFiles)
    const cases = (files.files['cases.json'] as { items: unknown[] }).items
    cases.push(clone(cases[0]))
    const result = validateCatalog(files)
    expect(result.catalog).toBeNull()
    expect(result.errors.join('\n')).toMatch(/duplicate id/)
  })

  it('rejects an item that fails the schema', () => {
    const files = clone(rawCatalogFiles)
    const cpus = (files.files['cpus.json'] as { items: Record<string, unknown>[] }).items
    cpus[0] = { ...cpus[0], cores: -4 }
    const result = validateCatalog(files)
    expect(result.catalog).toBeNull()
    expect(result.errors.length).toBeGreaterThan(0)
  })

  it('rejects a CPU whose max power is below its TDP', () => {
    const files = clone(rawCatalogFiles)
    const cpus = (files.files['cpus.json'] as { items: Record<string, unknown>[] }).items
    cpus[0] = { ...cpus[0], maxPowerW: 1 }
    expect(validateCatalog(files).errors.join('\n')).toMatch(/maxPowerW is below tdpW/)
  })

  it('rejects an NVMe drive with a SATA form factor', () => {
    const files = clone(rawCatalogFiles)
    const items = (files.files['storage.json'] as { items: Record<string, unknown>[] }).items
    const nvmeIndex = items.findIndex((i) => i.interface === 'nvme')
    items[nvmeIndex] = { ...items[nvmeIndex], formFactor: '2.5' }
    expect(validateCatalog(files).errors.join('\n')).toMatch(/NVMe drives must use/)
  })

  it('reports malformed manufacturer data instead of throwing', () => {
    const result = validateCatalog({ files: {}, manufacturers: 'nope' })
    expect(result.catalog).toBeNull()
  })

  it('mounts every AIO cooler on the radiator model builder', () => {
    for (const cooler of catalog.byCategory.cooler) {
      if (cooler.coolerType === 'aio') expect(cooler.model.builder).toBe('aio-radiator')
    }
  })
})

describe('link safety', () => {
  it('rejects non-web product and source links on custom parts', async () => {
    const { saveCustomItem, catalog: bundled } = await import('./catalog')
    const base = JSON.parse(JSON.stringify(bundled.byCategory.fan[0])) as Record<string, unknown>
    delete base.referenceUrl
    delete base.referenceUrlKind
    const attempt = (changes: Record<string, unknown>, suffix: string) =>
      saveCustomItem({ ...base, id: `custom-link-${suffix}`, ...changes })
    expect(attempt({ productUrl: 'javascript:alert(1)' }, 'js').ok).toBe(false)
    expect(attempt({ productUrl: 'data:text/html,hi' }, 'data').ok).toBe(false)
    expect(attempt({ productUrl: 'https://example.com/fan' }, 'https').ok).toBe(true)
  })
})

describe('manufacturer links', () => {
  it('accept only http(s) websites, like product and source links', () => {
    expect(manufacturersSchema.safeParse(manufacturers).success).toBe(true)
    expect(manufacturersSchema.safeParse({ acme: { website: 'javascript:alert(1)' } }).success).toBe(false)
    expect(manufacturersSchema.safeParse({ acme: { website: 'data:text/html,hi' } }).success).toBe(false)
    expect(manufacturersSchema.safeParse({ acme: { website: 'https://example.com' } }).success).toBe(true)
  })
})
