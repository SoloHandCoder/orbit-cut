import { easeFn } from './bezier'
import { EASE_PRESETS } from './presets'
import type { CameraPath, Vec3 } from './types'

/** A new path: from where the camera is, a gentle arc toward what it looks at. */
export function defaultPath(from: Vec3, lookAt: Vec3, duration: number): CameraPath {
  const [x, y, z] = from
  const dx = lookAt[0] - x, dz = lookAt[2] - z
  const len = Math.hypot(dx, dz) || 1
  // Sideways, perpendicular to the view on the floor.
  const sx = -dz / len, sz = dx / len
  const pts: Vec3[] = [
    [x, y, z],
    [x + dx * 0.35 + sx * 2.2, y + 0.6, z + dz * 0.35 + sz * 2.2],
    [x + dx * 0.6 - sx * 1.2, y + 0.2, z + dz * 0.6 - sz * 1.2]
  ]
  return { enabled: true, points: pts.map(round3), start: 0, end: Math.max(0.5, duration), ease: { ...EASE_PRESETS['Ease in-out'] }, look: 'target', lookAtId: null }
}

const round3 = (p: Vec3): Vec3 => [+p[0].toFixed(3), +p[1].toFixed(3), +p[2].toFixed(3)]

/** Ready-made camera moves around a point. */
export const PATH_SHAPES = {
  orbit: 'Orbit around',
  flyThrough: 'Fly through',
  crane: 'Crane up',
  dollyIn: 'Push in',
  reveal: 'Swoop reveal'
} as const
export type PathShape = keyof typeof PATH_SHAPES

/** Points for a ready-made move around `center`, starting about `dist` away. */
export function shapePoints(shape: PathShape, center: Vec3, dist: number, height: number): { points: Vec3[]; closed: boolean } {
  const [cx, cy, cz] = center
  const d = Math.max(1, dist)
  switch (shape) {
    case 'orbit': {
      const pts: Vec3[] = []
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2
        pts.push([cx + Math.sin(a) * d, cy + height, cz + Math.cos(a) * d])
      }
      return { points: pts.map(round3), closed: true }
    }
    case 'flyThrough':
      return { points: ([[cx - d * 0.6, cy + height, cz + d * 1.4], [cx - d * 0.2, cy + height * 0.5, cz + d * 0.5], [cx + d * 0.15, cy + height * 0.3, cz - d * 0.4], [cx + d * 0.5, cy + height * 0.6, cz - d * 1.4]] as Vec3[]).map(round3), closed: false }
    case 'crane':
      return { points: ([[cx, cy + 0.1, cz + d], [cx + d * 0.15, cy + height + 1, cz + d * 0.9], [cx + d * 0.25, cy + height + 3, cz + d * 0.7]] as Vec3[]).map(round3), closed: false }
    case 'dollyIn':
      return { points: ([[cx, cy + height, cz + d * 1.6], [cx + d * 0.08, cy + height * 0.7, cz + d], [cx, cy + height * 0.4, cz + d * 0.45]] as Vec3[]).map(round3), closed: false }
    case 'reveal':
      return { points: ([[cx - d * 1.2, cy + height + 2.5, cz + d * 0.2], [cx - d * 0.7, cy + height + 1, cz + d * 0.9], [cx, cy + height * 0.5, cz + d]] as Vec3[]).map(round3), closed: false }
  }
}

/** Point on a centripetal Catmull-Rom segment p1→p2 (no loops or cusps, unlike the plain kind). */
function catmull(p0: Vec3, p1: Vec3, p2: Vec3, p3: Vec3, u: number): Vec3 {
  const dist = (a: Vec3, b: Vec3): number => Math.max(1e-4, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])))
  let dt0 = dist(p0, p1), dt1 = dist(p1, p2), dt2 = dist(p2, p3)
  if (dt1 < 1e-4) dt1 = 1
  if (dt0 < 1e-4) dt0 = dt1
  if (dt2 < 1e-4) dt2 = dt1
  const out: Vec3 = [0, 0, 0]
  for (let k = 0; k < 3; k++) {
    let t1 = (p1[k] - p0[k]) / dt0 - (p2[k] - p0[k]) / (dt0 + dt1) + (p2[k] - p1[k]) / dt1
    let t2 = (p2[k] - p1[k]) / dt1 - (p3[k] - p1[k]) / (dt1 + dt2) + (p3[k] - p2[k]) / dt2
    t1 *= dt1
    t2 *= dt1
    const c0 = p1[k], c1 = t1, c2 = -3 * p1[k] + 3 * p2[k] - 2 * t1 - t2, c3 = 2 * p1[k] - 2 * p2[k] + t1 + t2
    out[k] = c0 + c1 * u + c2 * u * u + c3 * u * u * u
  }
  return out
}

interface Table { pts: Vec3[]; cum: number[]; length: number }
const tables = new WeakMap<Vec3[], Map<boolean, Table>>()

/** The curve sampled finely, with the distance along it at each sample. */
function table(points: Vec3[], closed: boolean): Table {
  let byClosed = tables.get(points)
  const hit = byClosed?.get(closed)
  if (hit) return hit
  const n = points.length
  const segs = closed ? n : n - 1
  const per = 48
  const at = (i: number): Vec3 => {
    if (closed) return points[((i % n) + n) % n]
    if (i < 0) return mirror(points[0], points[1])
    if (i >= n) return mirror(points[n - 1], points[n - 2])
    return points[i]
  }
  const pts: Vec3[] = []
  for (let s = 0; s < segs; s++) {
    for (let j = 0; j < per; j++) pts.push(catmull(at(s - 1), at(s), at(s + 1), at(s + 2), j / per))
  }
  pts.push(closed ? points[0] : points[n - 1])
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]))
  const t: Table = { pts, cum, length: cum[cum.length - 1] }
  if (!byClosed) tables.set(points, (byClosed = new Map()))
  byClosed.set(closed, t)
  return t
}
const mirror = (a: Vec3, b: Vec3): Vec3 => [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2]]

/** Point `frac` (0..1) of the way along the curve by distance, so the camera moves at an even speed. */
function atFraction(tb: Table, frac: number): Vec3 {
  const want = Math.min(1, Math.max(0, frac)) * tb.length
  const { cum, pts } = tb
  let lo = 0, hi = cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cum[mid] < want) lo = mid
    else hi = mid
  }
  const span = cum[hi] - cum[lo]
  const k = span > 0 ? (want - cum[lo]) / span : 0
  const a = pts[lo], b = pts[hi]
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}

/** Points along the whole curve, for drawing it. */
export function pathPolyline(path: Pick<CameraPath, 'points' | 'closed'>, count = 160): Vec3[] {
  if (path.points.length < 2) return path.points.slice()
  const tb = table(path.points, !!path.closed)
  return Array.from({ length: count + 1 }, (_, i) => atFraction(tb, i / count))
}

/** How far along the path (0..1 by distance) the camera is at time t. */
export function pathProgress(path: CameraPath, t: number): number {
  const span = path.end - path.start
  const u = span > 1e-6 ? Math.min(1, Math.max(0, (t - path.start) / span)) : t >= path.end ? 1 : 0
  const f = easeFn(path.ease)(u)
  return path.closed ? ((f % 1) + 1) % 1 || (f >= 1 ? 1 : 0) : Math.min(1, Math.max(0, f))
}

/** Where the camera is on its path at time t and which way it is heading, or null when the path is off. */
export function pathAt(path: CameraPath | undefined, t: number): { pos: Vec3; dir: Vec3 } | null {
  if (!path || !path.enabled || path.points.length < 2) return null
  const tb = table(path.points, !!path.closed)
  const f = pathProgress(path, t)
  const pos = atFraction(tb, f)
  const step = Math.min(0.02, 0.5 / Math.max(1, tb.length))
  const a = atFraction(tb, path.closed ? f : Math.min(f, 1 - step))
  const b = path.closed ? atFraction(tb, (f + step) % 1) : atFraction(tb, Math.min(1, Math.min(f, 1 - step) + step))
  let dir: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const len = Math.hypot(...dir)
  dir = len > 1e-9 ? [dir[0] / len, dir[1] / len, dir[2] / len] : [0, 0, -1]
  return { pos, dir }
}

/** Total length of the path in scene units. */
export const pathLength = (path: Pick<CameraPath, 'points' | 'closed'>): number => (path.points.length < 2 ? 0 : table(path.points, !!path.closed).length)
