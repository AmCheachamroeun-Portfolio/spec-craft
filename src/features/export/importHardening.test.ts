import { describe, expect, it } from 'vitest'
import {
  decodeShare,
  encodeShare,
  MAX_IMPORT_BYTES,
  MAX_SHARE_CHARS,
  parseBuildJson,
  toExportJson,
} from './serialize'
import { assemble } from '@/test-helpers'
import { createEmptyBuild } from '@/features/build/model'

const build = assemble({
  case: 'corsair-4000d-airflow',
  motherboard: 'msi-pro-b650m-a-wifi',
  cpu: 'amd-ryzen-5-7600',
  ram: ['kingston-fury-beast-32gb-ddr5-5600'],
})

const envelope = (patch: (b: Record<string, unknown>) => void, schema: unknown = 1) => {
  const raw = JSON.parse(toExportJson(build)) as {
    app: string
    schema: unknown
    build: Record<string, unknown>
  }
  patch(raw.build)
  raw.schema = schema
  return JSON.stringify(raw)
}

describe('JSON import validation', () => {
  it('rejects schema versions that are missing, malformed or newer', () => {
    expect(parseBuildJson(envelope(() => {}, 0))).toEqual({ ok: false, error: 'invalid' })
    expect(parseBuildJson(envelope(() => {}, 1.5))).toEqual({ ok: false, error: 'newerVersion' })
    expect(parseBuildJson(envelope(() => {}, -1))).toEqual({ ok: false, error: 'invalid' })
    expect(parseBuildJson(envelope(() => {}, '1'))).toEqual({ ok: false, error: 'invalid' })
    expect(parseBuildJson(envelope(() => {}, 2))).toEqual({ ok: false, error: 'newerVersion' })
  })

  it('rejects a build with a missing required field or a wrong type', () => {
    expect(parseBuildJson(envelope((b) => delete b.coolerMount)).ok).toBe(false)
    expect(parseBuildJson(envelope((b) => (b.ramIds = 'nope'))).ok).toBe(false)
    expect(parseBuildJson(envelope((b) => (b.name = ''))).ok).toBe(false)
    expect(parseBuildJson(envelope((b) => (b.updatedAt = 'yesterday'))).ok).toBe(false)
  })

  it('rejects invalid customisation values', () => {
    const appearance = (b: Record<string, unknown>) =>
      b.appearance as { caseColor: string; rgb: { intensity: number } }
    expect(parseBuildJson(envelope((b) => (appearance(b).caseColor = 'red'))).ok).toBe(false)
    expect(parseBuildJson(envelope((b) => (appearance(b).rgb.intensity = 4))).ok).toBe(false)
  })

  it('rejects more items than a build can hold', () => {
    expect(parseBuildJson(envelope((b) => (b.ramIds = ['a', 'b', 'c', 'd', 'e']))).ok).toBe(false)
    expect(parseBuildJson(envelope((b) => (b.priceOverrides = { 'a-b': -5 }))).ok).toBe(false)
  })

  it('drops unknown catalog ids, reports them, and ignores unknown fields', () => {
    const result = parseBuildJson(
      envelope((b) => {
        b.cpuId = 'imaginary-cpu-9000'
        b.extraneous = { evil: true }
      }),
    )
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.dropped).toContain('imaginary-cpu-9000')
    expect(result.build.cpuId).toBeNull()
    expect(result.build).not.toHaveProperty('extraneous')
  })

  it('does not pollute prototypes through __proto__ or constructor keys', () => {
    const text = envelope(() => {}).replace(
      '"priceOverrides": {}',
      '"priceOverrides": {"__proto__": 5, "constructor": 1}',
    )
    parseBuildJson(text)
    const polluted = JSON.parse('{"__proto__":{"polluted":true}}') as object
    parseBuildJson(JSON.stringify({ app: 'speccraft', schema: 1, build: polluted }))
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'polluted')).toBe(false)
  })

  it('refuses input over the size limit before parsing, and survives deeply nested garbage', () => {
    expect(parseBuildJson(' '.repeat(MAX_IMPORT_BYTES + 1))).toEqual({
      ok: false,
      error: 'tooLarge',
    })
    const nested = '['.repeat(5000) + ']'.repeat(5000)
    expect(parseBuildJson(nested).ok).toBe(false)
  })

  it('fails safely for JSON that is not an object', () => {
    for (const text of ['null', '[]', '42', '"build"', '{}', '{"app":"other"}', '']) {
      const result = parseBuildJson(text)
      expect(result.ok, text).toBe(false)
    }
  })

  it('gives every import a fresh id, keeps Khmer names and strips control characters', () => {
    const named = { ...build, name: 'កុំព្យូទ័រ\u0000 ល្បែង\u202e' }
    const first = parseBuildJson(toExportJson(named))
    const second = parseBuildJson(toExportJson(named))
    expect(first.ok && second.ok).toBe(true)
    if (!first.ok || !second.ok) return
    expect(first.build.id).not.toBe(build.id)
    expect(first.build.id).not.toBe(second.build.id)
    expect(first.build.name).toContain('កុំព្យូទ័រ')
    expect(first.build.name).not.toContain('\u0000')
    expect(first.build.name).not.toContain('\u202e')
  })

  it('does not export local-only data: no image id, no ids of other builds', () => {
    const withImage = createEmptyBuild('Img')
    withImage.appearance.studio = {
      display: {
        enabled: true,
        mode: 'image',
        text: 'x',
        background: '#000000',
        color: '#ffffff',
        brightness: 0.8,
        imageId: 'lcd-secret-1',
      },
    }
    const json = toExportJson(withImage)
    expect(json).not.toContain('lcd-secret-1')
    const parsed = parseBuildJson(json)
    expect(parsed.ok && parsed.build.appearance.studio?.display?.mode).toBe('clock')
    const link = encodeShare(withImage)!
    expect(atob(link.replace(/-/g, '+').replace(/_/g, '/'))).not.toContain('lcd-secret-1')
  })
})

describe('share link validation', () => {
  it('rejects links that are too long, not base64, or not an object', () => {
    expect(decodeShare('A'.repeat(MAX_SHARE_CHARS + 1))).toEqual({ ok: false, error: 'tooLarge' })
    expect(decodeShare('***not base64***').ok).toBe(false)
    expect(decodeShare('bnVsbA').ok).toBe(false) // "null"
    expect(decodeShare('').ok).toBe(false)
  })

  it('round-trips a Khmer name and never trusts ids or timestamps in the payload', () => {
    const named = { ...build, name: 'កុំព្យូទ័រ' }
    const link = encodeShare(named)!
    const decoded = decodeShare(link)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.build.name).toBe('កុំព្យូទ័រ')
    expect(decoded.build.id).not.toBe(named.id)
    expect(decoded.build.priceOverrides).toEqual({})
  })

  it('drops catalog ids it does not know when decoding a link', () => {
    const encode = (value: unknown) =>
      btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const { id: _id, createdAt: _c, updatedAt: _u, priceOverrides: _p, ...rest } = build
    void _id
    void _c
    void _u
    void _p
    const decoded = decodeShare(encode({ ...rest, gpuId: 'not-a-real-card' }))
    expect(decoded.ok).toBe(true)
    if (decoded.ok) {
      expect(decoded.build.gpuId).toBeNull()
      expect(decoded.dropped).toContain('not-a-real-card')
    }
  })

  it('rejects compact lighting that points outside its own tables', () => {
    const encode = (value: unknown) =>
      btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const { id: _id, createdAt: _c, updatedAt: _u, priceOverrides: _p, ...rest } = build
    void _id
    void _c
    void _u
    void _p
    const payload = {
      ...rest,
      appearance: { ...rest.appearance, studio: { enabled: true } },
      studioLightingV1: {
        parts: ['arctic-p12-pwm'],
        profiles: [],
        zones: [['fan:front-0/hub', 0, 3]],
      },
    }
    expect(decodeShare(encode(payload)).ok).toBe(false)
  })
})
