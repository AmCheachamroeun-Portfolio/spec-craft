import type { Category } from '../catalog/schemas'

/** Glossary terms in reading order. Text lives in the locale files under `glossary.terms.<id>`. */
export const GLOSSARY_TERMS = [
  'socket',
  'chipset',
  'formFactor',
  'tdp',
  'ddr',
  'memoryProfile',
  'nvme',
  'sata',
  'm2',
  'pcie',
  'vram',
  'igpu',
  'psuRating',
  'modular',
  'highPowerConnector',
  'aio',
  'radiator',
  'airflow',
  'thermalPaste',
  'bios',
  'standoff',
  'clearance',
] as const
export type GlossaryTerm = (typeof GLOSSARY_TERMS)[number]

/** Terms worth explaining next to each kind of part. */
export const TERMS_BY_CATEGORY: Record<Category, readonly GlossaryTerm[]> = {
  case: ['formFactor', 'clearance', 'standoff', 'airflow'],
  motherboard: ['socket', 'chipset', 'formFactor', 'bios', 'm2', 'pcie', 'standoff'],
  cpu: ['socket', 'chipset', 'tdp', 'igpu', 'bios'],
  gpu: ['pcie', 'vram', 'clearance', 'highPowerConnector'],
  ram: ['ddr', 'memoryProfile'],
  storage: ['nvme', 'sata', 'm2'],
  psu: ['psuRating', 'modular', 'highPowerConnector', 'formFactor'],
  cooler: ['tdp', 'aio', 'radiator', 'thermalPaste', 'clearance'],
  fan: ['airflow'],
  accessory: ['pcie'],
}
