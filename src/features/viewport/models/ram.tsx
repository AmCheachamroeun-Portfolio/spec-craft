import { lampKind } from '@/features/build/customization'
import type { CatalogItem } from '@/features/catalog/catalog'
import { boxGeo } from '../core'
import { mats } from '../materials'
import { Glow } from '../rgb'
import { Box } from './helpers'

const MODULE_LENGTH = 133.35
const SEATED = 5

/**
 * One memory module, standing in its DIMM slot. Origin: slot centre on the PCB surface.
 * Length runs along Y, the card stands up along +Z, thickness along X.
 */
export function RamModel({ item }: { item: CatalogItem<'ram'> }) {
  const kind = item.model.builder
  const height = item.heightMm ?? (kind === 'ram-low-profile' ? 31 : 44)
  const thick = kind === 'ram-low-profile' ? 4.5 : 7.8
  const z = SEATED + height / 2
  return (
    <group>
      <Box size={[1.6, MODULE_LENGTH, height]} position={[0, 0, z]} material={mats.pcb} cast={false} />
      <Box size={[1.7, MODULE_LENGTH - 8, 2.5]} position={[0, 0, SEATED + 1.25]} material={mats.gold} cast={false} />
      {kind === 'ram-low-profile' ? (
        <>
          {[-1, 1].map((s) => (
            <Box key={s} size={[1.1, MODULE_LENGTH - 12, height - 8]} position={[s * 1.4, 0, z - 1]} material={mats.chip} cast={false} />
          ))}
          <Box size={[1.2, 70, 12]} position={[0, 0, z + 2]} material={mats.label} cast={false} />
        </>
      ) : (
        <>
          {[-1, 1].map((s) => (
            <Box
              key={s}
              size={[(thick - 1.6) / 2, MODULE_LENGTH - 2, height - 3]}
              position={[s * (thick / 2 - 0.9), 0, z - 0.5]}
              material={mats.darkAlu}
              radius={0.6}
            />
          ))}
          <Box size={[thick + 0.4, MODULE_LENGTH - 6, 4]} position={[0, 0, SEATED + height - 1.5]} material={mats.softBlack} radius={1} />
          <Box size={[thick + 0.1, 64, 11]} position={[0, 0, SEATED + height * 0.42]} material={mats.label} cast={false} />
        </>
      )}
      {lampKind(item) !== 'none' && kind !== 'ram-low-profile' ? (
        <Glow
          geometry={boxGeo(thick - 1.4, MODULE_LENGTH - 26, 2.4)}
          target="ram"
          phase={0.1}
          position={[0, 0, SEATED + height + 0.3]}
        />
      ) : null}
    </group>
  )
}
