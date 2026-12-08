import type { AppearanceStudio } from '@/features/build/types'
import { useBuild } from '@/stores/build'
import { useView } from '@/stores/view'

export function updateStudio(update: (studio: AppearanceStudio) => AppearanceStudio) {
  useBuild
    .getState()
    .setAppearance((appearance) => ({ ...appearance, studio: update(appearance.studio ?? {}) }))
}

export function setAppearancePanel(panel: NonNullable<AppearanceStudio['sidePanel']>) {
  const view = useView.getState()
  if (view.mode === 'assembled' && !view.assembly.active) {
    updateStudio((studio) => ({ ...studio, sidePanel: panel }))
  } else {
    view.setPanel(panel)
  }
}
