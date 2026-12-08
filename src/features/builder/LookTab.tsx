import { useTranslation } from 'react-i18next'
import { RotateCcw } from 'lucide-react'
import { PRESET_ORDER, APPEARANCE_PRESETS } from '@/features/build/appearancePresets'
import { BACKGROUNDS, LIGHTING_PRESETS, RGB_EFFECTS, RGB_TARGETS, type RgbTarget } from '@/features/build/types'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { Section } from '@/shared/ui/section'
import { Segmented } from '@/shared/ui/segmented'
import { Slider } from '@/shared/ui/slider'
import { useBuild } from '@/stores/build'
import { useView } from '@/stores/view'

const CASE_SWATCHES = ['#1a1b1e', '#0f1012', '#2a2825', '#6b7280', '#cfdde9', '#e6e8eb', '#c9b79c', '#2f4b6e'] as const

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-[13px]">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <span className="tabular text-xs text-fg-subtle uppercase">{value}</span>
        <input
          type="color"
          value={value}
          aria-label={label}
          onChange={(e) => onChange(e.target.value)}
          className="size-7 cursor-pointer rounded-control border border-line-strong bg-transparent p-0.5"
        />
      </span>
    </label>
  )
}

export function LookTab() {
  const { t } = useTranslation()
  const appearance = useBuild((s) => s.build.appearance)
  const selected = useView((s) => s.selected)
  const set = useBuild((s) => s.setAppearance)
  const fanSlot = selected?.startsWith('fan:') ? selected.slice(4) : null
  const fanColor = fanSlot ? appearance.rgb.fanOverrides[fanSlot] : undefined

  return (
    <div className="h-full overflow-y-auto">
      <Section title={t('look.presets')}>
        <div className="grid grid-cols-2 gap-2">
          {PRESET_ORDER.map((id) => {
            const preset = APPEARANCE_PRESETS[id]
            const active = appearance.presetId === id
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => useBuild.getState().applyAppearancePreset(id)}
                className={cn('rounded-panel border p-2.5 text-left transition-colors hover:border-line-strong', active ? 'border-accent-strong bg-accent-soft' : 'border-line bg-surface-2')}
              >
                <span className="mb-2 flex gap-1" aria-hidden>
                  <span className="size-4 rounded-full border border-line-strong" style={{ background: preset.caseColor }} />
                  <span className="size-4 rounded-full border border-line-strong" style={{ background: preset.rgb.colors.fans }} />
                </span>
                <span className="block text-[13px] font-medium">{t(`look.preset.${id}`)}</span>
              </button>
            )
          })}
        </div>
      </Section>

      <Section title={t('look.case')}>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {CASE_SWATCHES.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={hex}
              aria-pressed={appearance.caseColor === hex}
              onClick={() => set((a) => ({ ...a, caseColor: hex }))}
              className={cn('size-7 rounded-full border transition-transform hover:scale-105', appearance.caseColor === hex ? 'border-accent-strong ring-2 ring-accent-strong/40' : 'border-line-strong')}
              style={{ background: hex }}
            />
          ))}
        </div>
        <ColorInput label={t('look.caseColor')} value={appearance.caseColor} onChange={(hex) => set((a) => ({ ...a, caseColor: hex }))} />
      </Section>

      <Section title={t('look.rgb')}>
        <div className="space-y-3.5">
          <Segmented
            label={t('look.effect')}
            size="sm"
            className="w-full [&>*]:flex-1"
            value={appearance.rgb.effect}
            onChange={(effect) => set((a) => ({ ...a, rgb: { ...a.rgb, effect } }))}
            options={RGB_EFFECTS.map((value) => ({ value, label: t(`look.effects.${value}`) }))}
          />
          <Slider
            label={t('look.intensity')}
            value={Math.round(appearance.rgb.intensity * 100)}
            valueLabel={`${Math.round(appearance.rgb.intensity * 100)}%`}
            min={0}
            max={100}
            step={5}
            disabled={appearance.rgb.effect === 'off'}
            onChange={(v) => set((a) => ({ ...a, rgb: { ...a.rgb, intensity: v / 100 } }))}
          />
          {RGB_TARGETS.map((target: RgbTarget) => (
            <ColorInput
              key={target}
              label={t(`look.targets.${target}`)}
              value={appearance.rgb.colors[target]}
              onChange={(hex) => set((a) => ({ ...a, rgb: { ...a.rgb, colors: { ...a.rgb.colors, [target]: hex } } }))}
            />
          ))}
          {fanSlot ? (
            <div className="rounded-panel border border-line bg-surface-2/60 p-2.5">
              <ColorInput
                label={t('look.thisFan', { slot: fanSlot.replace('-', ' ') })}
                value={fanColor ?? appearance.rgb.colors.fans}
                onChange={(hex) => set((a) => ({ ...a, rgb: { ...a.rgb, fanOverrides: { ...a.rgb.fanOverrides, [fanSlot]: hex } } }))}
              />
              {fanColor ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2"
                  onClick={() =>
                    set((a) => {
                      const { [fanSlot]: _removed, ...rest } = a.rgb.fanOverrides
                      void _removed
                      return { ...a, rgb: { ...a.rgb, fanOverrides: rest } }
                    })
                  }
                >
                  <RotateCcw size={13} />
                  {t('look.useDefault')}
                </Button>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-fg-subtle">{t('look.fanHint')}</p>
          )}
        </div>
      </Section>

      <Section title={t('look.scene')}>
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs font-medium text-fg-muted">{t('look.lighting')}</p>
            <Segmented
              label={t('look.lighting')}
              size="sm"
              className="w-full [&>*]:flex-1"
              value={appearance.lighting}
              onChange={(lighting) => set((a) => ({ ...a, lighting }))}
              options={LIGHTING_PRESETS.map((value) => ({ value, label: t(`look.lightingOptions.${value}`) }))}
            />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-fg-muted">{t('look.background')}</p>
            <Segmented
              label={t('look.background')}
              size="sm"
              className="w-full [&>*]:flex-1"
              value={appearance.background}
              onChange={(background) => set((a) => ({ ...a, background }))}
              options={BACKGROUNDS.map((value) => ({ value, label: t(`look.backgrounds.${value}`) }))}
            />
          </div>
        </div>
      </Section>
    </div>
  )
}
