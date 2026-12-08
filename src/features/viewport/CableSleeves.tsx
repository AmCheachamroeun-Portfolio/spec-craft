import { useMemo } from 'react'
import { CatmullRomCurve3, Vector3 } from 'three'
import { cableGuide } from '@/features/build/cables'
import { DEFAULT_CABLES } from '@/features/build/customization'
import {
  BOARD_SPECS,
  boardPlacement,
  driveMounts,
  toBoard,
  zoneSlots,
  slotIndex,
  slotZone,
  type Vec3,
} from '@/features/build/mounting'
import type { ResolvedParts } from '@/features/build/parts'
import type { Appearance } from '@/features/build/types'
import { boardToCase } from './core'

interface Route {
  id: string
  points: Vec3[]
  strands: number
}

function routesFor(parts: ResolvedParts): Route[] {
  const pcCase = parts.case
  const board = parts.motherboard
  if (!pcCase || !board) return []
  const guide = new Set(cableGuide(parts).map((step) => step.id))
  const spec = BOARD_SPECS[board.formFactor]
  const placement = boardPlacement(pcCase, board.formFactor)
  const compact = board.formFactor === 'ITX'
  const at = (u: number, v: number, lift: number): Vec3 => {
    const [x, y] = toBoard(spec, u, v)
    return boardToCase(placement, [x, y, lift])
  }
  // The visible lengths exit cable management cutouts and approach representative connectors.
  const frontPass = pcCase.depthMm / 2 - 65
  const rearPass = -pcCase.depthMm / 2 + 52
  const trunk = pcCase.shroudHeightMm + 12
  const passX = placement.position[0] - 10
  const routes: Route[] = []
  const add = (id: string, points: Vec3[], strands: number) => routes.push({ id, points, strands })
  if (guide.has('motherboard-power')) {
    const end = at(spec.width - 7, compact ? 80 : 108, 14)
    add(
      'board',
      [
        [passX, trunk, frontPass],
        [passX - 30, end[1] - 43, frontPass - 8],
        [end[0] - 36, end[1], end[2] + 36],
        end,
      ],
      6,
    )
  }
  if (guide.has('cpu-power')) {
    const end = at(spec.socket[0] + 14, 5, 14)
    add(
      'eps',
      [[passX, pcCase.heightMm - 19, rearPass], [end[0] - 27, end[1] + 13, end[2] - 13], end],
      4,
    )
  }
  if (parts.gpu?.powerConnectors.length && guide.has('gpu-power')) {
    const gpu = parts.gpu
    const [x, y] = toBoard(spec, 0, spec.pcieV)
    const end = boardToCase(placement, [
      x + gpu.lengthMm - 16,
      y - gpu.slotWidth * 12,
      gpu.heightMm + 6,
    ])
    const slack = Math.min(21, Math.max(0, pcCase.widthMm / 2 + end[0] - 12))
    add(
      'gpu',
      [
        [passX - 25, trunk, end[2] + 31],
        [end[0] - slack, trunk + 12, end[2] + 23],
        [end[0] - slack, end[1] - 18, end[2]],
        end,
      ],
      5,
    )
  }
  if (guide.has('sata-drives')) {
    const bays = driveMounts(pcCase)
    const header = at(spec.width - 8, spec.height - 14 - (compact ? 80 : 0), 9)
    const counts = { '2.5': 0, '3.5': 0 }
    for (const drive of parts.storages.filter((item) => item.interface === 'sata').slice(0, 4)) {
      const kind = drive.formFactor === '2.5' ? '2.5' : '3.5'
      const bay = bays.filter((mount) => mount.kind === kind)[counts[kind]++]
      if (!bay) continue
      const [x, y, z] = bay.position
      const end: Vec3 = [x + 25, y + 2, z - 42]
      const suffix = routes.length
      add(
        `sata-power-${suffix}`,
        [[passX, trunk - 10, end[2] + 34], [x + 44, y + 7, z - 29], end],
        2,
      )
      add(
        `sata-data-${suffix}`,
        [
          header,
          [passX - 6, trunk + 8, frontPass - 18],
          [x + 40, y + 12, z - 20],
          [end[0] - 9, end[1], end[2]],
        ],
        1,
      )
    }
  }
  if (guide.has('cooler-header') || guide.has('aio-pump')) {
    const [x, y] = spec.socket
    add('cooler', [at(x - 20, y - 15, 30), at(x - 42, y - 30, 10), at(x - 42, 23, 6)], 1)
  }
  for (const [id, fan] of Array.from(parts.fans).slice(0, 6)) {
    const slot = zoneSlots(pcCase, slotZone(id), fan.sizeMm)[slotIndex(id)]
    if (!slot) continue
    const [x, y, z] = slot.position
    const edge = z < 0 ? rearPass : frontPass
    add(
      id,
      [
        [x + fan.sizeMm * 0.44, y, z],
        [passX + 5, y - 10, edge],
        [passX, Math.min(y, trunk + 35), edge],
      ],
      1,
    )
  }
  return routes
}

function Sleeve({
  route,
  primary,
  accent,
  combs,
  glow,
}: {
  route: Route
  primary: string
  accent: string
  combs: boolean
  /** Emissive tint for the conceptual illuminated look; undefined keeps the matte sleeve. */
  glow?: string
}) {
  const { points, strands } = route
  const paths = useMemo(
    () =>
      Array.from(
        { length: strands },
        (_, index) =>
          new CatmullRomCurve3(
            points.map(([x, y, z]) => new Vector3(x, y, z + (index - (strands - 1) / 2) * 2.5)),
          ),
      ),
    [points, strands],
  )
  const middle = paths[Math.floor(paths.length / 2)]
  return (
    <group>
      {paths.map((path, index) => (
        <mesh key={index} raycast={() => null}>
          <tubeGeometry args={[path, 15, strands > 1 ? 1.13 : 0.9, 5, false]} />
          <meshStandardMaterial
            color={index % 2 ? accent : primary}
            roughness={glow ? 0.6 : 0.92}
            emissive={glow ?? '#000000'}
            emissiveIntensity={glow ? 0.85 : 0}
          />
        </mesh>
      ))}
      {combs && strands > 3 && middle
        ? [0.53, 0.72].map((offset) => (
            <mesh
              key={offset}
              position={middle.getPoint(offset).add(new Vector3(0, 0, -1.25))}
              raycast={() => null}
            >
              <boxGeometry args={[3, 3.5, strands * 2.7]} />
              <meshStandardMaterial color="#424750" roughness={0.82} />
            </mesh>
          ))
        : null}
    </group>
  )
}

export function CableSleeves({
  parts,
  appearance,
}: {
  parts: ResolvedParts
  appearance: Appearance
}) {
  const cables = appearance.studio?.cables ?? DEFAULT_CABLES
  const routes = useMemo(() => routesFor(parts), [parts])
  return cables.visible ? (
    <group>
      {routes.map((route) => (
        <Sleeve
          key={route.id}
          route={route}
          primary={cables.primary}
          accent={cables.accent}
          combs={cables.combs}
          glow={cables.glow ? (cables.glowColor ?? cables.accent) : undefined}
        />
      ))}
    </group>
  ) : null
}
