import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { Color, MeshStandardMaterial } from 'three'

interface Paint {
  exterior: MeshStandardMaterial
  interior: MeshStandardMaterial
  trim: MeshStandardMaterial
}

const PaintContext = createContext<Paint | null>(null)

function luminance(color: Color): number {
  return 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b
}

/** Builds the painted case materials for a colour. Interiors are slightly darker than the shell. */
export function PaintProvider({ color, children }: { color: string; children: ReactNode }) {
  const paint = useMemo<Paint>(() => {
    const base = new Color(color)
    const light = luminance(base) > 0.35
    // Very dark cases would swallow every component, so interiors are lifted to a readable charcoal.
    const hsl = { h: 0, s: 0, l: 0 }
    base.getHSL(hsl)
    const interior = base.clone().setHSL(hsl.h, hsl.s * 0.8, Math.max(light ? hsl.l * 0.86 : hsl.l, 0.12))
    base.setHSL(hsl.h, hsl.s, Math.max(hsl.l, 0.1))
    return {
      exterior: new MeshStandardMaterial({ color: base, roughness: 0.62, metalness: 0.15 }),
      interior: new MeshStandardMaterial({ color: interior, roughness: 0.7, metalness: 0.12 }),
      trim: new MeshStandardMaterial({
        color: light ? base.clone().multiplyScalar(0.5) : base.clone().multiplyScalar(1.5),
        roughness: 0.4,
        metalness: 0.6,
      }),
    }
  }, [color])
  useEffect(
    () => () => {
      paint.exterior.dispose()
      paint.interior.dispose()
      paint.trim.dispose()
    },
    [paint],
  )
  return <PaintContext.Provider value={paint}>{children}</PaintContext.Provider>
}

export function usePaint(): Paint {
  const paint = useContext(PaintContext)
  if (!paint) throw new Error('usePaint must be used inside <PaintProvider>')
  return paint
}
