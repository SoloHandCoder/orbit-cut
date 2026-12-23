import type { EmitterPreset, EmitterSettings } from './types'

/**
 * Particle emitters. Nothing is simulated step by step: particle number i is born at a known time
 * and everything about it comes from a hash of (seed, i), so any frame can be drawn on its own and
 * the preview and every export show exactly the same particles.
 */

const BASE: Omit<EmitterSettings, 'preset' | 'shape' | 'colors'> = {
  rate: 60, burst: 0, speed: 3, spread: 0.35, gravity: 3, wind: 0, drag: 0.4, lifetime: 3, size: 0.12, sizeVariation: 0.5,
  area: 0.4, spin: 0.6, wobble: 0, additive: false, start: 0, end: 0, seed: 1
}

export const EMITTER_LABELS: Record<EmitterPreset, string> = {
  confetti: 'Confetti', sparks: 'Sparks', snow: 'Snow', dust: 'Floating dust', bubbles: 'Bubbles', hearts: 'Hearts'
}

/** Starting settings for each preset. */
export function emitterPreset(preset: EmitterPreset, seed = 1): EmitterSettings {
  switch (preset) {
    case 'confetti':
      return { ...BASE, preset, shape: 'paper', colors: ['#ff4d8d', '#ffd24d', '#4dd2ff', '#7cff6b', '#b18cff', '#ffffff'], rate: 90, burst: 120, speed: 6.5, spread: 0.45, gravity: 4.5, drag: 1.1, lifetime: 4, size: 0.13, spin: 1, wobble: 0.35, seed }
    case 'sparks':
      return { ...BASE, preset, shape: 'streak', colors: ['#ffd27a', '#ffae3d', '#fff1c9'], rate: 160, speed: 5, spread: 0.7, gravity: 6, drag: 0.8, lifetime: 1.1, size: 0.06, sizeVariation: 0.6, spin: 0, additive: true, area: 0.1, seed }
    case 'snow':
      return { ...BASE, preset, shape: 'dot', colors: ['#ffffff', '#e6f0ff'], rate: 70, speed: 0.15, spread: 1, gravity: 0.55, drag: 2, lifetime: 9, size: 0.07, sizeVariation: 0.7, area: 14, spin: 0, wobble: 0.6, seed }
    case 'dust':
      return { ...BASE, preset, shape: 'dot', colors: ['#fff3d6', '#ffd9a8', '#ffffff'], rate: 30, speed: 0.12, spread: 1, gravity: -0.03, drag: 0.5, lifetime: 7, size: 0.05, sizeVariation: 0.8, area: 10, spin: 0, wobble: 0.4, additive: true, seed }
    case 'bubbles':
      return { ...BASE, preset, shape: 'ring', colors: ['#bfefff', '#ffffff', '#d9c8ff'], rate: 14, speed: 0.6, spread: 0.25, gravity: -0.9, drag: 0.6, lifetime: 5, size: 0.22, sizeVariation: 0.7, area: 3, spin: 0, wobble: 0.5, seed }
    case 'hearts':
      return { ...BASE, preset, shape: 'heart', colors: ['#ff4d8d', '#ff7aa8', '#ff2e63'], rate: 10, speed: 1.2, spread: 0.3, gravity: -0.6, drag: 0.4, lifetime: 4, size: 0.22, sizeVariation: 0.5, area: 1.5, spin: 0.25, wobble: 0.6, seed }
  }
}

/** Most particles alive at once; more would slow the view to a crawl. */
export const MAX_PARTICLES = 6000

/** A fast, well-mixed hash of two integers to 0..1. */
export function hash01(seed: number, i: number, salt: number): number {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul((i | 0) + 0x632be5ab, 0x85ebca77) ^ Math.imul(salt + 0x27d4eb2f, 0xc2b2ae3d)) >>> 0
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Particles alive at one moment, packed for the GPU. */
export interface ParticleFrame {
  count: number
  /** x, y, z per particle, in the emitter's own space. */
  pos: Float32Array
  /** Velocity, for stretching sparks along their motion. */
  vel: Float32Array
  /** Color index into the palette, size, opacity, turn angle, tumble (-1..1). */
  color: Uint8Array
  size: Float32Array
  alpha: Float32Array
  angle: Float32Array
  tumble: Float32Array
}

export function emptyFrame(cap: number): ParticleFrame {
  return { count: 0, pos: new Float32Array(cap * 3), vel: new Float32Array(cap * 3), color: new Uint8Array(cap), size: new Float32Array(cap), alpha: new Float32Array(cap), angle: new Float32Array(cap), tumble: new Float32Array(cap) }
}

/** How many particles can be alive at once with these settings (a buffer this big always fits). */
export function capacity(e: EmitterSettings): number {
  return Math.min(MAX_PARTICLES, Math.ceil(Math.max(0, e.rate) * Math.max(0.05, e.lifetime)) + Math.max(0, Math.round(e.burst)) + 2)
}

/** Distance travelled after `a` seconds with starting speed v, constant pull g and drag k. */
function travel(v: number, g: number, k: number, a: number): number {
  if (k < 1e-4) return v * a + 0.5 * g * a * a
  const e = Math.exp(-k * a)
  // Speed relaxes from v toward the terminal speed g/k.
  return (g / k) * a + (v - g / k) * (1 - e) / k
}
function speedAt(v: number, g: number, k: number, a: number): number {
  if (k < 1e-4) return v + g * a
  return g / k + (v - g / k) * Math.exp(-k * a)
}

/**
 * Fills `out` with the particles alive at time t (seconds on the timeline). `duration` is the video
 * length, used when `end` is 0. Returns the same frame object.
 */
export function particlesAt(e: EmitterSettings, t: number, duration: number, out: ParticleFrame = emptyFrame(capacity(e))): ParticleFrame {
  const cap = out.size.length
  const life = Math.max(0.05, e.lifetime)
  const rate = Math.max(0, e.rate)
  const start = Math.max(0, e.start)
  const end = e.end > start ? e.end : Math.max(start, duration) + life
  const burst = Math.max(0, Math.round(e.burst))
  const seed = Math.round(e.seed) || 1
  const k = Math.max(0, e.drag)
  const spreadAngle = Math.min(1, Math.max(0, e.spread)) * Math.PI
  let n = 0
  const emit = (i: number, born: number): void => {
    if (n >= cap) return
    const age = t - born
    if (age < 0 || age > life) return
    const r = (salt: number): number => hash01(seed, i, salt)
    // Start somewhere in the emitter's area (a flat square for the wide presets).
    const ax = (r(1) - 0.5) * e.area, az = (r(2) - 0.5) * e.area, ay = (r(3) - 0.5) * Math.min(e.area, 0.3)
    // Direction: within a cone around +Y.
    const theta = Math.acos(1 - r(4) * (1 - Math.cos(spreadAngle)))
    const phi = r(5) * Math.PI * 2
    const dx = Math.sin(theta) * Math.cos(phi), dy = Math.cos(theta), dz = Math.sin(theta) * Math.sin(phi)
    const v = e.speed * (0.55 + 0.9 * r(6))
    const along = travel(v, 0, k, age)
    const fall = travel(0, -e.gravity, k, age)
    const drift = travel(0, e.wind, k, age)
    const wob = e.wobble * 0.6 * Math.sin(age * (1.3 + r(7) * 1.7) + r(8) * 6.283)
    const wob2 = e.wobble * 0.4 * Math.cos(age * (1.1 + r(9) * 1.3) + r(10) * 6.283)
    const o = n * 3
    out.pos[o] = ax + dx * along + drift + wob
    out.pos[o + 1] = ay + dy * along + fall
    out.pos[o + 2] = az + dz * along + wob2
    const sv = speedAt(v, 0, k, age)
    out.vel[o] = dx * sv + speedAt(0, e.wind, k, age)
    out.vel[o + 1] = dy * sv + speedAt(0, -e.gravity, k, age)
    out.vel[o + 2] = dz * sv
    out.color[n] = Math.floor(r(11) * Math.max(1, e.colors.length)) % Math.max(1, e.colors.length)
    out.size[n] = e.size * (1 - e.sizeVariation * 0.8 * r(12))
    // Fade in quickly and out over the last third of life.
    const u = age / life
    out.alpha[n] = Math.min(1, u / 0.06) * Math.min(1, (1 - u) / 0.3)
    const spinRate = (r(13) - 0.5) * 12 * e.spin
    out.angle[n] = r(14) * 6.283 + spinRate * age
    out.tumble[n] = e.spin > 0 ? Math.cos(r(15) * 6.283 + age * (3 + r(16) * 7) * e.spin) : 1
    n++
  }
  // The burst: all born at the start.
  for (let i = 0; i < burst; i++) emit(-1 - i, start)
  if (rate > 0) {
    // Particle i is born at start + i / rate; only those born within the last lifetime are alive.
    const first = Math.max(0, Math.ceil((t - life - start) * rate))
    const last = Math.min(Math.floor((Math.min(t, end) - start) * rate), Math.floor((end - start) * rate))
    // Newest first, so if the cap is hit it is the oldest (nearly faded) ones that are left out.
    for (let i = last; i >= first && n < cap; i--) emit(i, start + i / rate)
  }
  out.count = n
  return out
}

/** Settings from a file, with anything missing filled in from its preset. */
export function normalizeEmitter(e: Partial<EmitterSettings> & { preset?: EmitterPreset }): EmitterSettings {
  const base = emitterPreset(e.preset ?? 'confetti')
  const out = { ...base, ...e } as EmitterSettings
  if (!Array.isArray(out.colors) || out.colors.length === 0) out.colors = base.colors
  return out
}
