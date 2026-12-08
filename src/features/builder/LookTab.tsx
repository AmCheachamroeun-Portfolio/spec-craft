import { useMemo, useState } from 'react'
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
  FINISHES,
  globalLight,
  independentLight,
  installedSlots,
  lightingZones,
  lampKind,
} from '@/features/build/customization'
import { itemForSlot, resolveParts } from '@/features/build/parts'
import {
  FAN_DEFAULT_DIRECTION,
  LIGHTING_PRESETS,
  RGB_TARGETS,
  type Appearance,
  type PartSlot,
} from '@/features/build/types'
import { FAN_ZONES } from '@/features/catalog/schemas'
import { zoneSupportsRadiator } from '@/features/build/mounting'
import { Button } from '@/shared/ui/button'
import { Field, Select } from '@/shared/ui/field'
import { Section } from '@/shared/ui/section'
import { Segmented } from '@/shared/ui/segmented'
import { notify } from '@/shared/ui/toast'
import { useBuild } from '@/stores/build'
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

const TABS = ['lighting', 'appearance', 'cooling', 'cables', 'scene'] as const
let copied: Appearance | null = null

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
  const slots = installedSlots(parts).filter((value) => value !== 'case' && value !== 'cpu')
  const active =
    slot && slots.includes(slot) ? slot : selected && slots.includes(selected) ? selected : slots[0]
  const item = active ? itemForSlot(parts, active) : undefined
  const appearance = build.appearance
  const studio = appearance.studio
  const finish = active ? studio?.finishes?.[active] : undefined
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
              className="size-7 rounded-full border border-line-strong"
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
                  className="size-8 rounded-full border border-line-strong aria-pressed:ring-2 aria-pressed:ring-accent-strong"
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
      </div>
    </Section>
  )
}

export function LookTab() {
  const { t } = useTranslation()
  const lightingStyle = useBuild((s) => s.build.appearance.lighting)
  const [tab, setTab] = useState<(typeof TABS)[number]>('lighting')
  const [canPaste, setCanPaste] = useState(Boolean(copied))
  return (
    <div className="h-full overflow-y-auto">
      <div className="border-b border-line p-2">
        <Segmented
          label={t('studio.customize')}
          size="sm"
          className="w-full flex-wrap [&>*]:h-auto [&>*]:min-h-8 [&>*]:flex-1 [&>*]:px-1.5"
          value={tab}
          onChange={setTab}
          options={TABS.map((value) => ({ value, label: t(`studio.${value}`) }))}
        />
      </div>
      {tab === 'lighting' ? <LightingPanel /> : null}
      {tab === 'appearance' ? <AppearancePanel /> : null}
      {tab === 'cooling' ? <CoolingPanel /> : null}
      {tab === 'cables' ? <CablesPanel /> : null}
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
              copied = structuredClone(useBuild.getState().build.appearance)
              setCanPaste(true)
              notify(t('studio.copied'))
            }}
          >
            {t('studio.copyAppearance')}
          </Button>
          <Button
            size="sm"
            disabled={!canPaste}
            onClick={() => {
              if (!copied) return
              const state = useBuild.getState()
              state.setAppearance(() => copyCompatibleAppearance(copied!, state.build))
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
