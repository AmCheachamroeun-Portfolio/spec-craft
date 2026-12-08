import { Line } from '@react-three/drei'
import { useEffect, useMemo } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { useDisplayedBuild } from '@/features/builder/previewState'
import { resolveParts } from '@/features/build/parts'
import { useView } from '@/stores/view'
import { measurementsFor, type Measurement } from './dimensions'

const CATALOG = '#5ac8fa'
const ESTIMATE = '#ffb340'
const OVER = '#ff6b5e'

function label(text: string, color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 224
  canvas.height = 64
  const context = canvas.getContext('2d')
  if (context) {
    context.fillStyle = 'rgba(16,18,22,0.82)'
    context.beginPath()
    context.roundRect(2, 2, 220, 60, 14)
    context.fill()
    context.strokeStyle = color
    context.lineWidth = 3
    context.stroke()
    context.fillStyle = '#ffffff'
    context.font = '600 30px system-ui, sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, 112, 33)
  }
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function Dimension({ item }: { item: Measurement }) {
  const over = item.limitMm !== undefined && item.valueMm > item.limitMm
  const color = over ? OVER : item.approximate ? ESTIMATE : CATALOG
  const text = `${item.approximate ? '≈ ' : ''}${item.valueMm} mm`
  const texture = useMemo(() => label(text, color), [text, color])
  useEffect(() => () => texture.dispose(), [texture])
  const middle = useMemo(
    () => item.a.map((value, index) => (value + item.b[index]!) / 2) as unknown as [number, number, number],
    [item],
  )
  return (
    <group renderOrder={20}>
      <Line points={[item.a as [number, number, number], item.b as [number, number, number]]} color={color} lineWidth={1.8} depthTest={false} transparent />
      <sprite position={middle} scale={[96, 27, 1]} renderOrder={21}>
        <spriteMaterial map={texture} depthTest={false} toneMapped={false} transparent />
      </sprite>
    </group>
  )
}

/** Dimension lines read from the catalog (cyan) or the representative model (amber, with a leading ≈). */
export function Measurements() {
  const build = useDisplayedBuild()
  const selected = useView((state) => state.selected)
  const items = useMemo(
    () => measurementsFor(resolveParts(build), build.appearance, selected),
    [build, selected],
  )
  return (
    <>
      {items.map((item) => (
        <Dimension key={`${item.id}`} item={item} />
      ))}
    </>
  )
}
