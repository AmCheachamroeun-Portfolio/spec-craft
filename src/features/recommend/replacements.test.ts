import { describe, expect, it } from 'vitest'
import { resolveParts } from '@/features/build/parts'
import { buildFromPreset, PRESETS } from '@/features/presets/presets'
import { compatibleReplacements } from './replacements'

describe('compatibleReplacements', () => {
  const build = buildFromPreset(PRESETS[0]!)
  const parts = resolveParts(build)

  it('offers other parts of the same kind and never the installed one', () => {
    const options = compatibleReplacements(build, parts.gpu!, null, 20)
    expect(options.length).toBeGreaterThan(0)
    expect(options.length).toBeLessThanOrEqual(4)
    for (const o of options) {
      expect(o.candidate.category).toBe('gpu')
      expect(o.candidate.id).not.toBe(parts.gpu!.id)
    }
  })

  it('does not offer parts for fans or unindexed multi-slot parts', () => {
    expect(compatibleReplacements(build, parts.rams[0]!, null, 20)).toEqual([])
  })

  it('does not change the build it was given', () => {
    const copy = structuredClone(build)
    compatibleReplacements(build, parts.cpu!, null, 20)
    expect(build).toEqual(copy)
  })
})
