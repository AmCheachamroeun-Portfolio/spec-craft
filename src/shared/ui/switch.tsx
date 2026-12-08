import { Switch as S } from 'radix-ui'
import { useId } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  label: string
  description?: string
  disabled?: boolean
  className?: string
}

export function Switch({ checked, onCheckedChange, label, description, disabled, className }: Props) {
  const id = useId()
  return (
    <div className={cn('flex items-start justify-between gap-3', disabled && 'opacity-50', className)}>
      <label htmlFor={id} className="min-w-0 cursor-pointer text-[13px] leading-snug">
        <span className="block text-fg">{label}</span>
        {description ? <span className="mt-0.5 block text-xs text-fg-muted">{description}</span> : null}
      </label>
      <S.Root
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full border border-line-strong bg-surface-3 transition-colors after:absolute after:-inset-x-1 after:-inset-y-2 after:content-[''] data-[state=checked]:border-transparent data-[state=checked]:bg-accent-strong"
      >
        <S.Thumb className="block h-4 w-4 translate-x-[1px] rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-[17px]" />
      </S.Root>
    </div>
  )
}
