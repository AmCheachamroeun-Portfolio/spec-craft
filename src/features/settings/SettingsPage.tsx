import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/shared/ui/button'
import { Field, Select, TextInput } from '@/shared/ui/field'
import { Segmented } from '@/shared/ui/segmented'
import { Slider } from '@/shared/ui/slider'
import { Switch } from '@/shared/ui/switch'
import { notify } from '@/shared/ui/toast'
import { isStoragePersistent, removeKey, STORAGE_KEYS } from '@/lib/storage'
import { MAX_HEADROOM_PERCENT } from '@/features/power/power'
import { MAX_KHR_RATE, MIN_KHR_RATE } from '@/features/pricing/pricing'
import { useSettings, LANGUAGES, QUALITIES, THEMES } from '@/stores/settings'

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-panel border border-line bg-surface p-5">
      <h2 className="eyebrow mb-4">{title}</h2>
      <div className="space-y-5">{children}</div>
    </section>
  )
}

export default function SettingsPage() {
  const { t } = useTranslation()
  const s = useSettings()
  const [confirming, setConfirming] = useState(false)
  const persistent = isStoragePersistent()

  const clearAll = () => {
    for (const key of Object.values(STORAGE_KEYS)) removeKey(key)
    window.location.assign('/builder')
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-8 sm:px-6">
        <header className="mb-2">
          <h1 className="text-2xl font-semibold tracking-tight">{t('settings.title')}</h1>
          <p className="mt-1 text-fg-muted">{t('settings.intro')}</p>
        </header>

        {s.recovered ? (
          <p role="status" className="rounded-panel border border-warn/40 bg-warn/10 px-4 py-3 text-[13px]">
            {t('settings.recovered')}
          </p>
        ) : null}

        <Group title={t('settings.appearance')}>
          <Field label={t('settings.theme')}>
            {() => (
              <Segmented
                label={t('settings.theme')}
                value={s.theme}
                onChange={(theme) => s.update({ theme })}
                options={THEMES.map((value) => ({
                  value,
                  label: t(value === 'system' ? 'settings.themeSystem' : value === 'light' ? 'settings.themeLight' : 'settings.themeDark'),
                }))}
              />
            )}
          </Field>
          <Field label={t('settings.language')}>
            {() => (
              <Segmented
                label={t('settings.language')}
                value={s.language}
                onChange={(language) => s.update({ language })}
                options={LANGUAGES.map((value) => ({ value, label: value === 'en' ? 'English' : 'ខ្មែរ' }))}
              />
            )}
          </Field>
        </Group>

        <Group title={t('settings.view3d')}>
          <Field label={t('settings.quality')} hint={t('settings.qualityHint')}>
            {(id) => (
              <Select id={id} value={s.quality} onChange={(e) => s.update({ quality: e.target.value as (typeof QUALITIES)[number] })}>
                {QUALITIES.map((q) => (
                  <option key={q} value={q}>
                    {t(`settings.qualityOptions.${q}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Switch
            checked={s.cameraFollowsSelection}
            onCheckedChange={(cameraFollowsSelection) => s.update({ cameraFollowsSelection })}
            label={t('settings.cameraFollows')}
            description={t('settings.cameraFollowsHint')}
          />
        </Group>

        <Group title={t('settings.pricing')}>
          <Field label={t('settings.currency')}>
            {() => (
              <Segmented
                label={t('settings.currency')}
                value={s.currency}
                onChange={(currency) => s.update({ currency })}
                options={[
                  { value: 'USD', label: 'USD ($)' },
                  { value: 'KHR', label: 'KHR (៛)' },
                ]}
              />
            )}
          </Field>
          <Field label={t('settings.khrRate')} hint={t('settings.khrRateHint', { min: MIN_KHR_RATE, max: MAX_KHR_RATE })}>
            {(id) => (
              <TextInput
                id={id}
                type="number"
                inputMode="numeric"
                min={MIN_KHR_RATE}
                max={MAX_KHR_RATE}
                value={s.khrRate}
                onChange={(e) => {
                  const value = Number(e.target.value)
                  if (Number.isFinite(value) && value > 0) s.update({ khrRate: value })
                }}
                className="max-w-40 tabular"
              />
            )}
          </Field>
        </Group>

        <Group title={t('settings.power')}>
          <Slider
            label={t('settings.headroom')}
            value={s.headroomPercent}
            min={0}
            max={MAX_HEADROOM_PERCENT}
            step={5}
            valueLabel={`${s.headroomPercent}%`}
            onChange={(headroomPercent) => s.update({ headroomPercent })}
          />
          <p className="-mt-2 text-xs text-fg-subtle">{t('settings.headroomHint')}</p>
        </Group>

        <Group title={t('settings.storage')}>
          <p className="text-[13px] text-fg-muted">{persistent ? t('settings.storageOk') : t('settings.storageMemory')}</p>
          {s.storageError ? (
            <p role="alert" className="text-[13px] text-bad">
              {t('settings.storageError')}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => {
                s.reset()
                notify(t('settings.resetDone'))
              }}
            >
              {t('settings.reset')}
            </Button>
            {confirming ? (
              <div className="flex flex-wrap items-center gap-2" role="alertdialog" aria-label={t('settings.clearConfirm')}>
                <span className="text-[13px] text-bad">{t('settings.clearConfirm')}</span>
                <Button variant="danger" onClick={clearAll}>
                  {t('settings.clearYes')}
                </Button>
                <Button variant="ghost" onClick={() => setConfirming(false)}>
                  {t('settings.cancel')}
                </Button>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setConfirming(true)}>
                {t('settings.clearData')}
              </Button>
            )}
          </div>
        </Group>
      </div>
    </div>
  )
}
