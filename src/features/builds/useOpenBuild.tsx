import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import type { Build } from '@/features/build/types'
import { ConfirmDialog } from '@/shared/ui/confirm'
import { useBuild } from '@/stores/build'
import { useLibrary } from '@/stores/library'
import { useView } from '@/stores/view'

export function hasParts(build: Build): boolean {
  return Boolean(
    build.motherboardId ||
      build.cpuId ||
      build.gpuId ||
      build.psuId ||
      build.coolerId ||
      build.ramIds.length ||
      build.storageIds.length ||
      build.accessoryIds.length ||
      Object.keys(build.fans).length,
  )
}

const stable = (build: Build) => JSON.stringify({ ...build, updatedAt: '' })

/** True when the active build is empty or an identical copy is already in My builds. */
export function isSafeToReplace(active: Build): boolean {
  if (!hasParts(active)) return true
  return useLibrary.getState().builds.some((entry) => entry.build.id === active.id && stable(entry.build) === stable(active))
}

/**
 * Opens a build in the Builder. When the current build has unsaved parts, asks first, because
 * replacing it would lose work.
 */
export function useOpenBuild() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [pending, setPending] = useState<Build | null>(null)

  const apply = (build: Build) => {
    useBuild.getState().load(structuredClone(build))
    useView.getState().select(null)
    setPending(null)
    void navigate('/builder')
  }

  const open = (build: Build) => {
    if (isSafeToReplace(useBuild.getState().build)) apply(build)
    else setPending(build)
  }

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title={t('builds.replaceTitle')}
      description={t('builds.replaceBody')}
      confirmLabel={t('builds.replaceConfirm')}
      cancelLabel={t('settings.cancel')}
      danger
      onConfirm={() => pending && apply(pending)}
      onCancel={() => setPending(null)}
    />
  )
  return { open, dialog }
}
