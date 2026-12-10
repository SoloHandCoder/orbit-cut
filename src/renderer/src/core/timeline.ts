import type { Project } from './types'

export const MAX_DURATION = 3600

/** Time of the last thing that happens: last keyframe or end of the last audio clip. */
export function contentEnd(p: Project): number {
  let end = 0
  for (const o of p.objects) for (const keys of Object.values(o.tracks)) {
    const last = keys?.[keys.length - 1]
    if (last && last.t > end) end = last.t
  }
  for (const c of p.clips) if (!c.muted && c.start + c.length > end) end = c.start + c.length
  return end
}

/**
 * The video grows to fit when an edit pushes content past its end, never shrinks on its own,
 * and is left alone when content didn't move further out (so a deliberately trimmed end stays trimmed).
 */
export function growDuration(prev: Project, next: Project): Project {
  if (next === prev) return next
  const end = contentEnd(next)
  if (end <= next.duration + 1e-6 || end <= contentEnd(prev) + 1e-6) return next
  return { ...next, duration: Math.min(MAX_DURATION, Math.ceil(end * 10 - 1e-6) / 10) }
}

/** Ruler spacing: labels at least ~64px apart, with minor ticks between. */
export function rulerSteps(pps: number): { label: number; minor: number } {
  const label = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * pps >= 64) ?? 600
  const minor = label <= 1 ? label / 4 : label === 2 ? 0.5 : label / 5
  return { label, minor }
}

/** 75 -> "1:15", 4.5 -> "4.5s", 3 -> "3s" */
export function rulerLabel(t: number): string {
  if (t >= 60) {
    const m = Math.floor(t / 60)
    const s = Math.round(t - m * 60)
    return `${m}:${String(s).padStart(2, '0')}`
  }
  return `${+t.toFixed(2)}s`
}
