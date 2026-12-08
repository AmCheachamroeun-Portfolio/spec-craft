import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getItem, listAllItems, saveCustomItem, CUSTOM_ID_PREFIX, type CatalogItem } from '@/features/catalog/catalog'
import type { Category } from '@/features/catalog/schemas'
import { Button } from '@/shared/ui/button'
import { Field, Select, TextInput } from '@/shared/ui/field'
import { notify } from '@/shared/ui/toast'
import { uid } from '@/lib/utils'

/** Properties that describe the part rather than measure it; the form never offers them as fields. */
const SKIP = new Set([
  'id', 'name', 'manufacturer', 'category', 'description', 'price', 'productUrl', 'model', 'referenceUrl',
  'referenceUrlKind', 'custom', 'verification', 'specSource', 'lastVerified', 'modelNumber',
])

/** Maps a stored property to an existing `spec.*` label so the editor is translated like the rest. */
const LABEL: Record<string, string> = {
  cores: 'cores', threads: 'threads', baseClockGhz: 'baseClock', boostClockGhz: 'boostClock', tdpW: 'tdp',
  maxPowerW: 'maxPower', maxMemoryGB: 'maxMemory', m2Slots: 'm2Slots', sataPorts: 'sataPorts',
  speedMTs: 'speed', casLatency: 'latency', heightMm: 'height', capacityGB: 'capacity',
  seqReadMBs: 'seqRead', seqWriteMBs: 'seqWrite', memoryGB: 'memory', tgpW: 'tgp',
  recommendedPsuW: 'recommendedPsu', lengthMm: 'length', slotWidth: 'slotWidth', wattage: 'wattage',
  maxGpuLengthMm: 'maxGpuLength', maxCoolerHeightMm: 'maxCoolerHeight', maxPsuLengthMm: 'maxPsuLength',
  expansionSlots: 'expansionSlots', radiatorSizeMm: 'radiator', fanSizeMm: 'size', fanCount: 'fans',
  ratedTdpW: 'ratedTdp', ramClearanceMm: 'ramClearance', maxRpm: 'maxRpm', powerW: 'power',
  thicknessMm: 'thickness', sizeMm: 'size', socket: 'socket', family: 'family', chipset: 'chipset',
  formFactor: 'formFactor', memoryType: 'memoryType', storageType: 'storageType', interface: 'interface',
  efficiency: 'efficiency', modular: 'modular', vendor: 'vendor', chip: 'chip', coolerType: 'coolerType',
  integratedGraphics: 'integratedGraphics', rgb: 'rgb', wifi: 'wifi', native16Pin: 'native16Pin',
  pcieGeneration: 'pcie', modules: 'kit', capacityPerModuleGB: 'capacity', widthMm: 'width',
  depthMm: 'depth', memorySlots: 'memorySlots', bays35: 'bays35', bays25: 'bays25',
}

const UNIT = /(Mm|W|GB|Ghz|MTs|MBs|Rpm)$/
const unitOf = (key: string): string => {
  const match = UNIT.exec(key)?.[1]
  return match === 'Mm' ? 'mm' : match === 'Ghz' ? 'GHz' : match === 'MTs' ? 'MT/s' : match === 'MBs' ? 'MB/s' : (match ?? '')
}

type FieldKind = 'number' | 'boolean' | 'text' | 'select'
interface FieldDef {
  key: string
  kind: FieldKind
  options?: string[]
}

function fieldsOf(base: CatalogItem, peers: readonly CatalogItem[]): FieldDef[] {
  const out: FieldDef[] = []
  for (const [key, value] of Object.entries(base)) {
    if (SKIP.has(key)) continue
    if (typeof value === 'number') out.push({ key, kind: 'number' })
    else if (typeof value === 'boolean') out.push({ key, kind: 'boolean' })
    else if (typeof value === 'string') {
      const options = [...new Set(peers.map((p) => (p as unknown as Record<string, unknown>)[key]).filter((v): v is string => typeof v === 'string'))]
      out.push(options.length >= 2 && options.length <= 12 ? { key, kind: 'select', options: options.sort() } : { key, kind: 'text' })
    }
  }
  return out
}

const slug = (text: string) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'part'

interface Props {
  category: Category
  /** A catalog part to copy the structure from. */
  template?: CatalogItem | undefined
  /** A custom part to edit in place. */
  editing?: CatalogItem | undefined
  onDone: (id: string) => void
  onCancel: () => void
}

/**
 * Creates or edits a custom part. The form starts from an existing part of the same category (so
 * every required field has a sensible value), lets the person change names, price and measurements,
 * and validates the result with the same schema as the bundled catalog before saving it.
 */
export function CustomPartForm({ category, template, editing, onDone, onCancel }: Props) {
  const { t } = useTranslation()
  const peers = useMemo(() => listAllItems(category) as readonly CatalogItem[], [category])
  const [templateId, setTemplateId] = useState(template?.id ?? editing?.id ?? peers[0]?.id ?? '')
  const base = (editing ?? getItem(category, templateId) ?? peers[0]) as CatalogItem | undefined
  const defs = useMemo(() => (base ? fieldsOf(base, peers) : []), [base, peers])

  const initial = (item: CatalogItem | undefined): Record<string, string> => {
    const out: Record<string, string> = {}
    if (!item) return out
    for (const [key, value] of Object.entries(item)) if (!SKIP.has(key) && ['number', 'string', 'boolean'].includes(typeof value)) out[key] = String(value)
    return out
  }
  const [values, setValues] = useState<Record<string, string>>(() => initial(base))
  const [name, setName] = useState(editing?.name ?? '')
  const [maker, setMaker] = useState(editing?.manufacturer ?? '')
  const [model, setModel] = useState(editing?.modelNumber ?? '')
  const [about, setAbout] = useState(editing?.description ?? '')
  const [price, setPrice] = useState(editing?.price.amountUsd != null ? String(editing.price.amountUsd) : '')
  const [errors, setErrors] = useState<string[]>([])

  if (!base) return null

  const label = (key: string) => {
    const mapped = LABEL[key]
    if (mapped) return t(`spec.${mapped}`)
    return key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())
  }

  const pickTemplate = (id: string) => {
    setTemplateId(id)
    setValues(initial(getItem(category, id)))
  }

  const submit = () => {
    const source = (editing ?? getItem(category, templateId)) as CatalogItem | undefined
    if (!source) return
    const raw: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(source)) {
      if (key === 'referenceUrl' || key === 'referenceUrlKind') continue
      raw[key] = value
    }
    for (const def of defs) {
      const text = values[def.key] ?? ''
      if (def.kind === 'number') raw[def.key] = text.trim() === '' ? Number.NaN : Number(text)
      else if (def.kind === 'boolean') raw[def.key] = text === 'true'
      else raw[def.key] = text
    }
    const amount = price.trim() === '' ? null : Number(price)
    raw.id = editing?.id ?? `${CUSTOM_ID_PREFIX}${slug(name)}-${uid().slice(0, 6).toLowerCase()}`
    raw.name = name.trim()
    raw.manufacturer = maker.trim()
    raw.description = about.trim() || t('custom.defaultDescription')
    raw.modelNumber = model.trim() === '' ? null : model.trim()
    raw.productUrl = null
    raw.price = {
      amountUsd: amount !== null && Number.isFinite(amount) && amount >= 0 ? amount : null,
      status: 'illustrative',
      source: t('custom.priceSource'),
      referenceDate: null,
    }
    const result = saveCustomItem(raw)
    if (!result.ok) {
      setErrors(result.errors)
      return
    }
    notify(t('custom.saved', { name: result.item.name }))
    onDone(result.item.id)
  }

  return (
    <form
      className="space-y-4 p-4"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <div>
        <h2 className="text-lg font-semibold">{editing ? t('custom.editTitle') : t('custom.title')}</h2>
        <p className="mt-1 text-[13px] text-fg-muted">{t('custom.intro')}</p>
      </div>

      {!editing ? (
        <Field label={t('custom.template')} hint={t('custom.templateHint')}>
          {(id) => (
            <Select id={id} value={templateId} onChange={(e) => pickTemplate(e.target.value)}>
              {peers.filter((p) => !p.custom).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('custom.name')}>{(id) => <TextInput id={id} required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label={t('custom.manufacturer')}>{(id) => <TextInput id={id} required maxLength={60} value={maker} onChange={(e) => setMaker(e.target.value)} />}</Field>
        <Field label={t('verify.model')}>{(id) => <TextInput id={id} maxLength={60} value={model} onChange={(e) => setModel(e.target.value)} />}</Field>
        <Field label={t('custom.priceUsd')}>{(id) => <TextInput id={id} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />}</Field>
      </div>
      <Field label={t('custom.description')}>{(id) => <TextInput id={id} maxLength={200} value={about} onChange={(e) => setAbout(e.target.value)} />}</Field>

      <fieldset>
        <legend className="eyebrow mb-2">{t('part.specs')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {defs.map((def) => (
            <Field key={def.key} label={`${label(def.key)}${unitOf(def.key) ? ` (${unitOf(def.key)})` : ''}`}>
              {(id) =>
                def.kind === 'boolean' ? (
                  <Select id={id} value={values[def.key] ?? 'false'} onChange={(e) => setValues((v) => ({ ...v, [def.key]: e.target.value }))}>
                    <option value="true">{t('common.yes')}</option>
                    <option value="false">{t('common.no')}</option>
                  </Select>
                ) : def.kind === 'select' ? (
                  <Select id={id} value={values[def.key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [def.key]: e.target.value }))}>
                    {def.options?.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <TextInput
                    id={id}
                    inputMode={def.kind === 'number' ? 'decimal' : undefined}
                    value={values[def.key] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [def.key]: e.target.value }))}
                  />
                )
              }
            </Field>
          ))}
        </div>
        <p className="mt-2 text-xs text-fg-subtle">{t('custom.copiedNote')}</p>
      </fieldset>

      {errors.length > 0 ? (
        <div role="alert" className="rounded-control border border-bad/40 bg-bad/10 p-3 text-[13px]">
          <p className="font-medium text-bad">{t('custom.invalid')}</p>
          <ul className="mt-1 list-disc pl-5 text-fg-muted">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-xs text-fg-subtle">{t('verify.customNote')}</p>
      <div className="flex gap-2">
        <Button type="submit" variant="primary">
          {t('common.save')}
        </Button>
        <Button type="button" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
      </div>
    </form>
  )
}
