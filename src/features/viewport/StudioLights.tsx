import type { LightingSpec } from './lighting'
import type { QualityProfile } from './quality'

export function StudioLights({ light, quality }: { light: LightingSpec; quality: QualityProfile }) {
  return (
    <>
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
      <directionalLight
        color={light.fill.color}
        intensity={light.fill.intensity}
        position={light.fill.position as unknown as [number, number, number]}
      />
      <directionalLight
        color={light.rim.color}
        intensity={light.rim.intensity}
        position={light.rim.position as unknown as [number, number, number]}
      />
    </>
  )
}
