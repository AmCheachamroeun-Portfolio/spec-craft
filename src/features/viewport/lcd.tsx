import { useThree } from '@react-three/fiber'
import { useContext, useEffect, useMemo, useState } from 'react'
import { CanvasTexture, Color, MeshBasicMaterial, SRGBColorSpace } from 'three'
import type { DisplaySettings } from '@/features/build/types'
import { loadImage } from '@/lib/imageStore'
import { circleGeo } from './core'
import { SnapshotAppearanceContext, VisualAppearanceContext } from './motion'

const SIZE = 256

/** Only the visible minute matters, so the clock is redrawn when the formatted time changes. */
export function clockText(date: Date, hour12: boolean): string {
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12 })
}

export function drawDisplay(
  context: CanvasRenderingContext2D,
  settings: DisplaySettings,
  image: ImageBitmap | null,
  now: Date,
) {
  context.save()
  context.clearRect(0, 0, SIZE, SIZE)
  context.beginPath()
  context.arc(SIZE / 2, SIZE / 2, SIZE / 2, 0, Math.PI * 2)
  context.clip()
  context.fillStyle = settings.background
  context.fillRect(0, 0, SIZE, SIZE)
  if (settings.mode === 'image' && image) {
    context.drawImage(image, 0, 0, SIZE, SIZE)
  } else if (settings.mode !== 'image') {
    const label = settings.mode === 'clock' ? clockText(now, Boolean(settings.hour12)) : settings.text
    context.fillStyle = settings.color
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    let size = settings.mode === 'clock' ? 78 : 56
    context.font = `600 ${size}px system-ui, sans-serif`
    const limit = SIZE * 0.78
    const width = context.measureText(label).width
    if (width > limit) {
      size = Math.max(14, Math.floor((size * limit) / width))
      context.font = `600 ${size}px system-ui, sans-serif`
    }
    context.fillText(label, SIZE / 2, SIZE / 2)
  }
  context.restore()
}

/** The AIO pump face. Shows nothing unless the display is on; images stay in IndexedDB. */
export function LcdScreen({ radius, ...props }: { radius: number; position?: [number, number, number] }) {
  const snapshot = useContext(SnapshotAppearanceContext)
  const live = useContext(VisualAppearanceContext)
  const settings = (snapshot ?? live)?.studio?.display
  const invalidate = useThree((state) => state.invalidate)
  const enabled = Boolean(settings?.enabled)
  const imageId = settings?.mode === 'image' ? settings.imageId : undefined
  // The bitmap is stored with the id it was loaded for, so a removed or changed image never shows stale.
  const [loadedImage, setLoadedImage] = useState<{ id: string; bitmap: ImageBitmap } | null>(null)
  const image = imageId && loadedImage?.id === imageId ? loadedImage.bitmap : null
  const [minute, setMinute] = useState(() => Date.now())

  const surface = useMemo(() => {
    if (!enabled) return null
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIZE
    const context = canvas.getContext('2d')
    if (!context) return null
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    const material = new MeshBasicMaterial({ map: texture, toneMapped: false, transparent: true })
    return { canvas, context, texture, material }
  }, [enabled])

  useEffect(
    () => () => {
      surface?.texture.dispose()
      surface?.material.dispose()
    },
    [surface],
  )

  useEffect(() => {
    if (!imageId) return
    let cancelled = false
    let loaded: ImageBitmap | null = null
    void loadImage(imageId).then((bitmap) => {
      if (cancelled) bitmap?.close()
      else if (bitmap) {
        loaded = bitmap
        setLoadedImage({ id: imageId, bitmap })
      }
    })
    return () => {
      cancelled = true
      loaded?.close()
    }
  }, [imageId])

  // A clock only needs a tick while it is visible; thumbnails never subscribe.
  useEffect(() => {
    if (!enabled || snapshot || settings?.mode !== 'clock') return
    // Skip ticks while the page is hidden and catch up as soon as it is shown again.
    const tick = () => {
      if (!document.hidden) setMinute(Date.now())
    }
    const timer = setInterval(tick, 15_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [enabled, snapshot, settings?.mode])

  useEffect(() => {
    if (!surface || !settings) return
    drawDisplay(surface.context, settings, image, new Date(minute))
    surface.texture.needsUpdate = true
    const level = settings.brightness
    surface.material.color.set(new Color(level, level, level))
    invalidate()
  }, [surface, settings, image, minute, invalidate])

  if (!surface) return null
  return <mesh geometry={circleGeo(radius)} material={surface.material} {...props} />
}
