import { getItem, type CatalogItem } from '@/features/catalog/catalog'
import type { Category } from '@/features/catalog/schemas'
import { createEmptyBuild, installItem } from '@/features/build/model'
import type { Build } from '@/features/build/types'

/** Test helper: returns a catalog item or fails the test with a clear message. */
export function need<C extends Category>(category: C, id: string): CatalogItem<C> {
  const item = getItem(category, id)
  if (!item) throw new Error(`catalog is missing ${category}:${id}`)
  return item
}

/** Test helper: builds from catalog ids, letting the build model do the installing. */
export function assemble(
  parts: { case?: string; motherboard?: string; cpu?: string; gpu?: string; psu?: string; cooler?: string; ram?: string[]; storage?: string[]; accessory?: string[] },
): Build {
  let build = createEmptyBuild('Test', undefined, parts.case ?? null)
  const add = (category: Category, id: string | undefined) => {
    if (id) build = installItem(build, need(category, id))
  }
  add('motherboard', parts.motherboard)
  add('cpu', parts.cpu)
  add('gpu', parts.gpu)
  add('psu', parts.psu)
  add('cooler', parts.cooler)
  for (const id of parts.ram ?? []) add('ram', id)
  for (const id of parts.storage ?? []) add('storage', id)
  for (const id of parts.accessory ?? []) add('accessory', id)
  return build
}
