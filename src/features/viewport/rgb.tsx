import { useFrame } from '@react-three/fiber'
import { useContext, useEffect, useMemo, type ComponentProps } from 'react'
import { Color, type BufferGeometry, type MeshStandardMaterial } from 'three'
import type { RgbTarget } from '@/features/build/types'
import { useBuild } from '@/stores/build'
import { lightMaterial } from './materials'
import { SnapshotAppearanceContext } from './motion'

const scratch = new Color()

/** Peak emissive strength. Above 1 so that only lit parts pass the bloom threshold. */
const BOOST = 2.2

/**
 * Returns an emissive material that follows the build's lighting settings every frame.
 * Static colours cost nothing after the first frame; breathing and rainbow keep the loop running.
 */
export function useRgbMaterial(target: RgbTarget, slot?: string, phase = 0): MeshStandardMaterial {
  const snapshot = useContext(SnapshotAppearanceContext)
  const material = useMemo(() => lightMaterial(), [])
  useEffect(() => () => material.dispose(), [material])

  useFrame(({ clock, invalidate }) => {
    const { rgb } = snapshot ?? useBuild.getState().build.appearance
    const { effect, intensity, colors, fanOverrides } = rgb
    if (effect === 'off' || intensity <= 0) {
      material.emissiveIntensity = 0
      return
    }
    const base = (slot ? fanOverrides[slot] : undefined) ?? colors[target]
    const t = snapshot ? 0 : clock.elapsedTime
    let level = intensity
    if (effect === 'rainbow') {
      scratch.setHSL((t * 0.12 + phase) % 1, 0.85, 0.55)
      if (!snapshot) invalidate()
    } else {
      scratch.set(base)
      if (effect === 'breathing') {
        level *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.7 + phase * 6.28))
        if (!snapshot) invalidate()
      }
    }
    material.emissive.copy(scratch)
    material.emissiveIntensity = level * BOOST
  })
  return material
}

interface GlowProps extends Omit<ComponentProps<'mesh'>, 'geometry' | 'material'> {
  geometry: BufferGeometry
  target: RgbTarget
  slot?: string
  phase?: number
}

/** A mesh that glows with the build's RGB settings. */
export function Glow({ geometry, target, slot, phase, ...props }: GlowProps) {
  const material = useRgbMaterial(target, slot, phase)
  return <mesh geometry={geometry} material={material} {...props} />
}
