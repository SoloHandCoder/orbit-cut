import { evalGraphDetailed } from './graph'
import { simAt, simFps } from './sim'
import { sampleTrack } from './tracks'
import { ANIM_PROPS, type AnimProp, type Project, type Resolved, type SceneObject } from './types'

export function evaluateObject(obj: SceneObject, t: number): Resolved {
  const r = { visible: obj.visible } as Resolved
  for (const p of ANIM_PROPS) r[p] = sampleTrack(obj.tracks[p], t, obj.base[p])
  const state = simAt(t)
  const g = evalGraphDetailed(obj.graph, t, { state, fps: simFps() })
  for (const [k, v] of Object.entries(g.offsets)) {
    if (v === undefined) continue
    if (k === 'scale') {
      r.sx += v
      r.sy += v
      r.sz += v
    } else r[k as AnimProp] += v
  }
  // A script's Show / hide wins over the eye button; a "Show when" block can still hide it.
  r.visible = (state.visible[obj.id] ?? obj.visible) && g.visible !== false
  if (g.color) r.color = g.color
  r.opacity = Math.min(1, Math.max(0, r.opacity))
  r.reveal = Math.min(1, Math.max(0, r.reveal))
  r.fov = Math.min(170, Math.max(1, r.fov))
  return r
}

export function evaluateScene(project: Project, t: number): Record<string, Resolved> {
  const out: Record<string, Resolved> = {}
  for (const o of project.objects) out[o.id] = evaluateObject(o, t)
  return out
}
