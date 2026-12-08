import type { Category } from '../catalog/schemas'

/** Guide slugs in reading order. Text lives in the locale files under `guides.<slug>`. */
export const GUIDES = [
  { slug: 'cpu', category: 'cpu' },
  { slug: 'gpu', category: 'gpu' },
  { slug: 'memory', category: 'ram' },
  { slug: 'storage', category: 'storage' },
  { slug: 'psu', category: 'psu' },
  { slug: 'cooling', category: 'cooler' },
  { slug: 'airflow', category: 'fan' },
  { slug: 'case', category: 'case' },
  { slug: 'assembly', category: 'motherboard' },
] as const satisfies readonly { slug: string; category: Category }[]

export type GuideSlug = (typeof GUIDES)[number]['slug']

/** Every guide has four titled sections: `guides.<slug>.s1` … `s4`, each with `h` and `t`. */
export const GUIDE_SECTIONS = ['s1', 's2', 's3', 's4'] as const
