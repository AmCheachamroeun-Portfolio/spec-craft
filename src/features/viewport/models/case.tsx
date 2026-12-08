import { useContext, useEffect, useMemo } from 'react'
import type { Color} from 'three';
import { CanvasTexture, DoubleSide, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three'
import type { CatalogItem } from '@/features/catalog/catalog'
import type { PanelMode } from '@/stores/view'
import { boardPlacement, BOARD_SPECS, psuPlacement, SLOT_PITCH, zoneSlots } from '@/features/build/mounting'
import { boxGeo } from '../core'
import { VisualAppearanceContext } from '../motion'
import { Glow } from '../rgb'
import { mats } from '../materials'
import { usePaint } from '../paint'
import { Box } from './helpers'

/** Hexagonal perforation mask used as an alpha map for mesh panels. */
function makePerforation(): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, size, size)
    ctx.fillStyle = '#000'
    const r = 9
    for (let row = 0; row < 8; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        const x = col * 26 + (row % 2 ? 13 : 0) + 6
        const y = row * 16 + 8
        ctx.beginPath()
        for (let k = 0; k < 6; k += 1) {
          const a = (Math.PI / 3) * k + Math.PI / 6
          ctx.lineTo(x + r * Math.cos(a) * 0.62, y + r * Math.sin(a) * 0.62)
        }
        ctx.closePath()
        ctx.fill()
      }
    }
  }
  const texture = new CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.colorSpace = SRGBColorSpace
  return texture
}

let perforation: CanvasTexture | null = null

function meshMaterial(color: Color, repeat: [number, number]): MeshStandardMaterial {
  perforation ??= makePerforation()
  const map = perforation.clone()
  map.repeat.set(repeat[0], repeat[1])
  map.needsUpdate = true
  return new MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.4,
    alphaMap: map,
    alphaTest: 0.5,
    side: DoubleSide,
  })
}

interface Props {
  item: CatalogItem<'case'>
  panel: PanelMode
  /** Fades the PSU shroud so the supply underneath can be seen. */
  shroudGhost: boolean
}

const T = 3

interface Rect {
  x0: number
  x1: number
  y0: number
  y1: number
}

/**
 * Splits a rectangular wall into solid boxes around rectangular openings. Cells of the grid formed by
 * the wall and hole edges are kept unless a hole covers them; runs of kept cells in a row are merged.
 */
function wallAround(wall: Rect, holes: Rect[]): Rect[] {
  const clampX = (v: number) => Math.min(wall.x1, Math.max(wall.x0, v))
  const clampY = (v: number) => Math.min(wall.y1, Math.max(wall.y0, v))
  const xs = [...new Set([wall.x0, wall.x1, ...holes.flatMap((h) => [clampX(h.x0), clampX(h.x1)])])].sort((a, b) => a - b)
  const ys = [...new Set([wall.y0, wall.y1, ...holes.flatMap((h) => [clampY(h.y0), clampY(h.y1)])])].sort((a, b) => a - b)
  const out: Rect[] = []
  for (let j = 0; j < ys.length - 1; j += 1) {
    const y0 = ys[j]!
    const y1 = ys[j + 1]!
    let runStart: number | null = null
    for (let i = 0; i < xs.length; i += 1) {
      const x0 = xs[i]!
      const x1 = xs[i + 1]
      const open =
        x1 === undefined ||
        holes.some((h) => (x0 + x1) / 2 > h.x0 && (x0 + x1) / 2 < h.x1 && (y0 + y1) / 2 > h.y0 && (y0 + y1) / 2 < h.y1)
      if (!open && runStart === null) runStart = x0
      if (open && runStart !== null) {
        out.push({ x0: runStart, x1: x0, y0, y1 })
        runStart = null
      }
    }
  }
  return out
}

/** Openings in the rear wall: exhaust fan, expansion slot covers and the power supply. */
function rearOpenings(item: CatalogItem<'case'>, innerBottom: number): Rect[] {
  const holes: Rect[] = []
  const fanSize = item.fanZones.rear?.sizes[0]
  const fan = fanSize ? zoneSlots(item, 'rear', fanSize)[0] : undefined
  if (fan && fanSize) {
    const r = fanSize / 2 - 6
    holes.push({ x0: fan.position[0] - r, x1: fan.position[0] + r, y0: fan.position[1] - r, y1: fan.position[1] + r })
  }
  const board = boardPlacement(item, 'ATX')
  const tray = board.position[0]
  const topY = item.heightMm - item.boardTopGap
  for (let k = 0; k < item.expansionSlots; k += 1) {
    const y = topY - BOARD_SPECS.ATX.pcieV - k * SLOT_PITCH
    if (y - 8 < innerBottom + item.shroudHeightMm - 4) break
    holes.push({ x0: tray - 14, x1: tray - 1, y0: y - 8.5, y1: y + 8.5 })
  }
  const psu = psuPlacement(item, 'ATX')
  holes.push({
    x0: psu.position[0] - psu.size[0] / 2 + 6,
    x1: psu.position[0] + psu.size[0] / 2 - 6,
    y0: innerBottom + 2,
    y1: psu.position[1] + psu.size[1] / 2 - 6,
  })
  return holes
}

export function CaseModel({ item, panel, shroudGhost }: Props) {
  const paint = usePaint()
  const studio = useContext(VisualAppearanceContext)?.studio
  const { widthMm: W, heightMm: H, depthMm: D, shroudHeightMm: S } = item
  const style = item.model.builder
  const slatColor = String(item.model.params['slatColor'] ?? '#8a6a48')

  const perforated = useMemo(
    () => ({
      front: meshMaterial(paint.exterior.color, [W / 52, H / 52]),
      top: meshMaterial(paint.exterior.color, [W / 52, D / 52]),
    }),
    [paint.exterior.color, W, H, D],
  )
  const shroud = useMemo(
    () => new MeshStandardMaterial({ color: paint.interior.color, roughness: 0.6, metalness: 0.3, transparent: true, depthWrite: true }),
    [paint.interior.color],
  )
  shroud.opacity = shroudGhost ? 0.18 : 1
  shroud.depthWrite = !shroudGhost
  const slat = useMemo(() => new MeshStandardMaterial({ color: slatColor, roughness: 0.6, metalness: 0 }), [slatColor])

  const innerH = H - 6
  // Same offsets as boardPlacement(): board back face + 6 mm standoffs.
  const trayX = -W / 2 + 3 + item.maxCoolerHeightMm + 4 + 0.8 + 7
  const tinted = studio?.glass === 'tinted'
  const glassMaterial = useMemo(() => (tinted ? mats.glassDark : mats.glass).clone(), [tinted])
  glassMaterial.opacity = panel === 'ghost' ? 0.035 : tinted ? 0.28 : 0.09
  useEffect(() => () => {
    for (const material of [perforated.front, perforated.top]) {
      material.alphaMap?.dispose()
      material.dispose()
    }
  }, [perforated])
  useEffect(() => () => { shroud.dispose() }, [shroud])
  useEffect(() => () => { slat.dispose() }, [slat])
  useEffect(() => () => { glassMaterial.dispose() }, [glassMaterial])

  const rearWall = useMemo(
    () => wallAround({ x0: -W / 2, x1: W / 2, y0: 6, y1: 6 + innerH }, rearOpenings(item, 6)),
    [item, W, innerH],
  )

  const slatCount = Math.round((W - 24) / 17)
  const slatPitch = (W - 24) / slatCount

  return (
    <group>
      {/* Floor and feet */}
      <Box size={[W, 6, D]} position={[0, 3, 0]} material={paint.interior} radius={1} />
      {[-1, 1].flatMap((fx) => [-1, 1].map((fz) => (
        <Box key={`${fx}${fz}`} size={[22, 5, 30]} position={[fx * (W / 2 - 24), -2.5, fz * (D / 2 - 40)]} material={mats.rubber} cast={false} />
      )))}

      {/* Outer back panel (cable chamber cover) and the motherboard tray the board stands off from */}
      <Box size={[T, innerH, D - 2 * T]} position={[W / 2 - T / 2, 6 + innerH / 2, 0]} material={paint.exterior} />
      <Box size={[2, innerH - S + 6, D - 2 * T - 4]} position={[trayX, S + (innerH - S + 6) / 2 + 3, 0]} material={paint.interior} />

      {/* Rear wall with openings for the exhaust fan, expansion slots and the power supply */}
      {rearWall.map((r, i) => (
        <Box
          key={i}
          size={[r.x1 - r.x0, r.y1 - r.y0, T]}
          position={[(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, -D / 2 + T / 2]}
          material={paint.exterior}
        />
      ))}

      {/* Roof: perforated so top fans and radiators stay visible */}
      <mesh visible={studio?.filterVisible !== false} position={[0, H - T / 2, 0]} rotation={[-Math.PI / 2, 0, 0]} material={perforated.top}>
        <planeGeometry args={[W, D]} />
      </mesh>
      <Box size={[W, 4, 14]} position={[0, H - 2, -D / 2 + 7]} material={paint.exterior} />
      <Box size={[W, 4, 14]} position={[0, H - 2, D / 2 - 7]} material={paint.exterior} />
      <Box size={[14, 4, D]} position={[W / 2 - 7, H - 2, 0]} material={paint.exterior} />
      <Box size={[14, 4, D]} position={[-W / 2 + 7, H - 2, 0]} material={paint.exterior} />

      {/* Front */}
      <group visible={studio?.frontVisible !== false}>
      {style === 'case-mesh' ? (
        <>
          <mesh position={[0, 6 + innerH / 2, D / 2 - 1]} material={perforated.front}>
            <planeGeometry args={[W, innerH]} />
          </mesh>
          <Box size={[W, 10, 8]} position={[0, 11, D / 2 - 5]} material={paint.exterior} />
          <Box size={[W, 12, 8]} position={[0, H - 8, D / 2 - 5]} material={paint.exterior} />
          <Box size={[10, innerH, 8]} position={[W / 2 - 5, 6 + innerH / 2, D / 2 - 5]} material={paint.exterior} />
          <Box size={[10, innerH, 8]} position={[-W / 2 + 5, 6 + innerH / 2, D / 2 - 5]} material={paint.exterior} />
        </>
      ) : null}
      {style === 'case-slats' ? (
        <>
          <Box size={[W - 8, innerH - 16, 4]} position={[0, 6 + innerH / 2, D / 2 - 8]} material={mats.matteBlack} />
          {Array.from({ length: slatCount }, (_, i) => (
            <Box
              key={i}
              size={[slatPitch * 0.62, innerH - 30, 14]}
              position={[-W / 2 + 12 + slatPitch * (i + 0.5), 6 + innerH / 2, D / 2 - 5]}
              material={slat}
              radius={1.5}
            />
          ))}
          <Box size={[W, 12, 16]} position={[0, 12, D / 2 - 8]} material={paint.exterior} />
          <Box size={[W, 14, 16]} position={[0, H - 10, D / 2 - 8]} material={paint.exterior} />
        </>
      ) : null}
      {style === 'case-solid' ? (
        <>
          <Box size={[W, innerH, T + 1]} position={[0, 6 + innerH / 2, D / 2 - 2]} material={paint.exterior} />
          {[-1, 1].map((s) => (
            <Box key={s} size={[3, innerH - 50, 1.4]} position={[s * (W / 2 - 12), 6 + innerH / 2, D / 2 + 0.2]} material={mats.matteBlack} />
          ))}
          <Box size={[W - 40, 3, 1.4]} position={[0, H - 22, D / 2 + 0.2]} material={mats.matteBlack} />
        </>
      ) : null}

      </group>

      {/* PSU shroud */}
      <Box size={[W - 2 * T - 2, S - 6, 232]} position={[0, 6 + (S - 6) / 2, -D / 2 + T + 116]} material={shroud} radius={1.5} cast={!shroudGhost} />
      <Box size={[W - 2 * T - 2, 2.5, 232]} position={[0, S, -D / 2 + T + 116]} material={paint.trim} cast={false} />

      {studio?.caseStrip ? (
        <group position={[-W / 2 + 12, H - 18, 0]}>
          <Box size={[7, 5, D * 0.67]} material={mats.softBlack} cast={false} />
          {Array.from({ length: 10 }, (_, index) => (
            <Glow key={index} geometry={boxGeo(4, 1, D * 0.061)} target="fans" zone="strip"
              phase={index / 10} position={[0, -2.6, D * ((index - 4.5) * 0.065)]} />
          ))}
        </group>
      ) : null}

      {/* Left side panel: tempered glass in a thin frame; removed in the exploded and panel-off views */}
      {panel !== 'off' ? (
        <group position={[-W / 2 + T / 2, 0, 0]}>
          <mesh position={[0, 6 + innerH / 2, 0]} material={glassMaterial} renderOrder={5}>
            <boxGeometry args={[T, innerH - 8, D - 24]} />
          </mesh>
          <Box size={[T + 1, 10, D - 6]} position={[0, 11, 0]} material={paint.exterior} />
          <Box size={[T + 1, 12, D - 6]} position={[0, H - 8, 0]} material={paint.exterior} />
          <Box size={[T + 1, innerH, 10]} position={[0, 6 + innerH / 2, D / 2 - 8]} material={paint.exterior} />
          <Box size={[T + 1, innerH, 10]} position={[0, 6 + innerH / 2, -D / 2 + 8]} material={paint.exterior} />
        </group>
      ) : (
        <Box size={[2, 6, D - 6]} position={[-W / 2 + 1, 9, 0]} material={paint.exterior} cast={false} />
      )}
    </group>
  )
}
