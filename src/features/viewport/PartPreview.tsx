import { Bounds, Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useState, type ReactElement, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ACESFilmicToneMapping, SRGBColorSpace } from 'three'
import type { CatalogItem } from '@/features/catalog/catalog'
import type { Category } from '@/features/catalog/schemas'
import { ErrorBoundary } from '@/shared/ErrorBoundary'
import { QUALITY_PROFILES, QualityContext } from './quality'
import { MODEL_REGISTRY } from './models/registry'
import { PaintProvider } from './paint'

type Euler3 = [number, number, number]

/**
 * Rotations (innermost first) that turn each model's own frame so its most recognisable side faces
 * the preview camera. Board-mounted parts share a frame with +z leaving the board; the graphics card
 * carries its fans on -y, memory stands on edge, and the Wi-Fi card is a thin PCB.
 */
const DISPLAY_ROTATION: Partial<Record<Category, Euler3[]>> = {
  case: [[0, 2.4, 0]],
  motherboard: [[0, 0.5, 0]],
  gpu: [[-Math.PI / 2, 0, 0]],
  ram: [[0, -Math.PI / 2, 0], [0, 0, Math.PI / 2], [0, 0.45, 0]],
  accessory: [[-Math.PI / 2, 0, 0], [0, Math.PI - 0.5, 0]],
}

function Oriented({ rotations, children }: { rotations: Euler3[]; children: ReactNode }) {
  // The first entry wraps the model directly (innermost); each later entry wraps the previous one.
  return rotations.reduce<ReactNode>((inner, rotation, index) => <group key={index} rotation={rotation}>{inner}</group>, children) as ReactElement
}

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

/** A single catalog part on a neutral stage. Drag to rotate, scroll or pinch to zoom. */
export default function PartPreview({ item }: { item: CatalogItem }) {
  const { t } = useTranslation()
  const [supported] = useState(webglAvailable)
  const entry = MODEL_REGISTRY[item.model.builder]
  const rotations = DISPLAY_ROTATION[item.category] ?? []
  const profile = QUALITY_PROFILES.medium
  const Model = entry.Component

  if (!supported) {
    return (
      <div className="grid h-full place-items-center p-4 text-center text-[13px] text-fg-muted">{t('viewport.noWebglBody')}</div>
    )
  }

  return (
    <ErrorBoundary fallback={() => <div className="grid h-full place-items-center p-4 text-[13px] text-fg-muted">{t('viewport.errorBody')}</div>}>
      <Canvas
        key={item.id}
        frameloop="demand"
        dpr={[1, 1.75]}
        camera={{ fov: 30, near: 0.01, far: 10, position: [0.35, 0.3, 0.6] }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping
          gl.outputColorSpace = SRGBColorSpace
        }}
        role="img"
        aria-label={t('explorer.previewLabel', { name: item.name })}
      >
        <QualityContext.Provider value={profile}>
          <PaintProvider color="#2a2d33">
            <ambientLight intensity={0.35} />
            <directionalLight position={[-1, 1.6, 1.4]} intensity={2.4} />
            <directionalLight position={[1.4, 0.6, 0.8]} intensity={0.9} color="#dfe8ff" />
            <directionalLight position={[0.4, 1, -1.5]} intensity={1.3} />
            <Environment resolution={128} environmentIntensity={0.9} frames={1}>
              <Lightformer form="rect" intensity={2.4} position={[0, 4, 1]} scale={[8, 4, 1]} rotation-x={Math.PI / 2} />
              <Lightformer form="rect" intensity={1.4} position={[-4, 1.5, 2]} scale={[1.5, 4, 1]} rotation-y={Math.PI / 2} />
              <Lightformer form="rect" intensity={1} position={[4, 1, -1]} scale={[1.5, 3, 1]} rotation-y={-Math.PI / 2} />
              <Lightformer form="ring" intensity={0.6} position={[0, 1.2, -4]} scale={4} />
              <Lightformer form="rect" intensity={1.6} position={[0.8, 0.8, 5]} scale={[7, 4, 1]} rotation-y={Math.PI} />
            </Environment>
            <Bounds fit clip observe margin={1.25}>
              <group scale={0.001}>
                <Oriented rotations={rotations}>
                  <Model item={item} />
                </Oriented>
              </group>
            </Bounds>
            <OrbitControls makeDefault enablePan={false} enableDamping dampingFactor={0.12} />
          </PaintProvider>
        </QualityContext.Provider>
      </Canvas>
    </ErrorBoundary>
  )
}
