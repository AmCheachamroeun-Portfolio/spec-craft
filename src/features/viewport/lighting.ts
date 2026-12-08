import type { LightingPreset } from '@/features/build/types'

export interface LightingSpec {
  key: { color: string; intensity: number; position: readonly [number, number, number] }
  fill: { color: string; intensity: number; position: readonly [number, number, number] }
  rim: { color: string; intensity: number; position: readonly [number, number, number] }
  ambient: number
  env: number
}

/** Light rigs for the four lighting presets. Positions are in metres around a ~0.5 m case. */
export const LIGHTING: Record<LightingPreset, LightingSpec> = {
  studio: {
    key: { color: '#ffffff', intensity: 2.5, position: [-1.1, 1.6, 1.4] },
    fill: { color: '#dfe8ff', intensity: 0.9, position: [1.4, 0.6, 0.8] },
    rim: { color: '#ffffff', intensity: 1.4, position: [0.4, 1.0, -1.5] },
    ambient: 0.38,
    env: 0.85,
  },
  warm: {
    key: { color: '#ffd9ae', intensity: 2.5, position: [-1.1, 1.5, 1.3] },
    fill: { color: '#ffb487', intensity: 0.7, position: [1.4, 0.5, 0.9] },
    rim: { color: '#ffe7c7', intensity: 1.2, position: [0.4, 1.0, -1.5] },
    ambient: 0.3,
    env: 0.75,
  },
  cool: {
    key: { color: '#d6e6ff', intensity: 2.4, position: [-1.1, 1.6, 1.4] },
    fill: { color: '#8fb4ff', intensity: 0.9, position: [1.4, 0.6, 0.8] },
    rim: { color: '#c3dbff', intensity: 1.5, position: [0.4, 1.0, -1.5] },
    ambient: 0.3,
    env: 0.8,
  },
  dim: {
    key: { color: '#b9c4ff', intensity: 1.8, position: [-1.1, 1.4, 1.3] },
    fill: { color: '#6a7bb8', intensity: 0.35, position: [1.4, 0.5, 0.9] },
    rim: { color: '#9fb0ff', intensity: 1.05, position: [0.4, 1.0, -1.5] },
    ambient: 0.29,
    env: 0.7,
  },
}
