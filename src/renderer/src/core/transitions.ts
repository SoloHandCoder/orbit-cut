import { sampleTrack, setKey } from './tracks'
import { EASE_PRESETS } from './presets'
import type { AnimProp, Ease, ObjectKind, SceneObject } from './types'

type Delta = { add?: number; mul?: number; set?: number }
export interface TransitionSpec {
  label: string
  dir: 'in' | 'out'
  deltas: Partial<Record<AnimProp, Delta>>
  ease: Ease
  /** Only offered for these object kinds. */
  only?: ObjectKind[]
  /**
   * Extra keyframes spread evenly between the start and the end (0.9), for moves that wiggle, bounce
   * or flicker. Each prop must also be in `deltas`. Values work like the deltas, against the rest value.
   */
  steps?: Partial<Record<AnimProp, { add?: number[]; mul?: number[]; set?: number[] }>>
}

export const TRANSITIONS = {
  flyInLeft: { label: 'Fly in ←', dir: 'in', deltas: { px: { add: -8 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease out'] },
  flyInRight: { label: 'Fly in →', dir: 'in', deltas: { px: { add: 8 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease out'] },
  dropIn: { label: 'Drop in', dir: 'in', deltas: { py: { add: 5 } }, ease: EASE_PRESETS.Overshoot },
  riseIn: { label: 'Rise in', dir: 'in', deltas: { py: { add: -4 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Smooth },
  spinIn: { label: 'Spin in', dir: 'in', deltas: { ry: { add: -360 }, sx: { mul: 0 }, sy: { mul: 0 }, sz: { mul: 0 } }, ease: EASE_PRESETS['Ease out'] },
  zoomPunch: { label: 'Zoom punch', dir: 'in', deltas: { sx: { mul: 1.8 }, sy: { mul: 1.8 }, sz: { mul: 1.8 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Snap },
  popIn: { label: 'Pop in', dir: 'in', deltas: { sx: { mul: 0 }, sy: { mul: 0 }, sz: { mul: 0 } }, ease: EASE_PRESETS.Overshoot },
  flipIn: { label: 'Flip in', dir: 'in', deltas: { rx: { add: -90 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Overshoot },
  swingIn: { label: 'Swing in', dir: 'in', deltas: { rz: { add: -35 }, px: { add: -3 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Overshoot },
  slideUp: { label: 'Slide up', dir: 'in', deltas: { py: { add: -2.5 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Smooth },
  slideDown: { label: 'Slide down', dir: 'in', deltas: { py: { add: 2.5 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Smooth },
  stretchIn: { label: 'Stretch in', dir: 'in', deltas: { sx: { mul: 0 } }, ease: EASE_PRESETS.Overshoot },
  rollIn: { label: 'Roll in', dir: 'in', deltas: { px: { add: -6 }, rz: { add: 360 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease out'] },
  unfold: { label: 'Unfold', dir: 'in', deltas: { ry: { add: -90 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Smooth },
  fromFar: { label: 'From far away', dir: 'in', deltas: { pz: { add: -15 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease out'] },
  elasticPop: { label: 'Elastic pop', dir: 'in', deltas: { sx: { mul: 0 }, sy: { mul: 0 }, sz: { mul: 0 } }, ease: EASE_PRESETS['Wind up + overshoot'] },
  tiltIn: { label: 'Tilt up', dir: 'in', deltas: { rx: { add: 70 }, py: { add: -1.2 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Overshoot },
  typeOn: { label: 'Type on', dir: 'in', deltas: { reveal: { set: 0 } }, ease: EASE_PRESETS.Linear, only: ['text'] },
  fadeIn: { label: 'Fade in', dir: 'in', deltas: { opacity: { set: 0 } }, ease: EASE_PRESETS.Linear },
  typeOff: { label: 'Type off', dir: 'out', deltas: { reveal: { set: 0 } }, ease: EASE_PRESETS.Linear, only: ['text'] },
  fadeOut: { label: 'Fade out', dir: 'out', deltas: { opacity: { set: 0 } }, ease: EASE_PRESETS.Linear },
  flyOutRight: { label: 'Fly out →', dir: 'out', deltas: { px: { add: 8 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in'] },
  flyOutUp: { label: 'Fly out ↑', dir: 'out', deltas: { py: { add: 6 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Wind up'] },
  spinOut: { label: 'Spin out', dir: 'out', deltas: { ry: { add: 360 }, sx: { mul: 0 }, sy: { mul: 0 }, sz: { mul: 0 } }, ease: EASE_PRESETS['Ease in'] },
  flyOutLeft: { label: 'Fly out ←', dir: 'out', deltas: { px: { add: -8 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in'] },
  sinkOut: { label: 'Sink', dir: 'out', deltas: { py: { add: -3 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in'] },
  toCamera: { label: 'Fly at camera', dir: 'out', deltas: { pz: { add: 8 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in'] },
  flipOut: { label: 'Flip out', dir: 'out', deltas: { rx: { add: 90 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in'] },
  rollOut: { label: 'Roll out', dir: 'out', deltas: { px: { add: 6 }, rz: { add: -360 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in'] },
  stretchOut: { label: 'Squash away', dir: 'out', deltas: { sx: { mul: 0 }, sy: { mul: 1.3 } }, ease: EASE_PRESETS['Wind up'] },
  fallAway: { label: 'Fall away', dir: 'out', deltas: { py: { add: -6 }, rz: { add: 25 } }, ease: EASE_PRESETS['Ease in'] },
  zoomOut: { label: 'Shrink away', dir: 'out', deltas: { sx: { mul: 0 }, sy: { mul: 0 }, sz: { mul: 0 } }, ease: EASE_PRESETS['Wind up'] },
  // Added in 0.9.
  glitchIn: {
    label: 'Glitch in', dir: 'in', deltas: { px: { add: 0.7 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Snap,
    steps: { px: { add: [-0.55, 0.4, -0.3, 0.18, -0.08] }, opacity: { set: [1, 0.15, 1, 0.45, 1] } }
  },
  flickerOn: { label: 'Flicker on', dir: 'in', deltas: { opacity: { set: 0 } }, ease: EASE_PRESETS.Snap, steps: { opacity: { set: [0.9, 0, 0.7, 0.1, 1, 0.4] } } },
  spiralIn: {
    label: 'Spiral in', dir: 'in', deltas: { px: { add: 3 }, py: { add: 0 }, rz: { add: -540 }, sx: { mul: 0 }, sy: { mul: 0 }, sz: { mul: 0 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in-out'],
    steps: { px: { add: [0, -1.6, 0, 0.6] }, py: { add: [2.2, 0, -1, 0] } }
  },
  flyFromCamera: { label: 'From the camera', dir: 'in', deltas: { pz: { add: 7 }, sx: { mul: 2.5 }, sy: { mul: 2.5 }, sz: { mul: 2.5 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease out'] },
  bounceIn: {
    label: 'Bounce in', dir: 'in', deltas: { py: { add: 4 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in-out'],
    steps: { py: { add: [0, 0.9, 0, 0.3, 0] }, opacity: { set: [1, 1, 1, 1, 1] } }
  },
  typePop: { label: 'Typewriter pop', dir: 'in', deltas: { reveal: { set: 0 }, sx: { mul: 1.25 }, sy: { mul: 1.25 } }, ease: EASE_PRESETS['Ease out'], only: ['text'] },
  glitchOut: {
    label: 'Glitch out', dir: 'out', deltas: { px: { add: -0.7 }, opacity: { set: 0 } }, ease: EASE_PRESETS.Snap,
    steps: { px: { add: [0.08, -0.18, 0.3, -0.4, 0.55] }, opacity: { set: [1, 0.45, 1, 0.15, 1] } }
  },
  flickerOff: { label: 'Flicker off', dir: 'out', deltas: { opacity: { set: 0 } }, ease: EASE_PRESETS.Snap, steps: { opacity: { set: [0.4, 1, 0.1, 0.7, 0, 0.9] } } },
  spiralOut: {
    label: 'Spiral out', dir: 'out', deltas: { px: { add: -3 }, py: { add: 0 }, rz: { add: 540 }, sx: { mul: 0 }, sy: { mul: 0 }, sz: { mul: 0 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in-out'],
    steps: { px: { add: [-0.6, 0, 1.6, 0] }, py: { add: [0, 1, 0, -2.2] } }
  },
  zoomThrough: { label: 'Zoom through', dir: 'out', deltas: { sx: { mul: 7 }, sy: { mul: 7 }, sz: { mul: 7 }, pz: { add: 3 }, opacity: { set: 0 } }, ease: EASE_PRESETS['Ease in'] },
  popOut: {
    label: 'Pop out', dir: 'out', deltas: { sx: { mul: 0 }, sy: { mul: 0 }, sz: { mul: 0 } }, ease: EASE_PRESETS['Ease in'],
    steps: { sx: { mul: [1.25] }, sy: { mul: [1.25] }, sz: { mul: [1.25] } }
  }
} satisfies Record<string, TransitionSpec>

export const transitionAllowed = (spec: TransitionSpec, kind: ObjectKind): boolean => !spec.only || spec.only.includes(kind)

export type TransitionKind = keyof typeof TRANSITIONS

/**
 * Adds keyframes for a transition between `at` and `at + duration`.
 * "in": the object ends exactly where it is at `at + duration`. "out": it starts where it is at `at`.
 */
export function applyTransition(obj: SceneObject, kind: TransitionKind, at: number, duration: number): SceneObject {
  const spec: TransitionSpec = TRANSITIONS[kind]
  const restTime = spec.dir === 'in' ? at + duration : at
  const tracks = { ...obj.tracks }
  for (const [p, delta] of Object.entries(spec.deltas) as [AnimProp, Delta][]) {
    const rest = sampleTrack(tracks[p], restTime, obj.base[p])
    let other = rest
    if (delta.set !== undefined) other = delta.set
    if (delta.add !== undefined) other = rest + delta.add
    if (delta.mul !== undefined) other = rest * delta.mul
    const startT = at, endT = at + duration
    const startV = spec.dir === 'in' ? other : rest
    const endV = spec.dir === 'in' ? rest : other
    let keys = setKey(tracks[p], startT, startV, spec.ease)
    const st = spec.steps?.[p]
    const vals = st?.add ?? st?.mul ?? st?.set ?? []
    vals.forEach((x, j) => {
      const v = st?.add ? rest + x : st?.mul ? rest * x : x
      keys = setKey(keys, startT + (duration * (j + 1)) / (vals.length + 1), v, spec.ease)
    })
    keys = setKey(keys, endT, endV)
    tracks[p] = keys
  }
  return { ...obj, tracks }
}
