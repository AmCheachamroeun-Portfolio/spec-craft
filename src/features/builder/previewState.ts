import type { Build } from '@/features/build/types'
import { useBuild } from '@/stores/build'
import { useView } from '@/stores/view'
import { useBuilderUi } from './ui'

type PreviewView = Pick<
  ReturnType<typeof useView.getState>,
  | 'mode'
  | 'panel'
  | 'assembly'
  | 'beforeAssembly'
  | 'selected'
  | 'isolated'
  | 'hiddenSlots'
  | 'autoRotate'
  | 'cameraPreset'
  | 'sheetExpanded'
  | 'mobileTab'
>
let previousView: PreviewView | null = null

export function usePlannerPreview() {
  const active = useBuild((s) => s.build)
  const preview = useBuilderUi((s) => s.preview)
  return preview?.base === active ? preview : null
}

export function useDisplayedBuild(): Build {
  const active = useBuild((s) => s.build)
  const preview = useBuilderUi((s) => s.preview)
  return preview?.base === active ? preview.build : active
}

export function startPreview(build: Build) {
  const {
    mode,
    panel,
    assembly,
    beforeAssembly,
    selected,
    isolated,
    hiddenSlots,
    autoRotate,
    cameraPreset,
    sheetExpanded,
    mobileTab,
  } = useView.getState()
  previousView ??= {
    mode,
    panel,
    assembly,
    beforeAssembly,
    selected,
    isolated,
    hiddenSlots,
    autoRotate,
    cameraPreset,
    sheetExpanded,
    mobileTab,
  }
  useBuilderUi.getState().setRightTab('planner')
  useBuilderUi.getState().setPreview({ base: useBuild.getState().build, build })
  useView.setState((s) => ({
    mode: 'panel-off',
    panel: 'off',
    selected: null,
    hovered: null,
    isolated: null,
    hiddenSlots: [],
    autoRotate: false,
    assembly: { active: false, step: 0 },
    beforeAssembly: null,
    cameraPreset: 'iso',
    cameraNonce: s.cameraNonce + 1,
    sheetExpanded: false,
  }))
}

export function endPreview() {
  useBuilderUi.getState().setPreview(null)
  if (previousView) {
    const view = previousView
    previousView = null
    useView.setState((s) => ({ ...view, hovered: null, cameraNonce: s.cameraNonce + 1 }))
    useBuilderUi.getState().setRightTab(view.assembly.active ? 'assemble' : 'planner')
  }
}
