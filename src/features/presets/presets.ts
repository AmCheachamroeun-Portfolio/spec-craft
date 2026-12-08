import { getItem } from '../catalog/catalog'
import type { Category } from '../catalog/schemas'
import { presetAppearance } from '../build/appearancePresets'
import { createEmptyBuild, installItem, setFan } from '../build/model'
import type { AppearancePresetId, Build } from '../build/types'

export interface PresetDefinition {
  id: string
  /** Short product-style label for the preset card (not translated: names a style of build). */
  name: string
  nameKm: string
  summary: string
  summaryKm: string
  appearance: Exclude<AppearancePresetId, 'custom'>
  caseId: string
  motherboardId: string
  cpuId: string
  gpuId: string | null
  ramIds: string[]
  storageIds: string[]
  psuId: string
  coolerId: string
  /** Fan catalog id and the slots to fill, e.g. `front-0`. */
  fans: { id: string; slots: string[] }[]
  accessoryIds?: string[]
}

export const PRESETS: PresetDefinition[] = [
  {
    id: 'entry-1080p',
    name: 'Entry 1080p',
    nameKm: 'កម្រិតចូល 1080p',
    summary: 'Compact Intel build for esports and 1080p gaming.',
    summaryKm: 'កុំព្យូទ័រ Intel ទំហំតូច សម្រាប់ហ្គេមអ៊ីស្ព័រ និង 1080p។',
    appearance: 'midnight-black',
    caseId: 'cooler-master-masterbox-q300l',
    motherboardId: 'msi-pro-h610m-e-ddr4',
    cpuId: 'intel-core-i5-12400',
    gpuId: 'amd-radeon-rx-7600',
    ramIds: ['corsair-vengeance-lpx-32gb-ddr4-3200'],
    storageIds: ['crucial-p3-plus-1tb'],
    psuId: 'seasonic-focus-gx-750',
    coolerId: 'noctua-nh-l9x65',
    fans: [{ id: 'arctic-p12-pwm', slots: ['rear-0'] }],
  },
  {
    id: 'am4-value',
    name: 'AM4 value',
    nameKm: 'AM4 សន្សំសំចៃ',
    summary: 'Affordable Ryzen 5 build on the mature AM4 platform.',
    summaryKm: 'កុំព្យូទ័រ Ryzen 5 តម្លៃសមរម្យ លើវេទិកា AM4។',
    appearance: 'stealth',
    caseId: 'nzxt-h510-flow',
    motherboardId: 'msi-b550m-pro-vdh-wifi',
    cpuId: 'amd-ryzen-5-5600',
    gpuId: 'nvidia-geforce-rtx-3060-ti-fe',
    ramIds: ['gskill-ripjaws-v-32gb-ddr4-3600'],
    storageIds: ['wd-black-sn850x-1tb', 'seagate-barracuda-2tb'],
    psuId: 'seasonic-focus-gx-750',
    coolerId: 'thermalright-peerless-assassin-120-se',
    fans: [
      { id: 'arctic-p12-pwm', slots: ['front-0', 'front-1', 'rear-0'] },
    ],
  },
  {
    id: 'balanced-1440p',
    name: 'Balanced 1440p',
    nameKm: 'ស្មើគ្នា 1440p',
    summary: 'Ryzen 5 and an RTX 5070 for smooth 1440p gaming.',
    summaryKm: 'Ryzen 5 និង RTX 5070 សម្រាប់ហ្គេម 1440p រលូន។',
    appearance: 'arctic-white',
    caseId: 'corsair-4000d-airflow',
    motherboardId: 'msi-pro-b650m-a-wifi',
    cpuId: 'amd-ryzen-5-7600',
    gpuId: 'nvidia-geforce-rtx-5070-fe',
    ramIds: ['kingston-fury-beast-32gb-ddr5-5600'],
    storageIds: ['wd-black-sn850x-1tb'],
    psuId: 'corsair-rm750e',
    coolerId: 'deepcool-ak400',
    fans: [{ id: 'arctic-p12-pwm', slots: ['front-0', 'front-1', 'front-2', 'rear-0'] }],
  },
  {
    id: 'gaming-3d',
    name: 'Gaming 3D cache',
    nameKm: 'ហ្គេម 3D cache',
    summary: 'Ryzen 7 7800X3D with an RX 7900 XTX for high-refresh gaming.',
    summaryKm: 'Ryzen 7 7800X3D និង RX 7900 XTX សម្រាប់ហ្គេម refresh ខ្ពស់។',
    appearance: 'ice-blue',
    caseId: 'lian-li-lancool-216',
    motherboardId: 'msi-mag-b650-tomahawk-wifi',
    cpuId: 'amd-ryzen-7-7800x3d',
    gpuId: 'amd-radeon-rx-7900-xtx',
    ramIds: ['corsair-vengeance-rgb-32gb-ddr5-6000'],
    storageIds: ['samsung-990-pro-2tb'],
    psuId: 'corsair-rm850e',
    coolerId: 'arctic-liquid-freezer-iii-360-argb',
    fans: [{ id: 'lian-li-uni-fan-sl120-v2', slots: ['front-0', 'front-1', 'front-2', 'rear-0'] }],
  },
  {
    id: 'intel-performance',
    name: 'Intel performance',
    nameKm: 'Intel សមត្ថភាពខ្ពស់',
    summary: 'Core i7 and RTX 4070 SUPER with a 240 mm liquid cooler.',
    summaryKm: 'Core i7 និង RTX 4070 SUPER ជាមួយឧបករណ៍ត្រជាក់ទឹក 240 mm។',
    appearance: 'warm-studio',
    caseId: 'fractal-design-north',
    motherboardId: 'asus-prime-z790-p-wifi',
    cpuId: 'intel-core-i7-14700k',
    gpuId: 'nvidia-geforce-rtx-4070-super-fe',
    ramIds: ['corsair-vengeance-32gb-ddr5-6000'],
    storageIds: ['samsung-980-pro-1tb', 'samsung-870-evo-1tb'],
    psuId: 'be-quiet-pure-power-12-m-850w',
    coolerId: 'arctic-liquid-freezer-iii-240-argb',
    fans: [{ id: 'noctua-nf-a12x25-pwm', slots: ['front-0', 'front-1', 'front-2', 'rear-0'] }],
  },
  {
    id: 'ultra-core',
    name: 'Core Ultra',
    nameKm: 'Core Ultra',
    summary: 'Latest Intel platform with a Core Ultra 7 and RTX 5070.',
    summaryKm: 'វេទិកា Intel ថ្មីបំផុត ជាមួយ Core Ultra 7 និង RTX 5070។',
    appearance: 'arctic-white',
    caseId: 'fractal-design-north',
    motherboardId: 'asus-prime-z890-p-wifi',
    cpuId: 'intel-core-ultra-7-265k',
    gpuId: 'nvidia-geforce-rtx-5070-fe',
    ramIds: ['kingston-fury-beast-32gb-ddr5-5600'],
    storageIds: ['crucial-p3-plus-1tb'],
    psuId: 'corsair-rm850e',
    coolerId: 'corsair-icue-h100i-elite-capellix-xt',
    fans: [{ id: 'arctic-p12-pwm', slots: ['front-0', 'front-1', 'front-2', 'rear-0'] }],
  },
  {
    id: 'creator-workstation',
    name: 'Creator workstation',
    nameKm: 'ស្ថានីយការងារអ្នកបង្កើត',
    summary: 'Ryzen 9 with 64 GB of memory for rendering and editing.',
    summaryKm: 'Ryzen 9 ជាមួយអង្គចងចាំ 64 GB សម្រាប់ Render និងកាត់តវីដេអូ។',
    appearance: 'midnight-black',
    caseId: 'lian-li-lancool-216',
    motherboardId: 'asus-tuf-gaming-b650-plus-wifi',
    cpuId: 'amd-ryzen-9-7950x',
    gpuId: 'nvidia-geforce-rtx-4080-super-fe',
    ramIds: ['corsair-vengeance-64gb-ddr5-6000'],
    storageIds: ['samsung-990-pro-2tb', 'seagate-barracuda-2tb'],
    psuId: 'corsair-rm1000e',
    coolerId: 'arctic-liquid-freezer-iii-360-argb',
    fans: [{ id: 'noctua-nf-a12x25-pwm', slots: ['front-0', 'front-1', 'front-2', 'rear-0'] }],
  },
  {
    id: 'enthusiast-4k',
    name: 'Enthusiast 4K',
    nameKm: 'ចំណូលចិត្ត 4K',
    summary: 'Ryzen 9 9950X and an RTX 5090 for 4K and heavy workloads.',
    summaryKm: 'Ryzen 9 9950X និង RTX 5090 សម្រាប់ 4K និងការងារធ្ងន់។',
    appearance: 'stealth',
    caseId: 'lian-li-lancool-216',
    motherboardId: 'msi-mag-b650-tomahawk-wifi',
    cpuId: 'amd-ryzen-9-9950x',
    gpuId: 'nvidia-geforce-rtx-5090-fe',
    ramIds: ['gskill-trident-z5-rgb-32gb-ddr5-6000'],
    storageIds: ['samsung-990-pro-2tb'],
    psuId: 'corsair-rm1000e',
    coolerId: 'arctic-liquid-freezer-iii-360-argb',
    fans: [{ id: 'lian-li-uni-fan-sl120-v2', slots: ['front-0', 'front-1', 'front-2', 'rear-0'] }],
  },
  {
    id: 'compact-itx',
    name: 'Compact ITX',
    nameKm: 'ITX តូច',
    summary: 'Mini-ITX board and SFX power supply in a small footprint.',
    summaryKm: 'ម៉ាស៊ីនម្ដាយ Mini-ITX និង PSU SFX ក្នុងទំហំតូច។',
    appearance: 'ice-blue',
    caseId: 'cooler-master-masterbox-q300l',
    motherboardId: 'asus-rog-strix-b650e-i-gaming-wifi',
    cpuId: 'amd-ryzen-7-9700x',
    gpuId: 'amd-radeon-rx-7600',
    ramIds: ['kingston-fury-beast-32gb-ddr5-5600'],
    storageIds: ['wd-black-sn850x-1tb'],
    psuId: 'corsair-sf750',
    coolerId: 'noctua-nh-l9x65',
    fans: [{ id: 'arctic-p12-pwm', slots: ['rear-0'] }],
  },
  {
    id: 'quiet-office',
    name: 'Quiet office',
    nameKm: 'ការិយាល័យស្ងាត់',
    summary: 'Low-power build with integrated graphics for everyday work.',
    summaryKm: 'កុំព្យូទ័រស្រូបថាមពលទាប ជាមួយក្រាហ្វិកភ្ជាប់មកជាមួយ សម្រាប់ការងារប្រចាំថ្ងៃ។',
    appearance: 'arctic-white',
    caseId: 'nzxt-h510-flow',
    motherboardId: 'asrock-a620m-hdv-m2',
    cpuId: 'amd-ryzen-5-7600',
    gpuId: null,
    ramIds: ['kingston-fury-beast-16gb-ddr5-5600'],
    storageIds: ['kingston-nv2-1tb'],
    psuId: 'corsair-cv550',
    coolerId: 'amd-wraith-stealth',
    fans: [{ id: 'noctua-nf-a12x25-pwm', slots: ['rear-0'] }],
  },
]

export function getPreset(id: string): PresetDefinition | undefined {
  return PRESETS.find((preset) => preset.id === id)
}

/** Builds a fresh, editable build from a preset. Unknown catalog ids are skipped, never thrown on. */
export function buildFromPreset(preset: PresetDefinition, name?: string): Build {
  let build = createEmptyBuild(name ?? preset.name, presetAppearance(preset.appearance), preset.caseId)
  const parts: [Category, string][] = [
    ['motherboard', preset.motherboardId],
    ['cpu', preset.cpuId],
    ['cooler', preset.coolerId],
    ...preset.ramIds.map((id): [Category, string] => ['ram', id]),
    ...(preset.gpuId ? [['gpu', preset.gpuId] as [Category, string]] : []),
    ...preset.storageIds.map((id): [Category, string] => ['storage', id]),
    ['psu', preset.psuId],
    ...(preset.accessoryIds ?? []).map((id): [Category, string] => ['accessory', id]),
  ]
  for (const [category, id] of parts) {
    const item = getItem(category, id)
    if (item) build = installItem(build, item)
  }
  for (const group of preset.fans) {
    const fan = getItem('fan', group.id)
    if (!fan) continue
    for (const slot of group.slots) build = setFan(build, slot, fan)
  }
  return build
}
