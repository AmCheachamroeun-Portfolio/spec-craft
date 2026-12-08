import { Check, Circle, Minus, TriangleAlert } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { buildChecklist, type ChecklistState, type ChecklistStep } from '@/features/build/checklist'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { Section } from '@/shared/ui/section'
import { useAnalysis } from './analysis'
import { useBuilderUi } from './ui'

const STATE_ICON: Record<ChecklistState, typeof Check> = {
  done: Check,
  todo: Circle,
  attention: TriangleAlert,
  optional: Minus,
}

const STATE_TONE: Record<ChecklistState, string> = {
  done: 'text-ok',
  todo: 'text-fg-subtle',
  attention: 'text-warn',
  optional: 'text-fg-subtle',
}

function StepRow({ step, isNext }: { step: ChecklistStep; isNext: boolean }) {
  const { t } = useTranslation()
  const Icon = STATE_ICON[step.state]
  // Fans are placed slot by slot from the parts list, so they have no single "choose" action.
  const canChoose = step.category !== null && step.category !== 'fan' && step.state === 'todo'
  return (
    <li
      className={cn('rounded-control px-2 py-1.5', isNext && 'bg-accent-soft')}
      aria-current={isNext ? 'step' : undefined}
    >
      <div className="flex items-center gap-2.5">
        <Icon size={14} className={cn('shrink-0', STATE_TONE[step.state])} aria-hidden />
        <span
          className={cn('min-w-0 flex-1 text-[13px]', step.state === 'done' && 'text-fg-muted')}
        >
          {t(`checklist.steps.${step.id}.title`)}
          <span className="sr-only"> — {t(`checklist.state.${step.state}`)}</span>
        </span>
        {isNext && canChoose && step.category ? (
          <Button
            size="sm"
            variant="secondary"
            className="h-6 px-2 text-xs"
            onClick={() =>
              useBuilderUi.getState().openPicker({ category: step.category!, replaceIndex: null })
            }
          >
            {t('checklist.choose')}
          </Button>
        ) : null}
      </div>
      {isNext ? (
        <p className="mt-1 pl-[22px] text-xs text-fg-muted">
          {t(`checklist.steps.${step.id}.hint`)}
        </p>
      ) : null}
    </li>
  )
}

/** Step-by-step completion checklist; the first unfinished step is expanded with practical guidance. */
export function Checklist() {
  const { t } = useTranslation()
  const { parts, report } = useAnalysis()
  const list = useMemo(() => buildChecklist(parts, report), [parts, report])
  return (
    <Section
      title={t('checklist.title')}
      action={
        <span className="tabular text-xs text-fg-muted">
          {list.done}/{list.total}
        </span>
      }
    >
      {list.complete ? (
        <details>
          <summary className="cursor-pointer text-[13px] font-medium text-ok">{t('checklist.complete')}</summary>
          <ol className="mt-2 space-y-px">
            {list.steps.map((step) => <StepRow key={step.id} step={step} isNext={false} />)}
          </ol>
        </details>
      ) : (
        <ol className="-mx-2 space-y-px">
          {list.steps.map((step) => <StepRow key={step.id} step={step} isNext={step.id === list.next} />)}
        </ol>
      )}
    </Section>
  )
}
