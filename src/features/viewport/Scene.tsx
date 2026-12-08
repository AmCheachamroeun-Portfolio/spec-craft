import { Environment, Lightformer } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { Color, PerspectiveCamera, Vector2, type Group } from 'three'
import { DEFAULT_PRESENTATION } from '@/features/build/customization'
import { useEffect, useRef } from 'react'
import { useDisplayedBuild } from '@/features/builder/previewState'
import { registerCapture, useView } from '@/stores/view'
import { Airflow } from './Airflow'
import { BakedShadows } from './BakedShadows'
import { CameraRig } from './CameraRig'
import { LIGHTING } from './lighting'
import { ExplodeProvider } from './motion'
import { Measurements } from './Measurements'
import { PcAssembly } from './PcAssembly'
import { useQualityProfile } from './quality'
import { SelectionOverlay } from './SelectionOverlay'
import { StudioLights } from './StudioLights'
import { ThumbnailCapture } from './ThumbnailCapture'

function CaptureBridge() {
  const { gl, scene, camera, invalidate } = useThree()
  const appearance = useDisplayedBuild().appearance
  useEffect(() => {
    return registerCapture((options) => {
      if (gl.getContext().isContextLost()) return null
      if (!options?.width || !options.height || !(camera instanceof PerspectiveCamera)) {
        gl.render(scene, camera)
        return gl.domElement.toDataURL(options?.type ?? 'image/png', 0.92)
      }
      const cap = Math.min(2048, gl.capabilities.maxTextureSize)
      const scale = Math.min(1, cap / Math.max(options.width, options.height))
      const width = Math.max(1, Math.round(options.width * scale))
      const height = Math.max(1, Math.round(options.height * scale))
      const savedSize = gl.getSize(new Vector2())
      const savedDpr = gl.getPixelRatio()
      const previous = scene.background
      const capture = camera.clone()
      capture.aspect = width / height
      const vertical = Math.tan((camera.fov * Math.PI) / 360)
      capture.fov = Math.atan(vertical * Math.max(1, camera.aspect / capture.aspect)) * 360 / Math.PI
      capture.updateProjectionMatrix()
      const dark = document.documentElement.dataset.theme === 'dark'
      const colors = { graphite: dark ? '#20242b' : '#c4cad2', paper: dark ? '#414650' : '#eceef2', slate: '#313a49', sand: '#bca991', neutral: dark ? '#37393c' : '#c7c8ca', mist: dark ? '#2b3646' : '#dce4ef' }
      try {
        gl.setDrawingBufferSize(width, height, 1)
        scene.background = options.transparent ? null : new Color(colors[appearance.background])
        gl.render(scene, capture)
        const image = gl.domElement.toDataURL(options.type ?? 'image/png')
        return image === 'data:,' ? null : image
      } finally {
        scene.background = previous
        gl.setDrawingBufferSize(savedSize.x, savedSize.y, savedDpr)
        invalidate()
      }
    })
  }, [gl, scene, camera, appearance.background, invalidate])
  return null
}

function AnimationWake() {
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const wake = () => { if (!document.hidden) invalidate() }
    document.addEventListener('visibilitychange', wake)
    media.addEventListener('change', wake)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      media.removeEventListener('change', wake)
    }
  }, [invalidate])
  return null
}

export function Scene({ restoreCount }: { restoreCount: number }) {
  const quality = useQualityProfile()
  const appearance = useDisplayedBuild().appearance
  const lightingId = appearance.lighting
  const floor = (appearance.studio?.presentation ?? DEFAULT_PRESENTATION).floor
  const mode = useView((s) => s.mode)
  const measure = useView((s) => s.measure && s.mode !== 'showcase')
  const light = LIGHTING[lightingId]
  const assembly = useRef<Group>(null)

  return (
    <>
      <CaptureBridge />
      <AnimationWake />
      <ThumbnailCapture />
      <CameraRig />
      <StudioLights light={light} quality={quality} />

      <Environment
        key={`environment-${restoreCount}`}
        resolution={quality.envResolution}
        environmentIntensity={light.env}
        frames={1}
      >
        <Lightformer
          form="rect"
          intensity={2.4}
          position={[0, 4, 1]}
          scale={[8, 4, 1]}
          rotation-x={Math.PI / 2}
        />
        <Lightformer
          form="rect"
          intensity={1.4}
          position={[-4, 1.5, 2]}
          scale={[1.5, 4, 1]}
          rotation-y={Math.PI / 2}
        />
        <Lightformer
          form="rect"
          intensity={1}
          position={[4, 1, -1]}
          scale={[1.5, 3, 1]}
          rotation-y={-Math.PI / 2}
        />
        <Lightformer form="ring" intensity={0.6} position={[0, 1.2, -4]} scale={4} />
      </Environment>

      <ExplodeProvider>
        <group scale={0.001}>
          <group ref={assembly}>
            <PcAssembly />
          </group>
          {mode === 'airflow' ? <Airflow /> : null}
          {measure ? <Measurements /> : null}
        </group>
      </ExplodeProvider>

      {quality.shadows && floor ? (
        <mesh position={[0, -0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[2.5, 2.5]} />
          <shadowMaterial transparent opacity={0.17} depthWrite={false} />
        </mesh>
      ) : null}
      {quality.shadows || (quality.contactShadows && floor) ? (
        <BakedShadows
          key={`shadows-${restoreCount}`}
          root={assembly}
          lightShadows={quality.shadows}
          contact={
            quality.contactShadows && floor
              ? {
                  position: [0, -0.0052, 0],
                  opacity: 0.45,
                  scale: 1.7,
                  blur: 2.8,
                  far: 0.5,
                  resolution: quality.contactResolution,
                  color: '#000000',
                }
              : null
          }
        />
      ) : null}
      {mode !== 'showcase' ? <SelectionOverlay /> : null}
    </>
  )
}
