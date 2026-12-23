import { mixColors, shiftColor } from './color'
import {
  beatsUpTo, coerce, easeValue, makeEvaluator, MOTION_TARGETS, NODE_SPECS, objVal, setBeatTimes, toColor, toNum, toObj, toText, toVec, truthy, waveValue,
  type MotionKind, type Val, type World
} from './graph'
import { sampleTrack } from './tracks'
import { ANIM_PROPS, type AnimProp, type GNode, type GNodeType, type Resolved, type Script, type Tracks, type Variable, type VarType } from './types'

/**
 * Runs scripts. Events, waits and variables have memory, so the state at time t is found by running
 * every frame from 0s up to t, at the project's frame rate. That keeps scrubbing, playback and export
 * frame-for-frame identical. Snapshots along the way make jumping backwards cheap.
 */

/** What the runtime needs to know about each object. */
export interface SimObject {
  id: string
  name: string
  visible: boolean
  color: string
  text?: string
  base: Record<AnimProp, number>
  tracks: Tracks
}

export interface SimInput {
  objects: SimObject[]
  scripts: Script[]
  variables?: Variable[]
  fps: number
  /** Beat times of the music on the timeline, for On beat and the beat blocks. */
  beats?: number[]
}

export interface Motion { kind: MotionKind; amount: number; speed: number; start: number }
/** A smooth change from Glide…: `p` goes from `from` to `to` between `start` and `start + dur` seconds. */
export interface Tween { p: AnimProp; from: number; to: number; start: number; dur: number; ease: string }
export interface ColorTween { from: string; to: string; start: number; dur: number; ease: string }

/** What scripts have done to one object (or clone). */
export interface ObjState {
  /** Values set outright; keyframes are ignored for these. */
  set: Partial<Record<AnimProp, number>>
  /** Added up by Move by, Turn by, Change size by… */
  add: Partial<Record<AnimProp, number>>
  /** Replaced each time by Offset property. */
  off: Partial<Record<AnimProp, number>>
  motions: Motion[]
  visible?: boolean
  color?: string
  text?: string
  /** An image id, or '' for no texture. */
  texture?: string
  textureTiles?: number
  /** Glides in progress (or finished: `set` then holds where they ended). */
  tweens?: Tween[]
  colorTween?: ColorTween
}

export interface SimState {
  vars: Record<string, Val>
  obj: Record<string, ObjState>
  /** Last result of each "When it becomes true" check. */
  cond: Record<string, boolean>
  /** Clones alive right now: clone id → original's id. */
  clones: Record<string, string>
  /** Every clone made so far, in order, so the scene can keep a mesh ready for each. */
  ever: { id: string; of: string }[]
  /** The clone each Clone block made most recently. */
  made: Record<string, string>
  /** The newest clone. */
  last: string
  /**
   * Chains paused by Wait: carry on from block `n` of script `s` at frame `tick`.
   * With `until`, the block is checked again on every frame from `tick` on (Wait until and the
   * frame-by-frame repeats); `end` is the last frame of a Repeat for.
   */
  pending: { s: string; n: string; tick: number; until?: 'wait' | 'repeat' | 'while' | 'for'; end?: number }[]
  /** Which round each For each clone block is on. */
  loop: Record<string, number>
  /** When each stopwatch was last reset, by lower-case name. */
  timers: Record<string, number>
  /** Blocks that ran (or events that fired) on the latest frame, for highlighting in the scripting window. */
  ran: string[]
}

const EVENT_ORDER: Partial<Record<GNodeType, number>> = { onStart: 0, atTime: 1, everySeconds: 2, onBeat: 3, whenTrue: 4, everyFrame: 5 }
/** Most blocks one frame may run, so a runaway Repeat can't freeze the app. */
const STEP_BUDGET = 5000
/** How deep one chain may go within a frame (each block run inside the one before it). */
const MAX_DEPTH = 600
const SNAPSHOT_EVERY = 240
export const MAX_CLONES = 200
const SCALE: AnimProp[] = ['sx', 'sy', 'sz']
const POS: AnimProp[] = ['px', 'py', 'pz']
const ROT: AnimProp[] = ['rx', 'ry', 'rz']

/** A clone's id is its original's id, a tilde and a number. */
export const cloneOf = (id: string): string => id.split('~')[0]
export const isCloneId = (id: string): boolean => id.includes('~')

export const scriptHasEvents = (s: Script): boolean => !s.disabled && s.nodes.some((n) => n.type in EVENT_ORDER || n.type === 'onMessage')
export const hasEvents = (input: SimInput): boolean => input.scripts.some(scriptHasEvents)

export function initialVar(v: Variable): Val {
  if (v.type === 'object') return objVal(String(v.initial ?? ''))
  if (v.type === 'vector') return toVec(v.initial as Val)
  return coerce(v.initial as Val, v.type)
}

export function initialState(input: Pick<SimInput, 'variables'>): SimState {
  const vars: Record<string, Val> = {}
  for (const v of input.variables ?? []) vars[v.id] = initialVar(v)
  return { vars, obj: {}, cond: {}, clones: {}, ever: [], made: {}, last: '', pending: [], loop: {}, timers: {}, ran: [] }
}

const cloneState = (s: SimState): SimState => structuredClone(s)

/** Offsets that an object's running motions add at time t. */
function motionOffsets(motions: Motion[], t: number): Partial<Record<AnimProp, number>> {
  const out: Partial<Record<AnimProp, number>> = {}
  const AMP = new Set(['amp', 'amount', 'radius', 'height'])
  for (const m of motions) {
    const p = (k: string, d: number): number => d * (AMP.has(k) ? m.amount : m.speed)
    for (const [handle, prop] of MOTION_TARGETS[m.kind]) {
      const v = waveValue(m.kind, p, t - m.start, handle)
      for (const q of prop === 'scale' ? SCALE : [prop]) out[q] = (out[q] ?? 0) + v
    }
  }
  return out
}

/**
 * An object (or clone) at time t: its keyframes, then what scripts did to it.
 * `obj` is the original for a clone; `id` says which one to read script changes for.
 */
export function resolveObject(obj: Pick<SimObject, 'visible' | 'base' | 'tracks'>, id: string, state: SimState, t: number, withMotions = true): Resolved {
  const r = { visible: obj.visible } as Resolved
  for (const p of ANIM_PROPS) r[p] = sampleTrack(obj.tracks[p], t, obj.base[p])
  const st = state.obj[id]
  if (st) {
    const mo = withMotions && st.motions.length ? motionOffsets(st.motions, t) : null
    for (const p of ANIM_PROPS) {
      const set = st.set[p]
      if (set !== undefined) r[p] = set
    }
    if (st.tweens) for (const tw of st.tweens) if (t < tw.start + tw.dur) r[tw.p] = tw.from + (tw.to - tw.from) * easeValue(tw.ease, (t - tw.start) / tw.dur)
    for (const p of ANIM_PROPS) r[p] += (st.add[p] ?? 0) + (st.off[p] ?? 0) + (mo?.[p] ?? 0)
    if (st.visible !== undefined) r.visible = st.visible
    if (st.color) r.color = st.color
    const ct = st.colorTween
    if (ct && t < ct.start + ct.dur) r.color = mixColors(ct.from, ct.to, easeValue(ct.ease, (t - ct.start) / ct.dur))
    if (st.text !== undefined) r.text = st.text
    if (st.texture !== undefined) {
      r.texture = st.texture
      r.textureTiles = st.textureTiles ?? 1
    }
  }
  if (isCloneId(id) && !(id in state.clones)) r.visible = false
  return r
}

interface Prepared {
  input: SimInput
  objects: Map<string, SimObject>
  varType: Map<string, VarType>
  /** Per script: its event blocks in firing order, and where each arrow leads. */
  scripts: Map<string, { script: Script; events: GNode[]; next: Map<string, string[]>; byId: Map<string, GNode> }>
  /** "When I get a message" blocks by message, lower case. */
  listeners: Map<string, { s: string; n: string }[]>
}

function prepare(input: SimInput): Prepared {
  const scripts: Prepared['scripts'] = new Map()
  const listeners: Prepared['listeners'] = new Map()
  for (const script of input.scripts) {
    if (script.disabled) continue
    const byId = new Map(script.nodes.map((n) => [n.id, n]))
    const next = new Map<string, string[]>()
    for (const e of script.edges) {
      const src = byId.get(e.source)
      if (!src || !NODE_SPECS[src.type]?.flowOuts?.some((f) => f.id === e.sourceHandle) || e.targetHandle !== 'run') continue
      const key = `${e.source}:${e.sourceHandle}`
      next.set(key, [...(next.get(key) ?? []), e.target])
    }
    const events = script.nodes
      .filter((n) => n.type in EVENT_ORDER)
      .sort((a, b) => EVENT_ORDER[a.type]! - EVENT_ORDER[b.type]!)
    for (const n of script.nodes) {
      if (n.type !== 'onMessage') continue
      const key = String(n.data.message ?? '').trim().toLowerCase()
      listeners.set(key, [...(listeners.get(key) ?? []), { s: script.id, n: n.id }])
    }
    scripts.set(script.id, { script, events, next, byId })
  }
  return {
    input,
    objects: new Map(input.objects.map((o) => [o.id, o])),
    varType: new Map((input.variables ?? []).map((v) => [v.id, v.type])),
    scripts,
    listeners
  }
}

/** The object behind an id: the object itself, or a clone's original. */
const baseOf = (p: Prepared, id: string): SimObject | undefined => p.objects.get(id) ?? (isCloneId(id) ? p.objects.get(cloneOf(id)) : undefined)

function makeWorld(p: Prepared, state: SimState, time: number): World {
  return {
    vars: state.vars,
    resolve: (id) => {
      const o = baseOf(p, id)
      if (!o) return null
      const r = resolveObject(o, id, state, time)
      r.color ??= o.color
      r.text ??= o.text
      return r
    },
    name: (id) => {
      const o = baseOf(p, id)
      return !o ? '' : isCloneId(id) ? `${o.name} copy ${id.split('~')[1]}` : o.name
    },
    lastClone: state.last,
    made: state.made,
    loop: state.loop,
    timers: state.timers,
    clones: state.clones
  }
}

const freshObj = (): ObjState => ({ set: {}, add: {}, off: {}, motions: [] })

/**
 * Rotation (degrees, applied X then Y then Z as in the 3D view) that turns an object's front (+Z) to
 * face the unit direction (x, y, z), staying upright.
 */
export function lookAngles(x: number, y: number, z: number): [number, number, number] {
  const c = (z >= 0 ? 1 : -1) * Math.sqrt(Math.max(0, 1 - x * x))
  const deg = 180 / Math.PI
  if (Math.abs(c) < 1e-9) return [0, (x > 0 ? 90 : -90), 0]
  return [Math.atan2(-y / c, z / c) * deg, Math.atan2(x, c) * deg, 0]
}

/** Advances `state` (in place) by running everything that happens on frame `tick`. */
function step(p: Prepared, state: SimState, tick: number): void {
  const fps = p.input.fps
  const time = tick / fps
  const prev = (tick - 1) / fps
  const eps = 1e-6
  const world = makeWorld(p, state, time)
  let budget = STEP_BUDGET
  state.ran = []

  const objState = (id: string): ObjState => (state.obj[id] ??= freshObj())
  const exists = (id: string): boolean => !!id && (p.objects.has(id) || id in state.clones)

  const follow = (sid: string, id: string, handle: string): void => {
    const sc = p.scripts.get(sid)
    for (const t of sc?.next.get(`${id}:${handle}`) ?? []) run(sid, t)
  }

  /** Whether a frame-by-frame repeat has finished on this frame. */
  const loopDone = (kind: 'repeat' | 'while' | 'for', arg: (k: string) => Val, end: number | undefined): boolean =>
    kind === 'repeat' ? truthy(arg('cond')) : kind === 'while' ? !truthy(arg('cond')) : tick > (end ?? -1)

  let depth = 0
  const run = (sid: string, id: string): void => {
    // Chains that loop back on themselves within one frame stop here instead of running forever.
    if (--budget < 0 || depth > MAX_DEPTH) return
    depth++
    try {
      runBlock(sid, id)
    } finally {
      depth--
    }
  }
  const runBlock = (sid: string, id: string): void => {
    const sc = p.scripts.get(sid)
    const node = sc?.byId.get(id)
    if (!sc || !node || !NODE_SPECS[node.type]?.flowIn) return
    state.ran.push(id)
    const E = makeEvaluator(sc.script, time, world, fps)
    const arg = (k: string): Val => E.arg(node, k)
    const num = (k: string): number => toNum(arg(k))
    const d = node.data
    const target = toObj(arg('obj'))
    const per = d.per === 'second' ? 1 / fps : 1
    const addTo = (props: AnimProp[], v: number[]): void => {
      if (!exists(target)) return
      const st = objState(target)
      props.forEach((q, i) => (st.add[q] = (st.add[q] ?? 0) + v[i] * per))
    }
    const setTo = (props: AnimProp[], v: number[]): void => {
      if (!exists(target)) return
      const st = objState(target)
      props.forEach((q, i) => {
        st.set[q] = v[i]
        st.add[q] = 0
      })
      if (st.tweens) st.tweens = st.tweens.filter((tw) => !props.includes(tw.p))
    }
    /** Starts a glide of `props` to `v`; returns how many frames it takes (0: it jumped there). */
    const glide = (props: AnimProp[], v: number[], seconds: number): number => {
      if (!exists(target) || !props.length) return 0
      const frames = Math.round(seconds * fps)
      if (frames <= 0) {
        setTo(props, v)
        return 0
      }
      const st = objState(target)
      const now = resolveObject(baseOf(p, target)!, target, state, time, false)
      const dur = frames / fps
      const ease = String(d.ease ?? 'smooth')
      const rest = (st.tweens ?? []).filter((tw) => !props.includes(tw.p) && time < tw.start + tw.dur)
      st.tweens = [...rest, ...props.map((q, i) => ({ p: q, from: now[q] - (st.off[q] ?? 0), to: v[i], start: time, dur, ease }))]
      props.forEach((q, i) => {
        st.set[q] = v[i]
        st.add[q] = 0
      })
      return frames
    }
    /** Glides pause the chain until they finish, then carry on. */
    const afterGlide = (frames: number): boolean => {
      if (frames <= 0) return false
      state.pending.push({ s: sid, n: id, tick: tick + frames })
      return true
    }
    const propList = (prop: string): AnimProp[] => (prop === 'scale' ? SCALE : (ANIM_PROPS as readonly string[]).includes(prop) ? [prop as AnimProp] : [])
    const v = String(d.var ?? '')
    const type = p.varType.get(v)

    switch (node.type) {
      // variables
      case 'setVar':
        if (type) state.vars[v] = coerce(arg('value'), type)
        break
      case 'changeVar': {
        if (!type) break
        const by = arg('by')
        if (type === 'number') state.vars[v] = toNum(state.vars[v]) + toNum(by)
        else if (type === 'vector') {
          const a = toVec(state.vars[v]), b = toVec(by)
          state.vars[v] = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
        } else if (type === 'text') state.vars[v] = toText(state.vars[v]) + toText(by, world.name)
        break
      }
      case 'toggleVar':
        if (type === 'bool') state.vars[v] = truthy(state.vars[v]) ? 0 : 1
        break
      case 'shiftColor':
        if (type === 'color') state.vars[v] = shiftColor(toColor(state.vars[v]), num('hue'), num('light') / 100)
        break

      // objects
      case 'setVisible': {
        if (!exists(target)) break
        const st = objState(target)
        const cur = st.visible ?? baseOf(p, target)!.visible
        st.visible = d.mode === 'show' ? true : d.mode === 'toggle' ? !cur : false
        break
      }
      case 'showIf':
        if (exists(target)) objState(target).visible = truthy(arg('show'))
        break
      case 'setColor':
        if (exists(target)) objState(target).color = toColor(arg('color'), '#ffffff')
        break
      case 'setTexture':
        if (exists(target)) {
          const os = objState(target)
          os.texture = String(arg('image') ?? '')
          os.textureTiles = Math.max(0.01, num('tiles') || 1)
        }
        break
      case 'setText':
        if (exists(target)) objState(target).text = toText(arg('text'), world.name)
        break
      case 'moveTo': setTo(POS, toVec(arg('to'))); break
      case 'moveBy': addTo(POS, toVec(arg('by'))); break
      case 'turnTo': setTo(ROT, toVec(arg('to'))); break
      case 'turnBy': addTo(ROT, toVec(arg('by'))); break
      case 'setSize': { const s = num('size'); setTo(SCALE, [s, s, s]); break }
      case 'changeSize': { const s = num('by'); addTo(SCALE, [s, s, s]); break }
      case 'setProp': { const ps = propList(String(d.prop)); setTo(ps, ps.map(() => num('value'))); break }
      case 'changeProp': { const ps = propList(String(d.prop)); addTo(ps, ps.map(() => num('by'))); break }
      case 'offsetProp':
        if (exists(target)) for (const q of propList(String(d.prop))) objState(target).off[q] = num('value')
        break
      case 'startMotion': {
        if (!exists(target)) break
        const kind = String(d.motion ?? 'spin') as MotionKind
        if (!MOTION_TARGETS[kind]) break
        const st = objState(target)
        st.motions = [...st.motions.filter((m) => m.kind !== kind), { kind, amount: num('amount'), speed: num('speed'), start: time }]
        break
      }
      case 'stopMotion': {
        if (!exists(target)) break
        // Keep the object where the motions left it.
        const st = objState(target)
        const mo = motionOffsets(st.motions, time)
        for (const [q, x] of Object.entries(mo) as [AnimProp, number][]) st.add[q] = (st.add[q] ?? 0) + x
        st.motions = []
        break
      }
      case 'clone': {
        const src = target
        const base = src ? baseOf(p, src) : undefined
        if (!base || !exists(src) || state.ever.length >= MAX_CLONES) break
        const root = cloneOf(src)
        const id = `${root}~${state.ever.length + 1}`
        // The copy starts exactly where the original is now, and stays there unless moved.
        const now = resolveObject(base, src, state, time, false)
        const from = state.obj[src]
        const st: ObjState = { set: {}, add: {}, off: {}, motions: from ? structuredClone(from.motions) : [] }
        for (const q of ANIM_PROPS) st.set[q] = now[q]
        st.visible = now.visible
        if (from?.color) st.color = from.color
        if (from?.text !== undefined) st.text = from.text
        if (from?.texture !== undefined) {
          st.texture = from.texture
          st.textureTiles = from.textureTiles
        }
        state.obj[id] = st
        state.clones[id] = root
        state.ever.push({ id, of: root })
        state.made[node.id] = id
        state.last = id
        world.lastClone = id
        break
      }
      case 'deleteClone':
        if (target in state.clones) delete state.clones[target]
        break
      case 'deleteAllClones': {
        const root = cloneOf(target)
        for (const [c, of] of Object.entries(state.clones)) if (of === root) delete state.clones[c]
        break
      }
      case 'forEachClone': {
        const root = cloneOf(target)
        const list = Object.keys(state.clones).filter((c) => state.clones[c] === root)
        list.forEach((c, i) => {
          if (budget <= 0) return
          state.made[node.id] = c
          state.loop[node.id] = i + 1
          follow(sid, id, 'loop')
        })
        break
      }

      // smooth changes
      case 'glideTo': if (afterGlide(glide(POS, toVec(arg('to')), num('seconds')))) return; break
      case 'glideTurn': if (afterGlide(glide(ROT, toVec(arg('to')), num('seconds')))) return; break
      case 'glideSize': { const s = num('size'); if (afterGlide(glide(SCALE, [s, s, s], num('seconds')))) return; break }
      case 'glideProp': { const ps = propList(String(d.prop)); if (afterGlide(glide(ps, ps.map(() => num('value')), num('seconds')))) return; break }
      case 'cameraZoom': if (afterGlide(glide(['fov'], [num('fov')], num('seconds')))) return; break
      case 'glideColor': {
        if (!exists(target)) break
        const st = objState(target)
        const to = toColor(arg('color'), '#ffffff')
        const frames = Math.round(num('seconds') * fps)
        if (frames > 0) {
          const from = world.resolve(target)?.color ?? '#ffffff'
          st.colorTween = { from, to, start: time, dur: frames / fps, ease: String(d.ease ?? 'smooth') }
        } else delete st.colorTween
        st.color = to
        if (afterGlide(frames)) return
        break
      }
      case 'lookAt': {
        const me = exists(target) ? world.resolve(target) : null
        if (!me) break
        const at = toVec(arg('at'))
        const dx = at[0] - me.px, dy = at[1] - me.py, dz = at[2] - me.pz
        const len = Math.hypot(dx, dy, dz)
        if (len < 1e-9) break
        setTo(ROT, d.how === 'side' ? [0, (Math.atan2(dx, dz) * 180) / Math.PI, 0] : lookAngles(dx / len, dy / len, dz / len))
        break
      }
      case 'cameraLookAt': setTo(['tx', 'ty', 'tz'], toVec(arg('at'))); break

      // timers
      case 'resetTimer': state.timers[String(d.name ?? '').trim().toLowerCase()] = time; break
      case 'resetObject':
        if (!exists(target)) break
        if (isCloneId(target)) state.obj[target] = { set: state.obj[target]?.set ?? {}, add: {}, off: {}, motions: [] }
        else delete state.obj[target]
        break

      // flow
      case 'ifGate':
        follow(sid, id, truthy(arg('cond')) ? 'true' : 'false')
        return
      case 'repeat': {
        const times = Math.min(1000, Math.max(0, Math.floor(num('times'))))
        for (let i = 0; i < times && budget > 0; i++) follow(sid, id, 'loop')
        break
      }
      case 'wait': {
        const frames = Math.round(num('seconds') * fps)
        if (frames <= 0) break
        state.pending.push({ s: sid, n: id, tick: tick + frames })
        return
      }
      case 'waitUntil':
        if (truthy(arg('cond'))) break
        state.pending.push({ s: sid, n: id, tick: tick + 1, until: 'wait' })
        return
      case 'repeatUntil':
      case 'repeatWhile':
      case 'repeatFor': {
        const kind = node.type === 'repeatUntil' ? 'repeat' : node.type === 'repeatWhile' ? 'while' : 'for'
        const end = kind === 'for' ? tick + Math.max(0, Math.round(num('seconds') * fps)) - 1 : undefined
        if (loopDone(kind, arg, end)) break
        follow(sid, id, 'loop')
        state.pending.push({ s: sid, n: id, tick: tick + 1, until: kind, end })
        return
      }
      case 'broadcast': {
        const key = String(d.message ?? '').trim().toLowerCase()
        for (const l of p.listeners.get(key) ?? []) {
          state.ran.push(l.n)
          follow(l.s, l.n, 'then')
        }
        break
      }
    }
    follow(sid, id, 'then')
  }

  // Chains that were waiting carry on first, in the order they paused.
  if (state.pending.length) {
    const due = state.pending.filter((x) => x.tick <= tick)
    if (due.length) {
      state.pending = state.pending.filter((x) => x.tick > tick)
      for (const x of due) {
        if (!x.until) {
          follow(x.s, x.n, 'then')
          continue
        }
        // Checked again this frame: carry on if it's done, otherwise keep waiting (or loop once more).
        const sc = p.scripts.get(x.s)
        const node = sc?.byId.get(x.n)
        if (!sc || !node) continue
        const E = makeEvaluator(sc.script, time, world, fps)
        const arg = (k: string): Val => E.arg(node, k)
        if (x.until === 'wait') {
          if (truthy(arg('cond'))) follow(x.s, x.n, 'then')
          else state.pending.push({ ...x, tick: tick + 1 })
        } else if (loopDone(x.until, arg, x.end)) follow(x.s, x.n, 'then')
        else {
          follow(x.s, x.n, 'loop')
          state.pending.push({ ...x, tick: tick + 1 })
        }
      }
    }
  }

  for (const [sid, sc] of p.scripts) {
    for (const ev of sc.events) {
      let fire = false
      switch (ev.type) {
        case 'onStart': fire = tick === 0; break
        case 'everyFrame': fire = true; break
        case 'everySeconds': {
          const E = makeEvaluator(sc.script, time, world, fps)
          const s = Math.max(1 / fps, toNum(E.arg(ev, 'seconds'), 1))
          fire = tick > 0 && Math.floor(time / s + eps) > Math.floor(prev / s + eps)
          break
        }
        case 'onBeat': {
          const every = Math.max(1, Math.round(toNum(makeEvaluator(sc.script, time, world, fps).arg(ev, 'every'), 1)))
          const before = tick === 0 ? 0 : beatsUpTo(prev), now = beatsUpTo(time)
          // Fires on beats 1, 1+every, 1+2·every… (counting from the first beat).
          for (let b = before + 1; b <= now; b++) if ((b - 1) % every === 0) fire = true
          break
        }
        case 'atTime': {
          const E = makeEvaluator(sc.script, time, world, fps)
          const at = Math.max(0, toNum(E.arg(ev, 'time'), 2))
          fire = tick === 0 ? at <= eps : prev < at - eps && at <= time + eps
          break
        }
        case 'whenTrue': {
          const now = truthy(makeEvaluator(sc.script, time, world, fps).arg(ev, 'cond'))
          fire = now && !state.cond[ev.id]
          state.cond[ev.id] = now
          break
        }
      }
      if (fire) {
        state.ran.push(ev.id)
        follow(sid, ev.id, 'then')
      }
    }
  }
}

const tickOf = (t: number, fps: number): number => Math.max(0, Math.floor(t * fps + 1e-6))

/** The script state at time t, computed from scratch (used by tests; the app uses simAt). */
export function simulate(input: SimInput, t: number): SimState {
  setBeatTimes(input.beats ?? [])
  const s = initialState(input)
  if (!hasEvents(input)) return s
  const p = prepare(input)
  const end = tickOf(t, input.fps)
  for (let k = 0; k <= end; k++) step(p, s, k)
  return s
}

/** A World for reading values outside the runtime (live values in the scripting window). */
export function worldAt(input: SimInput, state: SimState, t: number): World {
  return makeWorld(prepare(input), state, t)
}

// ---- Cached runtime for the app: one current scene at a time.

let current: SimInput = { objects: [], scripts: [], fps: 30 }
let signature = ''
let prepared: Prepared | null = null
let base: SimState = initialState(current)
let snapshots = new Map<number, SimState>()
let last: { tick: number; state: SimState } | null = null
let lastAsked: { t: number; state: SimState } | null = null

/** What makes two inputs behave the same (block positions don't matter). */
function sign(input: SimInput): string {
  if (!hasEvents(input)) return JSON.stringify(['none', input.variables ?? []])
  return JSON.stringify([
    input.fps,
    input.beats ?? [],
    input.variables ?? [],
    input.objects.map((o) => [o.id, o.name, o.visible, o.color, o.text, o.base, o.tracks]),
    input.scripts.map((s) => [s.id, s.disabled ?? false, s.nodes.map((n) => [n.id, n.type, n.data]), s.edges.map((e) => [e.source, e.sourceHandle, e.target, e.targetHandle])])
  ])
}

/** Tells the runtime about the scene. Cheap to call often: nothing resets unless something that matters changed. */
export function setSimInput(input: SimInput): void {
  if (input === current) return
  setBeatTimes(input.beats ?? [])
  const sig = sign(input)
  current = input
  if (sig === signature) {
    if (prepared) prepared = { ...prepared, input, objects: new Map(input.objects.map((o) => [o.id, o])) }
    return
  }
  signature = sig
  base = initialState(input)
  prepared = hasEvents(input) ? prepare(input) : null
  snapshots = new Map()
  last = null
  lastAsked = null
}

export const simFps = (): number => current.fps
export const simInput = (): SimInput => current

/** Script state at time t for the current scene. */
export function simAt(t: number): SimState {
  if (lastAsked && lastAsked.t === t) return lastAsked.state
  if (!prepared) return base
  const target = tickOf(t, current.fps)
  // Start from the latest known state at or before the target.
  let from = -1
  let state: SimState = base
  if (last && last.tick <= target) {
    from = last.tick
    state = last.state
  }
  const snap = Math.floor(target / SNAPSHOT_EVERY) * SNAPSHOT_EVERY
  for (let k = snap; k > from; k -= SNAPSHOT_EVERY) {
    const s = snapshots.get(k)
    if (s) {
      from = k
      state = s
      break
    }
  }
  if (from === target) {
    lastAsked = { t, state }
    return state
  }
  const work = cloneState(state)
  for (let k = from + 1; k <= target; k++) {
    step(prepared, work, k)
    if (k % SNAPSHOT_EVERY === 0 && !snapshots.has(k)) snapshots.set(k, cloneState(work))
  }
  last = { tick: target, state: work }
  lastAsked = { t, state: work }
  return work
}

/** Every clone the scripts make up to time t (alive or not), so the scene can keep a mesh ready for each. */
export const clonesUpTo = (t: number): { id: string; of: string }[] => simAt(t).ever
