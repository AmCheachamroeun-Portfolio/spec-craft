import { Canvas } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { detectQuality, QUALITY_PROFILES, QualityContext, type ResolvedQuality } from './quality'
import { Scene } from './Scene'

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex h-full items-center justify-center p-8 text-center">
      <div className="max-w-sm">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-2 text-sm text-fg-muted">{body}</p>
      </div>
    </div>
  )
}

const ORDER: ResolvedQuality[] = ['low', 'medium', 'high']

/**
 * The 3D viewport. The canvas renders on demand, so an idle scene costs no GPU time; animations
 * (explode, install, RGB, showcase) request frames while they run.
 */
export default function Viewport() {
  const { t } = useTranslation()
  const setting = useSettings((s) => s.quality)
  const background = useBuild((s) => s.build.appearance.background)
  const [supported] = useState(webglAvailable)
  const [auto, setAuto] = useState<ResolvedQuality>(detectQuality)
  const [lost, setLost] = useState(false)
  const level: ResolvedQuality = setting === 'auto' ? auto : setting
  const profile = QUALITY_PROFILES[level]

  const onDecline = useCallback(() => setAuto((current) => ORDER[Math.max(0, ORDER.indexOf(current) - 1)] ?? 'low'), [])
  const gl = useMemo(
    () => ({ antialias: profile.antialias, alpha: true, powerPreference: 'high-performance' as const, preserveDrawingBuffer: false }),
    [profile.antialias],
  )

  useEffect(() => {
    useView.getState().select(null)
  }, [])

  if (!supported) return <Notice title={t('viewport.noWebglTitle')} body={t('viewport.noWebglBody')} />

  return (
    <div className="viewport-surface relative h-full w-full" data-bg={background}>
      <ErrorBoundary fallback={() => <Notice title={t('viewport.errorTitle')} body={t('viewport.errorBody')} />} >
        <Canvas
          key={`${profile.antialias}`}
          frameloop="demand"
          dpr={profile.dpr}
          shadows={profile.shadows ? 'soft' : false}
          camera={{ fov: 32, near: 0.05, far: 20, position: [-0.7, 0.55, 1.1] }}
          gl={gl}
          onCreated={({ gl: renderer, invalidate }) => {
            renderer.toneMapping = ACESFilmicToneMapping
            renderer.toneMappingExposure = 1
            renderer.outputColorSpace = SRGBColorSpace
            const el = renderer.domElement
            el.addEventListener('webglcontextlost', (event) => {
              event.preventDefault()
              setLost(true)
            })
            el.addEventListener('webglcontextrestored', () => {
              setLost(false)
              invalidate()
            })
          }}
          aria-label={t('viewport.label')}
          role="img"
        >
          <QualityContext.Provider value={profile}>
            {setting === 'auto' ? <PerformanceMonitor onDecline={onDecline} flipflops={2} /> : null}
            <Scene />
          </QualityContext.Provider>
        </Canvas>
      </ErrorBoundary>
      {lost ? (
        <div className="absolute inset-0 grid place-items-center bg-black/40 text-sm text-white">{t('viewport.contextLost')}</div>
      ) : null}
    </div>
  )
}
