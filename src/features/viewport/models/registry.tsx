import { lampKind } from '@/features/build/customization'
import type { ComponentType } from 'react'
import { useView } from '@/stores/view'
import type { CatalogItem } from '@/features/catalog/catalog'
import type { ModelBuilderKey } from '@/features/catalog/modelBuilders'
import type { Category } from '@/features/catalog/schemas'
import { PcieCardModel } from './accessory'
import { BoardModel } from './board'
import { CaseModel } from './case'
import { AioPumpModel, AirCoolerModel } from './cooler'
import { CpuModel } from './cpu'
import { FanModel } from './fan'
import { GpuModel } from './gpu'
import { PsuModel } from './psu'
import { RamModel } from './ram'
import { StorageModel } from './storage'

/** A registry entry pairs the catalog category a builder is valid for with its component. */
export interface ModelEntry {
  category: Category
  Component: ComponentType<{ item: CatalogItem<Category> }>
}

/**
 * The only unchecked cast in the viewport lives here: each component is typed for its own category,
 * and the entry records which category that is so callers can never pair them wrongly at runtime
 * (the catalog validator rejects a builder key used by the wrong category).
 */
function entry<C extends Category>(category: C, Component: ComponentType<{ item: CatalogItem<C> }>): ModelEntry {
  return { category, Component: Component as unknown as ModelEntry['Component'] }
}

function CaseEntry({ item }: { item: CatalogItem<'case'> }) {
  const panel = useView((s) => s.panel)
  return <CaseModel item={item} panel={panel} shroudGhost={false} />
}

function FanEntry({ item }: { item: CatalogItem<'fan'> }) {
  return <FanModel size={item.sizeMm} thickness={item.thicknessMm} rgb={lampKind(item) !== 'none'} ledZones={item.led?.zones} />
}

/** AIO radiators are laid out by the assembly (they depend on the case); the preview shows the pump block. */
const AioEntry = ({ item }: { item: CatalogItem<'cooler'> }) => <AioPumpModel item={item} />

export const MODEL_REGISTRY: Record<ModelBuilderKey, ModelEntry> = {
  'case-mesh': entry('case', CaseEntry),
  'case-slats': entry('case', CaseEntry),
  'case-solid': entry('case', CaseEntry),
  'board-atx': entry('motherboard', BoardModel),
  'board-matx': entry('motherboard', BoardModel),
  'board-itx': entry('motherboard', BoardModel),
  'cpu-am4': entry('cpu', CpuModel),
  'cpu-am5': entry('cpu', CpuModel),
  'cpu-lga': entry('cpu', CpuModel),
  'gpu-dual-fan': entry('gpu', GpuModel),
  'gpu-triple-fan': entry('gpu', GpuModel),
  'gpu-founders': entry('gpu', GpuModel),
  'ram-low-profile': entry('ram', RamModel),
  'ram-heatspreader': entry('ram', RamModel),
  'ram-rgb': entry('ram', RamModel),
  'nvme-m2': entry('storage', StorageModel),
  'ssd-25': entry('storage', StorageModel),
  'hdd-35': entry('storage', StorageModel),
  'psu-atx': entry('psu', PsuModel),
  'psu-sfx': entry('psu', PsuModel),
  'air-tower': entry('cooler', AirCoolerModel),
  'air-dual-tower': entry('cooler', AirCoolerModel),
  'air-low-profile': entry('cooler', AirCoolerModel),
  'aio-radiator': entry('cooler', AioEntry),
  'fan-120': entry('fan', FanEntry),
  'fan-140': entry('fan', FanEntry),
  'pcie-card': entry('accessory', PcieCardModel),
}
