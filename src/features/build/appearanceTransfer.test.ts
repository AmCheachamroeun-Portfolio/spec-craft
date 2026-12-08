import { describe, expect, it } from 'vitest'
import { need } from '@/test-helpers'
import { copyCompatibleAppearance, lightingPreset } from './customization'
import { createEmptyBuild, installItem, setFan } from './model'
import type { Appearance, DisplaySettings } from './types'
import { appearanceSchema } from './types'

const display = (over: Partial<DisplaySettings> = {}): DisplaySettings => ({
  enabled: true,
  mode: 'text',
  text: 'Hi',
  background: '#000000',
  color: '#ffffff',
  brightness: 0.5,
  ...over,
})

const rgbFan = need('fan', 'lian-li-uni-fan-sl120-v2')
const plainFan = need('fan', 'arctic-p12-pwm')

describe('appearance transfer', () => {
  it('keeps the destination AIO display and its image when the copied appearance has no studio settings', () => {
    const destination = createEmptyBuild('Dest')
    destination.appearance.studio = { display: display({ mode: 'image', imageId: 'lcd-dest-1' }) }
    const source = createEmptyBuild('Src').appearance
    expect(source.studio).toBeUndefined()
    const pasted = copyCompatibleAppearance(source, destination)
    expect(pasted.studio?.display?.imageId).toBe('lcd-dest-1')
    expect(pasted.caseColor).toBe(source.caseColor)
  })

  it('keeps the destination AIO display when the copied studio settings have other sections but no display', () => {
    const destination = createEmptyBuild('Dest')
    destination.appearance.studio = {
      display: display({ mode: 'image', imageId: 'lcd-dest-2', text: 'Mine' }),
    }
    const source = createEmptyBuild('Src').appearance
    source.studio = { cooling: { running: true, speed: 0.4 } }
    const pasted = copyCompatibleAppearance(source, destination)
    expect(pasted.studio?.cooling?.speed).toBe(0.4)
    expect(pasted.studio?.display?.imageId).toBe('lcd-dest-2')
    expect(pasted.studio?.display?.text).toBe('Mine')
    // The pasted display is a copy, not the destination's own object.
    expect(pasted.studio?.display).not.toBe(destination.appearance.studio.display)
  })

  it('never copies the source image: an image mode falls back to the clock when the destination has none', () => {
    const source = createEmptyBuild('Src').appearance
    source.studio = { display: display({ mode: 'image', imageId: 'lcd-src-1' }) }
    const none = copyCompatibleAppearance(source, createEmptyBuild('Dest'))
    expect(none.studio?.display?.imageId).toBeUndefined()
    expect(none.studio?.display?.mode).toBe('clock')
    const destination = createEmptyBuild('Dest')
    destination.appearance.studio = { display: display({ mode: 'image', imageId: 'lcd-dest-1' }) }
    const own = copyCompatibleAppearance(source, destination)
    expect(own.studio?.display?.imageId).toBe('lcd-dest-1')
    expect(own.studio?.display?.mode).toBe('image')
  })

  it('does not change hardware, prices or identity, because it only returns an appearance', () => {
    const destination = installItem(createEmptyBuild('Dest'), need('cpu', 'amd-ryzen-5-7600'))
    const before = JSON.stringify({ ...destination, appearance: undefined })
    const source = createEmptyBuild('Src').appearance
    source.caseColor = '#abcdef'
    copyCompatibleAppearance(source, destination)
    expect(JSON.stringify({ ...destination, appearance: undefined })).toBe(before)
  })

  it('drops per-fan settings for fans the destination does not have, and keeps matching ones', () => {
    const source = setFan(setFan(createEmptyBuild('Src'), 'front-0', rgbFan), 'front-1', rgbFan)
    source.appearance.rgb.fanOverrides = { 'front-0': '#ff0000', 'front-1': '#00ff00' }
    source.appearance.studio = {
      cooling: {
        running: true,
        speed: 0.5,
        individual: {
          'fan:front-0': { partId: rgbFan.id, speed: 0.3 },
          'fan:front-1': { partId: rgbFan.id, speed: 0.9 },
        },
      },
    }
    const destination = setFan(createEmptyBuild('Dest'), 'front-0', rgbFan)
    const pasted = copyCompatibleAppearance(source.appearance, destination)
    expect(pasted.rgb.fanOverrides).toEqual({ 'front-0': '#ff0000' })
    expect(Object.keys(pasted.studio?.cooling?.individual ?? {})).toEqual(['fan:front-0'])
    expect(pasted.studio?.cooling?.running).toBe(true)
  })

  it('drops zone lighting that belongs to a different part, even in the same slot', () => {
    const source = setFan(createEmptyBuild('Src'), 'front-0', rgbFan)
    source.appearance.studio = {
      zones: {
        'fan:front-0/side-strip': { partId: rgbFan.id, profile: lightingPreset('crimson') },
      },
    }
    const same = copyCompatibleAppearance(
      source.appearance,
      setFan(createEmptyBuild('A'), 'front-0', rgbFan),
    )
    expect(Object.keys(same.studio?.zones ?? {})).toEqual(['fan:front-0/side-strip'])
    const different = copyCompatibleAppearance(
      source.appearance,
      setFan(createEmptyBuild('B'), 'front-0', plainFan),
    )
    expect(different.studio?.zones).toEqual({})
  })

  it('always produces an appearance that passes the build schema', () => {
    const source: Appearance = createEmptyBuild('Src').appearance
    source.studio = {
      display: display(),
      cables: {
        visible: true,
        primary: '#111111',
        accent: '#222222',
        combs: false,
        glow: true,
        glowColor: '#33ccff',
      },
    }
    const pasted = copyCompatibleAppearance(source, createEmptyBuild('Dest'))
    expect(appearanceSchema.safeParse(pasted).success).toBe(true)
  })

  it('does not share nested objects with the source', () => {
    const source = createEmptyBuild('Src').appearance
    source.studio = { display: display() }
    const pasted = copyCompatibleAppearance(source, createEmptyBuild('Dest'))
    pasted.studio!.display!.text = 'changed'
    expect(source.studio.display!.text).toBe('Hi')
  })
})
