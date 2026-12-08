import { ToggleGroup } from 'radix-ui'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Option<T extends string> {
  value: T
  label: string
  icon?: ReactNode
  className?: string
  /** Hide the visible text and rely on the accessible label (icon-only segments). */
  iconOnly?: boolean
}

interface Props<T extends string> {
  value: T
  onChange: (value: T) => void
  options: readonly Option<T>[]
  label: string
  size?: 'sm' | 'md'
  className?: string
}

/** Single-select segmented control with roving-tabindex keyboard support from Radix. */
export function Segmented<T extends string>({ value, onChange, options, label, size = 'md', className }: Props<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      onValueChange={(next) => next && onChange(next as T)}
      aria-label={label}
      className={cn('inline-flex rounded-control border border-line bg-surface-2 p-0.5', className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          aria-label={option.iconOnly ? option.label : undefined}
          title={option.iconOnly ? option.label : undefined}
          className={cn(
            'inline-flex items-center justify-center gap-1.5 rounded-[5px] font-medium text-fg-muted transition-colors hover:text-fg data-[state=on]:bg-surface-3 data-[state=on]:text-fg data-[state=on]:shadow-sm',
            size === 'sm' ? 'h-7 px-2 text-xs pointer-coarse:h-9' : 'h-8 px-2.5 text-[13px] pointer-coarse:h-10',
            option.className,
          )}
        >
          {option.icon}
          {option.iconOnly ? null : option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
