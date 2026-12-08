import type { BufferGeometry} from 'three';
import { type Material } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BoxGeometry, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Euler, Matrix4, Quaternion, Shape, TorusGeometry, Vector3 } from 'three'
import type { Placement, Vec3 } from '@/features/build/mounting'

/** Board frame -> case frame (see mounting.ts for the conventions). */
export function boardToCase(placement: Placement, local: Vec3): Vec3 {
  const [bx, by, bz] = placement.position
  return [bx - local[2], by + local[1], bz + local[0]]
}

// Geometries are cached by dimensions because most catalog items repeat the same shapes.
// They live for the lifetime of the page; the cache is bounded by the number of distinct dimensions.
const cache = new Map<string, BufferGeometry>()

function memo<T extends BufferGeometry>(key: string, make: () => T): T {
  const hit = cache.get(key)
  if (hit) return hit as T
  const geometry = make()
  cache.set(key, geometry)
  return geometry
}

export const boxGeo = (w: number, h: number, d: number) =>
  memo(`box:${w}:${h}:${d}`, () => new BoxGeometry(w, h, d))

export const rboxGeo = (w: number, h: number, d: number, r: number, segments = 3) =>
  memo(`rbox:${w}:${h}:${d}:${r}:${segments}`, () => new RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)))

export const cylGeo = (rTop: number, rBottom: number, h: number, segments = 32) =>
  memo(`cyl:${rTop}:${rBottom}:${h}:${segments}`, () => new CylinderGeometry(rTop, rBottom, h, segments))

export const circleGeo = (radius: number, segments = 64) =>
  memo(`circle:${radius}:${segments}`, () => new CircleGeometry(radius, segments))

export const torusGeo = (radius: number, tube: number, segments = 48) =>
  memo(`torus:${radius}:${tube}:${segments}`, () => new TorusGeometry(radius, tube, 10, segments))

function roundedSquare(size: number, radius: number): Shape {
  const h = size / 2
  const s = new Shape()
  s.moveTo(-h + radius, -h)
  s.lineTo(h - radius, -h)
  s.quadraticCurveTo(h, -h, h, -h + radius)
  s.lineTo(h, h - radius)
  s.quadraticCurveTo(h, h, h - radius, h)
  s.lineTo(-h + radius, h)
  s.quadraticCurveTo(-h, h, -h, h - radius)
  s.lineTo(-h, -h + radius)
  s.quadraticCurveTo(-h, -h, -h + radius, -h)
  return s
}

/** Square fan frame with a round opening, extruded along +Z. */
export const fanFrameGeo = (size: number, depth: number) =>
  memo(`fanframe:${size}:${depth}`, () => {
    const shape = roundedSquare(size, size * 0.06)
    const hole = new Shape()
    hole.absarc(0, 0, size * 0.465, 0, Math.PI * 2, true)
    shape.holes.push(hole)
    const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 40 })
    geometry.translate(0, 0, -depth / 2)
    return geometry
  })

/** One blade of a fan rotor, pitched and extruded thinly. */
export const bladeGeo = (size: number) =>
  memo(`blade:${size}`, () => {
    const r = size * 0.44
    const inner = size * 0.1
    const s = new Shape()
    s.moveTo(inner, -r * 0.05)
    s.bezierCurveTo(r * 0.45, -r * 0.34, r * 0.85, -r * 0.3, r, -r * 0.05)
    s.bezierCurveTo(r * 0.92, r * 0.2, r * 0.5, r * 0.34, inner, r * 0.1)
    s.closePath()
    const geometry = new ExtrudeGeometry(s, { depth: size * 0.012, bevelEnabled: false, curveSegments: 12 })
    return geometry
  })

/**
 * A whole ring of fan blades merged into one geometry. Each blade is rotated about the fan axis and
 * pitched the same way the per-blade meshes used to be, so one draw call replaces `blades` of them
 * in every pass (colour, shadow map and contact shadow).
 */
export const bladeRingGeo = (size: number, blades: number, pitch: number, z: number) =>
  memo(`bladering:${size}:${blades}:${pitch}:${z}`, () => {
    const base = bladeGeo(size)
    const pieces = Array.from({ length: blades }, (_, i) => {
      const matrix = new Matrix4().compose(
        new Vector3(0, 0, z),
        new Quaternion().setFromEuler(new Euler(pitch, 0, 0)),
        new Vector3(1, 1, 1),
      )
      matrix.premultiply(new Matrix4().makeRotationZ((i / blades) * Math.PI * 2))
      return base.clone().applyMatrix4(matrix)
    })
    const merged = mergeGeometries(pieces, false)
    for (const piece of pieces) piece.dispose()
    return merged
  })

/** Disposes materials created by a model when its host unmounts. */
export function disposeMaterials(materials: Material[]): void {
  for (const material of materials) material.dispose()
}

export function mmToM(value: number): number {
  return value / 1000
}

export const tmpVec: Vec3 = [0, 0, 0]
