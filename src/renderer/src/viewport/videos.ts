import * as THREE from 'three'
import type { SceneObject, VideoAsset } from '../core/types'
import { trackLoad } from './loading'

interface Player { el: HTMLVideoElement; tex: THREE.VideoTexture; ready: Promise<void> }
const players = new Map<string, Player>()

/** A video element and texture for one placed video (each panel plays on its own). */
export function getPlayer(key: string, asset: VideoAsset): Player {
  let p = players.get(key)
  if (p) return p
  const el = document.createElement('video')
  el.muted = true
  el.playsInline = true
  el.preload = 'auto'
  el.crossOrigin = 'anonymous'
  const tex = new THREE.VideoTexture(el)
  tex.colorSpace = THREE.SRGBColorSpace
  const ready = trackLoad(
    (async () => {
      el.src = URL.createObjectURL(await (await fetch(asset.dataUrl)).blob())
      await new Promise<void>((resolve, reject) => {
        el.addEventListener('loadeddata', () => resolve(), { once: true })
        el.addEventListener('error', () => reject(new Error('This video could not be played')), { once: true })
      })
    })()
  )
  el.addEventListener('seeked', () => void (tex.needsUpdate = true))
  p = { el, tex, ready }
  players.set(key, p)
  return p
}

export function dropPlayer(key: string): void {
  const p = players.get(key)
  if (!p) return
  p.el.pause()
  URL.revokeObjectURL(p.el.src)
  p.el.removeAttribute('src')
  p.tex.dispose()
  players.delete(key)
}

/** Where in the video a placed panel is at timeline time t (holds the first frame before it starts). */
export function videoTime(obj: SceneObject, duration: number, t: number): number {
  const local = Math.max(0, (t - (obj.videoStart ?? 0)) * (obj.videoSpeed ?? 1))
  if (duration <= 0) return 0
  if (obj.videoLoop ?? true) return local % duration
  return Math.min(local, Math.max(0, duration - 0.04))
}

/** Seeks and waits for the frame to be ready. Used by export, so each frame shows the right picture. */
export async function seekExactly(p: Player, time: number): Promise<void> {
  await p.ready.catch(() => {})
  if (Math.abs(p.el.currentTime - time) < 1e-4 && p.el.readyState >= 2) {
    p.tex.needsUpdate = true
    return
  }
  await new Promise<void>((resolve) => {
    const done = (): void => resolve()
    p.el.addEventListener('seeked', done, { once: true })
    setTimeout(done, 3000)
    p.el.currentTime = time
  })
  p.tex.needsUpdate = true
}

/** Each placed video's export seek, keyed by its object (or clone) id; the exporter awaits them every frame. */
export const exportSeekers = new Map<string, (t: number) => Promise<void>>()

/** Reads a video file's length and size, and checks it can be played here. */
export function probeVideo(dataUrl: string): Promise<{ duration: number; width: number; height: number; poster?: string }> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('video')
    el.preload = 'auto'
    el.muted = true
    fetch(dataUrl).then((r) => r.blob()).then((b) => {
      const url = URL.createObjectURL(b)
      el.onloadedmetadata = () => {
        const info = { duration: Number.isFinite(el.duration) ? el.duration : 0, width: el.videoWidth || 16, height: el.videoHeight || 9 }
        // A still from a little way in, for Project files.
        const still = (): void => {
          let poster: string | undefined
          try {
            const c = document.createElement('canvas')
            c.width = 240
            c.height = Math.max(1, Math.round((240 * info.height) / info.width))
            c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height)
            poster = c.toDataURL('image/jpeg', 0.7)
          } catch { /* no still */ }
          resolve({ ...info, poster })
          URL.revokeObjectURL(url)
        }
        el.onseeked = still
        setTimeout(still, 4000)
        el.currentTime = Math.min(0.5, info.duration / 3)
      }
      el.onerror = () => {
        reject(new Error('unsupported'))
        URL.revokeObjectURL(url)
      }
      el.src = url
    }, reject)
  })
}
