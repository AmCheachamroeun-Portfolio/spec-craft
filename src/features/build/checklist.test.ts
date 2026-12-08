import { describe, expect, it } from 'vitest'
import { evaluateBuild } from '../compat/engine'
import { buildChecklist } from './checklist'
import { resolveParts } from './parts'
import { createEmptyBuild } from './model'
import { assemble } from '@/test-helpers'
import type { Build } from './types'

const check = (build: Build) => buildChecklist(resolveParts(build), evaluateBuild(build))
const state = (build: Build, id: string) => check(build).steps.find((s) => s.id === id)?.state

const goodBuild = () =>
  assemble({
    case: 'corsair-4000d-airflow',
    motherboard: 'msi-b550m-pro-vdh-wifi',
    cpu: 'amd-ryzen-5-5600',
    gpu: 'nvidia-geforce-rtx-3060-ti-fe',
    ram: ['gskill-ripjaws-v-32gb-ddr4-3600'],
    storage: ['wd-black-sn850x-1tb'],
    psu: 'seasonic-focus-gx-750',
    cooler: 'thermalright-peerless-assassin-120-se',
  })

describe('build checklist', () => {
  it('starts with only the case step done and the next step pointing at the motherboard', () => {
    const list = check(createEmptyBuild('Empty'))
    expect(state(createEmptyBuild(), 'case')).toBe('done')
    expect(list.next).toBe('motherboard')
    expect(list.complete).toBe(false)
    expect(list.done).toBeLessThan(list.total)
  })

  it('treats a nothing-installed build as having no completed steps', () => {
    const list = check(createEmptyBuild('Nothing', undefined, null))
    expect(list.done).toBe(0)
    expect(list.steps.every((s) => s.state !== 'done')).toBe(true)
    expect(list.next).toBe('case')
  })

  it('completes for a fully compatible build and keeps the optional fan step optional', () => {
    const list = check(goodBuild())
    expect(list.complete).toBe(true)
    expect(list.next).toBeNull()
    expect(list.steps.find((s) => s.id === 'fans')).toMatchObject({
      state: 'optional',
      required: false,
    })
  })

  it('flags a mismatched part as needing attention and stops the compatibility step', () => {
    const build = assemble({
      ...{ case: 'corsair-4000d-airflow', motherboard: 'msi-b550m-pro-vdh-wifi' },
      cpu: 'amd-ryzen-5-7600',
    })
    expect(state(build, 'cpu')).toBe('attention')
    expect(state(build, 'motherboard')).toBe('attention')
    expect(state(build, 'compat')).toBe('attention')
    expect(check(build).complete).toBe(false)
  })

  it('does not require a graphics card for a processor with integrated graphics', () => {
    const igpu = assemble({
      case: 'corsair-4000d-airflow',
      motherboard: 'msi-pro-h610m-e-ddr4',
      cpu: 'intel-core-i5-12400',
    })
    expect(state(igpu, 'gpu')).toBe('optional')
    const discrete = assemble({
      case: 'corsair-4000d-airflow',
      motherboard: 'msi-b550m-pro-vdh-wifi',
      cpu: 'amd-ryzen-5-5600',
    })
    expect(state(discrete, 'gpu')).toBe('todo')
  })

  it('asks for attention when the power supply is below the graphics card recommendation', () => {
    const list = check({ ...goodBuild(), psuId: 'corsair-cv550' })
    expect(list.steps.find((s) => s.id === 'power')?.state).toBe('attention')
    expect(list.complete).toBe(false)
  })

  it('asks for attention when the power supply cannot carry the estimated load', () => {
    const list = check({
      ...goodBuild(),
      gpuId: 'nvidia-geforce-rtx-4090-fe',
      psuId: 'corsair-cv550',
    })
    expect(list.steps.find((s) => s.id === 'power')?.state).toBe('attention')
    expect(list.complete).toBe(false)
  })
})
