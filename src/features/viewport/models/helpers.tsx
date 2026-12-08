import type { ThreeElements } from '@react-three/fiber'
import type { Material } from 'three'
import type { Vec3 } from '@/features/build/mounting'
import { boxGeo, cylGeo, rboxGeo } from '../core'
import { useQualityProfile } from '../quality'

type MeshProps = Omit<ThreeElements['mesh'], 'geometry' | 'material' | 'position' | 'rotation' | 'args'>

interface BoxProps extends MeshProps {
  size: Vec3
  position?: Vec3
  rotation?: Vec3
  material: Material
  /** Corner radius in mm. Zero gives a sharp box. */
  radius?: number
  cast?: boolean
  receive?: boolean
}

/** Box primitive backed by cached geometry. Shadow flags only matter on the high quality tier. */
export function Box({ size, position, rotation, material, radius = 0, cast = true, receive = true, ...rest }: BoxProps) {
  const { shadows } = useQualityProfile()
  const geometry = radius > 0 ? rboxGeo(size[0], size[1], size[2], radius, 2) : boxGeo(size[0], size[1], size[2])
  return (
    <mesh
      geometry={geometry}
      material={material}
      position={position}
      rotation={rotation}
      castShadow={shadows && cast}
      receiveShadow={shadows && receive}
      {...rest}
    />
  )
}

interface CylProps extends MeshProps {
  radius: number
  height: number
  position?: Vec3
  rotation?: Vec3
  material: Material
  radiusBottom?: number
  segments?: number
}

/** Cylinder along its local Y axis. */
export function Cyl({ radius, radiusBottom, height, position, rotation, material, segments, ...rest }: CylProps) {
  const { segments: defaultSegments } = useQualityProfile()
  return (
    <mesh
      geometry={cylGeo(radius, radiusBottom ?? radius, height, segments ?? defaultSegments)}
      material={material}
      position={position}
      rotation={rotation}
      {...rest}
    />
  )
}

export const HALF_PI = Math.PI / 2
