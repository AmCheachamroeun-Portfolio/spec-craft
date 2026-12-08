import { Box, CircuitBoard, Cpu, Fan, Gpu, HardDrive, MemoryStick, Snowflake, Wifi, Zap } from 'lucide-react'
import type { ComponentType } from 'react'
import type { Category } from '@/features/catalog/schemas'

export const CATEGORY_ICON: Record<Category, ComponentType<{ size?: number; className?: string; strokeWidth?: number }>> = {
  case: Box,
  motherboard: CircuitBoard,
  cpu: Cpu,
  gpu: Gpu,
  ram: MemoryStick,
  storage: HardDrive,
  psu: Zap,
  cooler: Snowflake,
  fan: Fan,
  accessory: Wifi,
}

/** Order parts are listed in; it follows how people assemble a build. */
export const SLOT_ORDER: readonly Category[] = [
  'case',
  'motherboard',
  'cpu',
  'cooler',
  'ram',
  'gpu',
  'storage',
  'psu',
  'accessory',
  'fan',
]

export const MULTI_CATEGORIES: ReadonlySet<Category> = new Set(['ram', 'storage', 'accessory'])
