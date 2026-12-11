import * as THREE from 'three'

/** WASD flying in the free view, while the right mouse button is held. Shared with the app's key handler. */
export const fly = {
  /** Right mouse button is down over the 3D view. */
  held: false,
  /** Keys currently pressed (lower case). */
  keys: new Set<string>(),
  /** Set once a fly key was used during this hold, so releasing the button doesn't open the menu. */
  used: false
}

export const FLY_KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e'])

/** Whether a key press belongs to flying (the app then skips its own shortcut). */
export function flyWantsKey(key: string): boolean {
  return fly.held && FLY_KEYS.has(key.toLowerCase())
}

/**
 * The move for one frame, in world units: W/S along where the view looks, A/D sideways, E/Q up and down.
 * Shift goes 3x faster.
 */
export function flyStep(keys: ReadonlySet<string>, forward: THREE.Vector3, dt: number, speed: number, fast: boolean): THREE.Vector3 {
  const f = forward.clone().normalize()
  const right = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0))
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0)
  right.normalize()
  const v = new THREE.Vector3()
  if (keys.has('w')) v.add(f)
  if (keys.has('s')) v.sub(f)
  if (keys.has('d')) v.add(right)
  if (keys.has('a')) v.sub(right)
  if (keys.has('e')) v.y += 1
  if (keys.has('q')) v.y -= 1
  if (v.lengthSq() === 0) return v
  return v.normalize().multiplyScalar(speed * (fast ? 3 : 1) * dt)
}
