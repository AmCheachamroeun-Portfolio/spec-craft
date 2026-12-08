import { useState } from 'react'
import { Popover } from 'radix-ui'
import { useTranslation } from 'react-i18next'
import { StudioSettings, Toggle } from '@/features/builder/StudioControls'
import { updateStudio } from '@/features/builder/studioActions'
import { DEFAULT_PRESENTATION } from '@/features/build/customization'
import { downloadDataUrl } from '@/features/export/download'
import { Button } from '@/shared/ui/button'
import { Field, Select } from '@/shared/ui/field'
import { notify } from '@/shared/ui/toast'
import { CAMERA_PRESETS, captureViewport, useView } from '@/stores/view'

const compositions = { landscape: [16, 9], square: [1, 1], portrait: [4, 5] } as const
type Composition = keyof typeof compositions

export function ShowcaseToolbar() {
  const { t } = useTranslation()
  const camera = useView((state) => state.cameraPreset)
  const [clean, setClean] = useState(false)
  const [composition, setComposition] = useState<Composition>('landscape')
  const [resolution, setResolution] = useState(1600)
  const [transparent, setTransparent] = useState(false)

  function capture() {
    const aspect = compositions[composition]
    const scale = resolution / Math.max(...aspect)
    const image = captureViewport({
      width: Math.round(aspect[0] * scale),
      height: Math.round(aspect[1] * scale),
      transparent,
    })
    if (image) downloadDataUrl(image, 'speccraft-showcase.png')
    else notify(t('viewport.captureFailed'), 'error')
  }
  if (clean)
    return (
      <Button
        size="sm"
        variant="secondary"
        className="absolute top-3 right-3 z-10"
        onClick={() => setClean(false)}
      >
        {t('studio.showControls')}
      </Button>
    )
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line bg-surface px-3 py-2">
      <Button size="sm" variant="secondary" onClick={useView.getState().endShowcase}>
        {t('studio.returnBuild')}
      </Button>
      <div className="min-w-28 flex-1 sm:max-w-56">
        <Select
          aria-label={t('viewport.cameraLabel')}
          value={camera}
          onChange={(event) => {
            const next = CAMERA_PRESETS.find((value) => value === event.currentTarget.value)
            if (!next) return
            useView.getState().setCamera(next)
            updateStudio((studio) => ({
              ...studio,
              presentation: { ...(studio.presentation ?? DEFAULT_PRESENTATION), camera: next },
            }))
          }}
        >
          {CAMERA_PRESETS.map((value) => (
            <option key={value} value={value}>
              {t(`viewport.camera.${value}`)}
            </option>
          ))}
        </Select>
      </div>
      <Popover.Root>
        <Popover.Trigger asChild>
          <Button size="sm">{t('studio.controls')}</Button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={8}
            collisionPadding={10}
            className="z-[90] max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-20px)] overflow-auto rounded-panel border border-line bg-surface p-3 shadow-float"
          >
            <StudioSettings showcase />
            <Button size="sm" className="mt-3" onClick={() => useView.getState().resetCamera()}>
              {t('viewport.resetCamera')}
            </Button>
            <div className="mt-3 space-y-2 border-t border-line pt-3">
              <Field label={t('studio.composition')}>
                {(id) => (
                  <Select
                    id={id}
                    value={composition}
                    onChange={(event) => {
                      const value = event.currentTarget.value
                      if (Object.hasOwn(compositions, value)) setComposition(value as Composition)
                    }}
                  >
                    {Object.keys(compositions).map((value) => (
                      <option key={value} value={value}>
                        {t(`studio.formats.${value}`)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t('studio.resolution')}>
                {(id) => (
                  <Select
                    id={id}
                    value={resolution}
                    onChange={(event) => setResolution(Number(event.currentTarget.value))}
                  >
                    {[960, 1600, 2048].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <Toggle checked={transparent} onChange={setTransparent}>
                {t('studio.transparency')}
              </Toggle>
              <Button size="sm" variant="primary" onClick={capture}>
                {t('studio.capture')}
              </Button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <Button size="sm" variant="ghost" onClick={() => setClean(true)}>
        {t('studio.cleanView')}
      </Button>
    </div>
  )
}
