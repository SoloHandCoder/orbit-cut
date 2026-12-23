import { resolveObject, simAt, type SimInput } from './sim'
import { timelineBeats } from './beats'
import { pathAt } from './camPath'
import type { EffectProp, Project, Resolved, SceneObject } from './types'

/** Allowed range of each camera effect. */
export const EFFECT_RANGES: [EffectProp, number, number][] = [
  ['bloom', 0, 3], ['exposure', -3, 3], ['contrast', -1, 1], ['saturation', -1, 1], ['warmth', -1, 1],
  ['vignette', 0, 1], ['grain', 0, 1], ['fringe', 0, 1],
  ['blur', 0, 1], ['glitch', 0, 1], ['scanlines', 0, 1], ['pixelate', 0, 1], ['burn', 0, 1]
]

/** Objects by id, for a camera path that looks at one of them. Kept up to date by simInputOf. */
let lookup = new Map<string, SceneObject>()
let depth = 0

/**
 * An object at time t: keyframes, then what scripts did to it. Pass a clone's id as `id` (with the
 * original as `obj`) to get the clone.
 */
export function evaluateObject(obj: SceneObject, t: number, id = obj.id): Resolved {
  const r = resolveObject(obj, id, simAt(t), t)
  r.opacity = Math.min(1, Math.max(0, r.opacity))
  r.reveal = Math.min(1, Math.max(0, r.reveal))
  r.fov = Math.min(170, Math.max(1, r.fov))
  for (const [p, lo, hi] of EFFECT_RANGES) r[p] = Math.min(hi, Math.max(lo, r[p]))
  if (obj.camPath) applyPath(obj, r, t)
  return r
}

/** A camera on a path: its position comes from the curve, and it aims as the path says. */
function applyPath(obj: SceneObject, r: Resolved, t: number): void {
  const at = pathAt(obj.camPath, t)
  if (!at) return
  const path = obj.camPath!
  ;[r.px, r.py, r.pz] = at.pos
  if (path.look === 'ahead') {
    r.tx = at.pos[0] + at.dir[0] * 4
    r.ty = at.pos[1] + at.dir[1] * 4
    r.tz = at.pos[2] + at.dir[2] * 4
  } else if (path.look === 'target' && path.lookAtId && depth < 2) {
    const target = lookup.get(path.lookAtId)
    if (target && target.id !== obj.id) {
      depth++
      try {
        const tr = evaluateObject(target, t)
        r.tx = tr.px
        r.ty = tr.py
        r.tz = tr.pz
      } finally {
        depth--
      }
    }
  }
}

export function evaluateScene(project: Project, t: number): Record<string, Resolved> {
  const out: Record<string, Resolved> = {}
  for (const o of project.objects) out[o.id] = evaluateObject(o, t)
  return out
}

/** What the script runtime needs from a project. */
export function simInputOf(project: Project): SimInput {
  lookup = new Map(project.objects.map((o) => [o.id, o]))
  return {
    objects: project.objects.map((o) => ({ id: o.id, name: o.name, visible: o.visible, color: o.color, text: o.text?.content, base: o.base, tracks: o.tracks })),
    scripts: project.scripts ?? [],
    variables: project.variables ?? [],
    fps: project.fps,
    beats: timelineBeats(project.clips, project.sounds)
  }
}
