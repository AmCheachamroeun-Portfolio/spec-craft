import { useEffect, useMemo } from 'react'
import { BoxGeometry, EdgesGeometry, Quaternion } from 'three'
import { getItem, type CatalogItem } from '@/features/catalog/catalog'
import {
  BOARD_SPECS,
  EXPLODE,
  PCB_THICKNESS,
  SLOT_PITCH,
  boardPlacement,
  driveMounts,
  effectiveGpuMount,
  gpuThicknessMm,
  VERTICAL_GPU_STANDOFF,
  zoneSupportsRadiator,
  psuPlacement,
  radiatorFanLayout,
  ramSlotOrder,
  toBoard,
  zoneSlots,
  type FanSlot,
  type Vec3,
} from '@/features/build/mounting'
import { lampKind } from '@/features/build/customization'
import { DEFAULT_CASE_ID, radiatorOccupiesSlot } from '@/features/build/model'
import { resolveParts } from '@/features/build/parts'
import { FAN_DEFAULT_DIRECTION, type Build, type PartSlot } from '@/features/build/types'
import type { FanZone } from '@/features/catalog/schemas'
import { boardIsOutside, slotShownAtStep } from '@/features/assembly/steps'
import { useDisplayedBuild } from '@/features/builder/previewState'
import { useView } from '@/stores/view'
import { boardToCase } from './core'
import { InstalledPartsContext, Part, VisualAppearanceContext } from './motion'
import { CableSleeves } from './CableSleeves'
import { PaintProvider } from './paint'
import { PresenceList, type Instance } from './Presence'
import { CaseModel } from './models/case'
import { AioPumpModel, AioRadiatorModel, AioTubes, AirCoolerModel, PUMP_PORTS, radiatorPorts } from './models/cooler'
import { BoardModel } from './models/board'
import { CpuModel } from './models/cpu'
import { FanModel } from './models/fan'
import { GPU_Z0, GpuModel, GpuRiser, GpuSupportStand } from './models/gpu'
import { HALF_PI } from './models/helpers'
import { PcieCardModel } from './models/accessory'
import { PsuModel } from './models/psu'
import { RamModel } from './models/ram'
import { StorageModel } from './models/storage'
import { basisQuaternion, eulerOf, faceOutward, rotate } from './orient'

const STILL_ASSEMBLY = { active: false, step: 0 }
const NO_HIDDEN_SLOTS: PartSlot[] = []
const P = PCB_THICKNESS
const NORMAL: Vec3 = [-1, 0, 0] // board +Z expressed in the case frame

const out = (mm: number): Vec3 => [NORMAL[0] * mm, 0, 0]

/** Slot an instance key belongs to, e.g. `ram:0:kit-id` -> `ram:0`, `fan:front-0:id` -> `fan:front-0`. */
function slotOfKey(key: string): PartSlot {
  const [kind, second] = key.split(':')
  return (kind === 'ram' || kind === 'storage' || kind === 'accessory' || kind === 'fan' ? `${kind}:${second}` : kind) as PartSlot
}

/** Wireframe of the case envelope, shown while no case is installed so parts still have context. */
function CaseOutline({ width, height, depth }: { width: number; height: number; depth: number }) {
  const geometry = useMemo(() => {
    const box = new BoxGeometry(width, height, depth)
    const edges = new EdgesGeometry(box)
    box.dispose()
    return edges
  }, [width, height, depth])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <lineSegments geometry={geometry} position={[0, height / 2, 0]}>
      <lineBasicMaterial color="#8d97a6" transparent opacity={0.35} />
    </lineSegments>
  )
}

export function PcAssembly({ snapshot }: { snapshot?: Build }) {
  const activeBuild = useDisplayedBuild()
  const build = snapshot ?? activeBuild
  const viewPanel = useView((s) => snapshot ? 'off' : s.panel)
  const mode = useView((s) => snapshot ? 'assembled' : s.mode)
  const assembly = useView((s) => snapshot ? STILL_ASSEMBLY : s.assembly)
  const studio = build.appearance.studio
  const panel = snapshot ? 'off'
    : mode === 'showcase' ? studio?.presentation?.panel ?? studio?.sidePanel ?? 'glass'
      : mode === 'assembled' && !assembly.active ? studio?.sidePanel ?? viewPanel : viewPanel
  const isolated = useView((s) => snapshot ? null : s.isolated)
  const hiddenSlots = useView((s) => snapshot ? NO_HIDDEN_SLOTS : s.hiddenSlots)
  const { caseId, motherboardId, cpuId, gpuId, psuId, coolerId, ramIds, storageIds, accessoryIds, fans, coolerMount } = build
  const parts = useMemo(() => resolveParts({ caseId, motherboardId, cpuId, gpuId, psuId, coolerId, ramIds, storageIds, accessoryIds, fans, coolerMount }),
    [caseId, motherboardId, cpuId, gpuId, psuId, coolerId, ramIds, storageIds, accessoryIds, fans, coolerMount])

  const layoutCase = parts.case ?? (getItem('case', DEFAULT_CASE_ID) as CatalogItem<'case'>)
  const boardForm = parts.motherboard?.formFactor ?? 'ATX'
  const spec = BOARD_SPECS[boardForm]
  const placement = useMemo(() => boardPlacement(layoutCase, boardForm), [layoutCase, boardForm])
  const hasBoard = Boolean(parts.motherboard)

  // Assembly mode holds the board (and everything already on it) beside the case until it is installed.
  const outsideActive = assembly.active && boardIsOutside(assembly.step)
  const outsideOffset = out(layoutCase.widthMm + 140)
  const visible = (slot: PartSlot): boolean => {
    if (assembly.active && !slotShownAtStep(slot, parts, assembly.step)) return false
    if (isolated) return slot === isolated
    return !hiddenSlots.includes(slot)
  }

  const gpuMount = hasBoard ? effectiveGpuMount(studio?.gpu?.mount, parts.case, parts.gpu) : 'horizontal'
  const instances: Instance[] = []

  // Staging row on the floor in front of the case for parts that have nothing to attach to yet.
  const staged: { slot: PartSlot; width: number }[] = []
  const stagePosition = (slot: PartSlot, width: number): Vec3 => {
    staged.push({ slot, width })
    const before = staged.slice(0, -1).reduce((sum, s) => sum + s.width + 40, 0)
    return [-layoutCase.widthMm / 2 + before + width / 2, 0, layoutCase.depthMm / 2 + 160]
  }

  const boardPart = (
    slot: PartSlot,
    key: string,
    local: Vec3,
    explode: number,
    children: React.ReactNode,
    stageWidth = 120,
    stageLift = 0,
  ) => {
    const stagedAt = hasBoard ? null : stagePosition(slot, stageWidth)
    instances.push({
      key,
      render: (present) =>
        stagedAt === null ? (
          <Part
            slot={slot}
            position={placement.position}
            rotation={[0, placement.rotationY, 0]}
            explode={out(explode)}
            enter={out(60)}
            outside={outsideOffset}
            isOutside={outsideActive}
            present={present}
          >
            <group position={local}>{children}</group>
          </Part>
        ) : (
          <Part slot={slot} position={stagedAt} rotation={[-Math.PI / 2, 0, 0]} present={present} enter={[0, 60, 0]}>
            <group position={[0, 0, stageLift]}>{children}</group>
          </Part>
        ),
    })
  }

  // --- case -------------------------------------------------------------------------------
  const shroudGhost = mode === 'exploded' || panel === 'ghost'
  if (parts.case) {
    const c = parts.case
    instances.push({
      key: `case:${c.id}`,
      render: (present) => (
        <Part slot="case" present={present} enter={[0, 0, 0]}>
          <CaseModel item={c} panel={panel} shroudGhost={shroudGhost} />
        </Part>
      ),
    })
  }

  // --- motherboard ------------------------------------------------------------------------
  if (parts.motherboard) {
    const m = parts.motherboard
    instances.push({
      key: `motherboard:${m.id}`,
      render: (present) => (
        <Part
          slot="motherboard"
          position={placement.position}
          rotation={[0, placement.rotationY, 0]}
          explode={out(EXPLODE.board)}
          enter={out(80)}
          outside={outsideOffset}
          isOutside={outsideActive}
          present={present}
        >
          <BoardModel item={m} />
        </Part>
      ),
    })
  }

  // --- cpu ----------------------------------------------------------------------------------
  const socket = toBoard(spec, spec.socket[0], spec.socket[1])
  if (parts.cpu) {
    const cpu = parts.cpu
    boardPart('cpu', `cpu:${cpu.id}`, [socket[0], socket[1], P / 2], EXPLODE.cpu, <CpuModel item={cpu} />, 60)
  }

  // --- memory -------------------------------------------------------------------------------
  const slotCount = parts.motherboard?.memorySlots ?? 4
  const order = ramSlotOrder(slotCount)
  let moduleIndex = 0
  parts.rams.forEach((kit, kitIndex) => {
    const slots = Array.from({ length: kit.modules }, () => order[moduleIndex++ % order.length] ?? 0)
    const key = `ram:${kitIndex}:${kit.id}`
    const stagedAt = hasBoard ? null : stagePosition(`ram:${kitIndex}`, 40 + kit.modules * 12)
    instances.push({
      key,
      render: (present) =>
        stagedAt === null ? (
          <Part
            slot={`ram:${kitIndex}`}
            position={placement.position}
            rotation={[0, placement.rotationY, 0]}
            explode={out(EXPLODE.ram)}
            enter={out(70)}
            outside={outsideOffset}
            isOutside={outsideActive}
            present={present}
          >
            {slots.map((slotIdx, n) => {
              const dimm = spec.dimms[Math.min(slotIdx, spec.dimms.length - 1)] ?? spec.dimms[0]
              if (!dimm) return null
              const [x, y] = toBoard(spec, dimm[0], dimm[1])
              return (
                <group key={n} position={[x, y, P / 2]}>
                  <RamModel item={kit} />
                </group>
              )
            })}
          </Part>
        ) : (
          <Part slot={`ram:${kitIndex}`} position={stagedAt} rotation={[-Math.PI / 2, 0, Math.PI / 2]} present={present}>
            {Array.from({ length: kit.modules }, (_, n) => (
              <group key={n} position={[0, n * 12, 0]}>
                <RamModel item={kit} />
              </group>
            ))}
          </Part>
        ),
    })
  })

  // --- graphics card ---------------------------------------------------------------------
  if (parts.gpu) {
    const gpu = parts.gpu
    const [gx, gy] = toBoard(spec, 0, spec.pcieV)
    if (gpuMount === 'vertical') {
      // The card stands parallel to the side panel on a riser. Its lower edge sits near the board's lower edge.
      const vy = toBoard(spec, 0, spec.height - 24)[1] - GPU_Z0
      boardPart(
        'gpu',
        `gpu:${gpu.id}:vertical`,
        [gx, vy, P / 2 + VERTICAL_GPU_STANDOFF],
        EXPLODE.gpu,
        <>
          <group rotation={[-HALF_PI, 0, 0]}>
            <GpuModel item={gpu} />
          </group>
          <GpuRiser standoff={VERTICAL_GPU_STANDOFF} slotY={gy - vy} />
        </>,
        gpu.lengthMm,
        0,
      )
    } else {
      boardPart('gpu', `gpu:${gpu.id}`, [gx, gy, P / 2], EXPLODE.gpu, <GpuModel item={gpu} />, gpu.lengthMm, 0)
    }
  }

  // --- expansion cards -------------------------------------------------------------------
  parts.accessories.forEach((card, index) => {
    const v = spec.pcieV - 2 * SLOT_PITCH - index * SLOT_PITCH
    const [ax, ay] = toBoard(spec, 0, v)
    boardPart(`accessory:${index}`, `accessory:${index}:${card.id}`, [ax, ay, P / 2], EXPLODE.accessory, <PcieCardModel item={card} />, 80)
  })

  // --- storage ---------------------------------------------------------------------------
  const counters = { m2: 0, sata: 0, hdd: 0 }
  parts.storages.forEach((drive, index) => {
    const slot: PartSlot = `storage:${index}`
    const key = `storage:${index}:${drive.id}`
    if (drive.formFactor === 'm2-2280') {
      const m2 = spec.m2[counters.m2++]
      if (m2 && hasBoard) {
        const [x, y] = toBoard(spec, m2[0], m2[1])
        boardPart(slot, key, [x, y, P / 2 + 3], EXPLODE.m2, <StorageModel item={drive} />, 90)
      } else {
        const stagedAt = stagePosition(slot, 90)
        instances.push({
          key,
          render: (present) => (
            <Part slot={slot} position={stagedAt} rotation={[-Math.PI / 2, 0, 0]} present={present}>
              <StorageModel item={drive} />
            </Part>
          ),
        })
      }
      return
    }
    const kind = drive.formFactor === '2.5' ? '2.5' : '3.5'
    const mount = driveMounts(layoutCase).filter((m) => m.kind === kind)[kind === '2.5' ? counters.sata++ : counters.hdd++]
    const stagedAt = mount ? null : stagePosition(slot, 110)
    instances.push({
      key,
      render: (present) =>
        mount ? (
          <Part slot={slot} position={mount.position} rotation={[-Math.PI / 2, 0, Math.PI / 2]} explode={[0, EXPLODE.driveLift, 0]} enter={[0, 60, 0]} present={present}>
            <StorageModel item={drive} />
          </Part>
        ) : (
          <Part slot={slot} position={stagedAt ?? [0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} present={present}>
            <StorageModel item={drive} />
          </Part>
        ),
    })
  })

  // --- power supply ----------------------------------------------------------------------
  if (parts.psu) {
    const psu = parts.psu
    const psuPos = psuPlacement(layoutCase, psu.formFactor)
    instances.push({
      key: `psu:${psu.id}`,
      render: (present) => (
        <Part slot="psu" position={psuPos.position} explode={[0, -EXPLODE.psuDown, 0]} enter={[0, 0, -90]} present={present}>
          <PsuModel item={psu} />
        </Part>
      ),
    })
  }

  // --- cooler ---------------------------------------------------------------------------------
  if (parts.cooler) {
    const cooler = parts.cooler
    const key = `cooler:${cooler.id}`
    if (cooler.coolerType === 'air') {
      boardPart('cooler', key, [socket[0], socket[1], P / 2], EXPLODE.cooler, <AirCoolerModel item={cooler} />, 110)
    } else {
      const radMm = cooler.radiatorSizeMm ?? 240
      const layout = radiatorFanLayout(radMm) ?? { size: 120 as const, count: Math.max(1, Math.round(radMm / 120)) }
      const mount = parts.case && parts.coolerMount && zoneSupportsRadiator(layoutCase, parts.coolerMount, radMm) ? parts.coolerMount : null
      const zone: FanZone = mount ?? 'top'
      const slots = mount ? zoneSlots(layoutCase, zone, layout.size).slice(0, layout.count) : []
      const first = slots[0]
      const lastSlot = slots[slots.length - 1]
      const fallback: FanSlot = {
        id: `${zone}-0`,
        zone,
        index: 0,
        size: layout.size,
        position: [0, 27, layoutCase.depthMm / 2 + 168],
        outward: [0, 1, 0],
      }
      const a = first ?? fallback
      const b = lastSlot ?? fallback
      const center: Vec3 = [(a.position[0] + b.position[0]) / 2, (a.position[1] + b.position[1]) / 2, (a.position[2] + b.position[2]) / 2]
      const outward = a.outward
      const thick = cooler.radiatorThicknessMm ?? 27
      const radCenter: Vec3 = [
        center[0] + outward[0] * (11 - thick / 2),
        center[1] + outward[1] * (11 - thick / 2),
        center[2] + outward[2] * (11 - thick / 2),
      ]
      // Local radiator frame: y is the long axis (increasing slot index), z points out of the case.
      const long: Vec3 =
        a === b
          ? zone === 'top' || zone === 'bottom'
            ? [0, 0, 1]
            : [0, 1, 0]
          : ([b.position[0] - a.position[0], b.position[1] - a.position[1], b.position[2] - a.position[2]].map((n) => Math.sign(n)) as unknown as Vec3)
      const ly = long
      const lz = outward
      const lx: Vec3 = [ly[1] * lz[2] - ly[2] * lz[1], ly[2] * lz[0] - ly[0] * lz[2], ly[0] * lz[1] - ly[1] * lz[0]]
      const q: Quaternion = basisQuaternion(lx, ly, lz)
      const length = layout.size * layout.count
      const ports = radiatorPorts(length)
      const socketPortBase: Vec3 = [socket[0], socket[1], P / 2]
      const pairs = PUMP_PORTS.map((p, i) => {
        const start = boardToCase(placement, [socketPortBase[0] + p[0], socketPortBase[1] + p[1], socketPortBase[2] + p[2]])
        const r = rotate(q, ports[i] ?? ports[0]!)
        const end: Vec3 = [radCenter[0] + r[0], radCenter[1] + r[1], radCenter[2] + r[2]]
        return [start, end] as const
      })
      instances.push({
        key,
        render: (present) => (
          <Part slot="cooler" explode={out(EXPLODE.cooler)} enter={out(70)} present={present}>
            {hasBoard ? (
              <group position={placement.position} rotation={[0, placement.rotationY, 0]}>
                <group position={[socket[0], socket[1], P / 2]}>
                  <AioPumpModel item={cooler} />
                </group>
              </group>
            ) : null}
            <group position={radCenter} rotation={eulerOf(q)}>
              <AioRadiatorModel item={cooler} fanSize={layout.size} fanCount={layout.count} slotPrefix={zone} intake={build.appearance.studio?.cooling?.radiatorIntake ?? FAN_DEFAULT_DIRECTION[zone] === 'intake'} />
            </group>
            {hasBoard && mount ? <AioTubes pairs={pairs} outward={outward} /> : null}
          </Part>
        ),
      })
    }
  }

  // --- case fans --------------------------------------------------------------------------------
  for (const [slotId, fan] of parts.fans) {
    const zone = slotId.split('-')[0] as FanZone
    const index = Number(slotId.split('-')[1])
    const slot = zoneSlots(layoutCase, zone, fan.sizeMm).find((s) => s.index === index)
    if (!parts.case || !slot || radiatorOccupiesSlot(build, slotId, fan.sizeMm)) continue
    const intake = FAN_DEFAULT_DIRECTION[zone] === 'intake'
    const flipped = Boolean(build.fanFlips[slotId])
    const faceOut = intake === flipped // blowing out of the case when exhaust, or intake flipped
    const rotation = eulerOf(new Quaternion().setFromEuler(faceOutward(slot.outward, !faceOut)))
    const key = `fan:${slotId}:${fan.id}`
    instances.push({
      key,
      render: (present) => (
        <Part
          slot={`fan:${slotId}`}
          position={slot.position}
          rotation={rotation}
          explode={[slot.outward[0] * EXPLODE.fanOut, slot.outward[1] * EXPLODE.fanOut, slot.outward[2] * EXPLODE.fanOut]}
          enter={[slot.outward[0] * 50, slot.outward[1] * 50, slot.outward[2] * 50]}
          present={present}
        >
          <FanModel size={fan.sizeMm} thickness={fan.thicknessMm} rgb={lampKind(fan) !== 'none'} ledZones={fan.led?.zones} slot={slotId} />
        </Part>
      ),
    })
  }

  let stand: { position: Vec3; length: number } | null = null
  if (parts.case && parts.gpu && hasBoard && gpuMount === 'horizontal' && studio?.gpu?.support) {
    const gpu = parts.gpu
    const [gx, gy] = toBoard(spec, 0, spec.pcieV)
    const underside = boardToCase(placement, [gx + gpu.lengthMm - 34, gy - gpuThicknessMm(gpu.slotWidth) - 2, P / 2 + GPU_Z0 + gpu.heightMm * 0.5])
    const floorY = parts.case.shroudHeightMm + 1.3
    // The shroud only covers the rear of the floor, so the stand sits on its front edge for long cards.
    const shroudEnd = -parts.case.depthMm / 2 + 3 + 232 - 16
    if (underside[1] - floorY > 8)
      stand = { position: [underside[0], floorY, Math.min(underside[2], shroudEnd)], length: underside[1] - floorY - 3 }
  }

  return (
    <PaintProvider color={build.appearance.caseColor}>
      {!parts.case ? <CaseOutline width={layoutCase.widthMm} height={layoutCase.heightMm} depth={layoutCase.depthMm} /> : null}
      {!assembly.active && mode !== 'exploded' && !isolated && hiddenSlots.length === 0 ? <CableSleeves parts={parts} appearance={build.appearance} /> : null}
      {stand && !assembly.active && mode !== 'exploded' && !isolated && hiddenSlots.length === 0 ? (
        <group position={stand.position}>
          <GpuSupportStand length={stand.length} />
        </group>
      ) : null}
      <VisualAppearanceContext.Provider value={build.appearance}>
        <InstalledPartsContext.Provider value={parts}>
          <PresenceList instances={instances.map((i) => ({ ...i, render: (present: boolean) => i.render(present && visible(slotOfKey(i.key))) }))} />
        </InstalledPartsContext.Provider>
      </VisualAppearanceContext.Provider>
    </PaintProvider>
  )
}
