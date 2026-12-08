import type { Appearance, AppearancePresetId } from './types'

type PresetBody = Omit<Appearance, 'presetId'>

const colors = (c: string) => ({ fans: c, ram: c, gpu: c, cooler: c })

/** Curated looks. Each one sets the whole appearance; "custom" is reached by editing any control. */
export const APPEARANCE_PRESETS: Record<Exclude<AppearancePresetId, 'custom'>, PresetBody> = {
  'arctic-white': {
    caseColor: '#e6e8eb',
    lighting: 'studio',
    background: 'paper',
    rgb: { effect: 'static', intensity: 0.6, colors: colors('#bfe0ff'), fanOverrides: {} },
  },
  'midnight-black': {
    caseColor: '#1a1b1e',
    lighting: 'dim',
    background: 'graphite',
    rgb: { effect: 'static', intensity: 0.55, colors: colors('#7cc4ff'), fanOverrides: {} },
  },
  'ice-blue': {
    caseColor: '#cfdde9',
    lighting: 'cool',
    background: 'slate',
    rgb: { effect: 'breathing', intensity: 0.7, colors: colors('#4cc3ff'), fanOverrides: {} },
  },
  'warm-studio': {
    caseColor: '#2a2825',
    lighting: 'warm',
    background: 'sand',
    rgb: { effect: 'static', intensity: 0.45, colors: colors('#ffb066'), fanOverrides: {} },
  },
  stealth: {
    caseColor: '#0f1012',
    lighting: 'dim',
    background: 'graphite',
    rgb: { effect: 'off', intensity: 0, colors: colors('#ffffff'), fanOverrides: {} },
  },
}

export const PRESET_ORDER = [
  'arctic-white',
  'midnight-black',
  'ice-blue',
  'warm-studio',
  'stealth',
] as const

export function presetAppearance(id: Exclude<AppearancePresetId, 'custom'>): Appearance {
  const body = APPEARANCE_PRESETS[id]
  return {
    presetId: id,
    ...body,
    rgb: { ...body.rgb, colors: { ...body.rgb.colors }, fanOverrides: {} },
  }
}

export const DEFAULT_APPEARANCE: Appearance = presetAppearance('midnight-black')
