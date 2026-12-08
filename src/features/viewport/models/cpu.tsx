import type { CatalogItem } from '@/features/catalog/catalog'
import { mats } from '../materials'
import { Box } from './helpers'

/**
 * Processor seated in its socket. Origin: centre of the socket on the PCB surface (z = 0);
 * the top of the heat spreader reaches {@link CPU_TOP} millimetres above the board surface.
 */
export const CPU_TOP = 8.2

export function CpuModel({ item }: { item: CatalogItem<'cpu'> }) {
  const lga = item.model.builder === 'cpu-lga'
  const am5 = item.model.builder === 'cpu-am5'
  const [sx, sy] = lga ? [37.5, 45] : [40, 40]
  return (
    <group>
      <Box size={[sx, sy, 1.2]} position={[0, 0, 5.4]} material={mats.pcbGreen} cast={false} />
      {lga ? (
        <>
          <Box size={[31, 37, 2]} position={[0, 0, 7.1]} material={mats.nickel} radius={0.8} />
          <Box size={[27, 33, 0.3]} position={[0, 0, 8.1]} material={mats.silicon} cast={false} />
        </>
      ) : (
        <Box size={[am5 ? 29 : 31, am5 ? 29 : 31, 2]} position={[0, 0, 7.1]} material={mats.nickel} radius={1.2} />
      )}
      {am5 ? (
        // AM5 heat spreaders carry eight capacitor cut-outs around the edge.
        <>
          {[-1, 1].flatMap((a) => [-1, 1].map((b) => (
            <Box key={`${a}${b}`} size={[5.5, 5.5, 2.1]} position={[a * 13.8, b * 13.8, 7.1]} material={mats.softBlack} cast={false} />
          )))}
          <Box size={[24, 24, 0.3]} position={[0, 0, 8.1]} material={mats.silicon} cast={false} />
        </>
      ) : null}
      {!am5 && !lga ? <Box size={[27, 27, 0.3]} position={[0, 0, 8.1]} material={mats.silicon} cast={false} /> : null}
      <Box size={[2.2, 2.2, 0.4]} position={[-sx / 2 + 2.5, -sy / 2 + 2.5, 6.2]} material={mats.gold} cast={false} />
    </group>
  )
}
