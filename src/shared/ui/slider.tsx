import { Slider as S } from 'radix-ui'
import { useId } from 'react'

interface Props {
  value: number
  onChange: (value: number) => void
  min: number
  max: number
  step?: number
  label: string
  valueLabel?: string
  disabled?: boolean
}

export function Slider({ value, onChange, min, max, step = 1, label, valueLabel, disabled }: Props) {
  const id = useId()
  return (
    <div className={disabled ? 'opacity-50' : undefined}>
      <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
        <span id={id} className="text-fg">
          {label}
        </span>
        <span className="tabular text-fg-muted">{valueLabel ?? value}</span>
      </div>
      <S.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={([next]) => next !== undefined && onChange(next)}
        aria-labelledby={id}
        className="relative flex h-5 w-full touch-none items-center select-none"
      >
        <S.Track className="relative h-1 grow rounded-full bg-surface-3">
          <S.Range className="absolute h-full rounded-full bg-fg-muted" />
        </S.Track>
        <S.Thumb className="block h-4 w-4 rounded-full border border-line-strong bg-white shadow-md" />
      </S.Root>
    </div>
  )
}
