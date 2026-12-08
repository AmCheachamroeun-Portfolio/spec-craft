import { Camera, Eye, EyeOff, Fan, Focus, Maximize2, Minimize2, Rotate3d, RotateCcw, Ruler, Tag, Wrench } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/shared/ui/icon-button'
import { Segmented } from '@/shared/ui/segmented'
import { notify } from '@/shared/ui/toast'
import { ClearanceHud } from '@/features/builder/ClearanceHud'
import { useBuilderUi } from '@/features/builder/ui'
import { CAMERA_PRESETS, captureViewport, PANEL_MODES, useView, VIEW_MODES } from '@/stores/view'

/** Floating controls over the 3D view: view mode, camera presets, glass panel, labels and capture. */
export function ViewportToolbar() {
  const { t } = useTranslation()
  const mode = useView((s) => s.mode)
  const panel = useView((s) => s.panel)
  const camera = useView((s) => s.cameraPreset)
  const labels = useView((s) => s.labels)
  const fullscreen = useView((s) => s.fullscreen)
  const assemblyActive = useView((s) => s.assembly.active)
  const autoRotate = useView((s) => s.autoRotate)
  const spinFans = useView((s) => s.spinFans)
  const clearanceView = useView((s) => s.clearanceView)
  const selected = useView((s) => s.selected)
  const isolated = useView((s) => s.isolated)
  const hiddenCount = useView((s) => s.hiddenSlots.length)
  const view = useView.getState

  const screenshot = () => {
    const url = captureViewport()
    if (!url) {
      notify(t('viewport.captureFailed'), 'error')
      return
    }
    const a = document.createElement('a')
    a.href = url
    a.download = 'speccraft-view.png'
    a.click()
  }

  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-3 z-10 flex justify-center px-3">
        <div className="glass pointer-events-auto max-w-full overflow-x-auto rounded-xl p-1 shadow-float">
          <Segmented
            size="sm"
            label={t('viewport.modeLabel')}
            value={mode}
            onChange={(next) => view().setMode(next)}
            options={VIEW_MODES.map((value) => ({ value, label: t(`viewport.modes.${value}`) }))}
          />
        </div>
      </div>

      <ClearanceHud />

      <div className="pointer-events-none absolute right-3 top-14 z-10">
        <div className="glass pointer-events-auto flex flex-col items-center gap-0.5 rounded-xl p-1 shadow-float">
          <IconButton
            label={assemblyActive ? t('viewport.assemblyStop') : t('viewport.assemblyStart')}
            tipSide="left"
            pressed={assemblyActive}
            onClick={() => {
              if (assemblyActive) view().stopAssembly()
              else {
                view().startAssembly()
                useBuilderUi.getState().setRightTab('assemble')
                useView.setState({ rightOpen: true, mobileTab: 'details' })
              }
            }}
          >
            <Wrench size={16} />
          </IconButton>
          <IconButton label={t('viewport.autoRotate')} tipSide="left" pressed={autoRotate} onClick={() => view().setAutoRotate(!autoRotate)}>
            <Rotate3d size={16} />
          </IconButton>
          <IconButton label={t('viewport.spinFans')} tipSide="left" pressed={spinFans} onClick={() => view().setSpinFans(!spinFans)}>
            <Fan size={16} />
          </IconButton>
          <IconButton label={t('viewport.clearanceView')} tipSide="left" pressed={clearanceView} onClick={() => view().setClearanceView(!clearanceView)}>
            <Ruler size={16} />
          </IconButton>
          <IconButton
            label={isolated ? t('viewport.isolateOff') : t('viewport.isolate')}
            tipSide="left"
            pressed={Boolean(isolated)}
            disabled={!selected && !isolated}
            onClick={() => view().isolate(isolated ? null : selected)}
          >
            <Focus size={16} />
          </IconButton>
          <IconButton
            label={hiddenCount > 0 ? t('viewport.showAll', { count: hiddenCount }) : t('viewport.hidePart')}
            tipSide="left"
            pressed={hiddenCount > 0}
            disabled={!selected && hiddenCount === 0}
            onClick={() => {
              if (hiddenCount > 0 && (!selected || view().hiddenSlots.includes(selected))) view().showAll()
              else if (selected) view().toggleHidden(selected)
            }}
          >
            <EyeOff size={16} />
          </IconButton>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 z-10">
        <div className="glass pointer-events-auto rounded-xl p-1 shadow-float">
          <Segmented
            size="sm"
            label={t('viewport.cameraLabel')}
            value={camera}
            onChange={(next) => view().setCamera(next)}
            options={CAMERA_PRESETS.map((value) => ({ value, label: t(`viewport.camera.${value}`) }))}
          />
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-14 right-3 z-10 min-[440px]:bottom-3">
        <div className="glass pointer-events-auto flex items-center gap-0.5 rounded-xl p-1 shadow-float">
          <IconButton
            label={t('viewport.panel', { state: t(`viewport.panelStates.${panel}`) })}
            tipSide="top"
            onClick={() => view().setPanel(PANEL_MODES[(PANEL_MODES.indexOf(panel) + 1) % PANEL_MODES.length] ?? 'glass')}
          >
            <Eye size={16} />
          </IconButton>
          <IconButton label={t('viewport.labels')} tipSide="top" pressed={labels} onClick={() => view().setLabels(!labels)}>
            <Tag size={16} />
          </IconButton>
          <IconButton label={t('viewport.resetCamera')} tipSide="top" onClick={() => view().resetCamera()}>
            <RotateCcw size={16} />
          </IconButton>
          <IconButton label={t('viewport.screenshot')} tipSide="top" onClick={screenshot}>
            <Camera size={16} />
          </IconButton>
          <IconButton
            label={fullscreen ? t('viewport.exitFullscreen') : t('viewport.fullscreen')}
            tipSide="top"
            onClick={() => view().setFullscreen(!fullscreen)}
          >
            {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </IconButton>
        </div>
      </div>
    </>
  )
}
