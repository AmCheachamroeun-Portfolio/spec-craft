import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  APPEARANCE_PRESETS,
  DEFAULT_APPEARANCE,
  PRESET_ORDER,
} from '@/features/build/appearancePresets'
import {
  copyCompatibleAppearance,
  DEFAULT_CABLES,
  DEFAULT_COOLING,
  DEFAULT_DISPLAY,
  FINISHES,
  globalLight,
  independentLight,
  installedSlots,
  lightingZones,
  lampKind,
} from '@/features/build/customization'
import { getItem } from '@/features/catalog/catalog'
import { itemForSlot, resolveParts } from '@/features/build/parts'
import {
  FAN_DEFAULT_DIRECTION,
  DISPLAY_MODES,
  GPU_MOUNTS,
  LIGHTING_PRESETS,
  RGB_TARGETS,
  type PartSlot,
} from '@/features/build/types'
import { deleteImage, newImageId, saveImage, type ImageError } from '@/lib/imageStore'
import { FAN_ZONES } from '@/features/catalog/schemas'
import { effectiveGpuMount, verticalGpuFit, zoneSupportsRadiator } from '@/features/build/mounting'
import { Button } from '@/shared/ui/button'
import { Field, Select, TextInput } from '@/shared/ui/field'
import { Section } from '@/shared/ui/section'
import { Segmented } from '@/shared/ui/segmented'
import { notify } from '@/shared/ui/toast'
import { useBuild } from '@/stores/build'
import { usePaletteMemory } from '@/stores/recentColors'
import { PANEL_MODES, useView } from '@/stores/view'
import {
  ColorControl,
  LightingEditor,
  LightingPresets,
  Percent,
  StudioSettings,
  setAppearancePanel,
  Toggle,
  updateStudio,
} from './StudioControls'
import { FanSection } from './PartsPanel'
import { WarningLinks } from './WarningLinks'
import { useAnalysis, useIssueText } from './analysis'

const TABS = ['lighting', 'appearance', 'cooling', 'cables', 'display', 'scene'] as const

const CABLE_SWATCHES = [
  { id: 'black', primary: '#292c32', accent: '#292c32' },
  { id: 'white', primary: '#eef0f4', accent: '#eef0f4' },
  { id: 'twoTone', primary: '#292c32', accent: '#e6e8eb' },
] as const

function without<T>(map: Record<string, T> | undefined, key: string) {
  return Object.fromEntries(Object.entries(map ?? {}).filter(([entry]) => entry !== key))
}

function LightingPanel() {
  const { t } = useTranslation()
  const build = useBuild((s) => s.build)
  const selected = useView((s) => s.selected)
  const appearance = build.appearance
  const studio = appearance.studio
  const zones = useMemo(() => lightingZones(build), [build])
  const [key, setKey] = useState('')
  const current =
    zones.find((zone) => zone.key === key) ??
    zones.find((zone) => zone.slot === selected) ??
    zones[0]
  const master = globalLight(appearance)
  return (
    <>
      <Section title={t('studio.lighting')}>
        <div className="space-y-3">
          <Toggle
            checked={studio?.enabled !== false}
            onChange={(enabled) =>
              updateStudio((state) => ({
                ...state,
                enabled,
                ...(enabled && master.effect === 'off'
                  ? {
                      global: {
                        ...master,
                        effect: 'static',
                        brightness: master.brightness || 0.55,
                      },
                    }
                  : {}),
              }))
            }
          >
            {t('studio.masterLighting')}
          </Toggle>
          <LightingPresets />
          <Toggle
            checked={Boolean(studio?.synchronized)}
            onChange={(synchronized) => updateStudio((state) => ({ ...state, synchronized }))}
          >
            {t('studio.synchronize')}
          </Toggle>
          <LightingEditor
            profile={master}
            onChange={(global) => updateStudio((state) => ({ ...state, global }))}
          />
          {!studio?.global && !studio?.synchronized ? (
            <details className="space-y-2 text-xs text-fg-muted">
              <summary className="cursor-pointer">{t('studio.groupColors')}</summary>
              {RGB_TARGETS.map((target) => (
                <ColorControl
                  key={target}
                  label={t(`look.targets.${target}`)}
                  value={appearance.rgb.colors[target]}
                  onChange={(color) =>
                    useBuild.getState().setAppearance((a) => ({
                      ...a,
                      rgb: { ...a.rgb, colors: { ...a.rgb.colors, [target]: color } },
                    }))
                  }
                />
              ))}
            </details>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              useBuild.getState().setAppearance((a) => ({
                ...a,
                rgb: structuredClone(DEFAULT_APPEARANCE.rgb),
                studio: {
                  ...a.studio,
                  enabled: undefined,
                  synchronized: undefined,
                  global: undefined,
                  zones: undefined,
                },
              }))
            }
          >
            {t('studio.resetLighting')}
          </Button>
        </div>
      </Section>
      <Section title={t('studio.componentLighting')}>
        {current ? (
          <div className="space-y-3">
            <Field label={t('studio.lightingZone')}>
              {(id) => (
                <Select
                  id={id}
                  value={current.key}
                  onChange={(event) => setKey(event.currentTarget.value)}
                >
                  {zones.map((zone) => (
                    <option key={zone.key} value={zone.key}>
                      {zone.item.name} · {t(`studio.zone.${zone.zone}`)}
                      {zone.slot.includes(':') ? ` · ${zone.slot.split(':')[1]}` : ''}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <p className="text-xs text-fg-subtle">
              {t(
                current.item.led?.source && current.zone !== 'strip'
                  ? 'studio.documentedLight'
                  : 'studio.representativeLight',
              )}
            </p>
            <p className="text-xs font-medium text-fg-muted">
              {t(`studio.ledKind.${lampKind(current.item)}`)}
            </p>
            {current.item.led?.source && current.zone !== 'strip' ? (
              <a
                href={current.item.led.source.url}
                target="_blank"
                rel="noreferrer"
                className="block text-xs text-accent underline-offset-2 hover:underline"
              >
                {t('studio.lightingSource')}
              </a>
            ) : null}
            {studio?.synchronized ? (
              <p className="text-xs text-fg-muted">{t('studio.syncHint')}</p>
            ) : null}
            <LightingEditor
              key={current.key}
              fixed={current.item.led?.kind === 'single'}
              profile={independentLight(appearance, current)}
              onChange={(profile) =>
                updateStudio((state) => ({
                  ...state,
                  zones: { ...state.zones, [current.key]: { partId: current.item.id, profile } },
                }))
              }
            />
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                onClick={() =>
                  updateStudio((state) => ({
                    ...state,
                    zones: {
                      ...state.zones,
                      [current.key]: { partId: current.item.id, profile: master },
                    },
                  }))
                }
              >
                {t('studio.applyGlobal')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  updateStudio((state) => ({ ...state, zones: without(state.zones, current.key) }))
                }
              >
                {t('studio.resetComponent')}
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-fg-muted">{t('studio.noLighting')}</p>
        )}
      </Section>
    </>
  )
}

function AppearancePanel() {
  const { t } = useTranslation()
  const build = useBuild((s) => s.build)
  const parts = useMemo(() => resolveParts(build), [build])
  const selected = useView((s) => s.selected)
  const panel = useView((s) =>
    s.mode === 'assembled' && !s.assembly.active
      ? (build.appearance.studio?.sidePanel ?? s.panel)
      : s.panel,
  )
  const [slot, setSlot] = useState<PartSlot | null>(null)
  const slots: PartSlot[] = installedSlots(parts).filter((value) => value !== 'case' && value !== 'cpu')
  const active =
    slot && slots.includes(slot) ? slot : selected && slots.includes(selected) ? selected : slots[0]
  const item = active ? itemForSlot(parts, active) : undefined
  const appearance = build.appearance
  const studio = appearance.studio
  const finish = active ? studio?.finishes?.[active] : undefined
  const fit = parts.case && parts.gpu ? verticalGpuFit(parts.case, parts.gpu) : null
  const gpuMount = effectiveGpuMount(studio?.gpu?.mount, parts.case, parts.gpu)
  return (
    <>
      <Section title={t('look.presets')}>
        <Field label={t('look.presets')}>
          {(id) => (
            <Select
              id={id}
              value={appearance.presetId}
              onChange={(event) => {
                const value = PRESET_ORDER.find((key) => key === event.currentTarget.value)
                if (value) useBuild.getState().applyAppearancePreset(value)
              }}
            >
              <option value="custom">{t('studio.custom')}</option>
              {PRESET_ORDER.map((key) => (
                <option key={key} value={key}>
                  {t(`look.preset.${key}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="mt-2 flex gap-1.5">
          {PRESET_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className="size-7 rounded-full border border-line-strong pointer-coarse:size-9"
              style={{ background: APPEARANCE_PRESETS[id].caseColor }}
              aria-label={t(`look.preset.${id}`)}
              aria-pressed={appearance.presetId === id}
              onClick={() => useBuild.getState().applyAppearancePreset(id)}
            />
          ))}
        </div>
      </Section>
      <Section title={t('look.case')}>
        <div className="space-y-2">
          <ColorControl
            label={t('look.caseColor')}
            value={appearance.caseColor}
            onChange={(caseColor) =>
              useBuild.getState().setAppearance((a) => ({ ...a, caseColor }))
            }
          />
          <Field label={t('studio.glass')}>
            {(id) => (
              <Select
                id={id}
                disabled={!parts.case}
                value={studio?.glass ?? 'clear'}
                onChange={(e) => {
                  const glass = e.currentTarget.value === 'tinted' ? 'tinted' : 'clear'
                  updateStudio((state) => ({ ...state, glass }))
                }}
              >
                <option value="clear">{t('studio.clearGlass')}</option>
                <option value="tinted">{t('studio.tintedGlass')}</option>
              </Select>
            )}
          </Field>
          <Field label={t('studio.sidePanel')}>
            {(id) => (
              <Select
                id={id}
                value={panel}
                onChange={(event) => {
                  const value = PANEL_MODES.find((option) => option === event.currentTarget.value)
                  if (value) setAppearancePanel(value)
                }}
              >
                {PANEL_MODES.map((value) => (
                  <option key={value} value={value}>
                    {t(`viewport.panelStates.${value}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {parts.case ? (
            <Toggle
              checked={studio?.frontVisible !== false}
              onChange={(frontVisible) => updateStudio((state) => ({ ...state, frontVisible }))}
            >
              {t('studio.frontPanel')}
            </Toggle>
          ) : null}
          {parts.case ? (
            <Toggle
              checked={studio?.filterVisible !== false}
              onChange={(filterVisible) => updateStudio((state) => ({ ...state, filterVisible }))}
            >
              {t('studio.topMesh')}
            </Toggle>
          ) : null}
          {parts.case ? (
            <Toggle
              checked={Boolean(studio?.caseStrip)}
              onChange={(caseStrip) => updateStudio((state) => ({ ...state, caseStrip }))}
            >
              {t('studio.caseStrip')}
            </Toggle>
          ) : null}
        </div>
      </Section>
      {parts.gpu ? (
        <Section title={t('studio.gpuMount')}>
          <div className="space-y-2">
            <p className="text-xs text-fg-subtle">{t('studio.gpuMountNote')}</p>
            <Field label={t('studio.gpuOrientation')}>
              {(id) => (
                <Select
                  id={id}
                  value={gpuMount}
                  onChange={(event) => {
                    const mount = GPU_MOUNTS.find((value) => value === event.currentTarget.value)
                    if (mount) updateStudio((state) => ({ ...state, gpu: { ...state.gpu, mount } }))
                  }}
                >
                  <option value="horizontal">{t('studio.gpuHorizontal')}</option>
                  <option value="vertical" disabled={!parts.case || (fit?.margin ?? 0) < 0}>
                    {t('studio.gpuVertical')}
                  </option>
                </Select>
              )}
            </Field>
            {fit ? (
              <p className={fit.margin < 0 ? 'text-xs text-bad' : 'text-xs text-fg-muted'}>
                {t(fit.margin < 0 ? 'studio.gpuVerticalNoFit' : 'studio.gpuVerticalFit', {
                  required: fit.required,
                  available: fit.available,
                })}
              </p>
            ) : null}
            {gpuMount === 'horizontal' && parts.case ? (
              <Toggle
                checked={Boolean(studio?.gpu?.support)}
                onChange={(support) =>
                  updateStudio((state) => ({ ...state, gpu: { mount: state.gpu?.mount ?? 'horizontal', support } }))
                }
              >
                {t('studio.gpuSupport')}
              </Toggle>
            ) : null}
          </div>
        </Section>
      ) : null}
      <Section title={t('studio.finishes')}>
        <p className="mb-2 text-xs text-fg-subtle">{t('studio.finishNote')}</p>
        {active && item ? (
          <>
            <Field label={t('studio.component')}>
              {(id) => (
                <Select
                  id={id}
                  value={active}
                  onChange={(event) =>
                    setSlot(slots.find((value) => value === event.currentTarget.value) ?? null)
                  }
                >
                  {slots.map((value) => (
                    <option key={value} value={value}>
                      {itemForSlot(parts, value)?.name}
                      {value.includes(':') ? ` · ${value.split(':')[1]}` : ''}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <div className="mt-2 flex flex-wrap gap-2">
              {FINISHES.map((color, index) => (
                <button
                  key={color ?? 'default'}
                  type="button"
                  className="size-8 rounded-full border border-line-strong pointer-coarse:size-10 aria-pressed:ring-2 aria-pressed:ring-accent-strong"
                  style={{ background: color ?? 'var(--surface-3)' }}
                  aria-label={t(`studio.finish.${index}`)}
                  aria-pressed={
                    finish?.partId === item.id ? finish.color === color : color === null
                  }
                  onClick={() =>
                    updateStudio((state) => ({
                      ...state,
                      finishes: color
                        ? { ...state.finishes, [active]: { partId: item.id, color } }
                        : without(state.finishes, active),
                    }))
                  }
                />
              ))}
            </div>
          </>
        ) : null}
      </Section>
    </>
  )
}

function CoolingPanel() {
  const { t } = useTranslation()
  const issueText = useIssueText()
  const { build, parts, report } = useAnalysis()
  const settings = build.appearance.studio?.cooling ?? DEFAULT_COOLING
  const fans = [
    ...Array.from(parts.fans, ([slot, item]) => ({
      key: `fan:${slot}` as PartSlot,
      item,
      label: `${item.name} · ${slot}`,
    })),
    ...(parts.gpu ? [{ key: 'gpu', item: parts.gpu, label: parts.gpu.name }] : []),
    ...(parts.cooler
      ? [
          {
            key: parts.cooler.coolerType === 'aio' ? 'cooler/radiator' : 'cooler',
            item: parts.cooler,
            label: parts.cooler.name,
          },
        ]
      : []),
  ]
  const [selection, setSelection] = useState('')
  const selected = fans.find((fan) => fan.key === selection) ?? fans[0]
  const specific = selected ? settings.individual?.[selected.key] : undefined
  const entry = specific?.partId === selected?.item.id ? specific : undefined
  const patch = (value: Partial<typeof settings>) =>
    updateStudio((state) => ({
      ...state,
      cooling: { ...(state.cooling ?? DEFAULT_COOLING), ...value },
    }))
  const flow = useView((s) => s.mode === 'airflow')
  const pcCase = parts.case
  const radiator = parts.cooler?.radiatorSizeMm
  const mount = build.coolerMount
  return (
    <Section title={t('studio.cooling')}>
      <div className="space-y-3">
        <p className="text-xs text-fg-subtle">{t('studio.coolingNote')}</p>
        <Toggle
          checked={settings.running}
          onChange={(running) => {
            useView.getState().setSpinFans(false)
            patch({ running })
          }}
        >
          {t('studio.fanAnimation')}
        </Toggle>
        <Percent
          label={t('studio.fanSpeed')}
          value={settings.speed}
          min={15}
          onChange={(speed) => patch({ speed })}
        />
        {selected ? (
          <>
            <Field label={t('studio.fanComponent')}>
              {(id) => (
                <Select
                  id={id}
                  value={selected.key}
                  onChange={(event) => setSelection(event.currentTarget.value)}
                >
                  {fans.map((fan) => (
                    <option key={fan.key} value={fan.key}>
                      {fan.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Percent
              label={t('studio.thisFanSpeed')}
              value={entry?.speed ?? settings.speed}
              onChange={(speed) =>
                patch({
                  individual: {
                    ...settings.individual,
                    [selected.key]: {
                      partId: selected.item.id,
                      reverseBlade: entry?.reverseBlade,
                      speed,
                    },
                  },
                })
              }
            />
            <Toggle
              checked={Boolean(entry?.reverseBlade)}
              onChange={(reverseBlade) =>
                patch({
                  individual: {
                    ...settings.individual,
                    [selected.key]: {
                      partId: selected.item.id,
                      speed: entry?.speed ?? settings.speed,
                      reverseBlade,
                    },
                  },
                })
              }
            >
              {t('studio.reverseBlades')}
            </Toggle>
            {selected.key.startsWith('fan:') ? (
              <Button
                size="sm"
                onClick={() => useBuild.getState().toggleFanDirection(selected.key.slice(4))}
              >
                {t('part.flipFan')}
              </Button>
            ) : null}
            {entry ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => patch({ individual: without(settings.individual, selected.key) })}
              >
                {t('studio.resetComponent')}
              </Button>
            ) : null}
          </>
        ) : null}
        {pcCase && radiator ? (
          <Field label={t('studio.radiatorMount')}>
            {(id) => (
              <Select
                id={id}
                value={mount ?? ''}
                onChange={(event) => {
                  const zone = FAN_ZONES.find((value) => value === event.currentTarget.value)
                  if (zone) useBuild.getState().setRadiatorMount(zone)
                }}
              >
                {!mount ? <option value="">{t('studio.unknownMount')}</option> : null}
                {FAN_ZONES.filter((zone) => zoneSupportsRadiator(pcCase, zone, radiator)).map(
                  (zone) => (
                    <option key={zone} value={zone}>
                      {t(`fans.zone.${zone}`)}
                    </option>
                  ),
                )}
              </Select>
            )}
          </Field>
        ) : null}
        {mount && radiator ? (
          <Toggle
            checked={settings.radiatorIntake ?? FAN_DEFAULT_DIRECTION[mount] === 'intake'}
            onChange={(radiatorIntake) => patch({ radiatorIntake })}
          >
            {t('studio.radiatorIntake')}
          </Toggle>
        ) : null}
        <Toggle
          checked={flow}
          onChange={(show) => useView.getState().setMode(show ? 'airflow' : 'assembled')}
        >
          {t('viewport.modes.airflow')}
        </Toggle>
        <p className="text-xs text-fg-subtle">{t('studio.mountNote')}</p>
        <ul>
          <FanSection />
        </ul>
        <ul className="space-y-2 text-xs text-fg-muted">
          {report.issues
            .filter(
              (issue) =>
                issue.rule === 'radiator' ||
                issue.rule === 'fan-mount' ||
                (issue.categories.includes('cooler') && issue.severity !== 'incomplete'),
            )
            .map((issue) => (
              <li key={issue.id}>
                {issueText(issue)}
                <WarningLinks parts={parts} categories={issue.categories} />
              </li>
            ))}
        </ul>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            useView.getState().setSpinFans(false)
            updateStudio((state) => ({ ...state, cooling: undefined }))
          }}
        >
          {t('studio.resetCooling')}
        </Button>
      </div>
    </Section>
  )
}

function CablesPanel() {
  const { t } = useTranslation()
  const cables = useBuild((s) => s.build.appearance.studio?.cables) ?? DEFAULT_CABLES
  const patch = (change: Partial<typeof cables>) =>
    updateStudio((state) => ({ ...state, cables: { ...cables, ...change } }))
  return (
    <Section title={t('studio.cables')}>
      <div className="space-y-3">
        <p className="text-xs text-fg-subtle">{t('studio.cableNote')}</p>
        <Toggle checked={cables.visible} onChange={(visible) => patch({ visible })}>
          {t('studio.showCables')}
        </Toggle>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('studio.cableQuick')}>
          {CABLE_SWATCHES.map((swatch) => (
            <Button
              key={swatch.id}
              size="sm"
              onClick={() => patch({ primary: swatch.primary, accent: swatch.accent, visible: true })}
            >
              <span
                aria-hidden
                className="mr-1.5 inline-block size-3 rounded-full border border-line-strong"
                style={{ background: `linear-gradient(90deg, ${swatch.primary} 50%, ${swatch.accent} 50%)` }}
              />
              {t(`studio.cableLooks.${swatch.id}`)}
            </Button>
          ))}
        </div>
        <ColorControl
          label={t('studio.cablePrimary')}
          value={cables.primary}
          onChange={(primary) => patch({ primary })}
        />
        <ColorControl
          label={t('studio.cableAccent')}
          value={cables.accent}
          onChange={(accent) => patch({ accent })}
        />
        <Toggle checked={cables.combs} onChange={(combs) => patch({ combs })}>
          {t('studio.cableCombs')}
        </Toggle>
        <Toggle checked={cables.glow ?? false} onChange={(glow) => patch({ glow, visible: glow ? true : cables.visible })}>
          {t('studio.cableGlow')}
        </Toggle>
        {cables.glow ? (
          <>
            <ColorControl
              label={t('studio.cableGlowColor')}
              value={cables.glowColor ?? cables.accent}
              onChange={(glowColor) => patch({ glowColor })}
            />
            <p className="text-xs text-fg-subtle">{t('studio.cableGlowNote')}</p>
          </>
        ) : null}
      </div>
    </Section>
  )
}

function DisplayPanel() {
  const { t } = useTranslation()
  const build = useBuild((s) => s.build)
  const display = build.appearance.studio?.display ?? DEFAULT_DISPLAY
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<ImageError | null>(null)
  const [busy, setBusy] = useState(false)
  const patch = (change: Partial<typeof display>) =>
    updateStudio((state) => ({ ...state, display: { ...(state.display ?? DEFAULT_DISPLAY), ...change } }))

  async function upload(file: File) {
    setBusy(true)
    setError(null)
    const id = newImageId(build.id)
    const result = await saveImage(id, file)
    setBusy(false)
    if (!result.ok) return setError(result.error)
    const previous = useBuild.getState().build.appearance.studio?.display?.imageId
    patch({ mode: 'image', imageId: id, enabled: true })
    if (previous) void deleteImage(previous)
  }
  function clearImage() {
    if (display.imageId) void deleteImage(display.imageId)
    setError(null)
    updateStudio((state) => ({
      ...state,
      display: { ...(state.display ?? DEFAULT_DISPLAY), imageId: undefined, mode: 'clock' },
    }))
  }

  return (
    <Section title={t('studio.display')}>
      <div className="space-y-3">
        <p className="text-xs text-fg-subtle">{t('studio.displayNote')}</p>
        <Toggle checked={display.enabled} onChange={(enabled) => patch({ enabled })}>
          {t('studio.displayOn')}
        </Toggle>
        <Segmented
          label={t('studio.displayMode')}
          size="sm"
          className="w-full"
          value={display.mode}
          onChange={(mode) => patch({ mode })}
          options={DISPLAY_MODES.map((value) => ({ value, label: t(`studio.displayModes.${value}`) }))}
        />
        {display.mode === 'clock' ? (
          <>
            <Toggle checked={Boolean(display.hour12)} onChange={(hour12) => patch({ hour12 })}>
              {t('studio.displayHour12')}
            </Toggle>
            <p className="text-xs text-fg-subtle">{t('studio.displayClockNote')}</p>
          </>
        ) : null}
        {display.mode === 'text' ? (
          <Field label={t('studio.displayText')}>
            {(id) => (
              <TextInput
                id={id}
                maxLength={24}
                value={display.text}
                onChange={(event) => patch({ text: event.currentTarget.value })}
              />
            )}
          </Field>
        ) : null}
        {display.mode === 'image' ? (
          <div className="space-y-2">
            <input
              ref={input}
              type="file"
              hidden
              accept="image/png,image/jpeg,image/webp"
              aria-label={t('studio.displayUpload')}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void upload(file)
              }}
            />
            <div className="flex flex-wrap gap-1.5">
              <Button size="sm" disabled={busy} onClick={() => input.current?.click()}>
                {t(display.imageId ? 'studio.displayReplace' : 'studio.displayUpload')}
              </Button>
              {display.imageId ? (
                <Button size="sm" variant="ghost" onClick={clearImage}>
                  {t('studio.displayRemoveImage')}
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-fg-subtle">{t('studio.displayImageNote')}</p>
            {error ? (
              <p role="alert" className="text-xs text-warn">
                {t(`studio.displayError.${error}`)}
              </p>
            ) : null}
          </div>
        ) : null}
        <ColorControl
          label={t('studio.displayBackground')}
          value={display.background}
          onChange={(background) => patch({ background })}
        />
        {display.mode !== 'image' ? (
          <ColorControl
            label={t('studio.displayTextColor')}
            value={display.color}
            onChange={(color) => patch({ color })}
          />
        ) : null}
        <Percent
          label={t('studio.displayBrightness')}
          value={display.brightness}
          min={10}
          onChange={(brightness) => patch({ brightness })}
        />
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            if (display.imageId) void deleteImage(display.imageId)
            setError(null)
            updateStudio((state) => ({ ...state, display: undefined }))
          }}
        >
          {t('studio.displayReset')}
        </Button>
      </div>
    </Section>
  )
}

export function LookTab() {
  const { t } = useTranslation()
  const lightingStyle = useBuild((s) => s.build.appearance.lighting)
  const [requested, setTab] = useState<(typeof TABS)[number]>('lighting')
  const hasAio = useBuild((s) => {
    const cooler = s.build.coolerId ? getItem('cooler', s.build.coolerId) : undefined
    return cooler?.coolerType === 'aio'
  })
  const visibleTabs = TABS.filter((value) => value !== 'display' || hasAio)
  const tab = visibleTabs.includes(requested) ? requested : 'lighting'
  const clipboard = usePaletteMemory((s) => s.clipboard)
  return (
    <div className="h-full overflow-y-auto">
      <div className="border-b border-line p-2">
        <Segmented
          label={t('studio.customize')}
          size="sm"
          className="w-full flex-wrap [&>*]:h-auto [&>*]:min-h-8 pointer-coarse:[&>*]:min-h-10 [&>*]:flex-1 [&>*]:px-1.5"
          value={tab}
          onChange={setTab}
          options={visibleTabs.map((value) => ({ value, label: t(`studio.${value}`) }))}
        />
      </div>
      {tab === 'lighting' ? <LightingPanel /> : null}
      {tab === 'appearance' ? <AppearancePanel /> : null}
      {tab === 'cooling' ? <CoolingPanel /> : null}
      {tab === 'cables' ? <CablesPanel /> : null}
      {tab === 'display' ? <DisplayPanel /> : null}
      {tab === 'scene' ? (
        <Section title={t('studio.scene')}>
          <StudioSettings />
          <Field className="mt-3" label={t('look.lighting')}>
            {(id) => (
              <Select
                id={id}
                value={lightingStyle}
                onChange={(event) => {
                  const lighting = LIGHTING_PRESETS.find(
                    (value) => value === event.currentTarget.value,
                  )
                  if (lighting) useBuild.getState().setAppearance((a) => ({ ...a, lighting }))
                }}
              >
                {LIGHTING_PRESETS.map((value) => (
                  <option key={value} value={value}>
                    {t(`look.lightingOptions.${value}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </Section>
      ) : null}
      <Section title={t('studio.appearanceActions')}>
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            onClick={() => {
              usePaletteMemory.getState().copyAppearance(useBuild.getState().build.appearance)
              notify(t('studio.copied'))
            }}
          >
            {t('studio.copyAppearance')}
          </Button>
          <Button
            size="sm"
            disabled={!clipboard}
            onClick={() => {
              if (!clipboard) return
              const state = useBuild.getState()
              state.setAppearance(() => copyCompatibleAppearance(clipboard, state.build))
            }}
          >
            {t('studio.pasteAppearance')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => useBuild.getState().applyAppearancePreset('midnight-black')}
          >
            {t('studio.resetAppearance')}
          </Button>
        </div>
      </Section>
    </div>
  )
}
