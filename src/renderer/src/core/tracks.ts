import { easeFn } from './bezier'
import { DEFAULT_EASE } from './presets'
import { uid } from './ids'
import type { Ease, Keyframe } from './types'

export const TIME_EPS = 1e-4

let newKeyEase: Ease = DEFAULT_EASE
/** Speed curve that brand-new keyframes start with (a user setting). */
export function setNewKeyEase(e: Ease): void {
  newKeyEase = e
}

/** Value of a keyframe track at time t. Clamps outside the keyed range; never NaN. */
export function sampleTrack(keys: Keyframe[] | undefined, t: number, fallback: number): number {
  if (!keys || keys.length === 0) return fallback
  if (keys.length === 1 || t <= keys[0].t) return keys[0].v
  const last = keys[keys.length - 1]
  if (t >= last.t) return last.v
  let i = 0
  while (i < keys.length - 2 && keys[i + 1].t <= t) i++
  const a = keys[i], b = keys[i + 1]
  const dt = b.t - a.t
  if (!(dt > 0)) return b.v
  const u = (t - a.t) / dt
  return a.v + (b.v - a.v) * easeFn(a.ease)(u)
}

/** Insert or replace a keyframe at time t, keeping the list sorted. Returns a new array. */
export function setKey(keys: Keyframe[] | undefined, t: number, v: number, ease?: Ease): Keyframe[] {
  const list = keys ? [...keys] : []
  const idx = list.findIndex((k) => Math.abs(k.t - t) < TIME_EPS)
  if (idx >= 0) {
    list[idx] = { ...list[idx], v, ease: ease ?? list[idx].ease }
    return list
  }
  list.push({ id: uid('k'), t, v, ease: ease ?? newKeyEase })
  return list.sort((a, b) => a.t - b.t)
}

export function removeKeyAt(keys: Keyframe[] | undefined, t: number): Keyframe[] {
  return (keys ?? []).filter((k) => Math.abs(k.t - t) >= TIME_EPS)
}

export function moveKey(keys: Keyframe[], id: string, t: number): Keyframe[] {
  return keys.map((k) => (k.id === id ? { ...k, t: Math.max(0, t) } : k)).sort((a, b) => a.t - b.t)
}
