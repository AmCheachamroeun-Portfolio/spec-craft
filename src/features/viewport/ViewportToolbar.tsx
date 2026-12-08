import { Camera, Eye, Maximize2, Minimize2, RotateCcw, Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { IconButton } from '@/shared/ui/icon-button'
import { Segmented } from '@/shared/ui/segmented'
import { notify } from '@/shared/ui/toast'
import { CAMERA_PRESETS, captureViewport, PANEL_MODES, useView, VIEW_MODES } from '@/stores/view'

/** Floating controls over the 3D view: view mode, camera presets, glass panel, labels and capture. */
export function ViewportToolbar() {
  const { t } = useTranslation()
  const mode = useView((s) => s.mode)
  const panel = useView((s) => s.panel)
  const camera = useView((s) => s.cameraPreset)
  const labels = useView((s) => s.labels)
  const fullscreen = useView((s) => s.fullscreen)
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
