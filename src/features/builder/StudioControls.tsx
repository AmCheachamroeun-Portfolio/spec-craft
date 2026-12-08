import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import {
  DEFAULT_COOLING,
  DEFAULT_PRESENTATION,
  globalLight,
  LIGHTING_PALETTES,
  lightingPreset,
  type LightingPresetKey,
} from '@/features/build/customization'
import {
  BACKGROUNDS,
  lightingProfileSchema,
  RGB_EFFECTS,
  type AppearanceStudio,
  type LightingProfile,
} from '@/features/build/types'
import { readVersioned, STORAGE_KEYS, writeVersioned } from '@/lib/storage'
import { uid } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { Field, Select, TextInput } from '@/shared/ui/field'
import { Slider } from '@/shared/ui/slider'
import { notify } from '@/shared/ui/toast'
import { useBuild } from '@/stores/build'
import { usePaletteMemory } from '@/stores/recentColors'
import { useView } from '@/stores/view'

export function updateStudio(update: (studio: AppearanceStudio) => AppearanceStudio) {
  useBuild
    .getState()
    .setAppearance((appearance) => ({ ...appearance, studio: update(appearance.studio ?? {}) }))
}

export function setAppearancePanel(panel: NonNullable<AppearanceStudio['sidePanel']>) {
  const view = useView.getState()
  if (view.mode === 'assembled' && !view.assembly.active) {
    updateStudio((studio) => ({ ...studio, sidePanel: panel }))
  } else {
    view.setPanel(panel)
  }
}

export function Toggle({
  children,
  checked,
  onChange,
}: {
  children: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-8 items-center justify-between gap-3 text-[13px]">
      <span>{children}</span>
      <input
        type="checkbox"
        className="size-4 shrink-0 accent-[var(--accent-strong)]"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
    </label>
  )
}

export function ColorControl({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (color: string) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const [draft, setDraft] = useState<string | null>(null)
  const invalid = draft !== null && !/^#[a-f0-9]{6}$/i.test(draft)
  const picker = useRef<HTMLInputElement>(null)
  const recent = usePaletteMemory((state) => state.recent)
  const remember = usePaletteMemory((state) => state.remember)
  // Dragging inside the native picker fires many input events; the finished colour is the one worth keeping.
  useEffect(() => {
    const input = picker.current
    if (!input) return
    const done = () => remember(input.value)
    input.addEventListener('change', done)
    return () => input.removeEventListener('change', done)
  }, [remember])
  return (
    <div className="grid grid-cols-[32px_minmax(0,1fr)] items-center gap-x-2 gap-y-1">
      <label htmlFor={id} className="col-span-2 text-xs font-medium text-fg-muted">
        {label}
      </label>
      <input
        ref={picker}
        type="color"
        aria-label={t('studio.colorPicker', { label })}
        value={value}
        onChange={(event) => {
          setDraft(null)
          onChange(event.currentTarget.value)
        }}
        className="size-8 cursor-pointer rounded-control border border-line bg-surface-2 p-0.5 pointer-coarse:size-10"
      />
      <TextInput
        className="font-mono uppercase"
        id={id}
        maxLength={7}
        spellCheck={false}
        value={draft ?? value}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(event) => {
          const next = event.currentTarget.value
          setDraft(next)
          if (/^#[a-f0-9]{6}$/i.test(next)) onChange(next.toLowerCase())
        }}
        onBlur={() => {
          if (!invalid) {
            if (draft) remember(draft)
            setDraft(null)
          }
        }}
      />
      {invalid ? (
        <p id={`${id}-error`} className="col-span-2 text-xs text-warn">
          {t('studio.hexError')}
        </p>
      ) : null}
      {recent.length > 0 ? (
        <div className="col-span-2 flex flex-wrap gap-1" role="group" aria-label={t('studio.recentColors')}>
          {recent.map((color) => (
            <button
              key={color}
              type="button"
              className="size-5 rounded-full border border-line-strong aria-pressed:ring-2 aria-pressed:ring-accent-strong"
              style={{ background: color }}
              aria-label={color.toUpperCase()}
              aria-pressed={color === value.toLowerCase()}
              onClick={() => {
                setDraft(null)
                onChange(color)
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function Percent({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 5,
  disabled,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
}) {
  return (
    <Slider
      label={label}
      value={Math.round(value * 100)}
      valueLabel={`${Math.round(value * 100)}%`}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onChange={(next) => onChange(next / 100)}
    />
  )
}

export function LightingEditor({
  profile,
  onChange,
  fixed = false,
}: {
  profile: LightingProfile
  onChange: (profile: LightingProfile) => void
  fixed?: boolean
}) {
  const { t } = useTranslation()
  const sequence = ['cycle', 'wave', 'gradient'].includes(profile.effect)
  const animated = !['static', 'off', 'gradient'].includes(profile.effect)
  const directional = ['rainbow', 'cycle', 'wave', 'gradient'].includes(profile.effect)
  const effects = fixed
    ? RGB_EFFECTS.filter((effect) => ['static', 'off'].includes(effect))
    : RGB_EFFECTS
  return (
    <div className="space-y-3">
      <Field label={t('look.effect')}>
        {(id) => (
          <Select
            id={id}
            value={fixed && !effects.includes(profile.effect) ? 'static' : profile.effect}
            onChange={(event) =>
              onChange({
                ...profile,
                effect: event.currentTarget.value as LightingProfile['effect'],
              })
            }
          >
            {effects.map((effect) => (
              <option key={effect} value={effect}>
                {t(`look.effects.${effect}`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Percent
        label={t('look.intensity')}
        value={profile.brightness}
        disabled={profile.effect === 'off'}
        onChange={(brightness) => onChange({ ...profile, brightness })}
      />
      {animated && !fixed ? (
        <Percent
          label={t('studio.animationSpeed')}
          value={profile.speed}
          min={20}
          max={200}
          step={10}
          onChange={(speed) => onChange({ ...profile, speed })}
        />
      ) : null}
      {directional && !fixed ? (
        <Toggle
          checked={Boolean(profile.reverse)}
          onChange={(reverse) => onChange({ ...profile, reverse })}
        >
          {t('studio.reverse')}
        </Toggle>
      ) : null}
      {!fixed && profile.effect !== 'off' && profile.effect !== 'rainbow' ? (
        <div className="grid grid-cols-2 gap-2">
          {profile.palette.slice(0, sequence ? 4 : 1).map((color, index) => (
            <ColorControl
              key={index}
              label={t('studio.paletteColor', { index: index + 1 })}
              value={color}
              onChange={(value) =>
                onChange({
                  ...profile,
                  palette: profile.palette.map((entry, i) => (i === index ? value : entry)),
                })
              }
            />
          ))}
          {sequence ? (
            <div className="col-span-2 flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={profile.palette.length >= 4}
                onClick={() => onChange({ ...profile, palette: [...profile.palette, '#ffffff'] })}
              >
                {t('studio.addColor')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={profile.palette.length <= 1}
                onClick={() => onChange({ ...profile, palette: profile.palette.slice(0, -1) })}
              >
                {t('studio.removeColor')}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

const presetSchema = z
  .array(
    z.object({ id: z.string(), name: z.string().min(1).max(48), profile: lightingProfileSchema }),
  )
  .max(24)
type CustomPreset = z.infer<typeof presetSchema>[number]

export function LightingPresets({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  const [presets, setPresets] = useState<CustomPreset[]>(() => {
    const stored = readVersioned(STORAGE_KEYS.lightingPresets, presetSchema, 1)
    return stored.status === 'ok' ? stored.data : []
  })
  const [selection, setSelection] = useState('')
  const [name, setName] = useState('')
  const selected = presets.find((preset) => preset.id === selection)
  const favorites = usePaletteMemory((state) => state.favorites)
  const toggleFavorite = usePaletteMemory((state) => state.toggleFavorite)
  const builtIn = Object.keys(LIGHTING_PALETTES) as LightingPresetKey[]
  const favoriteBuiltIn = builtIn.filter((key) => favorites.includes(key))
  const favoriteCustom = presets.filter((preset) => favorites.includes(preset.id))
  const applyKey = (key: string) => {
    setSelection(key)
    const custom = presets.find((preset) => preset.id === key)
    setName(custom?.name ?? '')
    if (custom) apply(custom.profile)
    else if (Object.hasOwn(LIGHTING_PALETTES, key)) apply(lightingPreset(key as LightingPresetKey))
  }
  const swatch = (palette: readonly string[]) =>
    palette.length > 1 ? `linear-gradient(135deg, ${palette.join(', ')})` : (palette[0] ?? '#ffffff')

  const apply = (profile: LightingProfile) =>
    updateStudio((studio) => ({
      ...studio,
      global: profile,
      enabled: profile.effect !== 'off',
      synchronized: true,
    }))
  function save(next: CustomPreset[]) {
    const result = writeVersioned(STORAGE_KEYS.lightingPresets, 1, next)
    if (!result.ok) {
      notify(t('settings.storageError'), 'error')
      return false
    }
    setPresets(next)
    return true
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('studio.lightingPreset')}>
        {builtIn.map((key) => (
          <button
            key={key}
            type="button"
            title={t(`studio.presets.${key}`)}
            aria-label={t(`studio.presets.${key}`)}
            aria-pressed={selection === key}
            className="size-6 rounded-full border border-line-strong pointer-coarse:size-9 aria-pressed:ring-2 aria-pressed:ring-accent-strong"
            style={{ background: swatch(LIGHTING_PALETTES[key]) }}
            onClick={() => applyKey(key)}
          />
        ))}
      </div>
      <Field label={t('studio.lightingPreset')}>
        {(id) => (
          <Select id={id} value={selection} onChange={(event) => applyKey(event.currentTarget.value)}>
            <option value="">{t('studio.selectPreset')}</option>
            {favoriteBuiltIn.length + favoriteCustom.length > 0 ? (
              <optgroup label={t('studio.favoritePresets')}>
                {favoriteBuiltIn.map((key) => (
                  <option key={`fav-${key}`} value={key}>
                    {t(`studio.presets.${key}`)}
                  </option>
                ))}
                {favoriteCustom.map((preset) => (
                  <option key={`fav-${preset.id}`} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            <optgroup label={t('studio.allPresets')}>
              {builtIn.map((key) => (
                <option key={key} value={key}>
                  {t(`studio.presets.${key}`)}
                </option>
              ))}
              {presets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.name}
                </option>
              ))}
            </optgroup>
          </Select>
        )}
      </Field>
      {selection ? (
        <Button size="sm" variant="ghost" onClick={() => toggleFavorite(selection)}>
          {t(favorites.includes(selection) ? 'studio.unfavoritePreset' : 'studio.favoritePreset')}
        </Button>
      ) : null}
      {!compact ? (
        <details className="text-[13px]">
          <summary className="cursor-pointer text-fg-muted">{t('studio.managePresets')}</summary>
          <Field className="mt-2" label={t('studio.presetName')}>
            {(id) => (
              <TextInput
                id={id}
                maxLength={48}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            )}
          </Field>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button
              size="sm"
              disabled={!name.trim() || presets.length >= 24}
              onClick={() => {
                const preset = {
                  id: uid(),
                  name: name.trim(),
                  profile: structuredClone(globalLight(useBuild.getState().build.appearance)),
                }
                if (save([...presets, preset])) setSelection(preset.id)
              }}
            >
              {t('studio.savePreset')}
            </Button>
            {selected ? (
              <>
                <Button
                  size="sm"
                  disabled={!name.trim()}
                  onClick={() =>
                    save(
                      presets.map((preset) =>
                        preset.id === selected.id ? { ...preset, name: name.trim() } : preset,
                      ),
                    )
                  }
                >
                  {t('builds.rename')}
                </Button>
                <Button
                  size="sm"
                  disabled={presets.length >= 24}
                  onClick={() => {
                    const copy = {
                      ...selected,
                      id: uid(),
                      name: `${selected.name} ${t('studio.copySuffix')}`.slice(0, 48),
                    }
                    if (save([...presets, copy])) {
                      setSelection(copy.id)
                      setName(copy.name)
                    }
                  }}
                >
                  {t('builds.duplicate')}
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    if (save(presets.filter((preset) => preset.id !== selected.id))) {
                      setSelection('')
                      setName('')
                    }
                  }}
                >
                  {t('builds.delete')}
                </Button>
              </>
            ) : null}
          </div>
        </details>
      ) : null}
    </div>
  )
}

export function StudioSettings({ showcase = false }: { showcase?: boolean }) {
  const { t } = useTranslation()
  const appearance = useBuild((state) => state.build.appearance)
  const presentation = appearance.studio?.presentation ?? DEFAULT_PRESENTATION
  const cooling = appearance.studio?.cooling ?? DEFAULT_COOLING
  const panel = presentation.panel ?? appearance.studio?.sidePanel ?? 'glass'
  const patch = (value: Partial<typeof presentation>) =>
    updateStudio((studio) => ({
      ...studio,
      presentation: { ...(studio.presentation ?? DEFAULT_PRESENTATION), ...value },
    }))
  return (
    <div className="space-y-3">
      <Field label={t('look.background')}>
        {(id) => (
          <Select
            id={id}
            value={appearance.background}
            onChange={(event) => {
              const background = BACKGROUNDS.find((option) => option === event.currentTarget.value)
              if (background) useBuild.getState().setAppearance((a) => ({ ...a, background }))
            }}
          >
            {BACKGROUNDS.map((value) => (
              <option key={value} value={value}>
                {t(`look.backgrounds.${value}`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Toggle checked={presentation.floor} onChange={(floor) => patch({ floor })}>
        {t('studio.floor')}
      </Toggle>
      <Toggle checked={presentation.rotate} onChange={(rotate) => patch({ rotate })}>
        {t('studio.turntable')}
      </Toggle>
      {presentation.rotate ? (
        <>
          <Percent
            label={t('studio.rotationSpeed')}
            value={presentation.speed}
            min={20}
            max={200}
            step={10}
            onChange={(speed) => patch({ speed })}
          />
          <Toggle checked={presentation.reverse} onChange={(reverse) => patch({ reverse })}>
            {t('studio.reverse')}
          </Toggle>
        </>
      ) : null}
      {showcase ? (
        <>
          <Toggle
            checked={panel !== 'off'}
            onChange={(visible) => {
              const value = visible ? 'glass' : 'off'
              patch({ panel: value })
            }}
          >
            {t('studio.sidePanel')}
          </Toggle>
          <Toggle
            checked={appearance.studio?.cooling?.running ?? true}
            onChange={(running) =>
              updateStudio((studio) => ({ ...studio, cooling: { ...cooling, running } }))
            }
          >
            {t('studio.fanAnimation')}
          </Toggle>
          <LightingPresets compact />
          <ColorControl
            label={t('studio.globalColor')}
            value={globalLight(appearance).palette[0]!}
            onChange={(color) =>
              updateStudio((studio) => ({
                ...studio,
                synchronized: true,
                global: { ...globalLight(appearance), effect: 'static', palette: [color] },
              }))
            }
          />
          <Percent
            label={t('look.intensity')}
            value={globalLight(appearance).brightness}
            onChange={(brightness) =>
              updateStudio((studio) => ({
                ...studio,
                global: { ...globalLight(appearance), brightness },
              }))
            }
          />
        </>
      ) : null}
    </div>
  )
}
