import {
  Color,
  DoubleSide,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
} from 'three'

function std(parameters: MeshStandardMaterialParameters): MeshStandardMaterial {
  return new MeshStandardMaterial(parameters)
}

/**
 * Shared physically based materials. They are created once and reused by every model, which keeps
 * draw state changes and GPU memory low. Painted case surfaces are created per colour elsewhere.
 */
export const mats = {
  matteBlack: std({ color: '#1d1f23', roughness: 0.72, metalness: 0.15 }),
  softBlack: std({ color: '#2b2e34', roughness: 0.5, metalness: 0.3 }),
  gunmetal: std({ color: '#565b63', roughness: 0.38, metalness: 0.85 }),
  darkAlu: std({ color: '#3d4148', roughness: 0.42, metalness: 0.9 }),
  aluminium: std({ color: '#b9bdc4', roughness: 0.3, metalness: 0.95 }),
  nickel: std({ color: '#d8dbe0', roughness: 0.32, metalness: 0.82 }),
  copper: std({ color: '#b87333', roughness: 0.28, metalness: 1 }),
  gold: std({ color: '#d4af37', roughness: 0.25, metalness: 1 }),
  pcb: std({ color: '#262a31', roughness: 0.55, metalness: 0.2 }),
  pcbGreen: std({ color: '#12301f', roughness: 0.5, metalness: 0.15 }),
  rubber: std({ color: '#0c0c0d', roughness: 0.92, metalness: 0 }),
  white: std({ color: '#e9eaec', roughness: 0.45, metalness: 0.1 }),
  label: std({ color: '#44484f', roughness: 0.6, metalness: 0.3 }),
  wood: std({ color: '#8a6a48', roughness: 0.62, metalness: 0 }),
  chip: std({ color: '#17181c', roughness: 0.35, metalness: 0.6 }),
  silicon: std({ color: '#a4aab2', roughness: 0.3, metalness: 0.8 }),
  tube: std({ color: '#0e0f11', roughness: 0.55, metalness: 0.1 }),
  glass: new MeshPhysicalMaterial({
    color: '#9fb2c6',
    roughness: 0.05,
    metalness: 0,
    transparent: true,
    opacity: 0.07,
    depthWrite: false,
    side: DoubleSide,
    envMapIntensity: 1.4,
  }),
  glassDark: new MeshPhysicalMaterial({
    color: '#1b232b',
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: DoubleSide,
    envMapIntensity: 1.2,
  }),
}

/** Emissive material for lit parts. The caller animates colour and intensity per frame. */
export function lightMaterial(): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color: '#000000',
    emissive: new Color('#ffffff'),
    emissiveIntensity: 1,
    roughness: 0.4,
    metalness: 0,
    toneMapped: false,
  })
}
