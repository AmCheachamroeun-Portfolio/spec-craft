import { CheckCircle2, CircleDashed, CircleHelp, TriangleAlert, XCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Severity } from '@/features/compat/engine'
import { cn } from '@/lib/utils'

export const STATUS_STYLE: Record<Severity, { icon: typeof CheckCircle2; color: string }> = {
  compatible: { icon: CheckCircle2, color: 'text-ok' },
  warning: { icon: TriangleAlert, color: 'text-warn' },
  incompatible: { icon: XCircle, color: 'text-bad' },
  insufficient: { icon: CircleHelp, color: 'text-info' },
  incomplete: { icon: CircleDashed, color: 'text-fg-subtle' },
}

export function StatusIcon({ status, className, size = 16 }: { status: Severity; className?: string; size?: number }) {
  const { icon: Icon, color } = STATUS_STYLE[status]
  return <Icon aria-hidden size={size} strokeWidth={2} className={cn(color, className)} />
}

/** Icon plus localized label so status never relies on colour alone. */
export function StatusLabel({ status, className }: { status: Severity; className?: string }) {
  const { t } = useTranslation()
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-medium', STATUS_STYLE[status].color, className)}>
      <StatusIcon status={status} size={15} />
      {t(`status.${status}`)}
    </span>
  )
}
