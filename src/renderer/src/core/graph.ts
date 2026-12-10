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
  output: { label: 'Output', inputs: ['value'], outputs: [], fields: { prop: 'ry' }, help: 'Adds the value onto a property' }
}

const num = (v: unknown, d: number): number => (typeof v === 'number' && isFinite(v) ? v : d)

/**
 * Evaluates a node graph at time t. Returns additive offsets per property.
 * Cycles and dangling links evaluate to 0 and never hang.
 */
export function evalGraph(graph: NodeGraph | undefined, t: number): Partial<Record<OutputTarget, number>> {
  const out: Partial<Record<OutputTarget, number>> = {}
  if (!graph || graph.nodes.length === 0) return out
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
  }
  return out
}

/** Ready-made behaviors: a motion node wired to output node(s). */
export type BehaviorKind = 'spin' | 'bob' | 'pulse' | 'wobble' | 'orbit'
export const BEHAVIORS: Record<BehaviorKind, { label: string; outputs: [string, OutputTarget][] }> = {
  spin: { label: 'Spin forever', outputs: [['out', 'ry']] },
  bob: { label: 'Float up & down', outputs: [['out', 'py']] },
  pulse: { label: 'Pulse size', outputs: [['out', 'scale']] },
  wobble: { label: 'Wobble', outputs: [['out', 'rz']] },
  orbit: { label: 'Orbit in a circle', outputs: [['x', 'px'], ['z', 'pz']] }
}

export function addBehavior(graph: NodeGraph, kind: BehaviorKind, mkId: (p: string) => string): NodeGraph {
  const y = graph.nodes.reduce((m, n) => Math.max(m, n.position.y), -140) + 140
  const motion: GNode = { id: mkId('n'), type: kind, position: { x: 40, y }, data: { ...NODE_SPECS[kind].fields } }
  const nodes = [...graph.nodes, motion]
  const edges = [...graph.edges]
  BEHAVIORS[kind].outputs.forEach(([handle, prop], i) => {
    const o: GNode = { id: mkId('n'), type: 'output', position: { x: 320, y: y + i * 90 }, data: { prop } }
    nodes.push(o)
    edges.push({ id: mkId('e'), source: motion.id, sourceHandle: handle, target: o.id, targetHandle: 'value' })
  })
  return { nodes, edges }
}
