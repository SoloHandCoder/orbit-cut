import type { Ease } from './types'

const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n)

/** Returns f(t) for a CSS-style cubic bezier. x handles are clamped to [0,1] so x(s) is monotonic. */
export function cubicBezierEase(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
  x1 = clamp01(x1)
  x2 = clamp01(x2)
  if (x1 === y1 && x2 === y2) return (t) => clamp01(t)
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
  const sx = (s: number): number => ((ax * s + bx) * s + cx) * s
  const sy = (s: number): number => ((ay * s + by) * s + cy) * s
  const dsx = (s: number): number => (3 * ax * s + 2 * bx) * s + cx
  const solve = (x: number): number => {
    let s = x
    for (let i = 0; i < 8; i++) {
      const err = sx(s) - x
      if (Math.abs(err) < 1e-6) return s
      const d = dsx(s)
      if (Math.abs(d) < 1e-6) break
      s -= err / d
    }
    let lo = 0, hi = 1
    s = x
    for (let i = 0; i < 40; i++) {
      const v = sx(s)
      if (Math.abs(v - x) < 1e-7) break
      if (v < x) lo = s
      else hi = s
      s = (lo + hi) / 2
    }
    return s
  }
  return (t: number) => {
    if (!(t > 0)) return 0
    if (t >= 1) return 1
    return sy(solve(t))
  }
}

const cache = new Map<string, (t: number) => number>()
export function easeFn(e: Ease): (t: number) => number {
  const key = `${e.x1},${e.y1},${e.x2},${e.y2}`
  let f = cache.get(key)
  if (!f) {
    f = cubicBezierEase(e.x1, e.y1, e.x2, e.y2)
    if (cache.size > 500) cache.clear()
    cache.set(key, f)
  }
  return f
}
