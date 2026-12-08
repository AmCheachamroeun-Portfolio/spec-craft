import { useFrame } from '@react-three/fiber'
import { useContext, useEffect, useMemo, useRef, type ComponentProps } from 'react'
import { Color, type BufferGeometry } from 'three'
import {
  globalLight,
  independentLight,
  lampSupported,
  legacyLight,
  type ZoneName,
} from '@/features/build/customization'
import type { RgbTarget } from '@/features/build/types'
import { useBuild } from '@/stores/build'
import { lightMaterial } from './materials'
import {
  InstalledPartContext,
  motionPaused,
  SnapshotAppearanceContext,
  VisualAppearanceContext,
} from './motion'

const scratch = new Color()
const end = new Color()

interface GlowProps extends Omit<ComponentProps<'mesh'>, 'geometry' | 'material'> {
  geometry: BufferGeometry
  target: RgbTarget
  zone?: ZoneName
  slot?: string
  phase?: number
}

/** Animation touches the existing diffuser material, independently of React and the hardware mesh. */
export function Glow({ geometry, target, zone = 'main', slot, phase = 0, ...props }: GlowProps) {
  const part = useContext(InstalledPartContext)
  const snapshot = useContext(SnapshotAppearanceContext)
  const liveAppearance = useContext(VisualAppearanceContext)
  const material = useMemo(() => lightMaterial(), [])
  const time = useRef(0)
  useEffect(() => () => material.dispose(), [material])

  const fallback = useBuild((state) => snapshot || liveAppearance ? null : state.build.appearance)
  const appearance = (snapshot ?? liveAppearance ?? fallback)!
  const studio = appearance.studio
  const local = part ? { ...part, key: `${part.slot}/${zone}`, target } : null
  const profile = studio?.synchronized
    ? globalLight(appearance)
    : local
      ? independentLight(appearance, local)
      : (studio?.global ?? legacyLight(appearance, target, slot))
  const fixed = part?.item.led?.kind === 'single' ? part.item.led.color : undefined
  const component = part?.slot.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0) ?? 0
  const spatial = (component % 11) * 0.055 + (zone === 'rear-ring' ? 0.32 : zone === 'hub' ? 0.18 : 0)

  useFrame(({ clock, invalidate }, dt) => {
    if (studio?.enabled === false || profile.effect === 'off' || profile.brightness === 0) {
      material.emissiveIntensity = 0
      return
    }
    const moving = !snapshot && !motionPaused()
    const animate = !fixed && profile.effect !== 'static' && profile.effect !== 'gradient'
    if (moving && animate) {
      time.current += Math.min(dt, 0.05) * profile.speed
      invalidate()
    }
    const direction = profile.reverse ? -1 : 1
    const progress =
      (studio?.synchronized && moving ? clock.elapsedTime * profile.speed : time.current) *
      direction
    const stagger =
      studio?.synchronized && profile.effect !== 'wave' && profile.effect !== 'gradient'
        ? 0
        : phase + spatial
    const palette = profile.palette
    let power = profile.brightness
    scratch.set(fixed ?? palette[0] ?? '#ffffff')
    if (profile.effect === 'rainbow' && !fixed) {
      scratch.setHSL((((progress * 0.18 + stagger) % 1) + 1) % 1, 0.8, 0.53)
    } else if (!fixed && profile.effect === 'breathing') {
      power *= 0.5 + 0.5 * (0.5 + 0.5 * Math.sin(progress * 2.4 + stagger * Math.PI * 2))
    } else if (
      palette.length > 1 &&
      !fixed &&
      ['cycle', 'gradient', 'wave'].includes(profile.effect)
    ) {
      const position =
        profile.effect === 'gradient'
          ? direction * stagger
          : progress * 0.45 + (profile.effect === 'wave' ? stagger : 0)
      const index = (((position % 1) + 1) % 1) * palette.length
      const step = Math.floor(index)
      scratch.set(palette[step]!).lerp(end.set(palette[(step + 1) % palette.length]!), index - step)
    } else if (!fixed && profile.effect === 'wave') {
      power *= 0.75 + 0.25 * Math.cos(progress * 3 + stagger * 6.283)
    }
    material.emissive.copy(scratch)
    material.emissiveIntensity = power * 1.65
  })

  if (part && !lampSupported(part.item, zone)) return null
  return <mesh geometry={geometry} material={material} {...props} />
}
