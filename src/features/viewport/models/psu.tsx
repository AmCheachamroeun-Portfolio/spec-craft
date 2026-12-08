import type { CatalogItem } from '@/features/catalog/catalog'
import { PSU_SIZES } from '@/features/build/mounting'
import { mats } from '../materials'
import { Box, Cyl, HALF_PI } from './helpers'

/**
 * Power supply in the case frame, centred on its bounding box. Fan grille faces down (-Y),
 * cable sockets face the front of the case (+Z) and the AC inlet faces the rear (-Z).
 */
export function PsuModel({ item }: { item: CatalogItem<'psu'> }) {
  const [w, h, d] = PSU_SIZES[item.formFactor]
  const sockets = item.modular === 'none' ? 0 : item.modular === 'full' ? 12 : 7
  return (
    <group>
      <Box size={[w, h, d]} material={mats.matteBlack} radius={2} />
      <Box size={[w - 6, 0.6, d - 8]} position={[0, h / 2 + 0.1, 0]} material={mats.label} cast={false} />
      {/* bottom fan grille */}
      <Cyl radius={h * 0.7} height={0.8} position={[0, -h / 2 - 0.1, 0]} material={mats.softBlack} />
      <Cyl radius={h * 0.2} height={1.2} position={[0, -h / 2 - 0.2, 0]} material={mats.gunmetal} />
      {[0.32, 0.46, 0.6].map((r) => (
        <mesh key={r} position={[0, -h / 2 - 0.5, 0]} rotation={[HALF_PI, 0, 0]}>
          <torusGeometry args={[h * r, 0.7, 6, 40]} />
          <primitive object={mats.gunmetal} attach="material" />
        </mesh>
      ))}
      {/* front socket panel */}
      <Box size={[w - 8, h - 8, 1.2]} position={[0, 0, d / 2 + 0.2]} material={mats.softBlack} cast={false} />
      {Array.from({ length: sockets }, (_, i) => (
        <Box
          key={i}
          size={[10, 8, 1.6]}
          position={[-w / 2 + 18 + (i % 6) * 15, (i < 6 ? 1 : -1) * (h / 4 - 1), d / 2 + 1]}
          material={mats.chip}
          cast={false}
        />
      ))}
      {sockets === 0 ? <Box size={[w - 30, 8, 14]} position={[0, 0, d / 2 + 6]} material={mats.softBlack} cast={false} /> : null}
      {/* rear AC inlet and switch */}
      <Box size={[26, 20, 2]} position={[w / 2 - 28, h / 4, -d / 2 - 0.5]} material={mats.chip} cast={false} />
      <Box size={[8, 12, 2.4]} position={[w / 2 - 60, h / 4, -d / 2 - 0.6]} material={mats.white} cast={false} />
    </group>
  )
}
