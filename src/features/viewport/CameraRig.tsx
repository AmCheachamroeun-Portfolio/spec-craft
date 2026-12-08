import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef } from 'react'
import { Box3, MathUtils, Vector3 } from 'three'
import { getItem } from '@/features/catalog/catalog'
import { boardIsOutside } from '@/features/assembly/steps'
import { DEFAULT_CASE_ID } from '@/features/build/model'
import { useDisplayedBuild } from '@/features/builder/previewState'
import { useSettings } from '@/stores/settings'
import { DEFAULT_PRESENTATION } from '@/features/build/customization'
import { motionPaused } from './motion'
import { useView, type CameraPreset } from '@/stores/view'

const DIRECTIONS: Record<CameraPreset, Vector3> = {
  iso: new Vector3(-1.15, 0.44, 0.85).normalize(),
  front: new Vector3(0, 0.12, 1),
  rear: new Vector3(0, 0.12, -1),
  left: new Vector3(-1, 0.08, 0),
  right: new Vector3(1, 0.08, 0).normalize(),
  top: new Vector3(0, 1, 0.1).normalize(),
  interior: new Vector3(-1, 0.1, 0.16).normalize(),
  close: new Vector3(-1.1, 0.28, 0.57).normalize(),
}

interface Goal {
  position: Vector3
  target: Vector3
}

const box = new Box3()
const size = new Vector3()
const centre = new Vector3()
const axis = new Vector3(0, 1, 0)
const offset = new Vector3()

/** Orbit controls plus animated camera moves for presets, focusing a selection and returning to overview. */
export function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const goal = useRef<Goal | null>(null)
  const { camera, scene, invalidate } = useThree()
  const build = useDisplayedBuild()
  const caseId = build.caseId
  const presentation = build.appearance.studio?.presentation ?? DEFAULT_PRESENTATION
  const beforeShowcase = useRef<Goal | null>(null)
  const pendingRestore = useRef<Goal | null>(null)
  const isOrbiting = useRef(false)
  const preset = useView((s) => s.cameraPreset)
  const nonce = useView((s) => s.cameraNonce)
  const selected = useView((s) => s.selected)
  const focusNonce = useView((s) => s.focusNonce)
  const follow = useSettings((s) => s.cameraFollowsSelection)
  const mode = useView((s) => s.mode)
  const autoRotate = useView((s) => s.autoRotate)
  const assembly = useView((s) => s.assembly)
  const outside = assembly.active && boardIsOutside(assembly.step)

  const overview = useMemo(() => {
    const c = getItem('case', caseId) ?? getItem('case', DEFAULT_CASE_ID)
    const dims = c ? [c.widthMm, c.heightMm, c.depthMm] : [230, 470, 450]
    const extent = Math.max(...dims) / 1000
    return { target: new Vector3(0, ((c?.heightMm ?? 470) / 1000) * 0.48, 0), distance: extent * 1.95 + 0.3 }
  }, [caseId])

  const getState = useThree((s) => s.get)

  const moveTo = (direction: Vector3, target: Vector3, distance: number) => {
    goal.current = { position: target.clone().add(direction.clone().multiplyScalar(distance)), target: target.clone() }
    invalidate()
  }

  useLayoutEffect(() => {
    const c = controls.current
    if (!c) return
    if (mode === 'showcase') beforeShowcase.current = { position: camera.position.clone(), target: c.target.clone() }
    else if (beforeShowcase.current) {
      pendingRestore.current = beforeShowcase.current
      beforeShowcase.current = null
      invalidate()
    }
  }, [camera, invalidate, mode])

  // Presets (and the reset button) always return to the overview framing.
  useEffect(() => {
    if (pendingRestore.current) return
    const { width, height } = getState().size
    // The overview distance is tuned for a wide stage; narrower or shorter stages need more room.
    const aspect = width / Math.max(1, height)
    const aspectBoost = MathUtils.clamp(0.9 / Math.max(aspect, 0.35), 1, 1.55)
    const direction = preset === 'iso' && mode === 'panel-off' ? DIRECTIONS.left : DIRECTIONS[preset]
    const target = outside ? overview.target.clone().add(new Vector3(-0.16, 0, 0)) : overview.target
    const framing = preset === 'close' ? 0.73 : preset === 'interior' ? 0.87 : mode === 'exploded' || outside ? 1.2 : 1
    moveTo(direction, target, overview.distance * aspectBoost * framing)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, nonce, overview, outside])

  // Focus the selected part, or return to the overview when the selection is cleared.
  const hadSelection = useRef(false)
  useEffect(() => {
    if (mode === 'showcase' || pendingRestore.current || !follow && !assembly.active) return
    if (selected) {
      hadSelection.current = true
      const timer = setTimeout(() => {
        const object = scene.getObjectByName(`part:${selected}`)
        if (!object) return
        box.setFromObject(object)
        if (box.isEmpty()) return
        box.getSize(size)
        box.getCenter(centre)
        const radius = Math.max(size.x, size.y, size.z)
        const direction = camera.position.clone().sub(controls.current?.target ?? overview.target).normalize()
        const distance = MathUtils.clamp(radius * 2.4 + 0.12, 0.28, overview.distance)
        moveTo(direction, centre, distance)
      }, 60)
      return () => clearTimeout(timer)
    }
    if (hadSelection.current) {
      hadSelection.current = false
      const direction = camera.position.clone().sub(controls.current?.target ?? overview.target).normalize()
      moveTo(direction, overview.target, overview.distance)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, follow, assembly.active, assembly.step])

  // Explicit focus request (keyboard shortcut), honoured even when following the selection is off.
  useEffect(() => {
    if (focusNonce === 0 || !selected || mode === 'showcase') return
    const object = scene.getObjectByName(`part:${selected}`)
    if (!object) return
    box.setFromObject(object)
    if (box.isEmpty()) return
    box.getSize(size)
    box.getCenter(centre)
    const direction = camera.position.clone().sub(controls.current?.target ?? overview.target).normalize()
    moveTo(direction, centre, MathUtils.clamp(Math.max(size.x, size.y, size.z) * 2.4 + 0.12, 0.28, overview.distance))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNonce])

  // Exploded views spread parts out, so pull back; return to the normal framing afterwards.
  const previousMode = useRef(mode)
  useEffect(() => {
    const before = previousMode.current
    previousMode.current = mode
    if (mode === before || mode === 'showcase' || pendingRestore.current) return
    const panelChange = mode === 'panel-off' || before === 'panel-off'
    if (!panelChange && mode !== 'exploded' && before !== 'exploded') return
    const direction = panelChange && preset === 'iso'
      ? (mode === 'panel-off' ? DIRECTIONS.left : DIRECTIONS.iso)
      : camera.position.clone().sub(controls.current?.target ?? overview.target).normalize()
    const { width, height } = getState().size
    const aspectBoost = MathUtils.clamp((0.9 * height) / Math.max(width, 1), 1, 1.55)
    moveTo(direction, overview.target, overview.distance * aspectBoost * (mode === 'exploded' ? 1.22 : 1))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    if (pendingRestore.current) {
      camera.position.copy(pendingRestore.current.position)
      c.target.copy(pendingRestore.current.target)
      pendingRestore.current = null
      goal.current = null
      c.update()
      return
    }
    if (goal.current) {
      const reduced = motionPaused()
      const lambda = reduced ? 1000 : 5
      camera.position.x = MathUtils.damp(camera.position.x, goal.current.position.x, lambda, dt)
      camera.position.y = MathUtils.damp(camera.position.y, goal.current.position.y, lambda, dt)
      camera.position.z = MathUtils.damp(camera.position.z, goal.current.position.z, lambda, dt)
      c.target.x = MathUtils.damp(c.target.x, goal.current.target.x, lambda, dt)
      c.target.y = MathUtils.damp(c.target.y, goal.current.target.y, lambda, dt)
      c.target.z = MathUtils.damp(c.target.z, goal.current.target.z, lambda, dt)
      c.update()
      if (camera.position.distanceTo(goal.current.position) < 0.0006 && c.target.distanceTo(goal.current.target) < 0.0006) goal.current = null
      invalidate()
    } else if ((mode === 'showcase' ? presentation.rotate : autoRotate) && !motionPaused() && !isOrbiting.current) {
      const speed = mode === 'showcase' ? presentation.speed * (presentation.reverse ? -1 : 1) : 1
      offset.copy(camera.position).sub(c.target).applyAxisAngle(axis, Math.min(dt, 0.05) * speed * 0.28)
      camera.position.copy(c.target).add(offset)
      c.update()
      invalidate()
    }
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.09}
      minDistance={0.22}
      maxDistance={2.4}
      maxPolarAngle={Math.PI * 0.495}
      onStart={() => {
        goal.current = null
        isOrbiting.current = true
      }}
      onEnd={() => { isOrbiting.current = false; invalidate() }}
    />
  )
}
