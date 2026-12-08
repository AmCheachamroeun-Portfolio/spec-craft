import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ComponentRef } from 'react'
import { Box3, MathUtils, Vector3 } from 'three'
import { getItem } from '@/features/catalog/catalog'
import { DEFAULT_CASE_ID } from '@/features/build/model'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useView, type CameraPreset } from '@/stores/view'

const DIRECTIONS: Record<CameraPreset, Vector3> = {
  iso: new Vector3(-0.95, 0.55, 1.15).normalize(),
  front: new Vector3(0, 0.12, 1),
  rear: new Vector3(0, 0.12, -1),
  left: new Vector3(-1, 0.08, 0),
  top: new Vector3(0, 1, 0.1).normalize(),
}

interface Goal {
  position: Vector3
  target: Vector3
}

const box = new Box3()
const size = new Vector3()
const centre = new Vector3()

/** Orbit controls plus animated camera moves for presets, focusing a selection and returning to overview. */
export function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null)
  const goal = useRef<Goal | null>(null)
  const { camera, scene, invalidate } = useThree()
  const caseId = useBuild((s) => s.build.caseId)
  const preset = useView((s) => s.cameraPreset)
  const nonce = useView((s) => s.cameraNonce)
  const selected = useView((s) => s.selected)
  const follow = useSettings((s) => s.cameraFollowsSelection)
  const mode = useView((s) => s.mode)
  const autoRotate = useView((s) => s.autoRotate)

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

  // Presets (and the reset button) always return to the overview framing.
  useEffect(() => {
    const { width, height } = getState().size
    // The overview distance is tuned for a wide stage; narrower or shorter stages need more room.
    const aspect = width / Math.max(1, height)
    const aspectBoost = aspect <= 1.6 ? 1.35 : aspect >= 2.2 ? 1 : 1.35 - ((aspect - 1.6) / 0.6) * 0.35
    moveTo(DIRECTIONS[preset], overview.target, overview.distance * aspectBoost)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, nonce, overview])

  // Focus the selected part, or return to the overview when the selection is cleared.
  const hadSelection = useRef(false)
  useEffect(() => {
    if (!follow) return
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
  }, [selected, follow])

  // Exploded views spread parts out, so pull back; return to the normal framing afterwards.
  const previousMode = useRef(mode)
  useEffect(() => {
    const before = previousMode.current
    previousMode.current = mode
    if (mode === before || mode === 'showcase') return
    if (mode !== 'exploded' && before !== 'exploded') return
    const direction = camera.position.clone().sub(controls.current?.target ?? overview.target).normalize()
    moveTo(direction, overview.target, overview.distance * (mode === 'exploded' ? 1.32 : 1))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return
    if (goal.current) {
      const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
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
    } else if (mode === 'showcase' || autoRotate) {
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
      autoRotate={mode === 'showcase' || autoRotate}
      autoRotateSpeed={1.1}
      onStart={() => {
        goal.current = null
      }}
    />
  )
}
