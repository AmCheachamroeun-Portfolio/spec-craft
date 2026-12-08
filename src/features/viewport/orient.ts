import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import type { Vec3 } from '@/features/build/mounting'

const v = (a: Vec3) => new Vector3(a[0], a[1], a[2])

/** Rotation taking local (x, y, z) to the given case-frame basis vectors. */
export function basisQuaternion(x: Vec3, y: Vec3, z: Vec3): Quaternion {
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(v(x), v(y), v(z)))
}

/** Rotation that points local +Z along `outward` and keeps local +Y as close to `up` as possible. */
export function faceOutward(outward: Vec3, flip = false): Euler {
  const z = v(outward).normalize()
  if (flip) z.negate()
  const up = Math.abs(z.y) > 0.9 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)
  const x = new Vector3().crossVectors(up, z).normalize()
  const y = new Vector3().crossVectors(z, x)
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
  return new Euler().setFromQuaternion(q)
}

export function eulerOf(q: Quaternion): Vec3 {
  const e = new Euler().setFromQuaternion(q)
  return [e.x, e.y, e.z]
}

export function rotate(q: Quaternion, local: Vec3): Vec3 {
  const r = v(local).applyQuaternion(q)
  return [r.x, r.y, r.z]
}
