import { Tooltip as T } from 'radix-ui'
import type { ReactNode } from 'react'

export function TooltipProvider({ children }: { children: ReactNode }) {
  return <T.Provider delayDuration={350}>{children}</T.Provider>
}

/** Wraps a single focusable child. Use for icon-only controls so they stay discoverable. */
export function Tip({ label, children, side = 'bottom' }: { label: string; children: ReactNode; side?: 'top' | 'bottom' | 'left' | 'right' }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={6}
          className="z-[80] rounded-control border border-line-strong bg-surface-3 px-2 py-1 text-xs text-fg shadow-lg"
        >
          {label}
        </T.Content>
      </T.Portal>
    </T.Root>
  )
}
