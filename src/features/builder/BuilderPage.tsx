import { ChevronsUpDown } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { ASSEMBLY_STEP_IDS } from '@/features/assembly/steps'
import { resolveParts } from '@/features/build/parts'
import { CATEGORIES } from '@/features/catalog/schemas'
import { PageLoading } from '@/app/states'
import { ShowcaseToolbar } from '@/features/viewport/ShowcaseToolbar'
import { ViewportToolbar } from '@/features/viewport/ViewportToolbar'
import { cn } from '@/lib/utils'
import { Button } from '@/shared/ui/button'
import { useBuild } from '@/stores/build'
import { PANEL_MODES, useView } from '@/stores/view'
import { setAppearancePanel } from './studioActions'
import { InfoPanel } from './InfoPanel'
import { PartPicker } from './PartPicker'
import { PartsPanel } from './PartsPanel'
import { SceneStatus } from './SceneStatus'
import { SharedBuildLoader } from './SharedBuildLoader'
import { useBuilderUi } from './ui'
import { inspectSlot, slotsInCategory } from './warningSlots'
import { endPreview, usePlannerPreview } from './previewState'
import { PreviewBar } from './preview'

const Viewport = lazy(() => import('@/features/viewport/Viewport'))

export default function BuilderPage() {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const leftOpen = useView((s) => s.leftOpen)
  const rightOpen = useView((s) => s.rightOpen)
  const fullscreen = useView((s) => s.fullscreen)
  const showcase = useView((s) => s.mode === 'showcase')
  const sheetExpanded = useView((s) => s.sheetExpanded)
  const mobileTab = useView((s) => s.mobileTab)
  const picker = useBuilderUi((s) => s.picker)
  const rightTab = useBuilderUi((s) => s.rightTab)
  const preview = usePlannerPreview()

  useEffect(() => {
    if (picker) useView.setState({ mobileTab: 'parts', leftOpen: true, sheetExpanded: true })
  }, [picker])

  useEffect(() => {
    const unsubscribe = useBuild.subscribe((state, previous) => {
      if (state.build !== previous.build && useBuilderUi.getState().preview) endPreview()
    })
    return () => {
      unsubscribe()
      if (useBuilderUi.getState().preview) endPreview()
      if (useView.getState().beforeShowcase) useView.getState().endShowcase()
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = Boolean(
        target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable),
      )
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
      if (typing || event.defaultPrevented || target?.closest('[role=menu],[role=dialog]')) return
      if (!event.metaKey && !event.ctrlKey && !event.altKey && event.key.length === 1) {
        const view = useView.getState()
        const key = event.key.toLowerCase()
        const handled = (() => {
          if (key === 'r') view.resetCamera()
          else if (key === 'f' && view.selected) view.focusSelected()
          else if (key === 'p' && view.mode !== 'showcase') {
            const side = useBuild.getState().build.appearance.studio?.sidePanel
            const current = view.mode === 'assembled' && !view.assembly.active ? (side ?? view.panel) : view.panel
            setAppearancePanel(PANEL_MODES[(PANEL_MODES.indexOf(current) + 1) % PANEL_MODES.length] ?? 'glass')
          }
          else if (key === 'h' && view.selected) view.toggleHidden(view.selected)
          else if (key === 'm' && view.mode !== 'showcase') view.setMeasure(!view.measure)
          else return false
          return true
        })()
        if (handled) event.preventDefault()
        return
      }
      if (event.key !== 'Escape') return
      const view = useView.getState()
      if (view.beforeShowcase) view.endShowcase()
      else if (view.fullscreen) view.setFullscreen(false)
      else if (useBuilderUi.getState().preview) endPreview()
      else if (useBuilderUi.getState().picker) useBuilderUi.getState().closePicker()
      else view.select(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const part = params.get('inspect')
    const step = params.get('assembly')
    if (!part && !step) return
    const category = CATEGORIES.find((value) => value === part)
    const index = ASSEMBLY_STEP_IDS.findIndex((value) => value === step)
    const view = useView.getState()
    const ui = useBuilderUi.getState()
    if (index >= 0) {
      ui.closePicker()
      view.startAssembly()
      view.setAssemblyStep(index)
      ui.setRightTab('assemble')
      useView.setState({ rightOpen: true, mobileTab: 'details', sheetExpanded: true })
    } else if (category) {
      const slot = slotsInCategory(resolveParts(useBuild.getState().build), category)[0]
      if (slot) inspectSlot(slot)
      else if (category !== 'fan') ui.openPicker({ category, replaceIndex: null })
      else useView.setState({ leftOpen: true, mobileTab: 'parts', sheetExpanded: true })
    }
    params.delete('inspect')
    params.delete('assembly')
    navigate(
      { pathname: location.pathname, search: params.toString(), hash: location.hash },
      { replace: true },
    )
  }, [location, navigate])

  const showLeft = leftOpen && !fullscreen
  const showRight = rightOpen && !fullscreen

  function openPanel(tab: 'parts' | 'details') {
    useView.setState({
      mobileTab: tab,
      sheetExpanded: true,
      leftOpen: tab === 'parts' ? true : leftOpen,
      rightOpen: tab === 'details' ? true : rightOpen,
    })
  }

  return (
    <div
      className="builder-workspace"
      data-expanded={sheetExpanded}
      data-fullscreen={fullscreen}
      data-active-panel={mobileTab}
      style={{
        ['--cols' as string]: `${showLeft ? '320px' : '0px'} minmax(0,1fr) ${showRight ? '360px' : '0px'}`,
      }}
    >
      <h1 className="sr-only">{t('nav.builder')}</h1>
      <SharedBuildLoader />
      <section
        aria-label={t('viewport.region')}
        className={cn('builder-stage', fullscreen && 'builder-stage-fullscreen')}
      >
        {showcase ? <ShowcaseToolbar /> : <ViewportToolbar />}
        <div className="viewport-frame relative min-h-0 min-w-0 flex-1 overflow-hidden">
          <Suspense fallback={<PageLoading />}>
            <Viewport />
          </Suspense>
        </div>
        {!showcase ? <SceneStatus /> : null}
        {preview ? <PreviewBar preview={preview} /> : null}
      </section>

      <div className="builder-panel-nav" role="group" aria-label={t('layout.panels')}>
        <Button
          variant={mobileTab === 'parts' ? 'accent' : 'ghost'}
          size="sm"
          aria-pressed={mobileTab === 'parts'}
          onClick={() => openPanel('parts')}
        >
          {t('layout.parts')}
        </Button>
        <Button
          variant={mobileTab === 'details' && rightTab !== 'planner' && rightTab !== 'look' ? 'accent' : 'ghost'}
          size="sm"
          aria-pressed={mobileTab === 'details' && rightTab !== 'planner' && rightTab !== 'look'}
          onClick={() => {
            if (rightTab === 'planner' || rightTab === 'look')
              useBuilderUi.getState().setRightTab(preview ? 'part' : 'summary')
            openPanel('details')
          }}
        >
          {t('layout.details')}
        </Button>
        <Button
          variant={mobileTab === 'details' && rightTab === 'planner' ? 'accent' : 'ghost'}
          size="sm"
          aria-pressed={mobileTab === 'details' && rightTab === 'planner'}
          onClick={() => {
            useBuilderUi.getState().setRightTab('planner')
            openPanel('details')
          }}
        >
          {t('info.tab.planner')}
        </Button>
        <Button size="sm" aria-pressed={mobileTab === 'details' && rightTab === 'look'} variant={mobileTab === 'details' && rightTab === 'look' ? 'accent' : 'ghost'} onClick={() => {
          useBuilderUi.getState().setRightTab('look')
          openPanel('details')
        }} disabled={Boolean(preview)}>{t('studio.customize')}</Button>
        <Button
          variant="ghost"
          size="icon"
          className="ml-auto shrink-0"
          aria-label={t(sheetExpanded ? 'layout.collapseWorkspace' : 'layout.expandWorkspace')}
          aria-expanded={sheetExpanded}
          onClick={() => useView.setState({ sheetExpanded: !sheetExpanded })}
        >
          <ChevronsUpDown size={16} aria-hidden />
        </Button>
      </div>

      <aside
        aria-label={t('parts.title')}
        className={cn(
          'builder-parts builder-panel',
          !showLeft && 'min-[1120px]:invisible min-[1120px]:w-0 min-[1120px]:border-r-0',
        )}
      >
        {picker && !preview ? <PartPicker /> : <PartsPanel />}
      </aside>
      <aside
        aria-label={t('info.title')}
        className={cn(
          'builder-details builder-panel',
          !showRight && 'min-[1120px]:invisible min-[1120px]:w-0 min-[1120px]:border-l-0',
        )}
      >
        <InfoPanel />
      </aside>
    </div>
  )
}
