import { forwardRef, type ComponentProps } from 'react'
import { Button } from './button'
import { Tip } from './tooltip'

interface Props extends Omit<ComponentProps<typeof Button>, 'aria-label'> {
  label: string
  tipSide?: 'top' | 'bottom' | 'left' | 'right'
  pressed?: boolean
}

export const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton(
  { label, tipSide, pressed, variant = 'ghost', size = 'icon', children, className, ...props },
  ref,
) {
  return (
    <Tip label={label} side={tipSide}>
      <Button
        ref={ref}
        aria-label={label}
        aria-pressed={pressed}
        variant={pressed ? 'accent' : variant}
        size={size}
        className={className}
        {...props}
      >
        {children}
      </Button>
    </Tip>
  )
})
