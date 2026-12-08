import { useSyncExternalStore } from 'react'
import { getCustomVersion, subscribeCustom } from './catalog'

/** Re-renders the caller when custom parts are added, changed or removed. Returns a version number. */
export function useCustomVersion(): number {
  return useSyncExternalStore(subscribeCustom, getCustomVersion, getCustomVersion)
}
