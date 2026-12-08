import { useFrame } from '@react-three/fiber'
import { createContext, useContext, useLayoutEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react'
import { MathUtils, Mesh, MeshStandardMaterial, type Group } from 'three'
import type { CatalogItem } from '@/features/catalog/catalog'
import { itemForSlot, type ResolvedParts } from '@/features/build/parts'
import { mats } from './materials'
import type { Vec3 } from '@/features/build/mounting'
import type { Appearance, PartSlot } from '@/features/build/types'
import { useBuilderUi } from '@/features/builder/ui'
import { useView } from '@/stores/view'

export const InstalledPartsContext = createContext<ResolvedParts | null>(null)
export const InstalledPartContext = createContext<{ slot: PartSlot; item: CatalogItem } | null>(null)
export const VisualAppearanceContext = createContext<Appearance | null>(null)
export const SnapshotAppearanceContext = createContext<Appearance | null>(null)

/** 0 = assembled, 1 = fully exploded. Shared by every part so the whole build moves in sync. */
const ExplodeContext = createContext<MutableRefObject<number> | null>(null)

const motionPreference = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined

export function motionPaused() {
  return Boolean(motionPreference?.matches || (typeof document !== 'undefined' && document.hidden))
}

const finishMaterials = new Set([mats.softBlack, mats.matteBlack, mats.darkAlu, mats.gunmetal, mats.white])

export function ExplodeProvider({ children }: { children: ReactNode }) {
  const value = useRef(0)
  return (
    <ExplodeContext.Provider value={value}>
      <ExplodeDriver value={value} />
      {children}
    </ExplodeContext.Provider>
  )
}

function ExplodeDriver({ value }: { value: MutableRefObject<number> }) {
  useFrame((_, dt) => {
    const target = useView.getState().mode === 'exploded' ? 1 : 0
    const speed = motionPreference?.matches ? 1000 : 4.2
    const next = MathUtils.damp(value.current, target, speed, dt)
    value.current = Math.abs(next - target) < 0.0005 ? target : next
  })
  // Keep frames coming while the value is still travelling; useFrame cannot invalidate before it runs.
  useFrame(({ invalidate }) => {
    const target = useView.getState().mode === 'exploded' ? 1 : 0
    if (value.current !== target) invalidate()
  })
  return null
}

export function useExplode(): MutableRefObject<number> {
  const ref = useContext(ExplodeContext)
  const fallback = useRef(0)
  return ref ?? fallback
}

interface PartProps {
  slot: PartSlot
  position?: Vec3
  rotation?: Vec3
  /** Offset at full explosion, in the same frame as `position`. */
  explode?: Vec3
  /** Offset the part travels from when it is installed or removed. */
  enter?: Vec3
  present?: boolean
  /** Offset used while assembly mode holds the board beside the case (same frame as `position`). */
  outside?: Vec3
  isOutside?: boolean
  /** Parts outside the build (staged on the tray) cannot be exploded. */
  selectable?: boolean
  children: ReactNode
}

const ZERO: Vec3 = [0, 0, 0]

/**
 * A mountable part: positions it, animates explode and install/remove, and forwards clicks to the
 * selection store. Named `part:<slot>` so selection overlays can find it in the scene graph.
 */
export function Part({
  slot,
  position = ZERO,
  rotation = ZERO,
  explode = ZERO,
  enter = ZERO,
  present = true,
  outside = ZERO,
  isOutside = false,
  selectable = true,
  children,
}: PartProps) {
  const group = useRef<Group>(null)
  const snapshot = useContext(SnapshotAppearanceContext)
  const appearance = useContext(VisualAppearanceContext)
  const parts = useContext(InstalledPartsContext)
  const item = parts ? itemForSlot(parts, slot) : undefined
  const installed = useMemo(() => item ? { slot, item } : null, [item, slot])
  const finish = appearance?.studio?.finishes?.[slot]
  const finishColor = slot !== 'case' && finish?.partId === item?.id ? finish?.color : undefined

  useLayoutEffect(() => {
    if (!group.current || !finishColor) return
    const changed = new Map<Mesh, MeshStandardMaterial>()
    const materials = new Map<MeshStandardMaterial, MeshStandardMaterial>()
    group.current.traverse((child) => {
      if (!(child instanceof Mesh) || !(child.material instanceof MeshStandardMaterial) || !finishMaterials.has(child.material)) return
      const original = child.material
      let paint = materials.get(original)
      if (!paint) {
        paint = original.clone()
        paint.color.set(finishColor)
        materials.set(original, paint)
      }
      changed.set(child, original)
      child.material = paint
    })
    return () => {
      for (const [mesh, original] of changed) {
        if (mesh.material === materials.get(original)) mesh.material = original
      }
      for (const material of materials.values()) material.dispose()
    }
  }, [finishColor, item])

  const presence = useRef(0)
  const away = useRef(isOutside ? 1 : 0)
  const explodeRef = useExplode()
  const pos = useMemo(() => position, [position])

  useFrame(({ invalidate }, dt) => {
    const g = group.current
    if (!g || snapshot) return
    const speed = motionPreference?.matches ? 1000 : 7.5
    const target = present ? 1 : 0
    presence.current = MathUtils.damp(presence.current, target, speed, dt)
    if (Math.abs(presence.current - target) < 0.002) presence.current = target
    else invalidate()
    const e = explodeRef.current
    const gone = 1 - presence.current
    const outTarget = isOutside ? 1 : 0
    away.current = MathUtils.damp(away.current, outTarget, speed * 0.7, dt)
    if (Math.abs(away.current - outTarget) < 0.002) away.current = outTarget
    else invalidate()
    const o = away.current
    g.position.set(
      pos[0] + explode[0] * e + enter[0] * gone + outside[0] * o,
      pos[1] + explode[1] * e + enter[1] * gone + outside[1] * o,
      pos[2] + explode[2] * e + enter[2] * gone + outside[2] * o,
    )
    g.visible = presence.current > 0.003 || present
    const s = 0.94 + 0.06 * presence.current
    g.scale.setScalar(s)
  })

  return (
    <group
      ref={group}
      name={`part:${slot}`}
      userData={{ slot }}
      position={position}
      rotation={rotation}
      onClick={
        selectable
          ? (event) => {
              event.stopPropagation()
              const view = useView.getState()
              view.select(slot)
              if (!view.assembly.active && view.mode !== 'showcase' && useBuilderUi.getState().rightTab !== 'look') useBuilderUi.getState().setRightTab('part')
            }
          : undefined
      }
      onPointerOver={
        selectable
          ? (event) => {
              event.stopPropagation()
              useView.getState().hover(slot)
              document.body.style.cursor = 'pointer'
            }
          : undefined
      }
      onPointerOut={
        selectable
          ? () => {
              useView.getState().hover(null)
              document.body.style.cursor = ''
            }
          : undefined
      }
    >
      <InstalledPartContext.Provider value={installed}>{children}</InstalledPartContext.Provider>
    </group>
  )
}
