import { describe, expect, it } from 'vitest'
import { evaluateBuild } from '@/features/compat/engine'
import { buildFromPreset, PRESETS } from '@/features/presets/presets'
import { buildSchema } from '@/features/build/types'

describe('presets', () => {
  it.each(PRESETS.map((p) => [p.id, p] as const))('%s is a complete, valid build with no hard conflicts', (_id, preset) => {
    const build = buildFromPreset(preset)
    expect(buildSchema.safeParse(build).success).toBe(true)
    const report = evaluateBuild(build, 20)
    const blocking = report.issues.filter((i) => i.severity === 'incompatible' || i.severity === 'incomplete')
    expect(blocking).toEqual([])
    expect(report.completion.filled).toBe(report.completion.total)
  })
})
