import { defaultData, NODE_SPECS, objectRows, objectsUsed, tidyLayout, type MotionKind } from './graph'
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
  | 'fadeIn' | 'popIn' | 'glideLoop' | 'faceCamera' | 'cameraFollow' | 'cameraPush' | 'stopwatchText' | 'beatHop' | 'cloneWave' | 'colorFade'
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
  beatFlash: { label: 'Camera flash on the beat', help: 'The camera glows (bloom) on every beat of the music. Works on any object: it always flashes the camera', camera: true },
  fadeIn: { label: 'Fade in, then fade out', help: 'Starts invisible, fades in over 1 second, and fades out again at 4 seconds' },
  popIn: { label: 'Pop in with a bounce', help: 'Starts tiny and springs up to its size, overshooting a little' },
  glideLoop: { label: 'Glide back and forth', help: 'Glides 2 to the right and back again, smoothly, over and over' },
  colorFade: { label: 'Fade between colors', help: 'Blends smoothly to a second color and back, every 2 seconds' },
  faceCamera: { label: 'Always face the camera', help: 'Turns to face the camera on every frame, wherever either of them moves' },
  cameraFollow: { label: 'Camera follows it', help: 'Keeps the camera pointed at the object on every frame', camera: true },
  cameraPush: { label: 'Slow camera zoom', help: 'Zooms the camera in slowly over 4 seconds, for a dramatic push-in', camera: true },
  stopwatchText: { label: 'Stopwatch on screen', help: 'A text that shows the time running, like 0:03.4', text: true },
  beatHop: { label: 'Hop on the beat', help: 'Jumps up on every beat of the music and lands before the next one' },
  cloneWave: { label: 'Row of copies doing the wave', help: 'Makes 5 copies in a row, then each one bobs a moment after the one before it' }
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

export interface ObjInfo {
  id: string
  name: string
  color: string
  cameraId?: string
  /** The object's own size and place (for recipes that grow from 0 or move from where it is). */
  base?: Partial<Record<'px' | 'py' | 'pz' | 'sx' | 'sy' | 'sz', number>>
}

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
  const cam = obj.cameraId ?? o
  const bp = obj.base ?? {}
  const size = ((bp.sx ?? 1) + (bp.sy ?? 1) + (bp.sz ?? 1)) / 3
  const pos = (dx = 0, dy = 0, dz = 0): string => [(bp.px ?? 0) + dx, (bp.py ?? 0) + dy, (bp.pz ?? 0) + dz].map((x) => Math.round(x * 1000) / 1000).join(',')
  switch (kind) {
    case 'fadeIn': {
      const st = b.node('onStart', 0, 0)
      const zero = b.node('setProp', 1, 0, { obj: o, prop: 'opacity', value: 0 })
      const up = b.node('glideProp', 2, 0, { obj: o, prop: 'opacity', value: 1, seconds: 1 })
      b.then(st, zero)
      b.then(zero, up)
      const at = b.node('atTime', 0, 1, { time: 4 })
      const down = b.node('glideProp', 1, 1, { obj: o, prop: 'opacity', value: 0, seconds: 1 })
      b.then(at, down)
      break
    }
    case 'popIn': {
      const st = b.node('onStart', 0, 0)
      const tiny = b.node('setSize', 1, 0, { obj: o, size: 0 })
      const grow = b.node('glideSize', 2, 0, { obj: o, size: Math.round(size * 1000) / 1000, seconds: 0.7, ease: 'back' })
      b.then(st, tiny)
      b.then(tiny, grow)
      break
    }
    case 'glideLoop': {
      const st = b.node('onStart', 0, 0)
      const there = b.node('glideTo', 1, 0, { obj: o, to: pos(2), seconds: 1 })
      const back = b.node('glideTo', 2, 0, { obj: o, to: pos(0), seconds: 1 })
      b.then(st, there)
      b.then(there, back)
      // Back to the first glide: a loop that waits for each glide, so it never piles up.
      b.then(back, there)
      break
    }
    case 'colorFade': {
      const st = b.node('onStart', 0, 0)
      const a = b.node('glideColor', 1, 0, { obj: o, color: '#5ad7ff', seconds: 2 })
      const c = b.node('glideColor', 2, 0, { obj: o, color: obj.color, seconds: 2 })
      b.then(st, a)
      b.then(a, c)
      b.then(c, a)
      break
    }
    case 'faceCamera': {
      const ev = b.node('everyFrame', 0, 0)
      const face = b.node('lookAt', 1, 0, { obj: o })
      const where = b.node('positionOf', 0, 1, { obj: cam })
      b.then(ev, face)
      b.wire(where, 'out', face, 'at')
      break
    }
    case 'cameraFollow': {
      const ev = b.node('everyFrame', 0, 0)
      const aim = b.node('cameraLookAt', 1, 0, { obj: cam })
      const where = b.node('positionOf', 0, 1, { obj: o })
      b.then(ev, aim)
      b.wire(where, 'out', aim, 'at')
      break
    }
    case 'cameraPush': {
      const st = b.node('onStart', 0, 0)
      b.then(st, b.node('cameraZoom', 1, 0, { obj: cam, fov: 32, seconds: 4, ease: 'smooth' }))
      break
    }
    case 'stopwatchText': {
      const ev = b.node('everyFrame', 0, 0)
      const set = b.node('setText', 1, 0, { obj: o })
      const fmt = b.node('formatNumber', 0, 1, { style: 'time', digits: 1 })
      const sw = b.node('stopwatch', 0, 2)
      b.then(ev, set)
      b.wire(sw, 'out', fmt, 'in')
      b.wire(fmt, 'out', set, 'text')
      break
    }
    case 'beatHop': {
      const ev = b.node('everyFrame', 0, 0)
      const off = b.node('offsetProp', 1, 0, { obj: o, prop: 'py' })
      const phase = b.node('beatPhase', 0, 1)
      const hop = b.node('mapRange', 0, 2, { fromLo: 0, fromHi: 1, toLo: 0.6, toHi: 0 })
      const ease = b.node('ease', 1, 1, { ease: 'out' })
      b.then(ev, off)
      b.wire(phase, 'out', ease, 'in')
      b.wire(ease, 'out', hop, 'in')
      b.wire(hop, 'out', off, 'value')
      break
    }
    case 'cloneWave': {
      // On start → repeat 5 → clone → move the copy along; every frame → for each copy → bob a little later than the last.
      const spacing = b.variable(`${obj.name} spacing`, 'vector', [0, 0, 0])
      const st = b.node('onStart', 0, 0)
      const rep = b.node('repeat', 1, 0, { times: 5 })
      const cl = b.node('clone', 2, 0, { obj: o })
      const step = b.node('changeVar', 3, 0, { var: spacing, by: '1.4,0,0' })
      const mv = b.node('moveBy', 4, 0, { $by: spacing })
      b.then(st, rep)
      b.then(rep, cl, 'loop')
      b.then(cl, step)
      b.then(step, mv)
      b.wire(cl, 'clone', mv, 'obj')
      const ev = b.node('everyFrame', 0, 2)
      const each = b.node('forEachClone', 1, 2, { obj: o })
      const off = b.node('offsetProp', 2, 2, { prop: 'py' })
      const wave = b.node('sin', 2, 3, { amp: 0.5, freq: 0.6 })
      const t = b.node('subtract', 1, 3)
      const time = b.node('time', 0, 3)
      const lag = b.node('multiply', 0, 4, { b: 0.18 })
      b.then(ev, each)
      b.then(each, off, 'loop')
      b.wire(each, 'clone', off, 'obj')
      b.wire(each, 'index', lag, 'a')
      b.wire(time, 'out', t, 'a')
      b.wire(lag, 'out', t, 'b')
      b.wire(t, 'out', wave, 't')
      b.wire(wave, 'out', off, 'value')
      break
    }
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
  // Lay it out neatly along its arrows, whatever grid spots the blocks were given above.
  const laid = tidyLayout(b, undefined, { origin: { x: 0, y: 0 }, gapX: 60, gapY: 30 })
  for (const n of b.nodes) if (laid[n.id]) n.position = { x: Math.round(laid[n.id].x / 20) * 20, y: Math.round(laid[n.id].y / 20) * 20 }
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
