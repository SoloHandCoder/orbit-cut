import type { GNode, GNodeType, NodeGraph, OutputTarget } from './types'

export interface NodeSpec {
  label: string
  inputs: string[]
  outputs: string[]
  /** Editable number/string fields with defaults. */
  fields: Record<string, number | string>
  help: string
}

export const NODE_SPECS: Record<GNodeType, NodeSpec> = {
  time: { label: 'Time', inputs: [], outputs: ['t'], fields: {}, help: 'Current time in seconds' },
  number: { label: 'Number', inputs: [], outputs: ['out'], fields: { value: 1 }, help: 'A constant' },
  add: { label: 'Add', inputs: ['a', 'b'], outputs: ['out'], fields: {}, help: 'a + b' },
  multiply: { label: 'Multiply', inputs: ['a', 'b'], outputs: ['out'], fields: {}, help: 'a × b' },
  sin: { label: 'Wave', inputs: ['t'], outputs: ['out'], fields: { amp: 1, freq: 1 }, help: 'amp · sin(2π · freq · t)' },
  spin: { label: 'Spin', inputs: ['t'], outputs: ['out'], fields: { speed: 90 }, help: 'Keeps turning: speed degrees per second' },
  bob: { label: 'Float / Bob', inputs: ['t'], outputs: ['out'], fields: { amp: 0.3, freq: 0.5 }, help: 'Gentle up-down' },
  pulse: { label: 'Pulse', inputs: ['t'], outputs: ['out'], fields: { amount: 0.1, freq: 1 }, help: 'Breathing scale' },
  wobble: { label: 'Wobble', inputs: ['t'], outputs: ['out'], fields: { amp: 8, freq: 1.5 }, help: 'Irregular shake' },
  orbit: { label: 'Orbit', inputs: ['t'], outputs: ['x', 'z'], fields: { radius: 2, speed: 30 }, help: 'Circle around the start point (deg/s)' },
  output: { label: 'Output', inputs: ['value'], outputs: [], fields: { prop: 'ry' }, help: 'Adds the value onto a property' },
  shake: { label: 'Shake', inputs: ['t'], outputs: ['x', 'y'], fields: { amount: 0.08, speed: 12 }, help: 'Jittery camera-shake movement' },
  bounce: { label: 'Bounce', inputs: ['t'], outputs: ['out'], fields: { height: 0.6, freq: 1.2 }, help: 'Hops up and lands, over and over' },
  heartbeat: { label: 'Heartbeat', inputs: ['t'], outputs: ['out'], fields: { amount: 0.15, bpm: 70 }, help: 'Double thump in size, at a beat' },
  flicker: { label: 'Flicker', inputs: ['t'], outputs: ['out'], fields: { amount: 0.8, speed: 6 }, help: 'Blinks like a faulty neon sign' },
  sway: { label: 'Sway', inputs: ['t'], outputs: ['out'], fields: { amp: 10, freq: 0.4 }, help: 'Slow side-to-side tilt (degrees)' }
}

/** Smooth pseudo-random value in -1..1 that changes continuously with x (sum of incommensurate sines). */
const smoothNoise = (x: number, seed: number): number =>
  (Math.sin(x * 1.0 + seed) + Math.sin(x * 2.37 + seed * 1.7) * 0.6 + Math.sin(x * 4.71 + seed * 2.9) * 0.35) / 1.95

/** Deterministic hash noise in 0..1 for whole-number steps (same input, same output, so exports match the preview). */
const hash01 = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}

const num = (v: unknown, d: number): number => (typeof v === 'number' && isFinite(v) ? v : d)

/**
 * Evaluates a node graph at time t. Returns additive offsets per property.
 * Cycles and dangling links evaluate to 0 and never hang.
 */
export function evalGraph(graph: NodeGraph | undefined, t: number): Partial<Record<OutputTarget, number>> {
  return evalGraphDetailed(graph, t).offsets
}

/** Like evalGraph, but also returns every node's current value (keyed `nodeId:handle`) for live display. */
export function evalGraphDetailed(
  graph: NodeGraph | undefined,
  t: number
): { offsets: Partial<Record<OutputTarget, number>>; values: Record<string, number> } {
  const out: Partial<Record<OutputTarget, number>> = {}
  if (!graph || graph.nodes.length === 0) return { offsets: out, values: {} }
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const memo = new Map<string, number>()
  const visiting = new Set<string>()

  const input = (node: GNode, handle: string): number | undefined => {
    const e = graph.edges.find((e) => e.target === node.id && (e.targetHandle ?? handle) === handle)
    if (!e) return undefined
    const src = byId.get(e.source)
    if (!src) return undefined
    return value(src, e.sourceHandle ?? NODE_SPECS[src.type]?.outputs[0] ?? 'out')
  }

  const value = (node: GNode, handle: string): number => {
    const key = `${node.id}:${handle}`
    const cached = memo.get(key)
    if (cached !== undefined) return cached
    if (visiting.has(node.id)) return 0
    visiting.add(node.id)
    const d = node.data
    const tt = (): number => input(node, 't') ?? t
    let v = 0
    switch (node.type) {
      case 'time': v = t; break
      case 'number': v = num(d.value, 0); break
      case 'add': v = (input(node, 'a') ?? 0) + (input(node, 'b') ?? 0); break
      case 'multiply': v = (input(node, 'a') ?? 1) * (input(node, 'b') ?? 1); break
      case 'sin': v = num(d.amp, 1) * Math.sin(2 * Math.PI * num(d.freq, 1) * tt()); break
      case 'spin': v = num(d.speed, 90) * tt(); break
      case 'bob': v = num(d.amp, 0.3) * Math.sin(2 * Math.PI * num(d.freq, 0.5) * tt()); break
      case 'pulse': v = num(d.amount, 0.1) * Math.sin(2 * Math.PI * num(d.freq, 1) * tt()); break
      case 'wobble': {
        const f = num(d.freq, 1.5), x = tt()
        v = (num(d.amp, 8) * (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * 2.3 * f * x + 1.3))) / 1.5
        break
      }
      case 'shake': {
        const x = tt() * num(d.speed, 12)
        v = num(d.amount, 0.08) * smoothNoise(x, handle === 'y' ? 4.2 : 0)
        break
      }
      case 'bounce': v = num(d.height, 0.6) * Math.abs(Math.sin(Math.PI * num(d.freq, 1.2) * tt())); break
      case 'heartbeat': {
        // Two quick bumps at the start of each beat, then rest.
        const beat = 60 / Math.max(1, num(d.bpm, 70))
        const ph = (((tt() % beat) + beat) % beat) / beat
        const bump = (c: number, w: number): number => Math.exp(-(((ph - c) / w) ** 2))
        v = num(d.amount, 0.15) * (bump(0.08, 0.05) + 0.6 * bump(0.28, 0.06))
        break
      }
      case 'flicker': {
        // Mostly on, with short random drop-outs: 0 when lit, -amount when off.
        const step = Math.floor(tt() * num(d.speed, 6))
        v = hash01(step) < 0.22 ? -num(d.amount, 0.8) : 0
        break
      }
      case 'sway': v = num(d.amp, 10) * Math.sin(2 * Math.PI * num(d.freq, 0.4) * tt()); break
      case 'orbit': {
        const a = (num(d.speed, 30) * tt() * Math.PI) / 180, r = num(d.radius, 2)
        v = handle === 'z' ? r * Math.cos(a) - r : r * Math.sin(a)
        break
      }
      default: v = 0
    }
    visiting.delete(node.id)
    if (!isFinite(v)) v = 0
    memo.set(key, v)
    return v
  }

  for (const n of graph.nodes) {
    if (n.type !== 'output') continue
    const prop = String(n.data.prop ?? 'ry') as OutputTarget
    const v = input(n, 'value')
    if (v === undefined) continue
    out[prop] = (out[prop] ?? 0) + v
    memo.set(`${n.id}:value`, v)
  }
  for (const n of graph.nodes) {
    for (const h of NODE_SPECS[n.type]?.outputs ?? []) if (!memo.has(`${n.id}:${h}`)) value(n, h)
  }
  return { offsets: out, values: Object.fromEntries(memo) }
}

/** Ready-made behaviors: a motion node wired to output node(s). */
export const NODE_GROUPS: { title: string; types: GNodeType[] }[] = [
  { title: 'Motion', types: ['spin', 'bob', 'pulse', 'wobble', 'orbit', 'shake', 'bounce', 'heartbeat', 'flicker', 'sway'] },
  { title: 'Math', types: ['time', 'number', 'add', 'multiply', 'sin'] },
  { title: 'Result', types: ['output'] }
]

export type BehaviorKind = 'spin' | 'bob' | 'pulse' | 'wobble' | 'orbit' | 'shake' | 'bounce' | 'heartbeat' | 'flicker' | 'sway'
export const BEHAVIORS: Record<BehaviorKind, { label: string; outputs: [string, OutputTarget][] }> = {
  spin: { label: 'Spin forever', outputs: [['out', 'ry']] },
  bob: { label: 'Float up & down', outputs: [['out', 'py']] },
  pulse: { label: 'Pulse size', outputs: [['out', 'scale']] },
  wobble: { label: 'Wobble', outputs: [['out', 'rz']] },
  orbit: { label: 'Orbit in a circle', outputs: [['x', 'px'], ['z', 'pz']] },
  shake: { label: 'Shake', outputs: [['x', 'px'], ['y', 'py']] },
  bounce: { label: 'Bounce', outputs: [['out', 'py']] },
  heartbeat: { label: 'Heartbeat', outputs: [['out', 'scale']] },
  flicker: { label: 'Flicker', outputs: [['out', 'opacity']] },
  sway: { label: 'Sway', outputs: [['out', 'rz']] }
}

export function addBehavior(graph: NodeGraph, kind: BehaviorKind, mkId: (p: string) => string): NodeGraph {
  const y = graph.nodes.reduce((m, n) => Math.max(m, n.position.y), -200) + 200
  const motion: GNode = { id: mkId('n'), type: kind, position: { x: 0, y }, data: { ...NODE_SPECS[kind].fields } }
  const nodes = [...graph.nodes, motion]
  const edges = [...graph.edges]
  BEHAVIORS[kind].outputs.forEach(([handle, prop], i) => {
    const o: GNode = { id: mkId('n'), type: 'output', position: { x: 300, y: y + i * 130 }, data: { prop } }
    nodes.push(o)
    edges.push({ id: mkId('e'), source: motion.id, sourceHandle: handle, target: o.id, targetHandle: 'value' })
  })
  return { nodes, edges }
}

const NODE_W = 230, NODE_H = 170

/** Nearest spot to `p` (searching outward on a grid) where a new block won't cover an existing one. */
export function freeSpot(graph: NodeGraph, p: { x: number; y: number }): { x: number; y: number } {
  const hits = (q: { x: number; y: number }): boolean =>
    graph.nodes.some((n) => Math.abs(n.position.x - q.x) < NODE_W && Math.abs(n.position.y - q.y) < NODE_H)
  if (!hits(p)) return p
  for (let r = 1; r < 12; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const q = { x: p.x + dx * NODE_W, y: p.y + dy * NODE_H }
        if (!hits(q)) return q
      }
    }
  }
  return { x: p.x, y: p.y + graph.nodes.length * 30 }
}
