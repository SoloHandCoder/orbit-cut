import { mixColors } from './color'
import type { GNode, GNodeType, NodeGraph, OutputTarget, Variable, VarType } from './types'

/** What a block is for. Decides its look, its palette group, and whether it has "do this next" wires. */
export type NodeKind = 'event' | 'action' | 'logic' | 'variable' | 'motion' | 'math' | 'result'

export interface NodeSpec {
  label: string
  kind: NodeKind
  /** Value inputs (left side). An input with a field of the same name uses the field when nothing is plugged in. */
  inputs: string[]
  /** Value outputs (right side). */
  outputs: string[]
  /** Editable fields with defaults. */
  fields: Record<string, number | string>
  help: string
  /** Has a "run" input for the do-this-next wire. */
  flowIn?: boolean
  /** Do-this-next outputs. */
  flowOuts?: string[]
  /** Which variables the `var` field may pick. */
  varTypes?: VarType[]
}

const M = (label: string, inputs: string[], outputs: string[], fields: Record<string, number | string>, help: string): NodeSpec =>
  ({ label, kind: 'motion', inputs, outputs, fields, help })

export const NODE_SPECS: Record<GNodeType, NodeSpec> = {
  // Motion: keep going all the time, on top of keyframes.
  spin: M('Spin', ['t'], ['out'], { speed: 90 }, 'Keeps turning: speed degrees per second'),
  bob: M('Float / Bob', ['t'], ['out'], { amp: 0.3, freq: 0.5 }, 'Gentle up-down'),
  pulse: M('Pulse', ['t'], ['out'], { amount: 0.1, freq: 1 }, 'Breathing scale'),
  wobble: M('Wobble', ['t'], ['out'], { amp: 8, freq: 1.5 }, 'Irregular shake'),
  orbit: M('Orbit', ['t'], ['x', 'z'], { radius: 2, speed: 30 }, 'Circle around the start point (deg/s)'),
  shake: M('Shake', ['t'], ['x', 'y'], { amount: 0.08, speed: 12 }, 'Jittery camera-shake movement'),
  bounce: M('Bounce', ['t'], ['out'], { height: 0.6, freq: 1.2 }, 'Hops up and lands, over and over'),
  heartbeat: M('Heartbeat', ['t'], ['out'], { amount: 0.15, bpm: 70 }, 'Double thump in size, at a beat'),
  flicker: M('Flicker', ['t'], ['out'], { amount: 0.8, speed: 6 }, 'Blinks like a faulty neon sign'),
  sway: M('Sway', ['t'], ['out'], { amp: 10, freq: 0.4 }, 'Slow side-to-side tilt (degrees)'),

  // Math
  time: { label: 'Time', kind: 'math', inputs: [], outputs: ['t'], fields: {}, help: 'Current time in seconds' },
  number: { label: 'Number', kind: 'math', inputs: [], outputs: ['out'], fields: { value: 1 }, help: 'A constant' },
  add: { label: 'Add', kind: 'math', inputs: ['a', 'b'], outputs: ['out'], fields: {}, help: 'a + b' },
  subtract: { label: 'Subtract', kind: 'math', inputs: ['a', 'b'], outputs: ['out'], fields: {}, help: 'a − b' },
  multiply: { label: 'Multiply', kind: 'math', inputs: ['a', 'b'], outputs: ['out'], fields: {}, help: 'a × b' },
  divide: { label: 'Divide', kind: 'math', inputs: ['a', 'b'], outputs: ['out'], fields: {}, help: 'a ÷ b (0 when b is 0)' },
  sin: { label: 'Wave', kind: 'math', inputs: ['t'], outputs: ['out'], fields: { amp: 1, freq: 1 }, help: 'amp · sin(2π · freq · t)' },
  random: { label: 'Random', kind: 'math', inputs: [], outputs: ['out'], fields: { min: 0, max: 1 }, help: 'A new random number each frame, the same in every export' },
  color: { label: 'Color', kind: 'math', inputs: [], outputs: ['out'], fields: { color: '#ff5fa2' }, help: 'A fixed color' },
  mixColor: { label: 'Mix colors', kind: 'math', inputs: ['a', 'b', 'amount'], outputs: ['out'], fields: { a: '#5ad7ff', b: '#ff5fa2', amount: 0.5 }, help: 'Blend between two colors (0 = first, 1 = second)' },

  // Events: start a chain of actions.
  onStart: { label: 'On start', kind: 'event', inputs: [], outputs: [], fields: {}, flowOuts: ['then'], help: 'Runs once, at 0s' },
  everyFrame: { label: 'Every frame', kind: 'event', inputs: [], outputs: [], fields: {}, flowOuts: ['then'], help: 'Runs on every frame of the video' },
  everySeconds: { label: 'Every few seconds', kind: 'event', inputs: [], outputs: [], fields: { seconds: 1 }, flowOuts: ['then'], help: 'Runs again and again, this many seconds apart' },
  atTime: { label: 'At time', kind: 'event', inputs: [], outputs: [], fields: { time: 2 }, flowOuts: ['then'], help: 'Runs once, when the video reaches this time' },
  whenTrue: { label: 'When it becomes true', kind: 'event', inputs: ['cond'], outputs: [], fields: {}, flowOuts: ['then'], help: 'Runs each time the plugged-in check switches from false to true' },

  // Actions: run when a wire from an event or another action reaches them.
  setVar: { label: 'Set variable', kind: 'action', inputs: ['value'], outputs: [], fields: { var: '', value: 0 }, flowIn: true, flowOuts: ['then'], varTypes: ['number', 'bool'], help: 'Sets a number or true/false variable' },
  changeVar: { label: 'Change variable by', kind: 'action', inputs: ['by'], outputs: [], fields: { var: '', by: 1 }, flowIn: true, flowOuts: ['then'], varTypes: ['number'], help: 'Adds to a number variable (use a minus number to take away)' },
  toggleVar: { label: 'Flip true/false', kind: 'action', inputs: [], outputs: [], fields: { var: '' }, flowIn: true, flowOuts: ['then'], varTypes: ['bool'], help: 'Turns true into false and false into true' },
  setColorVar: { label: 'Set color variable', kind: 'action', inputs: ['color'], outputs: [], fields: { var: '', color: '#ff5fa2' }, flowIn: true, flowOuts: ['then'], varTypes: ['color'], help: 'Sets a color variable' },
  shiftColor: { label: 'Shift color', kind: 'action', inputs: [], outputs: [], fields: { var: '', hue: 30, light: 0 }, flowIn: true, flowOuts: ['then'], varTypes: ['color'], help: 'Turns a color variable around the color wheel, and lighter or darker' },
  setVisible: { label: 'Show / hide object', kind: 'action', inputs: [], outputs: [], fields: { obj: 'self', mode: 'hide' }, flowIn: true, flowOuts: ['then'], help: 'Turns an object on or off in the video' },
  ifGate: { label: 'If', kind: 'logic', inputs: ['cond'], outputs: [], fields: {}, flowIn: true, flowOuts: ['true', 'false'], help: 'Goes one way when the check is true, the other when it is false' },
  repeat: { label: 'Repeat', kind: 'logic', inputs: [], outputs: [], fields: { times: 3 }, flowIn: true, flowOuts: ['loop', 'then'], help: 'Runs the "each time" wire this many times, then carries on' },

  // Values and logic
  getVar: { label: 'Variable', kind: 'variable', inputs: [], outputs: ['out'], fields: { var: '' }, help: 'The value a variable has right now' },
  bool: { label: 'True / false', kind: 'logic', inputs: [], outputs: ['out'], fields: { on: 1 }, help: 'A fixed true or false' },
  compare: { label: 'Compare', kind: 'logic', inputs: ['a', 'b'], outputs: ['out'], fields: { a: 0, op: '>', b: 0 }, help: 'True when the comparison holds' },
  and: { label: 'And', kind: 'logic', inputs: ['a', 'b'], outputs: ['out'], fields: {}, help: 'True when both are true' },
  or: { label: 'Or', kind: 'logic', inputs: ['a', 'b'], outputs: ['out'], fields: {}, help: 'True when either is true' },
  not: { label: 'Not', kind: 'logic', inputs: ['in'], outputs: ['out'], fields: {}, help: 'Turns true into false and back' },

  // Results: what the script does to the object.
  output: { label: 'Output', kind: 'result', inputs: ['value'], outputs: [], fields: { prop: 'ry' }, help: 'Adds the value onto a property' },
  colorOut: { label: 'Set color', kind: 'result', inputs: ['color'], outputs: [], fields: {}, help: 'Colors this object with the plugged-in color' },
  visibleOut: { label: 'Show when', kind: 'result', inputs: ['cond'], outputs: [], fields: {}, help: 'This object only shows while the check is true' }
}

export const isFlowHandle = (type: GNodeType, handle: string | null | undefined, side: 'source' | 'target'): boolean => {
  const spec = NODE_SPECS[type]
  if (!spec) return false
  return side === 'source' ? !!spec.flowOuts?.includes(String(handle)) : !!spec.flowIn && handle === 'run'
}

/** Smooth pseudo-random value in -1..1 that changes continuously with x (sum of incommensurate sines). */
const smoothNoise = (x: number, seed: number): number =>
  (Math.sin(x * 1.0 + seed) + Math.sin(x * 2.37 + seed * 1.7) * 0.6 + Math.sin(x * 4.71 + seed * 2.9) * 0.35) / 1.95

/** Deterministic hash noise in 0..1 for whole-number steps (same input, same output, so exports match the preview). */
export const hash01 = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
const strHash = (s: string): number => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}

const num = (v: unknown, d: number): number => (typeof v === 'number' && isFinite(v) ? v : d)

/** A block value: a number (true/false are 1/0) or a #rrggbb color. */
export type Val = number | string
export const toNum = (v: Val | undefined, d = 0): number => (typeof v === 'number' && isFinite(v) ? v : d)
export const truthy = (v: Val | undefined): boolean => (typeof v === 'number' ? v !== 0 && isFinite(v) : !!v)
export const toColor = (v: Val | undefined, d = '#ffffff'): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)

/** What scripts have changed so far: variables, and objects shown or hidden. */
export interface SimState {
  vars: Record<string, Val>
  visible: Record<string, boolean>
  /** Last result of each "When it becomes true" check. */
  cond: Record<string, boolean>
}

export interface EvalCtx { state?: SimState; fps?: number }

interface Index { into: Map<string, { source: string; sourceHandle?: string | null }>; byId: Map<string, GNode> }
const indexCache = new WeakMap<NodeGraph, Index>()
/** Looks up which wire feeds each input; built once per graph. */
export function graphIndex(graph: NodeGraph): Index {
  let ix = indexCache.get(graph)
  if (ix) return ix
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const into = new Map<string, { source: string; sourceHandle?: string | null }>()
  for (const e of graph.edges) {
    const tgt = byId.get(e.target)
    if (!tgt) continue
    const h = e.targetHandle ?? NODE_SPECS[tgt.type]?.inputs[0] ?? 'value'
    if (h === 'run') continue
    into.set(`${e.target}:${h}`, e)
  }
  ix = { into, byId }
  indexCache.set(graph, ix)
  return ix
}

/** Reads block values at time t. Cycles and dangling wires give nothing and never hang. */
export function makeEvaluator(graph: NodeGraph, t: number, ctx: EvalCtx = {}): {
  input: (node: GNode, handle: string) => Val | undefined
  value: (node: GNode, handle: string) => Val
  memo: Map<string, Val>
} {
  const { into, byId } = graphIndex(graph)
  const memo = new Map<string, Val>()
  const visiting = new Set<string>()
  const tick = Math.floor(t * (ctx.fps ?? 30) + 1e-6)

  const input = (node: GNode, handle: string): Val | undefined => {
    const e = into.get(`${node.id}:${handle}`)
    if (!e) return undefined
    const src = byId.get(e.source)
    if (!src) return undefined
    return value(src, e.sourceHandle ?? NODE_SPECS[src.type]?.outputs[0] ?? 'out')
  }
  /** Plugged-in value, else the block's own field of the same name. */
  const arg = (node: GNode, h: string, d: number): number => {
    const v = input(node, h)
    return v !== undefined ? toNum(v, d) : num(node.data[h], d)
  }
  const colorArg = (node: GNode, h: string, d: string): string => toColor(input(node, h) ?? node.data[h], d)

  const value = (node: GNode, handle: string): Val => {
    const key = `${node.id}:${handle}`
    const cached = memo.get(key)
    if (cached !== undefined) return cached
    if (visiting.has(node.id)) return 0
    visiting.add(node.id)
    const d = node.data
    const tt = (): number => toNum(input(node, 't'), t)
    let v: Val = 0
    switch (node.type) {
      case 'time': v = t; break
      case 'number': v = num(d.value, 0); break
      case 'add': v = toNum(input(node, 'a')) + toNum(input(node, 'b')); break
      case 'subtract': v = toNum(input(node, 'a')) - toNum(input(node, 'b')); break
      case 'multiply': v = toNum(input(node, 'a'), 1) * toNum(input(node, 'b'), 1); break
      case 'divide': {
        const b = toNum(input(node, 'b'), 1)
        v = b === 0 ? 0 : toNum(input(node, 'a')) / b
        break
      }
      case 'random': {
        const lo = num(d.min, 0), hi = num(d.max, 1)
        v = lo + (hi - lo) * hash01(tick * 0.618 + (strHash(node.id) % 9973))
        break
      }
      case 'color': v = toColor(d.color, '#ffffff'); break
      case 'mixColor': v = mixColors(colorArg(node, 'a', '#ffffff'), colorArg(node, 'b', '#000000'), arg(node, 'amount', 0.5)); break
      case 'getVar': {
        const id = String(d.var ?? '')
        v = ctx.state?.vars[id] ?? 0
        break
      }
      case 'bool': v = num(d.on, 1) ? 1 : 0; break
      case 'compare': {
        const a = arg(node, 'a', 0), b = arg(node, 'b', 0)
        const op = String(d.op ?? '>')
        const r = op === '<' ? a < b : op === '=' ? Math.abs(a - b) < 1e-9 : op === '≥' ? a >= b : op === '≤' ? a <= b : op === '≠' ? Math.abs(a - b) >= 1e-9 : a > b
        v = r ? 1 : 0
        break
      }
      case 'and': v = truthy(input(node, 'a')) && truthy(input(node, 'b')) ? 1 : 0; break
      case 'or': v = truthy(input(node, 'a')) || truthy(input(node, 'b')) ? 1 : 0; break
      case 'not': v = truthy(input(node, 'in')) ? 0 : 1; break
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
    if (typeof v === 'number' && !isFinite(v)) v = 0
    memo.set(key, v)
    return v
  }
  return { input, value, memo }
}

export interface GraphResult {
  offsets: Partial<Record<OutputTarget, number>>
  /** Every block's current value, keyed `nodeId:handle`, for live display. */
  values: Record<string, Val>
  /** Set by a "Set color" block. */
  color?: string
  /** False when a "Show when" block's check is false. */
  visible?: boolean
}

/** Evaluates a graph at time t: additive offsets per property, plus color and visibility from result blocks. */
export function evalGraph(graph: NodeGraph | undefined, t: number, ctx?: EvalCtx): Partial<Record<OutputTarget, number>> {
  return evalGraphDetailed(graph, t, ctx).offsets
}

export function evalGraphDetailed(graph: NodeGraph | undefined, t: number, ctx: EvalCtx = {}): GraphResult {
  const res: GraphResult = { offsets: {}, values: {} }
  if (!graph || graph.nodes.length === 0 || graph.disabled) return res
  const { input, value, memo } = makeEvaluator(graph, t, ctx)
  for (const n of graph.nodes) {
    if (n.type === 'output') {
      const prop = String(n.data.prop ?? 'ry') as OutputTarget
      const v = input(n, 'value')
      if (v === undefined) continue
      const x = toNum(v)
      res.offsets[prop] = (res.offsets[prop] ?? 0) + x
      memo.set(`${n.id}:value`, x)
    } else if (n.type === 'colorOut') {
      const v = input(n, 'color')
      if (v === undefined) continue
      res.color = toColor(v, '#ffffff')
      memo.set(`${n.id}:color`, res.color)
    } else if (n.type === 'visibleOut') {
      const v = input(n, 'cond')
      if (v === undefined) continue
      const on = truthy(v)
      res.visible = (res.visible ?? true) && on
      memo.set(`${n.id}:cond`, on ? 1 : 0)
    }
  }
  for (const n of graph.nodes) {
    for (const h of NODE_SPECS[n.type]?.outputs ?? []) if (!memo.has(`${n.id}:${h}`)) value(n, h)
  }
  res.values = Object.fromEntries(memo)
  return res
}

/** Ready-made behaviors: a motion node wired to output node(s). */
export const NODE_GROUPS: { title: string; types: GNodeType[] }[] = [
  { title: 'Events', types: ['onStart', 'everyFrame', 'everySeconds', 'atTime', 'whenTrue'] },
  { title: 'Actions', types: ['setVar', 'changeVar', 'toggleVar', 'setColorVar', 'shiftColor', 'setVisible'] },
  { title: 'Logic', types: ['ifGate', 'repeat', 'compare', 'and', 'or', 'not', 'bool'] },
  { title: 'Variables', types: ['getVar'] },
  { title: 'Motion', types: ['spin', 'bob', 'pulse', 'wobble', 'orbit', 'shake', 'bounce', 'heartbeat', 'flicker', 'sway'] },
  { title: 'Math', types: ['time', 'number', 'add', 'subtract', 'multiply', 'divide', 'sin', 'random', 'color', 'mixColor'] },
  { title: 'Result', types: ['output', 'colorOut', 'visibleOut'] }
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

const NODE_W = 270, NODE_H = 190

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

/** Ready-made scripts that use events and variables. Each makes its own variables, named after the object. */
export type RecipeKind = 'colorCycle' | 'blink' | 'appearAt' | 'countUp' | 'switchEvery'
export const RECIPES: Record<RecipeKind, { label: string; help: string }> = {
  colorCycle: { label: 'Change color every second', help: 'A color variable that turns around the color wheel each second' },
  blink: { label: 'Blink on and off', help: 'Hides and shows the object every half second' },
  appearAt: { label: 'Appear at 2s', help: 'Hidden at the start, shows up at 2 seconds' },
  countUp: { label: 'Count up and grow', help: 'Adds 1 to a counter every second and grows with it, until it reaches 5' },
  switchEvery: { label: 'Switch on and off', help: 'A true/false variable that flips every 2 seconds and only shows the object while it is true' }
}

export function addRecipe(
  graph: NodeGraph,
  kind: RecipeKind,
  ctx: { objName: string; color: string; mkId: (p: string) => string }
): { graph: NodeGraph; variables: Variable[] } {
  const { mkId } = ctx
  const y0 = graph.nodes.reduce((m, n) => Math.max(m, n.position.y), -220) + 220
  const nodes = [...graph.nodes]
  const edges = [...graph.edges]
  const variables: Variable[] = []
  const node = (type: GNodeType, x: number, y: number, data: Record<string, number | string> = {}): string => {
    const id = mkId('n')
    nodes.push({ id, type, position: { x, y: y0 + y }, data: { ...NODE_SPECS[type].fields, ...data } })
    return id
  }
  const wire = (source: string, sourceHandle: string, target: string, targetHandle: string): void => {
    edges.push({ id: mkId('e'), source, sourceHandle, target, targetHandle })
  }
  const variable = (name: string, type: VarType, initial: number | string): string => {
    const id = mkId('v')
    variables.push({ id, name: `${ctx.objName} ${name}`, type, initial })
    return id
  }
  switch (kind) {
    case 'colorCycle': {
      const v = variable('color', 'color', ctx.color)
      const ev = node('everySeconds', 0, 0, { seconds: 1 })
      const sh = node('shiftColor', 280, 0, { var: v, hue: 40 })
      wire(ev, 'then', sh, 'run')
      const g = node('getVar', 0, 200, { var: v })
      const out = node('colorOut', 280, 200)
      wire(g, 'out', out, 'color')
      break
    }
    case 'blink': {
      const ev = node('everySeconds', 0, 0, { seconds: 0.5 })
      const act = node('setVisible', 280, 0, { obj: 'self', mode: 'toggle' })
      wire(ev, 'then', act, 'run')
      break
    }
    case 'appearAt': {
      const st = node('onStart', 0, 0)
      const hide = node('setVisible', 280, 0, { obj: 'self', mode: 'hide' })
      wire(st, 'then', hide, 'run')
      const at = node('atTime', 0, 200, { time: 2 })
      const show = node('setVisible', 280, 200, { obj: 'self', mode: 'show' })
      wire(at, 'then', show, 'run')
      break
    }
    case 'countUp': {
      const v = variable('count', 'number', 0)
      const ev = node('everySeconds', 0, 0, { seconds: 1 })
      const get1 = node('getVar', 0, 200, { var: v })
      const cmp = node('compare', 280, 200, { op: '<', b: 5 })
      wire(get1, 'out', cmp, 'a')
      const gate = node('ifGate', 280, 0)
      wire(ev, 'then', gate, 'run')
      wire(cmp, 'out', gate, 'cond')
      const inc = node('changeVar', 560, 0, { var: v, by: 1 })
      wire(gate, 'true', inc, 'run')
      const get2 = node('getVar', 560, 260, { var: v })
      const k = node('number', 560, 400, { value: 0.15 })
      const mul = node('multiply', 820, 260)
      wire(get2, 'out', mul, 'a')
      wire(k, 'out', mul, 'b')
      const out = node('output', 1080, 260, { prop: 'scale' })
      wire(mul, 'out', out, 'value')
      break
    }
    case 'switchEvery': {
      const v = variable('on', 'bool', 1)
      const ev = node('everySeconds', 0, 0, { seconds: 2 })
      const flip = node('toggleVar', 280, 0, { var: v })
      wire(ev, 'then', flip, 'run')
      const g = node('getVar', 0, 200, { var: v })
      const out = node('visibleOut', 280, 200)
      wire(g, 'out', out, 'cond')
      break
    }
  }
  return { graph: { ...graph, nodes, edges }, variables }
}
