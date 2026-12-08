import { BoxGeometry, Group, Mesh } from 'three'
import { describe, expect, it } from 'vitest'
import { bladeGeo, bladeRingGeo } from './core'
import { sceneSignature } from './sceneSignature'

function build() {
  const root = new Group()
  const part = new Group()
  const rotor = new Group()
  rotor.userData['bakeIgnore'] = true
  const blade = new Mesh(new BoxGeometry(1, 1, 1))
  rotor.add(blade)
  const body = new Mesh(new BoxGeometry(1, 1, 1))
  part.add(rotor, body)
  root.add(part)
  root.updateMatrixWorld(true)
  return { root, part, rotor, blade, body }
}

describe('sceneSignature', () => {
  it('is stable while nothing moves', () => {
    const { root } = build()
    expect(sceneSignature(root)).toBe(sceneSignature(root))
  })

  it('changes when a part moves, even after matrices update', () => {
    const { root, part } = build()
    const before = sceneSignature(root)
    part.position.x += 0.1
    root.updateMatrixWorld(true)
    expect(sceneSignature(root)).not.toBe(before)
  })

  it('changes when something is hidden or shown', () => {
    const { root, body } = build()
    const before = sceneSignature(root)
    body.visible = false
    expect(sceneSignature(root)).not.toBe(before)
    body.visible = true
    expect(sceneSignature(root)).toBe(before)
  })

  it('changes when a mesh is added', () => {
    const { root, part } = build()
    const before = sceneSignature(root)
    part.add(new Mesh(new BoxGeometry(1, 1, 1)))
    root.updateMatrixWorld(true)
    expect(sceneSignature(root)).not.toBe(before)
  })

  it('ignores spinning rotors so airflow frames do not rebake shadows', () => {
    const { root, rotor } = build()
    const before = sceneSignature(root)
    rotor.rotation.z += 1.3
    rotor.position.x += 0.5
    root.updateMatrixWorld(true)
    expect(sceneSignature(root)).toBe(before)
  })
})

describe('bladeRingGeo', () => {
  const vertices = (g: { getAttribute: (n: string) => { count: number } }) =>
    g.getAttribute('position').count

  it('merges every blade into one geometry', () => {
    const single = vertices(bladeGeo(120))
    expect(vertices(bladeRingGeo(120, 9, 0.5, -0.7))).toBe(single * 9)
    expect(vertices(bladeRingGeo(140, 7, 0.5, -0.8))).toBe(vertices(bladeGeo(140)) * 7)
  })

  it('is cached per configuration and mirrors for reversed pitch', () => {
    expect(bladeRingGeo(120, 9, 0.5, -0.7)).toBe(bladeRingGeo(120, 9, 0.5, -0.7))
    expect(bladeRingGeo(120, 9, -0.5, -0.7)).not.toBe(bladeRingGeo(120, 9, 0.5, -0.7))
  })

  it('keeps the blades around the fan axis', () => {
    const geometry = bladeRingGeo(120, 9, 0.5, -0.7)
    geometry.computeBoundingBox()
    const box = geometry.boundingBox!
    const reach = 120 * 0.44
    // Nine evenly spread blades reach about the same distance on both sides of the axis.
    expect(box.max.x).toBeGreaterThan(reach * 0.8)
    expect(box.min.x).toBeLessThan(-reach * 0.8)
    expect(box.max.y).toBeGreaterThan(reach * 0.8)
    expect(box.min.y).toBeLessThan(-reach * 0.8)
  })
})
