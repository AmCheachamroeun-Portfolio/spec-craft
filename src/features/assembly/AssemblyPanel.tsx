import { ChevronLeft, ChevronRight, ListChecks, Play, Square } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useAnalysis } from '@/features/builder/analysis'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { Section } from '@/shared/ui/section'
import { ASSEMBLY_STEP_COUNT, useView } from '@/stores/view'
import { ASSEMBLY_STEP_IDS, buildAssemblySteps, cableTargetSlot } from './steps'

/** Guided 12-step assembly shown beside the 3D view. It never changes the build, only what is displayed. */
export function AssemblyPanel() {
  const { t } = useTranslation()
  const { parts } = useAnalysis()
  const assembly = useView((s) => s.assembly)
  const steps = useMemo(() => buildAssemblySteps(parts), [parts])
  const current = steps[assembly.step] ?? steps[0]!
  const instructions = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (instructions.current) instructions.current.scrollTop = 0
  }, [assembly.step])

  // Focus the part(s) the step is about; steps without parts clear the selection.
  useEffect(() => {
    if (!assembly.active) return
    useView.getState().select(current.slots[0] ?? null)
  }, [assembly.active, assembly.step, current])

  if (!assembly.active) {
    return (
      <div className="h-full overflow-y-auto">
        <Section title={t('assembly.title')}>
          <p className="text-[13px] text-fg-muted">{t('assembly.intro')}</p>
          <p className="mt-2 text-xs text-fg-subtle">{t('assembly.modelNote')}</p>
          <Button
            variant="primary"
            className="mt-3"
            onClick={() => useView.getState().startAssembly()}
          >
            <Play size={15} aria-hidden /> {t('assembly.start')}
          </Button>
        </Section>
      </div>
    )
  }

  const last = assembly.step === ASSEMBLY_STEP_COUNT - 1
  const id = current.id
  const set = (step: number) => useView.getState().setAssemblyStep(step)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Section
        title={t('assembly.progress', { current: assembly.step + 1, total: ASSEMBLY_STEP_COUNT })}
        className="shrink-0"
      >
        <div
          className="h-1.5 overflow-hidden rounded-full bg-surface-3"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={ASSEMBLY_STEP_COUNT}
          aria-valuenow={assembly.step + 1}
          aria-label={t('assembly.progressLabel')}
        >
          <div
            className="h-full rounded-full bg-accent-strong transition-[width]"
            style={{ width: `${((assembly.step + 1) / ASSEMBLY_STEP_COUNT) * 100}%` }}
          />
        </div>
      </Section>
      <div ref={instructions} className="min-h-0 flex-1 overflow-y-auto">
        <section className="px-4 py-3">
          <h3 className="text-sm font-semibold">{t(`assembly.step.${id}.title`)}</h3>
          {!current.applies ? (
            <p className="mt-1.5 text-[13px] text-fg-subtle">{t('assembly.notNeeded')}</p>
          ) : null}
          <p className="mt-1.5 text-[13px] text-fg-muted">{t(`assembly.step.${id}.body`)}</p>

          {current.notes.length > 0 ? (
            <ul className="mt-2.5 space-y-1.5 text-[13px]">
              {current.notes.map((note) => (
                <li
                  key={note.key}
                  className={cn(
                    'rounded-control border px-2.5 py-1.5',
                    note.tone === 'warn' ? 'border-warn/40 text-warn' : 'border-line text-fg-muted',
                  )}
                >
                  {t(`assembly.note.${note.key}`, note.params)}
                </li>
              ))}
            </ul>
          ) : null}

          {id === 'cables' && current.cables.length > 0 ? (
            <ul className="mt-2.5 space-y-1 text-xs">
              {current.cables.map((row) => {
                const target = cableTargetSlot(row, parts)
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      disabled={!target}
                      onClick={() => target && useView.getState().select(target)}
                      className="w-full rounded-control border border-line px-2.5 py-1.5 text-left text-fg-muted transition-colors hover:border-line-strong hover:text-fg disabled:opacity-60"
                    >
                      {t(`cables.steps.${row.id}`, row.params)}
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : null}

          <p className="mt-3 text-xs text-fg-subtle">
            <span className="font-medium text-fg-muted">{t('assembly.mistakeLabel')}</span>{' '}
            {t(`assembly.step.${id}.mistake`)}
          </p>
          <p className="mt-2 text-xs text-fg-subtle">{t('assembly.disclaimer')}</p>
        </section>

        <Section title={t('assembly.allSteps')}>
          <ol className="space-y-1">
            {ASSEMBLY_STEP_IDS.map((stepId, index) => (
              <li key={stepId}>
                <button
                  type="button"
                  aria-current={index === assembly.step ? 'step' : undefined}
                  onClick={() => set(index)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-surface-2',
                    index === assembly.step ? 'bg-accent-soft font-medium' : 'text-fg-muted',
                    !steps[index]?.applies && 'opacity-60',
                  )}
                >
                  <span className="tabular w-5 text-xs text-fg-subtle">{index + 1}</span>
                  <span className="flex-1">{t(`assembly.step.${stepId}.title`)}</span>
                  {index < assembly.step ? (
                    <ListChecks size={14} className="text-ok" aria-hidden />
                  ) : null}
                </button>
              </li>
            ))}
          </ol>
        </Section>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-line bg-surface p-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={assembly.step === 0}
          onClick={() => set(assembly.step - 1)}
        >
          <ChevronLeft size={15} aria-hidden /> {t('assembly.previous')}
        </Button>
        <Button size="sm" variant="primary" disabled={last} onClick={() => set(assembly.step + 1)}>
          {t('assembly.next')} <ChevronRight size={15} aria-hidden />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => useView.getState().stopAssembly()}>
          <Square size={14} aria-hidden /> {t('assembly.exit')}
        </Button>
      </div>
    </div>
  )
}
