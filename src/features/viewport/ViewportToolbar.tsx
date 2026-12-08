import { ChevronDown, Maximize2, Minimize2, PanelLeft, PanelRight } from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { DropdownMenu } from 'radix-ui'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/button'
import { Select } from '@/shared/ui/field'
import { IconButton } from '@/shared/ui/icon-button'
import { downloadDataUrl } from '@/features/export/download'
import { notify } from '@/shared/ui/toast'
import { setAppearancePanel } from '@/features/builder/StudioControls'
import { useBuild } from '@/stores/build'
import { useBuilderUi } from '@/features/builder/ui'
import {
  CAMERA_PRESETS,
  captureViewport,
  PANEL_MODES,
  useView,
  VIEW_MODES,
  type ViewMode,
} from '@/stores/view'

export function ViewportToolbar() {
  const { t } = useTranslation()
  const view = useView.getState()
  const {
    mode,
    panel: viewPanel,
    cameraPreset,
    labels,
    fullscreen,
    assembly,
    autoRotate,
    spinFans,
    clearanceView,
    measure,
    selected,
    isolated,
    hiddenSlots,
    leftOpen,
    rightOpen,
  } = useView(
    useShallow((s) => ({
      mode: s.mode,
      panel: s.panel,
      cameraPreset: s.cameraPreset,
      labels: s.labels,
      fullscreen: s.fullscreen,
      assembly: s.assembly,
      autoRotate: s.autoRotate,
      spinFans: s.spinFans,
      clearanceView: s.clearanceView,
      measure: s.measure,
      selected: s.selected,
      isolated: s.isolated,
      hiddenSlots: s.hiddenSlots,
      leftOpen: s.leftOpen,
      rightOpen: s.rightOpen,
    })),
  )
  const preview = useBuilderUi((s) => s.preview)
  const sidePanel = useBuild((s) => s.build.appearance.studio?.sidePanel)
  const panel = mode === 'assembled' && !assembly.active && !preview ? sidePanel ?? viewPanel : viewPanel
  const item =
    'cursor-default rounded-control px-3 py-2 text-sm outline-none data-[highlighted]:bg-surface-3 data-[disabled]:opacity-45'
  const screenshot = () => {
    const url = captureViewport()
    if (url) downloadDataUrl(url, 'speccraft-view.png')
    else notify(t('viewport.captureFailed'), 'error')
  }

  return (
    <div className="flex shrink-0 items-center gap-1.5 border-b border-line px-2 py-1.5 sm:px-3">
      {!fullscreen ? (
        <IconButton
          label={leftOpen ? t('layout.hideParts') : t('layout.showParts')}
          pressed={leftOpen}
          className="hidden shrink-0 min-[1120px]:inline-flex"
          onClick={view.toggleLeft}
        >
          <PanelLeft size={16} />
        </IconButton>
      ) : null}
      <div className="relative max-w-48 min-w-0 flex-1">
        <Select
          aria-label={t('viewport.modeLabel')}
          value={mode}
          onChange={(e) => {
            const value = e.target.value as ViewMode
            if (value === 'showcase') view.startShowcase(useBuild.getState().build.appearance.studio?.presentation)
            else view.setMode(value)
          }}
        >
          {VIEW_MODES.map((value) => (
            <option key={value} value={value} disabled={value === "showcase" && Boolean(preview)}>
              {t(`viewport.modes.${value}`)}
            </option>
          ))}
        </Select>
        <ChevronDown
          size={13}
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-fg-muted"
          aria-hidden
        />
      </div>
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger asChild>
          <Button variant="secondary" className="shrink-0">
            {t('viewport.viewMenu')} <ChevronDown size={13} aria-hidden />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={6}
            collisionPadding={8}
            className="z-[80] max-h-[var(--radix-dropdown-menu-content-available-height)] w-64 max-w-[calc(100vw-1rem)] overflow-auto rounded-panel border border-line bg-surface p-1 shadow-float"
          >
            <DropdownMenu.Label className="eyebrow px-3 pt-2">
              {t('viewport.cameraLabel')}
            </DropdownMenu.Label>
            <DropdownMenu.RadioGroup
              value={cameraPreset}
              onValueChange={(value) => {
                const next = CAMERA_PRESETS.find((preset) => preset === value)
                if (next) view.setCamera(next)
              }}
            >
              {CAMERA_PRESETS.map((value) => (
                <DropdownMenu.RadioItem key={value} value={value} className={item}>
                  {t(`viewport.camera.${value}`)}{' '}
                  <DropdownMenu.ItemIndicator aria-hidden>✓</DropdownMenu.ItemIndicator>
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item
              className={item}
              disabled={Boolean(preview)}
              onSelect={() => {
                if (assembly.active) view.stopAssembly()
                else {
                  view.startAssembly()
                  useBuilderUi.getState().setRightTab('assemble')
                  useView.setState({ rightOpen: true, mobileTab: 'details', sheetExpanded: true })
                }
              }}
            >
              {t(assembly.active ? 'viewport.assemblyStop' : 'viewport.assemblyStart')}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={item}
              onSelect={() =>
                (preview ? view.setPanel : setAppearancePanel)(
                  PANEL_MODES[(PANEL_MODES.indexOf(panel) + 1) % PANEL_MODES.length] ?? 'glass',
                )
              }
            >
              {t('viewport.panel', { state: t(`viewport.panelStates.${panel}`) })}
            </DropdownMenu.Item>
            {(
              [
                ['labels', labels, view.setLabels],
                ['autoRotate', autoRotate, view.setAutoRotate],
                ['spinFans', spinFans, view.setSpinFans],
                ['clearanceView', clearanceView, view.setClearanceView],
                ['measure', measure, view.setMeasure],
              ] as const
            ).map(([key, checked, toggle]) => (
              <DropdownMenu.CheckboxItem
                key={key}
                className={item}
                checked={checked}
                onCheckedChange={toggle}
              >
                {t(`viewport.${key}`)}{' '}
                <DropdownMenu.ItemIndicator aria-hidden>✓</DropdownMenu.ItemIndicator>
              </DropdownMenu.CheckboxItem>
            ))}
            <DropdownMenu.Item
              className={item}
              disabled={!selected && !isolated}
              onSelect={() => view.isolate(isolated ? null : selected)}
            >
              {t(isolated ? 'viewport.isolateOff' : 'viewport.isolate')}
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className={item}
              disabled={!selected || hiddenSlots.includes(selected)}
              onSelect={() => selected && view.toggleHidden(selected)}
            >
              {t('viewport.hidePart')}
            </DropdownMenu.Item>
            {hiddenSlots.length > 0 ? (
              <DropdownMenu.Item className={item} onSelect={view.showAll}>
                {t('viewport.showAll', { count: hiddenSlots.length })}
              </DropdownMenu.Item>
            ) : null}
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Item className={item} onSelect={view.resetCamera}>
              {t('viewport.resetCamera')}
            </DropdownMenu.Item>
            <DropdownMenu.Item className={item} onSelect={screenshot}>
              {t('viewport.screenshot')}
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="my-1 h-px bg-line" />
            <DropdownMenu.Label className="px-3 py-1.5 text-xs leading-5 font-normal text-fg-subtle">
              {t('viewport.shortcutsHint')}
            </DropdownMenu.Label>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <IconButton
        label={t(fullscreen ? 'viewport.exitFullscreen' : 'viewport.fullscreen')}
        className="shrink-0"
        onClick={() => view.setFullscreen(!fullscreen)}
      >
        {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </IconButton>
      {!fullscreen ? (
        <IconButton
          label={rightOpen ? t('layout.hideInfo') : t('layout.showInfo')}
          pressed={rightOpen}
          className="ml-auto hidden shrink-0 min-[1120px]:inline-flex"
          onClick={view.toggleRight}
        >
          <PanelRight size={16} />
        </IconButton>
      ) : null}
    </div>
  )
}
