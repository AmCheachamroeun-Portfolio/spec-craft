import type { Object3D } from 'three'

const WEIGHTS = [1, 1.7, 2.3, 2.9, 3.1, 3.7, 4.1, 4.7, 5.3, 5.9, 6.1, 6.7, 7.1, 7.9, 8.3, 8.9]

/**
 * Cheap checksum of everything that can change a shadow: which objects are visible and their world
 * transforms. Subtrees tagged `userData.bakeIgnore` (spinning fan rotors) are skipped because their
 * shadow contribution is negligible and they would keep the shadows live in every airflow frame.
 */
export function sceneSignature(root: Object3D): number {
  let sum = 0
  let hidden = 0
  const stack: Object3D[] = [root]
  while (stack.length > 0) {
    const object = stack.pop()!
    if (!object.visible) {
      hidden += 1
      continue
    }
    if (object.userData.bakeIgnore) continue
    const e = object.matrixWorld.elements
    for (let i = 0; i < 16; i++) sum += e[i]! * WEIGHTS[i]!
    sum += 0.001
    for (const child of object.children) stack.push(child)
  }
  return sum + hidden * 1e6
}
