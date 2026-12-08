import { describe, expect, it } from 'vitest'
import {
  decodeShare, encodeShare, MAX_IMPORT_BYTES, parseBuildJson, toExportJson,
} from './serialize'
import { toCsv, type ExportReport } from './report'
import { assemble } from '@/test-helpers'
import { downloadName } from './report'

const build = assemble({
  case: 'corsair-4000d-airflow',
  motherboard: 'msi-pro-b650m-a-wifi',
  cpu: 'amd-ryzen-5-7600',
  ram: ['kingston-fury-beast-32gb-ddr5-5600'],
})

describe('import / export', () => {
  it('round-trips a build through JSON with a fresh id', () => {
    const result = parseBuildJson(toExportJson(build))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.build.id).not.toBe(build.id)
    expect(result.build.cpuId).toBe(build.cpuId)
    expect(result.dropped).toEqual([])
  })

  it('rejects non-JSON, foreign files, newer schemas and oversized input', () => {
    expect(parseBuildJson('hello')).toEqual({ ok: false, error: 'notJson' })
    expect(parseBuildJson('{"app":"other"}')).toEqual({ ok: false, error: 'wrongFormat' })
    expect(parseBuildJson('[]')).toEqual({ ok: false, error: 'wrongFormat' })
    expect(parseBuildJson(JSON.stringify({ app: 'speccraft', schema: 99, build: {} }))).toEqual({ ok: false, error: 'newerVersion' })
    expect(parseBuildJson('x'.repeat(MAX_IMPORT_BYTES + 1))).toEqual({ ok: false, error: 'tooLarge' })
    expect(parseBuildJson(JSON.stringify({ app: 'speccraft', schema: 1, build: { name: 1 } }))).toEqual({ ok: false, error: 'invalid' })
  })

  it('drops catalog ids it does not know and reports them', () => {
    const tampered = JSON.parse(toExportJson(build))
    tampered.build.cpuId = 'made-up-cpu'
    const result = parseBuildJson(JSON.stringify(tampered))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.build.cpuId).toBeNull()
    expect(result.dropped).toContain('made-up-cpu')
  })

  it('strips control characters from imported names', () => {
    const tampered = JSON.parse(toExportJson(build))
    tampered.build.name = 'Bad\u0000\u0007 name'
    const result = parseBuildJson(JSON.stringify(tampered))
    expect(result.ok && result.build.name).toBe('Bad name')
  })

  it('round-trips a share link without ids or price overrides', () => {
    const encoded = encodeShare({ ...build, priceOverrides: { a: 5 } })
    expect(encoded).not.toBeNull()
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/)
    const result = decodeShare(encoded!)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.build.cpuId).toBe(build.cpuId)
    expect(result.build.priceOverrides).toEqual({})
  })

  it('rejects malformed share payloads', () => {
    expect(decodeShare('!!!').ok).toBe(false)
    expect(decodeShare('e30').ok).toBe(false)
    expect(decodeShare('a'.repeat(7000))).toEqual({ ok: false, error: 'tooLarge' })
  })

  it('neutralises spreadsheet formulas in CSV cells and quotes special characters', () => {
    const report = {
      lines: [
        { category: 'cpu', name: '=HYPERLINK("http://x")', manufacturer: 'A, B', quantity: 1, spec: '', unitUsd: 1, priceKind: 'user', subtotalUsd: 1 },
        { category: 'ram', name: '@cmd', manufacturer: '+1', quantity: 1, spec: '', unitUsd: null, priceKind: 'unknown', subtotalUsd: null },
      ],
    } as unknown as ExportReport
    const csv = toCsv(report)
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`)
    expect(csv).toContain(`'@cmd`)
    expect(csv).toContain(`'+1`)
    expect(csv).toContain('"A, B"')
  })

  it('produces safe, branded file names', () => {
    expect(downloadName('My Build / ../x', 'json')).toMatch(/^speccraft-[a-z0-9-]+\.json$/)
    expect(downloadName('My Build', 'pdf').startsWith('speccraft-')).toBe(true)
  })
})
