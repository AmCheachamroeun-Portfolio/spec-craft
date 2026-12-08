import { cva, type VariantProps } from 'class-variance-authority'
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-control font-medium transition-colors duration-150 select-none disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-fg hover:opacity-90',
        secondary: 'border border-line bg-surface-2 text-fg hover:bg-surface-3',
        ghost: 'text-fg-muted hover:bg-surface-2 hover:text-fg',
        danger: 'border border-bad/35 text-bad hover:bg-bad/10',
        accent: 'bg-accent-soft text-accent hover:bg-accent/20',
      },
      size: {
        // Touch devices get a 40-44px hit area; desktop density is unchanged.
        sm: 'h-8 px-2.5 text-[13px] pointer-coarse:h-10',
        md: 'h-9 px-3.5 text-[13px] pointer-coarse:h-10',
        lg: 'h-10 px-4 text-sm pointer-coarse:h-11',
        icon: 'h-8 w-8 pointer-coarse:size-10',
        iconSm: 'h-7 w-7 pointer-coarse:size-10',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, type = 'button', ...props },
  ref,
) {
  return <button ref={ref} type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />
})
