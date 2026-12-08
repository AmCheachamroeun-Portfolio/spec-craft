import { ContactShadows, Environment, Lightformer } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect } from 'react'
import { useBuild } from '@/stores/build'
import { registerCapture, useView } from '@/stores/view'
import { Airflow } from './Airflow'
import { CameraRig } from './CameraRig'
import { LIGHTING } from './lighting'
import { ExplodeProvider } from './motion'
import { PcAssembly } from './PcAssembly'
import { useQualityProfile } from './quality'
import { SelectionOverlay } from './SelectionOverlay'

function CaptureBridge() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    registerCapture((options) => {
      gl.render(scene, camera)
      return gl.domElement.toDataURL(options?.type ?? 'image/png', 0.92)
    })
    return () => registerCapture(null)
  }, [gl, scene, camera])
  return null
}

/** Clicking empty space clears the selection. */
function Backdrop() {
  return (
    <mesh position={[0, 0.2, -1]} onPointerMissed={() => useView.getState().select(null)} visible={false}>
      <planeGeometry args={[0.001, 0.001]} />
    </mesh>
  )
}

export function Scene() {
  const quality = useQualityProfile()
  const lightingId = useBuild((s) => s.build.appearance.lighting)
  const mode = useView((s) => s.mode)
  const light = LIGHTING[lightingId]

  return (
    <>
      <CaptureBridge />
      <CameraRig />
      <ambientLight intensity={light.ambient} />
      <directionalLight
        color={light.key.color}
        intensity={light.key.intensity}
        position={light.key.position as unknown as [number, number, number]}
        castShadow={quality.shadows}
        shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
        shadow-camera-left={-0.7}
        shadow-camera-right={0.7}
        shadow-camera-top={0.9}
        shadow-camera-bottom={-0.3}
        shadow-camera-near={0.2}
        shadow-camera-far={4}
        shadow-bias={-0.0004}
        shadow-normalBias={0.002}
      />
      <directionalLight color={light.fill.color} intensity={light.fill.intensity} position={light.fill.position as unknown as [number, number, number]} />
      <directionalLight color={light.rim.color} intensity={light.rim.intensity} position={light.rim.position as unknown as [number, number, number]} />

      <Environment resolution={quality.envResolution} environmentIntensity={light.env} frames={1}>
        <Lightformer form="rect" intensity={2.4} position={[0, 4, 1]} scale={[8, 4, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={1.4} position={[-4, 1.5, 2]} scale={[1.5, 4, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={1} position={[4, 1, -1]} scale={[1.5, 3, 1]} rotation-y={-Math.PI / 2} />
        <Lightformer form="ring" intensity={0.6} position={[0, 1.2, -4]} scale={4} />
      </Environment>

      <ExplodeProvider>
        <group scale={0.001}>
          <PcAssembly />
          {mode === 'airflow' ? <Airflow /> : null}
        </group>
      </ExplodeProvider>

      {quality.contactShadows ? (
        <ContactShadows position={[0, -0.0052, 0]} opacity={0.5} scale={2.2} blur={2.6} far={0.5} resolution={quality.contactResolution} color="#000000" />
      ) : null}
      <Backdrop />
      <SelectionOverlay />

      {quality.bloom ? (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <Bloom mipmapBlur intensity={0.65} luminanceThreshold={1} luminanceSmoothing={0.2} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      ) : null}
    </>
  )
}
