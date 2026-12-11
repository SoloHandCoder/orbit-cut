import { resolveObject, simAt, type SimInput } from './sim'
import { timelineBeats } from './beats'
import type { EffectProp, Project, Resolved, SceneObject } from './types'

/** Allowed range of each camera effect. */
export const EFFECT_RANGES: [EffectProp, number, number][] = [
  ['bloom', 0, 3], ['exposure', -3, 3], ['contrast', -1, 1], ['saturation', -1, 1], ['warmth', -1, 1],
  ['vignette', 0, 1], ['grain', 0, 1], ['fringe', 0, 1]
]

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
  return r
}

export function evaluateScene(project: Project, t: number): Record<string, Resolved> {
  const out: Record<string, Resolved> = {}
  for (const o of project.objects) out[o.id] = evaluateObject(o, t)
  return out
}

/** What the script runtime needs from a project. */
export function simInputOf(project: Project): SimInput {
  return {
    objects: project.objects.map((o) => ({ id: o.id, name: o.name, visible: o.visible, color: o.color, text: o.text?.content, base: o.base, tracks: o.tracks })),
    scripts: project.scripts ?? [],
    variables: project.variables ?? [],
    fps: project.fps,
    beats: timelineBeats(project.clips, project.sounds)
  }
}
