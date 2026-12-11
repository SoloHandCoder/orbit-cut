import { shiftColor } from './color'
import { makeEvaluator, NODE_SPECS, toColor, toNum, truthy, type SimState, type Val } from './graph'
import type { GNode, GNodeType, NodeGraph, Variable } from './types'

/**
 * Runs event scripts. Events and variables have memory, so the state at time t is found by running
 * every frame from 0s up to t, at the project's frame rate. That keeps scrubbing, playback and export
 * frame-for-frame identical. Snapshots along the way make jumping backwards cheap.
 */

export interface SimInput {
  objects: { id: string; visible: boolean; graph: NodeGraph }[]
  variables?: Variable[]
  fps: number
}

const EVENT_ORDER: Partial<Record<GNodeType, number>> = { onStart: 0, atTime: 1, everySeconds: 2, whenTrue: 3, everyFrame: 4 }
/** Most actions one frame may run, so a runaway Repeat can't freeze the app. */
const STEP_BUDGET = 5000
const SNAPSHOT_EVERY = 240

export const hasEvents = (input: SimInput): boolean =>
  input.objects.some((o) => !o.graph.disabled && o.graph.nodes.some((n) => n.type in EVENT_ORDER))

export function initialState(input: SimInput): SimState {
  const vars: Record<string, Val> = {}
  for (const v of input.variables ?? []) vars[v.id] = v.type === 'color' ? toColor(v.initial, '#ffffff') : toNum(v.initial)
  return { vars, visible: {}, cond: {} }
}

const clone = (s: SimState): SimState => ({ vars: { ...s.vars }, visible: { ...s.visible }, cond: { ...s.cond } })

interface Prepared {
  input: SimInput
  varType: Map<string, Variable['type']>
  baseVisible: Map<string, boolean>
  /** Per object: its event blocks in firing order, and its outgoing do-next wires. */
  scripts: { id: string; graph: NodeGraph; events: GNode[]; next: Map<string, string[]>; byId: Map<string, GNode> }[]
}

function prepare(input: SimInput): Prepared {
  const scripts = input.objects
    .filter((o) => !o.graph.disabled)
    .map((o) => {
      const byId = new Map(o.graph.nodes.map((n) => [n.id, n]))
      const next = new Map<string, string[]>()
      for (const e of o.graph.edges) {
        const src = byId.get(e.source)
        if (!src || !NODE_SPECS[src.type]?.flowOuts?.includes(String(e.sourceHandle))) continue
        const key = `${e.source}:${e.sourceHandle}`
        next.set(key, [...(next.get(key) ?? []), e.target])
      }
      const events = o.graph.nodes
        .filter((n) => n.type in EVENT_ORDER)
        .sort((a, b) => EVENT_ORDER[a.type]! - EVENT_ORDER[b.type]!)
      return { id: o.id, graph: o.graph, events, next, byId }
    })
    .filter((s) => s.events.length > 0)
  return {
    input,
    varType: new Map((input.variables ?? []).map((v) => [v.id, v.type])),
    baseVisible: new Map(input.objects.map((o) => [o.id, o.visible])),
    scripts
  }
}

/** Advances `state` (in place) by running everything that fires on frame `tick`. */
function step(p: Prepared, state: SimState, tick: number): void {
  const fps = p.input.fps
  const time = tick / fps
  const prev = (tick - 1) / fps
  const eps = 1e-6
  for (const sc of p.scripts) {
    let budget = STEP_BUDGET
    const read = (node: GNode, h: string): Val | undefined => makeEvaluator(sc.graph, time, { state, fps }).input(node, h)
    const arg = (node: GNode, h: string, d: number): number => {
      const v = read(node, h)
      return v !== undefined ? toNum(v, d) : toNum(node.data[h] as Val, d)
    }
    const follow = (id: string, handle: string): void => {
      for (const t of sc.next.get(`${id}:${handle}`) ?? []) run(t)
    }
    const run = (id: string): void => {
      if (--budget < 0) return
      const n = sc.byId.get(id)
      if (!n || !NODE_SPECS[n.type]?.flowIn) return
      const d = n.data
      const v = String(d.var ?? '')
      const type = p.varType.get(v)
      switch (n.type) {
        case 'setVar':
          if (type === 'bool') state.vars[v] = truthy(read(n, 'value') ?? (d.value as Val)) ? 1 : 0
          else if (type === 'number') state.vars[v] = arg(n, 'value', 0)
          break
        case 'changeVar':
          if (type === 'number') state.vars[v] = toNum(state.vars[v]) + arg(n, 'by', 1)
          break
        case 'toggleVar':
          if (type === 'bool') state.vars[v] = truthy(state.vars[v]) ? 0 : 1
          break
        case 'setColorVar':
          if (type === 'color') state.vars[v] = toColor(read(n, 'color') ?? d.color, '#ffffff')
          break
        case 'shiftColor':
          if (type === 'color') state.vars[v] = shiftColor(toColor(state.vars[v]), toNum(d.hue as Val, 30), toNum(d.light as Val, 0) / 100)
          break
        case 'setVisible': {
          const target = !d.obj || d.obj === 'self' ? sc.id : String(d.obj)
          if (!p.baseVisible.has(target)) break
          const cur = state.visible[target] ?? p.baseVisible.get(target)!
          state.visible[target] = d.mode === 'show' ? true : d.mode === 'toggle' ? !cur : false
          break
        }
        case 'ifGate':
          follow(id, truthy(read(n, 'cond')) ? 'true' : 'false')
          return
        case 'repeat': {
          const times = Math.min(1000, Math.max(0, Math.floor(toNum(d.times as Val, 3))))
          for (let i = 0; i < times && budget > 0; i++) follow(id, 'loop')
          break
        }
      }
      follow(id, 'then')
    }

    for (const ev of sc.events) {
      let fire = false
      switch (ev.type) {
        case 'onStart': fire = tick === 0; break
        case 'everyFrame': fire = true; break
        case 'everySeconds': {
          const s = Math.max(1 / fps, toNum(ev.data.seconds as Val, 1))
          fire = tick > 0 && Math.floor(time / s + eps) > Math.floor(prev / s + eps)
          break
        }
        case 'atTime': {
          const at = Math.max(0, toNum(ev.data.time as Val, 2))
          fire = tick === 0 ? at <= eps : prev < at - eps && at <= time + eps
          break
        }
        case 'whenTrue': {
          const now = truthy(read(ev, 'cond'))
          fire = now && !state.cond[ev.id]
          state.cond[ev.id] = now
          break
        }
      }
      if (fire) follow(ev.id, 'then')
    }
  }
}

const tickOf = (t: number, fps: number): number => Math.max(0, Math.floor(t * fps + 1e-6))

/** The script state at time t, computed from scratch (used by tests; the app uses simAt). */
export function simulate(input: SimInput, t: number): SimState {
  const s = initialState(input)
  if (!hasEvents(input)) return s
  const p = prepare(input)
  const end = tickOf(t, input.fps)
  for (let k = 0; k <= end; k++) step(p, s, k)
  return s
}

// ---- Cached runtime for the app: one current scene at a time.

let current: SimInput = { objects: [], fps: 30 }
let signature = ''
let prepared: Prepared | null = null
let base: SimState = initialState(current)
let snapshots = new Map<number, SimState>()
let last: { tick: number; state: SimState } | null = null
let lastAsked: { t: number; state: SimState } | null = null

/** What makes two inputs behave the same (block positions don't matter). */
function sign(input: SimInput): string {
  return JSON.stringify([
    input.fps,
    input.variables ?? [],
    input.objects.map((o) => [o.id, o.visible, o.graph.disabled ?? false, o.graph.nodes.map((n) => [n.id, n.type, n.data]), o.graph.edges])
  ])
}

/** Tells the runtime about the scene. Cheap to call often: nothing resets unless the scripts changed. */
export function setSimInput(input: SimInput): void {
  if (input === current) return
  const sig = sign(input)
  current = input
  if (sig === signature) return
  signature = sig
  base = initialState(input)
  prepared = hasEvents(input) ? prepare(input) : null
  snapshots = new Map()
  last = null
  lastAsked = null
}

export const simFps = (): number => current.fps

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
  const work = clone(state)
  for (let k = from + 1; k <= target; k++) {
    step(prepared, work, k)
    if (k % SNAPSHOT_EVERY === 0 && !snapshots.has(k)) snapshots.set(k, clone(work))
  }
  last = { tick: target, state: work }
  lastAsked = { t, state: work }
  return work
}
