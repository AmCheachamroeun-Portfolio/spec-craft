/**
 * Keys of the procedural 3D model builders. Catalog items reference one of these keys, and the
 * viewport registry is typed as `Record<ModelBuilderKey, ...>`, so a catalog reference to a
 * builder that does not exist (or a builder with no implementation) fails type checking.
 */
export const MODEL_BUILDERS = [
  'case-mesh',
  'case-slats',
  'case-solid',
  'board-atx',
  'board-matx',
  'board-itx',
  'cpu-am4',
  'cpu-am5',
  'cpu-lga',
  'gpu-dual-fan',
  'gpu-triple-fan',
  'gpu-founders',
  'ram-low-profile',
  'ram-heatspreader',
  'ram-rgb',
  'nvme-m2',
  'ssd-25',
  'hdd-35',
  'psu-atx',
  'psu-sfx',
  'air-tower',
  'air-dual-tower',
  'air-low-profile',
  'aio-radiator',
  'fan-120',
  'fan-140',
  'pcie-card',
] as const

export type ModelBuilderKey = (typeof MODEL_BUILDERS)[number]
