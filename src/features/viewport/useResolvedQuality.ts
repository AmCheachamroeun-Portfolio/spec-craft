import { useState } from 'react'
import { useSettings } from '@/stores/settings'
import { detectQuality, QUALITY_PROFILES, type QualityProfile } from './quality'

/**
 * The quality profile in effect: the user's Settings choice, or, for "Auto", one tier picked once
 * from device hints. Shared by every 3D surface so none of them ignores the setting.
 */
export function useResolvedQuality(): QualityProfile {
  const setting = useSettings((state) => state.quality)
  const [auto] = useState(detectQuality)
  return QUALITY_PROFILES[setting === 'auto' ? auto : setting]
}
