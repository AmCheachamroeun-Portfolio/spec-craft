import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { useDisplayedBuild } from '@/features/builder/preview'
import { registerCapture, useView } from '@/stores/view'
import { Airflow } from './Airflow'
import { CameraRig } from './CameraRig'
import { LIGHTING } from './lighting'
import { ExplodeProvider } from './motion'
import { PcAssembly } from './PcAssembly'
import { useQualityProfile } from './quality'
import { SelectionOverlay } from './SelectionOverlay'
import { StudioLights } from './StudioLights'
import { ThumbnailCapture } from './ThumbnailCapture'

function CaptureBridge() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    return registerCapture((options) => {
      if (gl.getContext().isContextLost()) return null
      gl.render(scene, camera)
      return gl.domElement.toDataURL(options?.type ?? 'image/png', 0.92)
    })
  }, [gl, scene, camera])
  return null
}

export function Scene({ restoreCount }: { restoreCount: number }) {
  const quality = useQualityProfile()
  const lightingId = useDisplayedBuild().appearance.lighting
  const mode = useView((s) => s.mode)
  const light = LIGHTING[lightingId]

  return (
    <>
      <CaptureBridge />
      <ThumbnailCapture />
      <CameraRig />
      <StudioLights light={light} quality={quality} />

      <Environment
        key={restoreCount}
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
          <PcAssembly />
          {mode === 'airflow' ? <Airflow /> : null}
        </group>
      </ExplodeProvider>

      {quality.shadows ? (
        <mesh position={[0, -0.006, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[2.5, 2.5]} />
          <shadowMaterial transparent opacity={0.17} depthWrite={false} />
        </mesh>
      ) : null}
      {quality.contactShadows ? (
        <ContactShadows
          key={restoreCount}
          position={[0, -0.0052, 0]}
          opacity={0.45}
          scale={1.7}
          blur={2.8}
          far={0.5}
          resolution={quality.contactResolution}
          color="#000000"
        />
      ) : null}
      <SelectionOverlay />
    </>
  )
}
