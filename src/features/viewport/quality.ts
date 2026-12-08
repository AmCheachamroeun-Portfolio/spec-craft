import { createContext, useContext } from 'react'
import type { Settings } from '@/stores/settings'

export type ResolvedQuality = Exclude<Settings['quality'], 'auto'>

export interface QualityProfile {
  level: ResolvedQuality
  dpr: [number, number]
  antialias: boolean
  shadows: boolean
  shadowMapSize: number
  contactShadows: boolean
  contactResolution: number
  envResolution: number
  bloom: boolean
  /** Number of radial segments for round parts. */
  segments: number
}

export const QUALITY_PROFILES: Record<ResolvedQuality, QualityProfile> = {
  low: {
    level: 'low',
    dpr: [1, 1],
    antialias: false,
    shadows: false,
    shadowMapSize: 512,
    contactShadows: false,
    contactResolution: 256,
    envResolution: 64,
    bloom: false,
    segments: 20,
  },
  medium: {
    level: 'medium',
    dpr: [1, 1.5],
    antialias: true,
    shadows: false,
    shadowMapSize: 1024,
    contactShadows: true,
    contactResolution: 512,
    envResolution: 128,
    bloom: false,
    segments: 32,
  },
  high: {
    level: 'high',
    dpr: [1, 2],
    antialias: true,
    shadows: true,
    shadowMapSize: 2048,
    contactShadows: true,
    contactResolution: 1024,
    envResolution: 256,
    bloom: true,
    segments: 48,
  },
}

/** Picks a starting quality from coarse device hints. The adaptive monitor refines it at runtime. */
export function detectQuality(): ResolvedQuality {
  if (typeof navigator === 'undefined') return 'medium'
  const cores = navigator.hardwareConcurrency ?? 4
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
  if (coarse) return cores >= 8 && memory >= 6 ? 'medium' : 'low'
  if (cores >= 8 && memory >= 8) return 'high'
  return cores >= 4 ? 'medium' : 'low'
}

export const QualityContext = createContext<QualityProfile>(QUALITY_PROFILES.medium)
export const useQualityProfile = () => useContext(QualityContext)
