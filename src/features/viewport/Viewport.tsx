import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three'
import { useDisplayedBuild } from '@/features/builder/previewState'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { Button } from '@/shared/ui/button'
import { useSettings } from '@/stores/settings'
import { useView } from '@/stores/view'
import { QualityContext, type QualityProfile } from './quality'
import { useResolvedQuality } from './useResolvedQuality'
import { Scene } from './Scene'

type Status = 'loading' | 'ready' | 'restoring' | 'failed'
const RECOVERY_TIMEOUT_MS = 4500
const INITIALIZATION_TIMEOUT_MS = 12000

export function ViewportLoading() {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      className="absolute inset-0 grid place-content-center justify-items-center gap-3 bg-surface-2 p-4 text-center text-sm text-fg-muted"
    >
      <span
        className="size-5 animate-spin rounded-full border-2 border-line-strong border-t-accent-strong"
        aria-hidden
      />
      {t('viewport.initializing')}
    </div>
  )
}

function Notice({
  status,
  retry,
}: {
  status: 'restoring' | 'failed' | 'loading'
  retry: () => void
}) {
  const { t } = useTranslation()
  if (status === 'loading') return <ViewportLoading />
  return (
    <div className="absolute inset-0 z-10 grid place-items-center overflow-auto bg-surface-2/95 p-4 text-center">
      <div className="max-w-xs">
        <div role="status">
          <p className="text-sm font-semibold">
            {t(status === 'restoring' ? 'viewport.contextLost' : 'viewport.errorTitle')}
          </p>
          <p className="mt-2 text-sm text-fg-muted">
            {t(status === 'restoring' ? 'viewport.recoveryHint' : 'viewport.recoveryFailed')}
          </p>
        </div>
        <Button className="mt-3" variant="primary" onClick={retry}>
          {t('viewport.retry')}
        </Button>
      </div>
    </div>
  )
}

/** Observe the actual renderer for this mount. Cleanup runs before R3F releases its WebGL context. */
function RendererLifecycle({
  onStatus,
  onRestore,
}: {
  onStatus: (status: Status) => void
  onRestore: () => void
}) {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const awaitingFrame = useRef(true)
  const animation = useRef(0)
  const deadline = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useFrame(() => {
    if (!awaitingFrame.current || gl.getContext().isContextLost()) return
    awaitingFrame.current = false
    animation.current = requestAnimationFrame(() => {
      if (gl.getContext().isContextLost()) return
      clearTimeout(deadline.current)
      onStatus('ready')
    })
  })

  useEffect(() => {
    const canvas = gl.domElement
    const lost = (event?: Event) => {
      event?.preventDefault()
      cancelAnimationFrame(animation.current)
      awaitingFrame.current = true
      clearTimeout(deadline.current)
      onStatus('restoring')
      deadline.current = setTimeout(() => onStatus('failed'), RECOVERY_TIMEOUT_MS)
    }
    const restored = () => {
      // Recovery is under way: the loss timer must not report a failure while the scene re-uploads.
      // The startup timeout in ViewportRenderer covers a restore that never draws a frame.
      clearTimeout(deadline.current)
      onRestore()
      get().invalidate()
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    if (gl.getContext().isContextLost()) lost()
    return () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      clearTimeout(deadline.current)
      cancelAnimationFrame(animation.current)
    }
  }, [get, gl, onRestore, onStatus])

  return null
}

export default function Viewport() {
  const setting = useSettings((s) => s.quality)
  const profile = useResolvedQuality()
  return <ViewportRenderer key={setting} profile={profile} />
}

function ViewportRenderer({ profile }: { profile: QualityProfile }) {
  const { t } = useTranslation()
  const background = useDisplayedBuild().appearance.background
  const [attempt, setAttempt] = useState(0)
  const [restoreCount, setRestoreCount] = useState(0)
  const [status, setStatus] = useState<Status>('loading')
  const [startupExpired, setStartupExpired] = useState(false)
  const gl = useMemo(
    () => ({
      antialias: profile.antialias,
      alpha: true,
      powerPreference: 'default' as const,
      preserveDrawingBuffer: false,
    }),
    [profile.antialias],
  )

  const onRestore = useCallback(() => {
    setStatus('loading')
    setStartupExpired(false)
    setRestoreCount((count) => count + 1)
  }, [])

  const retry = useCallback(() => {
    setStartupExpired(false)
    setStatus('loading')
    setAttempt((current) => current + 1)
  }, [])

  useEffect(() => {
    if (status !== 'loading') return
    const timer = setTimeout(() => setStartupExpired(true), INITIALIZATION_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [attempt, status])

  return (
    <div className="viewport-surface relative h-full w-full" data-bg={background}>
      <ErrorBoundary key={attempt} fallback={() => <Notice status="failed" retry={retry} />}>
        <Canvas
          frameloop={status === 'restoring' || status === 'failed' ? 'never' : 'demand'}
          className="transition-opacity duration-200"
          style={{ opacity: status === 'ready' ? 1 : 0 }}
          dpr={profile.dpr}
          shadows={profile.shadows ? 'percentage' : false}
          camera={{ fov: 32, near: 0.05, far: 20, position: [-0.7, 0.55, 1.1] }}
          gl={gl}
          onCreated={({ gl: renderer }) => {
            renderer.toneMapping = ACESFilmicToneMapping
            renderer.outputColorSpace = SRGBColorSpace
          }}
          onPointerMissed={() => useView.getState().select(null)}
          aria-label={t('viewport.label')}
          role="img"
        >
          <QualityContext.Provider value={profile}>
            <RendererLifecycle onStatus={setStatus} onRestore={onRestore} />
            <Scene restoreCount={restoreCount} />
          </QualityContext.Provider>
        </Canvas>
        {status !== 'ready' ? (
          <Notice
            status={startupExpired && status === 'loading' ? 'failed' : status}
            retry={retry}
          />
        ) : null}
      </ErrorBoundary>
    </div>
  )
}
