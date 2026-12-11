import * as THREE from 'three'
import type { BackgroundFit, Project } from '../core/types'

/**
 * The background picture is drawn into a canvas the shape of the frame (fill, fit or stretch, then dimmed),
 * so it looks the same in the editor and in every exported frame, whatever the video shape.
 */

/** Where to draw an image of aspect `img` inside a frame of aspect `frame`, as fractions of the frame. */
export function fitRect(img: number, frame: number, fit: BackgroundFit): { x: number; y: number; w: number; h: number } {
  if (fit === 'stretch' || !(img > 0) || !(frame > 0)) return { x: 0, y: 0, w: 1, h: 1 }
  const wider = img > frame
  // fill: the picture covers the frame and is cropped; fit: the whole picture shows.
  const fullWidth = fit === 'fill' ? !wider : wider
  if (fullWidth) {
    const h = frame / img
    return { x: 0, y: (1 - h) / 2, w: 1, h }
  }
  const w = img / frame
  return { x: (1 - w) / 2, y: 0, w, h: 1 }
}

const images = new Map<string, HTMLImageElement>()
const listeners = new Set<() => void>()
/** Called when a background picture finishes loading. */
export function onBackgroundLoaded(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function imageFor(id: string, dataUrl: string): HTMLImageElement | null {
  let el = images.get(id)
  if (!el) {
    el = new Image()
    el.onload = () => listeners.forEach((f) => f())
    el.src = dataUrl
    images.set(id, el)
  }
  return el.complete && el.naturalWidth > 0 ? el : null
}

/** A few recent sizes: the editor view and an export can need different shapes at the same time. */
const cache = new Map<string, THREE.CanvasTexture>()

/** The background texture for a frame of this aspect, or null when there is no picture (use the color). */
export function backgroundTexture(p: Project, aspect: number): THREE.Texture | null {
  const asset = p.backgroundImageId ? p.images[p.backgroundImageId] : undefined
  if (!asset) return null
  const img = imageFor(asset.id, asset.dataUrl)
  if (!img) return null
  const fit = p.backgroundFit ?? 'fill'
  const dim = Math.min(1, Math.max(0, p.backgroundDim ?? 0))
  const key = [asset.id, fit, dim, p.background, aspect.toFixed(3)].join('|')
  const hit = cache.get(key)
  if (hit) return hit
  // Long side up to 2048px: sharp enough for 1080p, and 4K stays reasonable.
  const W = aspect >= 1 ? 2048 : Math.round(2048 * aspect)
  const H = aspect >= 1 ? Math.round(2048 / aspect) : 2048
  const c = document.createElement('canvas')
  c.width = Math.max(2, W)
  c.height = Math.max(2, H)
  const g = c.getContext('2d')!
  g.fillStyle = p.background
  g.fillRect(0, 0, c.width, c.height)
  const r = fitRect(img.naturalWidth / img.naturalHeight, aspect, fit)
  g.imageSmoothingQuality = 'high'
  g.drawImage(img, r.x * c.width, r.y * c.height, r.w * c.width, r.h * c.height)
  if (dim > 0) {
    g.fillStyle = `rgba(0,0,0,${dim})`
    g.fillRect(0, 0, c.width, c.height)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  cache.set(key, tex)
  while (cache.size > 3) {
    const [oldest, t] = cache.entries().next().value as [string, THREE.CanvasTexture]
    t.dispose()
    cache.delete(oldest)
  }
  return tex
}
