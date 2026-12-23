import { useStore } from '../store'

/** Small pictures of saved projects for the start screen's Recent list, kept in this computer's local storage. */
const KEY = (path: string): string => `orbit.thumb:${path}`
const W = 320, H = 180

export function thumbOf(path: string): string | null {
  try {
    return localStorage.getItem(KEY(path))
  } catch {
    return null
  }
}

export function forgetThumb(path: string): void {
  try { localStorage.removeItem(KEY(path)) } catch { /* ignore */ }
}

/** Grab what the 3D view shows now (it keeps its last frame), cropped to 16:9. */
export function captureThumb(path: string): void {
  const src = document.querySelector<HTMLCanvasElement>('.viewport canvas')
  if (!src || src.width < 16 || src.height < 16) return
  try {
    const out = document.createElement('canvas')
    out.width = W
    out.height = H
    const ctx = out.getContext('2d')
    if (!ctx) return
    const scale = Math.max(W / src.width, H / src.height)
    const w = src.width * scale, h = src.height * scale
    ctx.fillStyle = '#111'
    ctx.fillRect(0, 0, W, H)
    ctx.drawImage(src, (W - w) / 2, (H - h) / 2, w, h)
    localStorage.setItem(KEY(path), out.toDataURL('image/jpeg', 0.72))
  } catch {
    /* storage full or canvas unreadable: no picture, that's fine */
  }
}

/** After each save or open, take a fresh picture for that file. */
export function startThumbs(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const unsub = useStore.subscribe((s, prev) => {
    if (!s.filePath || s.dirty) return
    if (s.filePath === prev.filePath && !prev.dirty) return
    const path = s.filePath
    clearTimeout(timer)
    timer = setTimeout(() => {
      if (useStore.getState().filePath === path) captureThumb(path)
    }, 1200)
  })
  return () => {
    clearTimeout(timer)
    unsub()
  }
}
