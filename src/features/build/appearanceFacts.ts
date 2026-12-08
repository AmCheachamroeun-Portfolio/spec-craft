import { globalLight } from './customization'
import type { Appearance } from './types'

export type AppearanceFactId =
  | 'effect'
  | 'palette'
  | 'brightness'
  | 'caseColor'
  | 'glass'
  | 'sidePanel'
  | 'cables'
  | 'gpuMount'
  | 'cooling'
  | 'display'
  | 'background'

export interface AppearanceFact {
  id: AppearanceFactId
  /** Language-neutral token or number text; the interface translates tokens. */
  value: string
  colors?: string[]
}

/** A flat, comparable summary of how a build looks. Pure, so comparisons never touch the 3D scene. */
export function appearanceFacts(appearance: Appearance): AppearanceFact[] {
  const studio = appearance.studio
  const light = globalLight(appearance)
  const off = studio?.enabled === false || light.effect === 'off'
  const cables = studio?.cables
  return [
    { id: 'effect', value: off ? 'off' : light.effect },
    { id: 'palette', value: off ? '' : light.palette.join(','), colors: off ? [] : light.palette },
    { id: 'brightness', value: off ? '0%' : `${Math.round(light.brightness * 100)}%` },
    { id: 'caseColor', value: appearance.caseColor, colors: [appearance.caseColor] },
    { id: 'glass', value: studio?.glass ?? 'clear' },
    { id: 'sidePanel', value: studio?.sidePanel ?? 'glass' },
    {
      id: 'cables',
      value: cables?.visible ? (cables.glow ? 'glow' : 'shown') : 'hidden',
      colors: cables?.visible
        ? [...new Set([cables.primary, cables.accent, ...(cables.glow ? [cables.glowColor ?? cables.accent] : [])])]
        : [],
    },
    {
      id: 'gpuMount',
      value: `${studio?.gpu?.mount ?? 'horizontal'}${studio?.gpu?.support ? '+support' : ''}`,
    },
    { id: 'cooling', value: studio?.cooling?.running ? 'running' : 'stopped' },
    { id: 'display', value: studio?.display?.enabled ? studio.display.mode : 'off' },
    { id: 'background', value: appearance.background },
  ]
}

/** Ids of facts whose value differs between at least two appearances. */
export function differingFacts(all: AppearanceFact[][]): Set<AppearanceFactId> {
  const result = new Set<AppearanceFactId>()
  const first = all[0]
  if (!first) return result
  for (const fact of first) {
    if (all.some((other) => other.find((entry) => entry.id === fact.id)?.value !== fact.value)) result.add(fact.id)
  }
  return result
}
