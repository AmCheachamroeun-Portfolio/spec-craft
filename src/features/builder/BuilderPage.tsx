import { PanelLeft, PanelRight } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { PageLoading } from '@/app/states'
import { ViewportToolbar } from '@/features/viewport/ViewportToolbar'
import { cn } from '@/lib/utils'
import { IconButton } from '@/shared/ui/icon-button'
import { Segmented } from '@/shared/ui/segmented'
import { useBuild } from '@/stores/build'
import { useView } from '@/stores/view'
import { InfoPanel } from './InfoPanel'
import { PartPicker } from './PartPicker'
import { PartsPanel } from './PartsPanel'
import { SharedBuildLoader } from './SharedBuildLoader'
import { useBuilderUi } from './ui'

const Viewport = lazy(() => import('@/features/viewport/Viewport'))

export default function BuilderPage() {
  const { t } = useTranslation()
  const leftOpen = useView((s) => s.leftOpen)
  const rightOpen = useView((s) => s.rightOpen)
  const fullscreen = useView((s) => s.fullscreen)
  const mobileTab = useView((s) => s.mobileTab)
  const selected = useView((s) => s.selected)
  const picker = useBuilderUi((s) => s.picker)

  // Choosing a part in 3D shows its details; opening a chooser shows the parts list.
  useEffect(() => {
    if (selected && !useView.getState().assembly.active) useBuilderUi.getState().setRightTab('part')
  }, [selected])
  useEffect(() => {
    if (picker) {
      useView.setState({ mobileTab: 'parts', leftOpen: true })
    }
  }, [picker])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = Boolean(target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable))
      // Undo / redo: Cmd or Ctrl + Z, with Shift (or Ctrl + Y) to redo. Text fields keep their own history.
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !typing) {
        const key = event.key.toLowerCase()
        if (key === 'z') {
          event.preventDefault()
          if (event.shiftKey) useBuild.getState().redo()
          else useBuild.getState().undo()
          return
        }
        if (key === 'y') {
          event.preventDefault()
          useBuild.getState().redo()
          return
        }
      }
      if (event.key !== 'Escape' || typing) return
      const view = useView.getState()
      if (view.fullscreen) view.setFullscreen(false)
      else if (useBuilderUi.getState().picker) useBuilderUi.getState().closePicker()
      else view.select(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const showLeft = leftOpen && !fullscreen
  const showRight = rightOpen && !fullscreen

  return (
    <div
      className="grid h-full grid-rows-[minmax(250px,42%)_auto_minmax(0,1fr)] lg:grid-rows-1 lg:[grid-template-columns:var(--cols)]"
      style={{ ['--cols' as string]: `${showLeft ? '320px' : '0px'} minmax(0,1fr) ${showRight ? '360px' : '0px'}` }}
    >
      <SharedBuildLoader />
      <section
        aria-label={t('viewport.region')}
        className={cn('relative row-start-1 min-h-0 min-w-0 overflow-hidden lg:col-start-2', fullscreen && 'fixed inset-0 z-50 bg-bg')}
      >
        <Suspense fallback={<PageLoading />}>
          <Viewport />
        </Suspense>
        <ViewportToolbar />
        <div className="pointer-events-none absolute left-3 top-3 z-10 hidden lg:block">
          {!fullscreen ? (
            <IconButton label={leftOpen ? t('layout.hideParts') : t('layout.showParts')} pressed={leftOpen} className="pointer-events-auto glass" onClick={() => useView.getState().toggleLeft()}>
              <PanelLeft size={16} />
            </IconButton>
          ) : null}
        </div>
        <div className="pointer-events-none absolute right-3 top-3 z-10 hidden lg:block">
          {!fullscreen ? (
            <IconButton label={rightOpen ? t('layout.hideInfo') : t('layout.showInfo')} pressed={rightOpen} className="pointer-events-auto glass" onClick={() => useView.getState().toggleRight()}>
              <PanelRight size={16} />
            </IconButton>
          ) : null}
        </div>
      </section>

      <div className="row-start-2 border-y border-line bg-surface p-2 lg:hidden">
        <Segmented
          label={t('layout.panels')}
          className="w-full [&>*]:flex-1"
          value={mobileTab}
          onChange={(tab) => useView.getState().setMobileTab(tab)}
          options={[
            { value: 'parts', label: t('layout.parts') },
            { value: 'details', label: t('layout.details') },
          ]}
        />
      </div>

      <aside
        aria-label={t('parts.title')}
        className={cn(
          'row-start-3 min-h-0 overflow-hidden border-line bg-surface lg:col-start-1 lg:row-start-1 lg:border-r',
          mobileTab !== 'parts' && 'max-lg:hidden',
          !showLeft && 'lg:invisible lg:w-0 lg:border-r-0',
          fullscreen && 'hidden',
        )}
      >
        {picker ? <PartPicker /> : <PartsPanel />}
      </aside>

      <aside
        aria-label={t('info.title')}
        className={cn(
          'row-start-3 min-h-0 overflow-hidden border-line bg-surface lg:col-start-3 lg:row-start-1 lg:border-l',
          mobileTab !== 'details' && 'max-lg:hidden',
          !showRight && 'lg:invisible lg:w-0 lg:border-l-0',
          fullscreen && 'hidden',
        )}
      >
        <InfoPanel />
      </aside>
    </div>
  )
}
