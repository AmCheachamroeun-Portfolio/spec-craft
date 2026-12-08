import { describe, expect, it } from 'vitest'
import { assemble } from '@/test-helpers'
import { cableGuide } from './cables'
import { resolveParts } from './parts'

describe('cableGuide', () => {
  it('is empty until there is something to connect', () => {
    expect(cableGuide(resolveParts(assemble({ case: 'corsair-4000d-airflow' })))).toEqual([])
  })

  it('lists main, CPU and graphics power from the installed parts, using the catalog connector types', () => {
    const parts = resolveParts(
      assemble({
        case: 'corsair-4000d-airflow',
        motherboard: 'msi-b550m-pro-vdh-wifi',
        cpu: 'amd-ryzen-5-5600',
        gpu: 'nvidia-geforce-rtx-3060-ti-fe',
        psu: 'corsair-rm750e',
        cooler: 'thermalright-peerless-assassin-120-se',
        storage: ['crucial-mx500-500gb', 'wd-black-sn850x-1tb'],
      }),
    )
    const steps = cableGuide(parts)
    expect(steps.map((s) => s.id)).toEqual([
      'motherboard-power',
      'cpu-power',
      'gpu-power',
      'sata-drives',
      'cooler-header',
    ])
    expect(steps.find((s) => s.id === 'sata-drives')!.params.count).toBe(1)
    expect(String(steps.find((s) => s.id === 'gpu-power')!.params.connectors)).toBe(
      parts.gpu!.powerConnectors.join(', '),
    )
  })

  it('points an AIO cooler at the pump header instead of the plain cooler header', () => {
    const aio = assemble({
      case: 'nzxt-h510-flow',
      motherboard: 'msi-b550m-pro-vdh-wifi',
      cpu: 'amd-ryzen-5-5600',
      psu: 'corsair-rm750e',
      cooler: 'arctic-liquid-freezer-iii-240-argb',
    })
    const ids = cableGuide(resolveParts(aio)).map((s) => s.id)
    expect(ids).toContain('aio-pump')
    expect(ids).not.toContain('cooler-header')
  })
})
