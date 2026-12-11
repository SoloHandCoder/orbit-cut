import { defaultData, NODE_SPECS, objectRows, objectsUsed, type MotionKind } from './graph'
import type { GEdge, GNode, GNodeType, NodeGraph, Script, Variable, VarType } from './types'

/** Motions you can start on an object with one click. */
export type BehaviorKind = MotionKind
export const BEHAVIORS: Record<BehaviorKind, { label: string }> = {
  spin: { label: 'Spin forever' },
  bob: { label: 'Float up & down' },
  pulse: { label: 'Pulse size' },
  wobble: { label: 'Wobble' },
  orbit: { label: 'Orbit in a circle' },
  shake: { label: 'Shake' },
  bounce: { label: 'Bounce' },
  heartbeat: { label: 'Heartbeat' },
  flicker: { label: 'Flicker' },
  sway: { label: 'Sway' }
}

/** Ready-made scripts. Each works on one object and makes its own variables, named after it. */
export type RecipeKind = 'colorCycle' | 'blink' | 'appearAt' | 'countUp' | 'switchEvery' | 'cloneRow' | 'counterText' | 'wanderAround' | 'beatPulse' | 'beatColor' | 'beatFlash'
export const RECIPES: Record<RecipeKind, { label: string; help: string; text?: boolean; camera?: boolean }> = {
  colorCycle: { label: 'Change color every second', help: 'A color variable that turns around the color wheel each second' },
  blink: { label: 'Blink on and off', help: 'Hides and shows the object every half second' },
  appearAt: { label: 'Appear at 2s', help: 'Hidden at the start, shows up at 2 seconds' },
  countUp: { label: 'Count up and grow', help: 'Adds 1 to a counter every second and grows with it, until it reaches 5' },
  switchEvery: { label: 'Switch on and off', help: 'A true/false variable that flips every 2 seconds and shows the object only while it is true' },
  cloneRow: { label: 'Make a row of copies', help: 'Clones the object 4 times, one every half second, each further to the right' },
  counterText: { label: 'Count on screen', help: 'A text that counts up every second: "Score: 1", "Score: 2"…', text: true },
  wanderAround: { label: 'Wander around', help: 'Moves to a new random spot every second, and waits in between' },
  beatPulse: { label: 'Pulse on the beat', help: 'Grows a little on every beat of the music, then settles back' },
  beatColor: { label: 'New color every beat', help: 'Turns around the color wheel on every beat of the music' },
  beatFlash: { label: 'Camera flash on the beat', help: 'The camera glows (bloom) on every beat of the music. Works on any object: it always flashes the camera', camera: true }
}

export interface MkId { (prefix: string): string }

/** Builds a script from blocks laid out on a grid. */
class Builder {
  nodes: GNode[] = []
  edges: GEdge[] = []
  variables: Variable[] = []
  constructor(private mkId: MkId, private y0 = 0) {}
  node(type: GNodeType, col: number, row: number, data: Record<string, number | string> = {}): string {
    const id = this.mkId('n')
    this.nodes.push({ id, type, position: { x: col * 300, y: this.y0 + row * 240 }, data: { ...defaultData(type), ...data } })
    return id
  }
  /** An arrow (from an event or action) or a value wire. */
  wire(source: string, sourceHandle: string, target: string, targetHandle: string): void {
    this.edges.push({ id: this.mkId('e'), source, sourceHandle, target, targetHandle })
  }
  then(a: string, b: string, handle = 'then'): void {
    this.wire(a, handle, b, 'run')
  }
  variable(name: string, type: VarType, initial: Variable['initial']): string {
    const id = this.mkId('v')
    this.variables.push({ id, name, type, initial })
    return id
  }
}

export interface ObjInfo { id: string; name: string; color: string; cameraId?: string }

export function newScript(name: string, mkId: MkId, graph: Partial<NodeGraph> = {}): Script {
  return { id: mkId('s'), name, nodes: graph.nodes ?? [], edges: graph.edges ?? [] }
}

/** A one-click motion: On start → Start motion on the object. */
export function behaviorScript(kind: BehaviorKind, obj: ObjInfo, mkId: MkId): Script {
  const b = new Builder(mkId)
  const st = b.node('onStart', 0, 0)
  const go = b.node('startMotion', 1, 0, { obj: obj.id, motion: kind })
  b.then(st, go)
  return newScript(`${obj.name}: ${BEHAVIORS[kind].label.toLowerCase()}`, mkId, b)
}

export function recipeScript(kind: RecipeKind, obj: ObjInfo, mkId: MkId): { script: Script; variables: Variable[] } {
  const b = new Builder(mkId)
  const o = obj.id
  switch (kind) {
    case 'beatPulse': {
      const ev = b.node('everyFrame', 0, 0)
      const pulse = b.node('beatPulse', 0, 1, { amount: 0.25, fade: 0.2 })
      const off = b.node('offsetProp', 1, 0, { obj: o, prop: 'scale' })
      b.then(ev, off)
      b.wire(pulse, 'out', off, 'value')
      break
    }
    case 'beatColor': {
      const v = b.variable(`${obj.name} color`, 'color', obj.color)
      const ev = b.node('onBeat', 0, 0, { every: 1 })
      const sh = b.node('shiftColor', 1, 0, { var: v, hue: 45 })
      const set = b.node('setColor', 2, 0, { obj: o, $color: v })
      b.then(ev, sh)
      b.then(sh, set)
      break
    }
    case 'beatFlash': {
      const ev = b.node('everyFrame', 0, 0)
      const pulse = b.node('beatPulse', 0, 1, { amount: 1.6, fade: 0.18 })
      const off = b.node('offsetProp', 1, 0, { obj: obj.cameraId ?? o, prop: 'bloom' })
      b.then(ev, off)
      b.wire(pulse, 'out', off, 'value')
      break
    }
    case 'colorCycle': {
      const v = b.variable(`${obj.name} color`, 'color', obj.color)
      const ev = b.node('everySeconds', 0, 0, { seconds: 1 })
      const sh = b.node('shiftColor', 1, 0, { var: v, hue: 40 })
      const set = b.node('setColor', 2, 0, { obj: o, $color: v })
      b.then(ev, sh)
      b.then(sh, set)
      break
    }
    case 'blink': {
      const ev = b.node('everySeconds', 0, 0, { seconds: 0.5 })
      b.then(ev, b.node('setVisible', 1, 0, { obj: o, mode: 'toggle' }))
      break
    }
    case 'appearAt': {
      b.then(b.node('onStart', 0, 0), b.node('setVisible', 1, 0, { obj: o, mode: 'hide' }))
      b.then(b.node('atTime', 0, 1, { time: 2 }), b.node('setVisible', 1, 1, { obj: o, mode: 'show' }))
      break
    }
    case 'countUp': {
      const v = b.variable(`${obj.name} count`, 'number', 0)
      const ev = b.node('everySeconds', 0, 0, { seconds: 1 })
      const gate = b.node('ifGate', 1, 0)
      const cmp = b.node('compare', 0, 1, { $a: v, op: '<', b: 5 })
      const inc = b.node('changeVar', 2, 0, { var: v, by: 1 })
      const grow = b.node('changeSize', 3, 0, { obj: o, by: 0.15 })
      b.then(ev, gate)
      b.wire(cmp, 'out', gate, 'cond')
      b.then(gate, inc, 'true')
      b.then(inc, grow)
      break
    }
    case 'switchEvery': {
      const v = b.variable(`${obj.name} on`, 'bool', 1)
      const ev = b.node('everySeconds', 0, 0, { seconds: 2 })
      const flip = b.node('toggleVar', 1, 0, { var: v })
      const show = b.node('showIf', 2, 0, { obj: o, $show: v })
      b.then(ev, flip)
      b.then(flip, show)
      break
    }
    case 'cloneRow': {
      // On start → wait → clone → move the copy along → count; loop back to the wait until there are 4.
      const spacing = b.variable(`${obj.name} spacing`, 'vector', [0, 0, 0])
      const count = b.variable(`${obj.name} copies`, 'number', 0)
      const st = b.node('onStart', 0, 0)
      const wait = b.node('wait', 1, 0, { seconds: 0.5 })
      const cl = b.node('clone', 2, 0, { obj: o })
      const step = b.node('changeVar', 3, 0, { var: spacing, by: '1.6,0,0' })
      const mv = b.node('moveBy', 0, 1, { $by: spacing })
      const inc = b.node('changeVar', 1, 1, { var: count, by: 1 })
      const gate = b.node('ifGate', 2, 1)
      const cmp = b.node('compare', 1, 2, { $a: count, op: '<', b: 4 })
      b.then(st, wait)
      b.then(wait, cl)
      b.then(cl, step)
      b.then(step, mv)
      b.then(mv, inc)
      b.then(inc, gate)
      b.wire(cl, 'clone', mv, 'obj')
      b.wire(cmp, 'out', gate, 'cond')
      b.then(gate, wait, 'true')
      break
    }
    case 'counterText': {
      const v = b.variable(`${obj.name} count`, 'number', 0)
      const ev = b.node('everySeconds', 0, 0, { seconds: 1 })
      const inc = b.node('changeVar', 1, 0, { var: v, by: 1 })
      const set = b.node('setText', 2, 0, { obj: o })
      const join = b.node('join', 1, 1, { a: 'Score: ', $b: v })
      b.then(ev, inc)
      b.then(inc, set)
      b.wire(join, 'out', set, 'text')
      const st = b.node('onStart', 0, 2)
      const set0 = b.node('setText', 2, 2, { obj: o })
      b.then(st, set0)
      b.wire(join, 'out', set0, 'text')
      break
    }
    case 'wanderAround': {
      const ev = b.node('everySeconds', 0, 0, { seconds: 1 })
      const mv = b.node('moveTo', 1, 0, { obj: o })
      const vec = b.node('vector', 0, 1)
      const rx = b.node('random', 0, 2, { min: -3, max: 3 })
      const ry = b.node('random', 0, 3, { min: -1.5, max: 1.5 })
      b.then(ev, mv)
      b.wire(rx, 'out', vec, 'x')
      b.wire(ry, 'out', vec, 'y')
      b.wire(vec, 'out', mv, 'to')
      break
    }
  }
  return { script: newScript(`${obj.name}: ${RECIPES[kind].label.toLowerCase()}`, mkId, b), variables: b.variables }
}

/** A name for a new script that isn't taken yet. */
export function freeScriptName(scripts: Script[], base = 'Script'): string {
  const names = new Set(scripts.map((s) => s.name))
  if (!names.has(base)) return base
  let i = 2
  while (names.has(`${base} ${i}`)) i++
  return `${base} ${i}`
}

/**
 * Turns an object's own script from before 0.7 into a project script that names the object.
 * Old "result" blocks (Output, Set color, Show when) worked all the time, so they become actions run
 * every frame. "This object" becomes the object itself.
 */
export function migrateObjectGraph(obj: { id: string; name: string }, graph: NodeGraph, mkId: MkId): Script | null {
  if (!graph.nodes.length) return null
  const nodes: GNode[] = []
  const edges: GEdge[] = graph.edges.map((e) => ({ ...e }))
  const everyFrame: string[] = []
  const known = (t: string): boolean => t in NODE_SPECS
  for (const old of graph.nodes) {
    if (!known(old.type)) continue
    const n: GNode = { ...old, data: { ...old.data } }
    if (n.data.obj === 'self' || (n.type === 'setVisible' && !n.data.obj)) n.data.obj = obj.id
    switch (old.type) {
      case 'output':
        n.type = 'offsetProp'
        n.data = { obj: obj.id, prop: String(old.data.prop ?? 'ry'), value: 0 }
        everyFrame.push(n.id)
        break
      case 'colorOut':
        n.type = 'setColor'
        n.data = { obj: obj.id, color: '#ffffff' }
        everyFrame.push(n.id)
        break
      case 'visibleOut':
        n.type = 'showIf'
        n.data = { obj: obj.id, show: 1 }
        for (const e of edges) if (e.target === n.id && e.targetHandle === 'cond') e.targetHandle = 'show'
        everyFrame.push(n.id)
        break
      case 'setColorVar':
        n.type = 'setVar'
        n.data = { var: String(old.data.var ?? ''), value: String(old.data.color ?? '#ffffff') }
        for (const e of edges) if (e.target === n.id && e.targetHandle === 'color') e.targetHandle = 'value'
        break
    }
    nodes.push(n)
  }
  if (everyFrame.length) {
    const minX = Math.min(...nodes.map((n) => n.position.x))
    const minY = Math.min(...nodes.map((n) => n.position.y))
    const ef: GNode = { id: mkId('n'), type: 'everyFrame', position: { x: minX - 300, y: minY - 220 }, data: {} }
    nodes.push(ef)
    for (const id of everyFrame) edges.push({ id: mkId('e'), source: ef.id, sourceHandle: 'then', target: id, targetHandle: 'run' })
  }
  const ids = new Set(nodes.map((n) => n.id))
  return {
    id: mkId('s'),
    name: obj.name,
    nodes,
    edges: edges.filter((e) => ids.has(e.source) && ids.has(e.target)),
    ...(graph.disabled ? { disabled: true } : {})
  }
}

/**
 * Copies of the scripts that work on one object only, made to work on another (for copy/paste and
 * duplicate). Scripts that also use other objects stay shared and are not copied.
 */
export function scriptsOnlyFor(scripts: Script[], objId: string): Script[] {
  return scripts.filter((s) => {
    const used = objectsUsed(s)
    return used.size === 1 && used.has(objId)
  })
}

export function retargetScripts(scripts: Script[], from: { id: string; name: string }, to: { id: string; name: string }, mkId: MkId): Script[] {
  return scripts.map((s) => {
    const ids = new Map<string, string>()
    const nodes = s.nodes.map((n) => {
      const id = mkId('n')
      ids.set(n.id, id)
      const data = { ...n.data }
      for (const r of objectRows(n.type)) if (data[r] === from.id) data[r] = to.id
      return { ...n, id, data }
    })
    const edges = s.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => ({ ...e, id: mkId('e'), source: ids.get(e.source)!, target: ids.get(e.target)! }))
    const name = s.name.startsWith(from.name) ? to.name + s.name.slice(from.name.length) : `${s.name} (${to.name})`
    return { ...s, id: mkId('s'), name, nodes, edges }
  })
}
