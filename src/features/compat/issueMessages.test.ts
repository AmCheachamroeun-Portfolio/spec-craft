import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { evaluateBuild } from './engine'
import en from '@/i18n/locales/en.json'
import km from '@/i18n/locales/km.json'
import { getItem, saveCustomItem } from '@/features/catalog/catalog'
import { assemble, need } from '@/test-helpers'
import { installItem } from '@/features/build/model'

/**
 * Regression: the "tight fit" warnings for graphics cards and air coolers showed a literal
 * "{{case}}" in the picker, because the engine did not pass the case name to the message.
 */
const source = readFileSync(resolve(process.cwd(), 'src/features/compat/engine.ts'), 'utf8')
const calls = [
  ...source.matchAll(
    /issue\(\s*'[^']+',\s*'[^']+',\s*\[[^\]]*\],\s*'compat\.(\w+)'(?:,\s*\{([^}]*)\})?/g,
  ),
]

describe('compatibility messages receive every parameter they use', () => {
  it('finds the engine issue calls (guards the parser below)', () => {
    expect(calls.length).toBeGreaterThan(30)
  })

  for (const [, key, body = ''] of calls) {
    const supplied = body
      .split(',')
      .map((entry) => entry.trim().split(':')[0]?.trim())
      .filter(Boolean)
    for (const [locale, messages] of [
      ['en', en],
      ['km', km],
    ] as const) {
      it(`${locale}: compat.${key} has no unfilled placeholder`, () => {
        const text = (messages.compat as unknown as Record<string, string>)[key as string]
        expect(text, `missing ${locale} text for compat.${key}`).toBeTypeOf('string')
        const used = [...text!.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1])
        expect(used.filter((name) => !supplied.includes(name!))).toEqual([])
      })
    }
  }
})

describe('millimetre margins in warnings', () => {
  it('rounds a decimal graphics card margin to one decimal', () => {
    const pcCase = need('case', 'corsair-4000d-airflow')
    const base = JSON.parse(JSON.stringify(need('gpu', 'nvidia-geforce-rtx-4060-ti-fe'))) as Record<
      string,
      unknown
    >
    delete base.referenceUrl
    delete base.referenceUrlKind
    const saved = saveCustomItem({
      ...base,
      id: 'custom-margin-rounding',
      name: 'Margin rounding card',
      lengthMm: 357.6,
      dimensionBasis: 'partner-listed',
    })
    if (!saved.ok) throw new Error(saved.errors.join('; '))
    const gpu = getItem('gpu', 'custom-margin-rounding')!
    const report = evaluateBuild(
      installItem(
        assemble({ case: 'corsair-4000d-airflow', motherboard: 'msi-pro-b650m-a-wifi' }),
        gpu,
      ),
      20,
    )
    const tight = report.issues.find((i) => i.messageKey === 'compat.gpuTight')
    expect(pcCase.maxGpuLengthMm).toBe(360)
    expect(tight?.params.margin).toBe(2.4)
    expect(tight?.params.case).toBe(pcCase.name)
  })
})
