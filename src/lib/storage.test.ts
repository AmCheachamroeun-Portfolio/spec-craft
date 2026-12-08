import { beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { readVersioned, resetStorageProbe, writeVersioned } from './storage'

const schema = z.object({ n: z.number() })
const KEY = 'speccraft:v1:test'

describe('versioned storage', () => {
  beforeEach(() => {
    localStorage.clear()
    resetStorageProbe()
  })

  it('reports empty when nothing is stored', () => {
    expect(readVersioned(KEY, schema, 1)).toEqual({ status: 'empty' })
  })

  it('round-trips valid data', () => {
    expect(writeVersioned(KEY, 1, { n: 4 })).toEqual({ ok: true })
    expect(readVersioned(KEY, schema, 1)).toEqual({ status: 'ok', data: { n: 4 } })
  })

  it('recovers from corrupt JSON and keeps the original payload under a side key', () => {
    localStorage.setItem(KEY, '{not json')
    expect(readVersioned(KEY, schema, 1)).toEqual({ status: 'recovered', reason: 'corrupt' })
    expect(localStorage.getItem(`speccraft:corrupt:${KEY}`)).toBe('{not json')
  })

  it('recovers from data that fails the schema', () => {
    writeVersioned(KEY, 1, { n: 'x' })
    expect(readVersioned(KEY, schema, 1)).toEqual({ status: 'recovered', reason: 'invalid' })
  })

  it('refuses data from a newer version rather than guessing', () => {
    writeVersioned(KEY, 5, { n: 1 })
    expect(readVersioned(KEY, schema, 1)).toEqual({ status: 'recovered', reason: 'newer' })
  })

  it('runs migrations in order', () => {
    writeVersioned(KEY, 1, { old: 7 })
    const result = readVersioned(KEY, schema, 2, { 1: (d) => ({ n: (d as { old: number }).old }) })
    expect(result).toEqual({ status: 'ok', data: { n: 7 } })
  })

  it('recovers when a migration is missing', () => {
    writeVersioned(KEY, 1, { n: 1 })
    expect(readVersioned(KEY, schema, 3)).toEqual({ status: 'recovered', reason: 'invalid' })
  })
})
