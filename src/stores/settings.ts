import { create } from 'zustand'
import { z } from 'zod'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'
import { clampHeadroom, DEFAULT_HEADROOM_PERCENT } from '@/features/power/power'
import { DEFAULT_KHR_RATE, MAX_KHR_RATE, MIN_KHR_RATE } from '@/features/pricing/pricing'
import { clamp } from '@/lib/utils'

export const THEMES = ['system', 'light', 'dark'] as const
export const LANGUAGES = ['en', 'km'] as const
export const QUALITIES = ['auto', 'low', 'medium', 'high'] as const
export const CURRENCIES = ['USD', 'KHR'] as const

export const settingsSchema = z.object({
  theme: z.enum(THEMES),
  language: z.enum(LANGUAGES),
  quality: z.enum(QUALITIES),
  currency: z.enum(CURRENCIES),
  khrRate: z.number().finite().min(MIN_KHR_RATE).max(MAX_KHR_RATE),
  headroomPercent: z.number().finite().min(0).max(100),
  cameraFollowsSelection: z.boolean(),
})
export type Settings = z.infer<typeof settingsSchema>

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  language: 'en',
  quality: 'auto',
  currency: 'USD',
  khrRate: DEFAULT_KHR_RATE,
  headroomPercent: DEFAULT_HEADROOM_PERCENT,
  cameraFollowsSelection: true,
}

interface SettingsState extends Settings {
  /** Set when stored settings were unreadable and defaults were restored. */
  recovered: boolean
  storageError: string | null
  update: (patch: Partial<Settings>) => void
  reset: () => void
}

function detectLanguage(): Settings['language'] {
  if (typeof navigator === 'undefined') return 'en'
  return navigator.language?.toLowerCase().startsWith('km') ? 'km' : 'en'
}

function load(): { settings: Settings; recovered: boolean } {
  const result = readVersioned(STORAGE_KEYS.settings, settingsSchema, 1)
  if (result.status === 'ok') return { settings: result.data, recovered: false }
  return {
    settings: { ...DEFAULT_SETTINGS, language: detectLanguage() },
    recovered: result.status === 'recovered',
  }
}

const initial = load()

export const useSettings = create<SettingsState>()((set, get) => ({
  ...initial.settings,
  recovered: initial.recovered,
  storageError: null,
  update: (patch) => {
    const next = { ...patch }
    if (next.khrRate !== undefined) next.khrRate = clamp(next.khrRate, MIN_KHR_RATE, MAX_KHR_RATE)
    if (next.headroomPercent !== undefined) next.headroomPercent = clampHeadroom(next.headroomPercent)
    set(next)
    const state = get()
    const result = writeVersioned(STORAGE_KEYS.settings, 1, pickSettings(state))
    set({ storageError: result.ok ? null : result.error })
  },
  reset: () => {
    set({ ...DEFAULT_SETTINGS, recovered: false })
    const result = writeVersioned(STORAGE_KEYS.settings, 1, DEFAULT_SETTINGS)
    set({ storageError: result.ok ? null : result.error })
  },
}))

export function pickSettings(state: Settings): Settings {
  return {
    theme: state.theme,
    language: state.language,
    quality: state.quality,
    currency: state.currency,
    khrRate: state.khrRate,
    headroomPercent: state.headroomPercent,
    cameraFollowsSelection: state.cameraFollowsSelection,
  }
}
