import { emitterObject, newObject, newProject, textObject } from './factory'
import { shapePoints } from './camPath'
import type { EmitterPreset, EmitterSettings } from './types'
import { applyTransition, type TransitionKind } from './transitions'
import { behaviorScript } from './scripts'
import { setKey } from './tracks'
import { EASE_PRESETS } from './presets'
import { uid } from './ids'
import type { AnimProp, Project, SceneObject } from './types'

export type TemplateId = 'blank' | 'title' | 'kinetic' | 'spin' | 'tiktok' | 'shorts' | 'ytIntro' | 'insta' | 'insta45'

export const TEMPLATES: { id: TemplateId; name: string; blurb: string; aspect?: string; icon?: string }[] = [
  { id: 'blank', name: 'Blank', blurb: 'Just a camera' },
  { id: 'title', name: 'Title intro', blurb: 'Typed title, subtitle and a slow camera push' },
  { id: 'kinetic', name: 'Kinetic words', blurb: 'Three words that punch in on the beat' },
  { id: 'spin', name: 'Product spin', blurb: 'A spinning object with a name card' },
  // Added in 0.9: made for each platform's frame, with everything inside its safe zone.
  { id: 'tiktok', name: 'TikTok hook', blurb: 'Tall 9:16 with a punchy hook and a confetti pop', aspect: '9:16', icon: 'pop' },
  { id: 'shorts', name: 'Shorts fact', blurb: 'Tall 9:16 "did you know" card with sparks', aspect: '9:16', icon: 'shape_bolt' },
  { id: 'ytIntro', name: 'YouTube intro', blurb: '16:9 channel name that glitches in on a camera swoop', aspect: '16:9', icon: 'camera' },
  { id: 'insta', name: 'Instagram post', blurb: 'Square product card with floating hearts', aspect: '1:1', icon: 'heart' },
  { id: 'insta45', name: 'Instagram portrait', blurb: '4:5 quote card with drifting dust and a light leak', aspect: '4:5', icon: 'typeOn' }
]

const keys = (o: SceneObject, prop: AnimProp, pts: [number, number][], ease = EASE_PRESETS.Smooth): SceneObject => {
  let track = o.tracks[prop]
  for (const [t, v] of pts) track = setKey(track, t, v, ease)
  return { ...o, tracks: { ...o.tracks, [prop]: track } }
}
const trans = (o: SceneObject, kind: TransitionKind, at: number, dur: number): SceneObject => applyTransition(o, kind, at, dur)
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
      box = trans(box, 'spinIn', 0, 1)
      p.scripts = [behaviorScript('spin', box, uid)]
      let label = text('Product name', { py: -1.5, sx: 0.9, sy: 0.9 })
      label = trans(label, 'riseIn', 1, 0.8)
      setCam(keys(keys(cam(), 'pz', [[0, 7], [6, 5.5]]), 'py', [[0, 1.2], [6, 0.6]]))
      p.objects.push(box, label)
      break
    }
    case 'tiktok': {
      p.name = 'TikTok hook'
      p.aspect = '9:16'
      p.duration = 6
      p.background = '#0b0a14'
      let hook = text('WAIT FOR IT', { py: 1.5, sx: 0.85, sy: 0.85 }, { weight: 900, color: '#25f4ee', letterSpacing: 0.05 })
      hook = trans(hook, 'typePop', 0.2, 0.9)
      let big = text('3 things\nyou need', { py: 0.1, sx: 1.25, sy: 1.25 }, { weight: 900, color: '#ffffff', outlineColor: '#fe2c55', outlineWidth: 6 })
      big = trans(trans(big, 'bounceIn', 1.2, 0.9), 'glitchOut', 5.2, 0.6)
      let sub = text('watch till the end', { py: -1.15, sx: 0.55, sy: 0.55 }, { weight: 500, color: '#ffd24d' })
      sub = trans(sub, 'flickerOn', 2.3, 0.6)
      const confetti = emitter('confetti', { start: 2.1, end: 2.6, rate: 120, burst: 160 }, { py: -2.8 })
      let star = place(newObject('star', { name: 'Star', color: '#fe2c55', finish: 'glossy' }), { px: 0.95, py: 2.35, sx: 0.4, sy: 0.4, sz: 0.4 })
      star = keys(trans(star, 'popIn', 0.5, 0.5), 'rz', [[0.5, 0], [6, 200]], EASE_PRESETS.Linear)
      setCam(effects(keys(cam(), 'pz', [[0, 8.5], [6, 7.2]]), { vignette: 0.3, contrast: 0.1, bloom: 0.4 }))
      p.objects.push(hook, big, sub, star, confetti)
      break
    }
    case 'shorts': {
      p.name = 'Shorts fact'
      p.aspect = '9:16'
      p.duration = 7
      p.background = '#140707'
      let q = text('DID YOU KNOW?', { py: 1.6, sx: 0.8, sy: 0.8 }, { weight: 900, color: '#ff4e45' })
      q = trans(q, 'glitchIn', 0.2, 0.7)
      let fact = text('Honey never\nspoils.', { py: 0.25, sx: 1.15, sy: 1.15 }, { weight: 800, color: '#ffffff' })
      fact = trans(trans(fact, 'riseIn', 1, 0.8), 'fadeOut', 6.3, 0.6)
      let more = text('Jars from Egypt still taste fine', { py: -0.95, sx: 0.5, sy: 0.5 }, { weight: 500, color: '#ffb3ab', wrapWidth: 5 })
      more = trans(more, 'typeOn', 2, 1.4)
      let gem = place(newObject('gem', { name: 'Gem', color: '#ffb000', finish: 'metal' }), { py: -2.2, sx: 0.8, sy: 0.8, sz: 0.8 })
      gem = keys(trans(gem, 'spiralIn', 0.6, 1.1), 'ry', [[0, 0], [7, 360]], EASE_PRESETS.Linear)
      const sparks = emitter('sparks', { start: 1.5, rate: 70 }, { py: -2.2 })
      setCam(effects(cam(), { bloom: 0.9, vignette: 0.35, warmth: 0.15 }))
      p.objects.push(q, fact, more, gem, sparks)
      break
    }
    case 'ytIntro': {
      p.name = 'YouTube intro'
      p.duration = 5
      p.background = '#070912'
      let name = text('YOUR CHANNEL', { py: 0.25, sx: 1.5, sy: 1.5 }, { weight: 900, color: '#ffffff', letterSpacing: 0.08 })
      name = trans(name, 'glitchIn', 1.6, 0.8)
      let tag = text('new videos every week', { py: -0.55, sx: 0.6, sy: 0.6 }, { weight: 500, color: '#ffd24d' })
      tag = trans(tag, 'typeOn', 2.5, 1)
      let ring = place(newObject('ring', { name: 'Ring', color: '#7c5cff', finish: 'glow' }), { pz: -1.2, sx: 4.2, sy: 4.2, sz: 4.2 })
      ring = keys(trans(ring, 'elasticPop', 1.3, 0.9), 'rz', [[0, 0], [5, 90]], EASE_PRESETS.Linear)
      const sparks = emitter('sparks', { start: 1.6, end: 2.2, burst: 220, rate: 60, spread: 1, gravity: 2 }, { py: 0.2, pz: -0.5 })
      const dust = emitter('dust', {}, { py: -2 })
      let c = cam()
      const { points } = shapePoints('reveal', [0, 0.2, 0], 7, 0.3)
      c = { ...c, camPath: { enabled: true, points, start: 0, end: 2.6, ease: { ...EASE_PRESETS['Ease out'] }, look: 'target', lookAtId: name.id, closed: false } }
      setCam(effects(keys(c, 'bloom', [[1.5, 0], [1.9, 1.8], [2.8, 0.6]]), { vignette: 0.45, contrast: 0.15 }))
      p.objects.push(ring, name, tag, sparks, dust)
      break
    }
    case 'insta': {
      p.name = 'Instagram post'
      p.aspect = '1:1'
      p.duration = 6
      p.background = '#1a0f1f'
      let box = place(newObject('roundedBox', { name: 'Product', color: '#ff7aa8', finish: 'glossy' }), { py: 0.3, sx: 1.5, sy: 1.5, sz: 1.5, rx: 15 })
      box = trans(box, 'popIn', 0.2, 0.8)
      p.scripts = [behaviorScript('spin', box, uid)]
      let drop = text('NEW DROP', { py: 1.9, sx: 0.9, sy: 0.9 }, { weight: 900, color: '#ffffff', letterSpacing: 0.1 })
      drop = trans(drop, 'slideDown', 0.6, 0.7)
      let price = text('link in bio', { py: -1.55, sx: 0.6, sy: 0.6 }, { weight: 600, color: '#1a0f1f', background: '#ffd24d', backgroundOpacity: 1, boxRadius: 0.6 })
      price = trans(price, 'elasticPop', 1.4, 0.7)
      const hearts = emitter('hearts', { start: 1 }, { py: -2.4 })
      setCam(effects(keys(cam(), 'pz', [[0, 7.5], [6, 6.6]]), { contrast: 0.15, saturation: 0.15, warmth: 0.2, vignette: 0.4, bloom: 0.3 }))
      p.objects.push(box, drop, price, hearts)
      break
    }
    case 'insta45': {
      p.name = 'Instagram portrait'
      p.aspect = '4:5'
      p.duration = 7
      p.background = '#120f0c'
      let quote = text('“Make things\nthat move you.”', { py: 0.35, sx: 1.05, sy: 1.05 }, { weight: 600, italic: true, color: '#fff3d6', font: 'Georgia' })
      quote = trans(trans(quote, 'typeOn', 0.4, 2.2), 'fadeOut', 6.3, 0.6)
      let who = text('— you, probably', { py: -1.1, sx: 0.55, sy: 0.55 }, { weight: 400, color: '#d9b48a' })
      who = trans(who, 'riseIn', 2.8, 0.8)
      const dust = emitter('dust', { rate: 40 }, { py: -1.5 })
      setCam(effects(keys(cam(), 'pz', [[0, 8], [7, 7]]), { burn: 0.45, grain: 0.25, warmth: 0.25, vignette: 0.5, contrast: 0.05 }))
      p.objects.push(quote, who, dust)
      break
    }
    case 'blank':
      break
  }
  return p
}

/** A particle emitter with a fixed seed, so a template looks the same every time. */
function emitter(preset: EmitterPreset, patch: Partial<EmitterSettings>, v: Partial<Record<AnimProp, number>>): SceneObject {
  const o = emitterObject(preset)
  return place({ ...o, emitter: { ...o.emitter!, seed: 7, ...patch } }, v)
}

/** Camera effects set as the camera's resting values. */
const effects = (o: SceneObject, v: Partial<Record<AnimProp, number>>): SceneObject => place(o, v)
