import type { ResolvedParts } from './parts'

/**
 * Educational connection guide for the installed parts. It lists which cables normally go where, using
 * only what the catalog states (graphics-card power connector types, drive interfaces, cooler type).
 * It does not model cable routing, lengths or the number of cables a particular supply ships with.
 */

export type CableStepId =
  | 'motherboard-power'
  | 'cpu-power'
  | 'gpu-power'
  | 'sata-drives'
  | 'cooler-header'
  | 'aio-pump'
  | 'case-fans'

export interface CableStep {
  id: CableStepId
  params: Record<string, string | number>
}

export function cableGuide(parts: ResolvedParts): CableStep[] {
  const steps: CableStep[] = []
  if (parts.psu && parts.motherboard) steps.push({ id: 'motherboard-power', params: {} })
  if (parts.psu && parts.cpu && parts.motherboard) steps.push({ id: 'cpu-power', params: {} })
  if (parts.psu && parts.gpu) {
    steps.push({
      id: 'gpu-power',
      params: { gpu: parts.gpu.name, connectors: parts.gpu.powerConnectors.join(', ') },
    })
  }
  const sata = parts.storages.filter((drive) => drive.interface === 'sata').length
  if (parts.psu && sata > 0) steps.push({ id: 'sata-drives', params: { count: sata } })
  if (parts.cooler) {
    steps.push(
      parts.cooler.coolerType === 'aio'
        ? { id: 'aio-pump', params: { cooler: parts.cooler.name } }
        : { id: 'cooler-header', params: { cooler: parts.cooler.name } },
    )
  }
  if (parts.fans.size > 0) steps.push({ id: 'case-fans', params: { count: parts.fans.size } })
  return steps
}
