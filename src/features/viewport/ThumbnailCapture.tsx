import { createPortal, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Box3,
  PerspectiveCamera,
  Scene,
  Vector3,
  Vector4,
  type Group,
  type WebGLRenderer,
} from 'three'
import { registerThumbnailCapture, THUMBNAIL_MAX_CHARS } from '@/features/builds/thumbnail'
import type { Build } from '@/features/build/types'
import { LIGHTING } from './lighting'
import { SnapshotAppearanceContext } from './motion'
import { PcAssembly } from './PcAssembly'
import { QUALITY_PROFILES, QualityContext } from './quality'
import { StudioLights } from './StudioLights'

interface Shot {
  build: Build
  finish: (image: string | null) => void
}

const WIDTH = 320
const HEIGHT = 200

function encodeShot(gl: WebGLRenderer, scene: Scene, model: Group): string | null {
  if (gl.getContext().isContextLost()) return null
  const bounds = new Box3().setFromObject(model)
  if (bounds.isEmpty()) return null
  const centre = bounds.getCenter(new Vector3())
  const radius = bounds.getSize(new Vector3()).length() / 2
  const camera = new PerspectiveCamera(32, WIDTH / HEIGHT, 0.02, 20)
  camera.position
    .copy(centre)
    .addScaledVector(
      new Vector3(-1, 0.42, 0.73).normalize(),
      (radius / Math.sin((Math.PI * 16) / 180)) * 0.88,
    )
  camera.lookAt(centre)

  const source = gl.domElement
  const scale = Math.min(1, source.width / WIDTH, source.height / HEIGHT)
  if (scale < 0.25) return null
  const width = Math.floor(WIDTH * scale)
  const height = Math.floor(HEIGHT * scale)
  const output = document.createElement('canvas')
  output.width = WIDTH
  output.height = HEIGHT
  const ctx = output.getContext('2d')
  if (!ctx) return null

  const viewport = gl.getViewport(new Vector4())
  const scissor = gl.getScissor(new Vector4())
  const scissorTest = gl.getScissorTest()
  const dpr = gl.getPixelRatio()
  try {
    // Use a small region of the existing framebuffer. The interactive camera and scene are untouched.
    gl.setViewport(0, 0, width / dpr, height / dpr)
    gl.setScissor(0, 0, width / dpr, height / dpr)
    gl.setScissorTest(true)
    gl.render(scene, camera)
    ctx.drawImage(source, 0, source.height - height, width, height, 0, 0, WIDTH, HEIGHT)
    for (const format of ['image/webp', 'image/jpeg']) {
      for (const quality of [0.78, 0.6, 0.42]) {
        const image = output.toDataURL(format, quality)
        if (image.startsWith(`data:${format};`) && image.length <= THUMBNAIL_MAX_CHARS) return image
      }
    }
    return null
  } finally {
    gl.setViewport(viewport)
    gl.setScissor(scissor)
    gl.setScissorTest(scissorTest)
  }
}

function Snapshot({
  shot,
  target,
  interactive,
}: {
  shot: Shot
  target: Scene
  interactive: Scene
}) {
  const model = useRef<Group>(null)
  const { gl, camera, invalidate } = useThree()
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      let image: string | null = null
      try {
        target.environment = interactive.environment
        target.environmentIntensity = interactive.environmentIntensity
        if (model.current) image = encodeShot(gl, target, model.current)
      } catch {
        // The saved build is usable even when capture is unavailable.
      } finally {
        target.environment = null
        shot.finish(image)
        if (!gl.getContext().isContextLost()) gl.render(interactive, camera)
        invalidate()
      }
    })
    return () => cancelAnimationFrame(frame)
  }, [camera, gl, interactive, invalidate, shot, target])

  return (
    <QualityContext.Provider value={QUALITY_PROFILES.low}>
      <color attach="background" args={['#303641']} />
      <StudioLights
        light={LIGHTING[shot.build.appearance.lighting]}
        quality={QUALITY_PROFILES.low}
      />
      <group ref={model} scale={0.001}>
        <SnapshotAppearanceContext.Provider value={shot.build.appearance}>
          <PcAssembly snapshot={shot.build} />
        </SnapshotAppearanceContext.Provider>
      </group>
    </QualityContext.Provider>
  )
}

/** A snapshot scene exists only during capture and shares the Builder renderer. */
export function ThumbnailCapture() {
  const interactive = useThree((s) => s.scene)
  const target = useMemo(() => new Scene(), [])
  const [shot, setShot] = useState<Shot | null>(null)
  const pending = useRef<Shot | null>(null)
  useEffect(() => {
    const unregister = registerThumbnailCapture(
      (build) =>
        new Promise((resolve) => {
          pending.current?.finish(null)
          const timer = setTimeout(() => request.finish(null), 2500)
          const request: Shot = {
            build,
            finish: (image) => {
              clearTimeout(timer)
              resolve(image)
              if (pending.current !== request) return
              pending.current = null
              setShot(null)
            },
          }
          pending.current = request
          setShot(request)
        }),
    )
    return () => {
      unregister()
      const request = pending.current
      pending.current = null
      request?.finish(null)
    }
  }, [])
  return shot
    ? createPortal(<Snapshot shot={shot} target={target} interactive={interactive} />, target)
    : null
}
