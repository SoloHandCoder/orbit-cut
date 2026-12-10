import { newObject, newProject, textObject } from './factory'
import { applyTransition, type TransitionKind } from './transitions'
import { addBehavior, type BehaviorKind } from './graph'
import { setKey } from './tracks'
import { EASE_PRESETS } from './presets'
import { uid } from './ids'
import type { AnimProp, Project, SceneObject } from './types'

export type TemplateId = 'blank' | 'title' | 'kinetic' | 'spin'

export const TEMPLATES: { id: TemplateId; name: string; blurb: string }[] = [
  { id: 'blank', name: 'Blank', blurb: 'Just a camera' },
  { id: 'title', name: 'Title intro', blurb: 'Typed title, subtitle and a slow camera push' },
  { id: 'kinetic', name: 'Kinetic words', blurb: 'Three words that punch in on the beat' },
  { id: 'spin', name: 'Product spin', blurb: 'A spinning object with a name card' }
]

const keys = (o: SceneObject, prop: AnimProp, pts: [number, number][], ease = EASE_PRESETS.Smooth): SceneObject => {
  let track = o.tracks[prop]
  for (const [t, v] of pts) track = setKey(track, t, v, ease)
  return { ...o, tracks: { ...o.tracks, [prop]: track } }
}
const trans = (o: SceneObject, kind: TransitionKind, at: number, dur: number): SceneObject => applyTransition(o, kind, at, dur)
const behave = (o: SceneObject, kind: BehaviorKind): SceneObject => ({ ...o, graph: addBehavior(o.graph, kind, uid) })
const place = (o: SceneObject, v: Partial<Record<AnimProp, number>>): SceneObject => ({ ...o, base: { ...o.base, ...v } })

function text(content: string, v: Partial<Record<AnimProp, number>>, style: Partial<NonNullable<SceneObject['text']>> = {}): SceneObject {
  const o = textObject(content)
  return place({ ...o, text: { ...o.text!, ...style } }, v)
}

export function fromTemplate(id: TemplateId): Project {
  const p = newProject()
  const cam = (): SceneObject => p.objects.find((o) => o.id === p.cameraId)!
  const setCam = (c: SceneObject): void => {
    p.objects = p.objects.map((o) => (o.id === c.id ? c : o))
  }
  switch (id) {
    case 'title': {
      p.name = 'Title intro'
      p.duration = 5
      p.background = '#0f0b1d'
      let title = text('Your title', { py: 0.5, sx: 1.6, sy: 1.6 })
      title = trans(trans(title, 'typeOn', 0.3, 1.2), 'fadeOut', 4.3, 0.6)
      let sub = text('a short line about it', { py: -0.45, sx: 0.7, sy: 0.7 }, { weight: 400, color: '#b9a4ff' })
      sub = trans(trans(sub, 'riseIn', 1.4, 0.8), 'fadeOut', 4.3, 0.6)
      setCam(keys(cam(), 'pz', [[0, 9], [5, 6.5]]))
      p.objects.push(title, sub)
      break
    }
    case 'kinetic': {
      p.name = 'Kinetic words'
      p.duration = 4
      p.background = '#120d0a'
      const words: [string, TransitionKind, number, string][] = [
        ['MAKE', 'zoomPunch', 0.2, '#ffffff'],
        ['IT', 'popIn', 0.8, '#f5b83d'],
        ['MOVE', 'flyInLeft', 1.4, '#ffffff']
      ]
      words.forEach(([w, kind, at, color], i) => {
        let o = text(w, { py: 1.1 - i * 1.1, sx: 1.4, sy: 1.4 }, { color, weight: 800 })
        o = trans(o, kind, at, 0.45)
        o = trans(o, 'fadeOut', 3.4, 0.4)
        p.objects.push(o)
      })
      setCam(keys(cam(), 'rz', [[0, -3], [4, 3]], EASE_PRESETS.Linear))
      break
    }
    case 'spin': {
      p.name = 'Product spin'
      p.duration = 6
      p.background = '#0c1016'
      let box = place(newObject('box', { name: 'Product', color: '#7c5cff' }), { py: 0.4, sx: 1.6, sy: 1.6, sz: 1.6, rx: 18 })
      box = behave(trans(box, 'spinIn', 0, 1), 'spin')
      let label = text('Product name', { py: -1.5, sx: 0.9, sy: 0.9 })
      label = trans(label, 'riseIn', 1, 0.8)
      setCam(keys(keys(cam(), 'pz', [[0, 7], [6, 5.5]]), 'py', [[0, 1.2], [6, 0.6]]))
      p.objects.push(box, label)
      break
    }
    case 'blank':
      break
  }
  return p
}
