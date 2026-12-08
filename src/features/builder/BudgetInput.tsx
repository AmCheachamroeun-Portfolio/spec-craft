import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { displayToUsd, usdToDisplay } from '@/features/pricing/pricing'
import { TextInput } from '@/shared/ui/field'
import { useBuild } from '@/stores/build'
import { useSettings } from '@/stores/settings'
import { useMoney } from './analysis'

export function BudgetInput({ onValidity }: { onValidity?: (valid: boolean) => void }) {
  const { t } = useTranslation()
  const id = useId()
  const budget = useBuild((s) => s.build.budgetUsd)
  const currency = useSettings((s) => s.currency)
  const khrRate = useSettings((s) => s.khrRate)
  const money = useMoney()
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)

  return (
    <div className="mt-3">
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-fg-muted">
        {t('price.budget', { currency })}
      </label>
      <TextInput
        id={id}
        inputMode="decimal"
        placeholder={t('price.noBudget')}
        value={
          draft ??
          (budget === null
            ? ''
            : String(Math.round(usdToDisplay(budget, currency, khrRate) * 100) / 100))
        }
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(event) => {
          const value = event.target.value
          setDraft(value)
          const text = value
            .trim()
            .replace(/[០-៩]/g, (digit) => String(digit.charCodeAt(0) - 0x17e0))
            .replace(',', '.')
          const usd = displayToUsd(Number(text), currency, khrRate)
          const valid =
            !text ||
            (/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(text) && usd > 0 && usd <= 10_000_000)
          setInvalid(!valid)
          onValidity?.(valid)
          const next = text ? usd : null
          if (valid && next !== budget) useBuild.getState().setBudget(next)
        }}
        onBlur={() => {
          if (!invalid) setDraft(null)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
      />
      {invalid ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-bad">
          {t('price.invalidBudget', { max: money(10_000_000) })}
        </p>
      ) : null}
    </div>
  )
}
