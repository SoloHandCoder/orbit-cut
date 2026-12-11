import { describe, expect, it } from 'vitest'
import { defaultData, liveValues, NODE_GROUPS, NODE_SPECS, objectsUsed, typesFit, type Val } from '../graph'
import { cloneOf, MAX_CLONES, resolveObject, setSimInput, simAt, simulate, worldAt, type SimInput, type SimObject } from '../sim'
import { behaviorScript, BEHAVIORS, migrateObjectGraph, recipeScript, RECIPES, retargetScripts, scriptsOnlyFor, type BehaviorKind, type RecipeKind } from '../scripts'
import { newObject, parseProject, textObject } from '../factory'
import { DEFAULT_VALUES, type GEdge, type GNode, type GNodeType, type NodeGraph, type Script, type Variable } from '../types'

let k = 0
const mk = (p: string): string => `${p}${k++}`
const N = (id: string, type: GNodeType, data: Record<string, number | string> = {}): GNode =>
  ({ id, type, position: { x: 0, y: 0 }, data: { ...defaultData(type), ...data } })
/** An arrow: do `b` after `a`. */
const A = (a: string, b: string, h = 'then'): GEdge => ({ id: `${a}>${b}:${h}`, source: a, sourceHandle: h, target: b, targetHandle: 'run' })
/** A value wire. */
const W = (a: string, ah: string, b: string, bh: string): GEdge => ({ id: `${a}.${ah}>${b}.${bh}`, source: a, sourceHandle: ah, target: b, targetHandle: bh })
const O = (id: string, extra: Partial<SimObject> = {}): SimObject =>
  ({ id, name: id, visible: true, color: '#ffffff', base: { ...DEFAULT_VALUES }, tracks: {}, ...extra })
const V = (id: string, type: Variable['type'], initial: Variable['initial']): Variable => ({ id, name: id, type, initial })

function scene(nodes: GNode[], edges: GEdge[], opts: { vars?: Variable[]; objects?: SimObject[]; scripts?: Script[] } = {}): SimInput {
  return {
    objects: opts.objects ?? [O('box'), O('ball')],
    scripts: [{ id: 'main', name: 'Main', nodes, edges }, ...(opts.scripts ?? [])],
    variables: opts.vars ?? [],
    fps: 30
  }
}
/** An object (or clone) at time t. */
function at(input: SimInput, id: string, t: number) {
  const o = input.objects.find((x) => x.id === cloneOf(id))!
  return resolveObject(o, id, simulate(input, t), t)
}
const vars = (input: SimInput, t: number): Record<string, Val> => simulate(input, t).vars

describe('block specs', () => {
  it('every action and event has arrows; values and math have none', () => {
    for (const [type, s] of Object.entries(NODE_SPECS)) {
      if (s.hidden) continue
      if (s.kind === 'event') expect(s.flowOuts?.length, type).toBeGreaterThan(0)
      if (s.flowIn) expect(s.flowOuts?.length, type).toBeGreaterThan(0)
      if (!s.flowIn && s.kind !== 'event') expect(s.outputs.length, type).toBeGreaterThan(0)
    }
  })
  it('every visible block is in exactly one palette group', () => {
    const listed = NODE_GROUPS.flatMap((g) => g.types)
    for (const [type, s] of Object.entries(NODE_SPECS)) {
      if (s.hidden) continue
      expect(listed.filter((t) => t === type).length, type).toBe(1)
    }
  })
  it('wire types: numbers fit true/false and positions; colors do not fit positions', () => {
    expect(typesFit('number', 'bool')).toBe(true)
    expect(typesFit('number', 'vector')).toBe(true)
    expect(typesFit('color', 'vector')).toBe(false)
    expect(typesFit('vector', 'text')).toBe(true)
    expect(typesFit('object', 'number')).toBe(false)
  })
})

describe('events', () => {
  it('On start runs once at 0s', () => {
    const s = scene([N('st', 'onStart'), N('mv', 'moveBy', { obj: 'box', by: '1,0,0' })], [A('st', 'mv')])
    expect(at(s, 'box', 0).px).toBe(1)
    expect(at(s, 'box', 3).px).toBe(1)
  })
  it('Every few seconds fires on each boundary, not at 0', () => {
    const s = scene([N('ev', 'everySeconds', { seconds: 1 }), N('mv', 'moveBy', { obj: 'box', by: '1,0,0' })], [A('ev', 'mv')])
    expect(at(s, 'box', 0.5).px).toBe(0)
    expect(at(s, 'box', 1).px).toBe(1)
    expect(at(s, 'box', 3.5).px).toBe(3)
  })
  it('Every frame with Per second moves smoothly at that speed', () => {
    const s = scene([N('ev', 'everyFrame'), N('mv', 'moveBy', { obj: 'box', by: '2,0,0', per: 'second' })], [A('ev', 'mv')])
    // Frame 0 counts too, so after 1s (31 frames) it moved 31/30 × 2.
    expect(at(s, 'box', 1).px).toBeCloseTo((31 / 30) * 2)
  })
  it('At time fires once', () => {
    const s = scene([N('ev', 'atTime', { time: 2 }), N('mv', 'moveBy', { obj: 'box', by: '0,1,0' })], [A('ev', 'mv')])
    expect(at(s, 'box', 1.9).py).toBe(0)
    expect(at(s, 'box', 2).py).toBe(1)
    expect(at(s, 'box', 4).py).toBe(1)
  })
  it('When it becomes true fires on each false → true switch', () => {
    // Check: time > 1. Fires once at 1s.
    const s = scene(
      [N('ev', 'whenTrue'), N('cmp', 'compare', { op: '>', b: 1 }), N('t', 'time'), N('mv', 'moveBy', { obj: 'box', by: '1,0,0' })],
      [W('t', 'out', 'cmp', 'a'), W('cmp', 'out', 'ev', 'cond'), A('ev', 'mv')]
    )
    expect(at(s, 'box', 0.9).px).toBe(0)
    expect(at(s, 'box', 3).px).toBe(1)
  })
  it('Send message starts "When I get a message" in another script', () => {
    const other: Script = { id: 'other', name: 'Other', nodes: [N('on', 'onMessage', { message: 'Boom' }), N('hide', 'setVisible', { obj: 'ball', mode: 'hide' })], edges: [A('on', 'hide')] }
    const s = scene([N('ev', 'atTime', { time: 1 }), N('send', 'broadcast', { message: 'boom' })], [A('ev', 'send')], { scripts: [other] })
    expect(at(s, 'ball', 0.5).visible).toBe(true)
    expect(at(s, 'ball', 1).visible).toBe(false)
  })
  it('a script switched off does nothing', () => {
    const s = scene([N('st', 'onStart'), N('hide', 'setVisible', { obj: 'box', mode: 'hide' })], [A('st', 'hide')])
    s.scripts[0].disabled = true
    expect(at(s, 'box', 1).visible).toBe(true)
  })
})

describe('flow', () => {
  it('Wait pauses the chain, then carries on', () => {
    const s = scene(
      [N('st', 'onStart'), N('hide', 'setVisible', { obj: 'box', mode: 'hide' }), N('w', 'wait', { seconds: 1.5 }), N('show', 'setVisible', { obj: 'box', mode: 'show' })],
      [A('st', 'hide'), A('hide', 'w'), A('w', 'show')]
    )
    expect(at(s, 'box', 0).visible).toBe(false)
    expect(at(s, 'box', 1.4).visible).toBe(false)
    expect(at(s, 'box', 1.5).visible).toBe(true)
  })
  it('On beat fires on the beats of the music, every N beats', () => {
    const s = { ...scene([N('b', 'onBeat', { every: 2 }), N('inc', 'changeVar', { var: 'n', by: 1 })], [A('b', 'inc')], { vars: [V('n', 'number', 0)] }), beats: [0.5, 1, 1.5, 2, 2.5] }
    expect(vars(s, 0.4).n).toBe(0)
    expect(vars(s, 0.5).n).toBe(1)
    expect(vars(s, 1.9).n).toBe(2)
    expect(vars(s, 3).n).toBe(3)
  })
  it('Beat pulse jumps on a beat and fades; Beats so far counts them', () => {
    const s = {
      ...scene([N('f', 'everyFrame'), N('p', 'beatPulse', { amount: 2, fade: 0.25 }), N('set', 'setVar', { var: 'v' }), N('c', 'beatCount'), N('set2', 'setVar', { var: 'c' })],
        [A('f', 'set'), W('p', 'out', 'set', 'value'), A('set', 'set2'), W('c', 'out', 'set2', 'value')], { vars: [V('v', 'number', 0), V('c', 'number', 0)] }),
      beats: [1, 2]
    }
    expect(vars(s, 0.9).v).toBe(0)
    expect(vars(s, 1).v).toBeCloseTo(2)
    expect(vars(s, 1.5).v).toBeCloseTo(2 * Math.exp(-2), 3)
    expect(vars(s, 2.1).c).toBe(2)
  })
  it('a Wait loop counts up once a second', () => {
    const s = scene(
      [N('st', 'onStart'), N('w', 'wait', { seconds: 1 }), N('inc', 'changeVar', { var: 'n', by: 1 })],
      [A('st', 'w'), A('w', 'inc'), A('inc', 'w')],
      { vars: [V('n', 'number', 0)] }
    )
    expect(vars(s, 0.5).n).toBe(0)
    expect(vars(s, 3.2).n).toBe(3)
  })
  it('If goes the true or false way', () => {
    const s = scene(
      [N('st', 'onStart'), N('if', 'ifGate'), N('b', 'bool', { on: 0 }), N('yes', 'setVar', { var: 'r', value: 1 }), N('no', 'setVar', { var: 'r', value: 2 })],
      [A('st', 'if'), W('b', 'out', 'if', 'cond'), A('if', 'yes', 'true'), A('if', 'no', 'false')],
      { vars: [V('r', 'number', 0)] }
    )
    expect(vars(s, 0).r).toBe(2)
  })
  it('Repeat runs its loop that many times, then carries on', () => {
    const s = scene(
      [N('st', 'onStart'), N('rep', 'repeat', { times: 4 }), N('inc', 'changeVar', { var: 'n', by: 2 }), N('after', 'changeVar', { var: 'm', by: 1 })],
      [A('st', 'rep'), A('rep', 'inc', 'loop'), A('rep', 'after')],
      { vars: [V('n', 'number', 0), V('m', 'number', 0)] }
    )
    expect(vars(s, 0)).toMatchObject({ n: 8, m: 1 })
  })
  it('messages that send themselves stop at the step budget instead of hanging', () => {
    const s = scene(
      [N('st', 'onStart'), N('send', 'broadcast', { message: 'x' }), N('on', 'onMessage', { message: 'x' }), N('inc', 'changeVar', { var: 'n', by: 1 })],
      [A('st', 'send'), A('on', 'inc'), A('inc', 'send')],
      { vars: [V('n', 'number', 0)] }
    )
    const n = vars(s, 0).n as number
    expect(n).toBeGreaterThan(100)
    expect(n).toBeLessThan(10000)
  })
})

describe('variables', () => {
  it('every kind of variable can be set', () => {
    const s = scene(
      [N('st', 'onStart'), N('a', 'setVar', { var: 'num', value: '7' }), N('b', 'setVar', { var: 'on', value: 0 }), N('c', 'setVar', { var: 'col', value: '#00ff00' }),
        N('d', 'setVar', { var: 'txt', value: 42 }), N('e', 'setVar', { var: 'pos', value: '1,2,3' }), N('obj', 'objectRef', { obj: 'ball' }), N('f', 'setVar', { var: 'who' })],
      [A('st', 'a'), A('a', 'b'), A('b', 'c'), A('c', 'd'), A('d', 'e'), A('e', 'f'), W('obj', 'out', 'f', 'value')],
      { vars: [V('num', 'number', 0), V('on', 'bool', 1), V('col', 'color', '#ff0000'), V('txt', 'text', ''), V('pos', 'vector', [0, 0, 0]), V('who', 'object', '')] }
    )
    expect(vars(s, 0)).toEqual({ num: 7, on: 0, col: '#00ff00', txt: '42', pos: [1, 2, 3], who: '@ball' })
  })
  it('Change by adds to numbers and positions, and appends to text', () => {
    const s = scene(
      [N('ev', 'everySeconds', { seconds: 1 }), N('a', 'changeVar', { var: 'pos', by: '0,1,0' }), N('b', 'changeVar', { var: 'txt', by: 'ab' })],
      [A('ev', 'a'), A('a', 'b')],
      { vars: [V('pos', 'vector', [1, 0, 0]), V('txt', 'text', '>')] }
    )
    expect(vars(s, 2)).toEqual({ pos: [1, 2, 0], txt: '>abab' })
  })
  it('an input can use a variable directly, without a wire', () => {
    const s = scene(
      [N('st', 'onStart'), N('mv', 'moveTo', { obj: 'box', $to: 'spot' })],
      [A('st', 'mv')],
      { vars: [V('spot', 'vector', [3, 1, -2])] }
    )
    const r = at(s, 'box', 0)
    expect([r.px, r.py, r.pz]).toEqual([3, 1, -2])
  })
  it('an object variable picks which object an action works on', () => {
    const s = scene(
      [N('st', 'onStart'), N('hide', 'setVisible', { obj: 'box', $obj: 'who', mode: 'hide' })],
      [A('st', 'hide')],
      { vars: [V('who', 'object', 'ball')] }
    )
    expect(at(s, 'ball', 0).visible).toBe(false)
    expect(at(s, 'box', 0).visible).toBe(true)
  })
  it('Shift color turns a color variable around the wheel', () => {
    const s = scene([N('ev', 'everySeconds'), N('sh', 'shiftColor', { var: 'c', hue: 120 })], [A('ev', 'sh')], { vars: [V('c', 'color', '#ff0000')] })
    expect(vars(s, 1).c).toBe('#00ff00')
  })
})

describe('object actions', () => {
  it('Move to, Turn by, Set size, Set property, Change property by', () => {
    const s = scene(
      [N('st', 'onStart'), N('a', 'moveTo', { obj: 'box', to: '1,2,3' }), N('b', 'turnBy', { obj: 'box', by: '0,45,0' }), N('c', 'setSize', { obj: 'box', size: 2 }),
        N('d', 'setProp', { obj: 'box', prop: 'opacity', value: 0.5 }), N('e', 'changeProp', { obj: 'box', prop: 'px', by: 1 })],
      [A('st', 'a'), A('a', 'b'), A('b', 'c'), A('c', 'd'), A('d', 'e')]
    )
    const r = at(s, 'box', 0)
    expect([r.px, r.py, r.pz, r.ry, r.sx, r.sz, r.opacity]).toEqual([2, 2, 3, 45, 2, 2, 0.5])
  })
  it('script changes add on top of keyframes', () => {
    const box = O('box', { tracks: { px: [{ id: 'k1', t: 0, v: 0, ease: { x1: 0, y1: 0, x2: 1, y2: 1 } }, { id: 'k2', t: 2, v: 4, ease: { x1: 0, y1: 0, x2: 1, y2: 1 } }] } })
    const s = scene([N('st', 'onStart'), N('mv', 'moveBy', { obj: 'box', by: '1,0,0' })], [A('st', 'mv')], { objects: [box] })
    expect(at(s, 'box', 1).px).toBeCloseTo(3)
  })
  it('Show if, Set color and Set text', () => {
    const s = scene(
      [N('st', 'onStart'), N('a', 'showIf', { obj: 'box', show: 0 }), N('b', 'setColor', { obj: 'ball', color: '#123456' }), N('c', 'setText', { obj: 'ball', text: 3.5 })],
      [A('st', 'a'), A('a', 'b'), A('b', 'c')]
    )
    expect(at(s, 'box', 0).visible).toBe(false)
    expect(at(s, 'ball', 0)).toMatchObject({ color: '#123456', text: '3.5' })
  })
  it('Offset property follows a wave when run every frame', () => {
    const s = scene(
      [N('ev', 'everyFrame'), N('off', 'offsetProp', { obj: 'box', prop: 'ry' }), N('w', 'spin', { speed: 90 })],
      [A('ev', 'off'), W('w', 'out', 'off', 'value')]
    )
    expect(at(s, 'box', 2).ry).toBeCloseTo(180)
  })
  it('Start motion keeps going; Stop motions leaves the object where it got to', () => {
    const s = scene(
      [N('st', 'onStart'), N('go', 'startMotion', { obj: 'box', motion: 'spin' }), N('at', 'atTime', { time: 2 }), N('stop', 'stopMotion', { obj: 'box' })],
      [A('st', 'go'), A('at', 'stop')]
    )
    expect(at(s, 'box', 1).ry).toBeCloseTo(90)
    expect(at(s, 'box', 2).ry).toBeCloseTo(180)
    expect(at(s, 'box', 5).ry).toBeCloseTo(180)
  })
  it('Reset object undoes what scripts did', () => {
    const s = scene(
      [N('st', 'onStart'), N('mv', 'moveBy', { obj: 'box', by: '5,0,0' }), N('at', 'atTime', { time: 1 }), N('rs', 'resetObject', { obj: 'box' })],
      [A('st', 'mv'), A('at', 'rs')]
    )
    expect(at(s, 'box', 0.5).px).toBe(5)
    expect(at(s, 'box', 1).px).toBe(0)
  })
  it('actions on an object that does not exist are skipped', () => {
    const s = scene([N('st', 'onStart'), N('mv', 'moveBy', { obj: 'gone', by: '1,1,1' }), N('n', 'changeVar', { var: 'n', by: 1 })], [A('st', 'mv'), A('mv', 'n')], { vars: [V('n', 'number', 0)] })
    expect(vars(s, 0).n).toBe(1)
  })
})

describe('clones', () => {
  it('a clone starts where the original is and can be moved on its own', () => {
    const s = scene(
      [N('st', 'onStart'), N('mv', 'moveTo', { obj: 'box', to: '1,0,0' }), N('cl', 'clone', { obj: 'box' }), N('mv2', 'moveBy', { by: '0,2,0' })],
      [A('st', 'mv'), A('mv', 'cl'), A('cl', 'mv2'), W('cl', 'clone', 'mv2', 'obj')]
    )
    const state = simulate(s, 0)
    expect(state.ever).toEqual([{ id: 'box~1', of: 'box' }])
    const copy = at(s, 'box~1', 0)
    expect([copy.px, copy.py, copy.visible]).toEqual([1, 2, true])
    expect(at(s, 'box', 0).py).toBe(0)
  })
  it('clones are hidden before they are made and after they are deleted', () => {
    const s = scene(
      [N('a', 'atTime', { time: 1 }), N('cl', 'clone', { obj: 'box' }), N('b', 'atTime', { time: 2 }), N('last', 'lastClone'), N('del', 'deleteClone')],
      [A('a', 'cl'), A('b', 'del'), W('last', 'out', 'del', 'obj')]
    )
    const input = s
    // Before it is made the state has no such clone: resolve hides it.
    expect(resolveObject(input.objects[0], 'box~1', simulate(input, 0.5), 0.5).visible).toBe(false)
    expect(at(input, 'box~1', 1.5).visible).toBe(true)
    expect(at(input, 'box~1', 2.5).visible).toBe(false)
  })
  it('there is a limit on how many clones can be made', () => {
    const s = scene([N('ev', 'everyFrame'), N('cl', 'clone', { obj: 'box' })], [A('ev', 'cl')])
    expect(simulate(s, 10).ever.length).toBe(MAX_CLONES)
  })
  it('clones of clones belong to the original', () => {
    const s = scene(
      [N('st', 'onStart'), N('a', 'clone', { obj: 'box' }), N('b', 'clone')],
      [A('st', 'a'), A('a', 'b'), W('a', 'clone', 'b', 'obj')]
    )
    expect(simulate(s, 0).ever.map((c) => c.of)).toEqual(['box', 'box'])
  })
})

describe('reading the scene', () => {
  it('Position of and Distance', () => {
    const s = scene(
      [N('st', 'onStart'), N('mv', 'moveTo', { obj: 'ball', to: '3,4,0' }), N('p', 'positionOf', { obj: 'ball' }), N('d', 'distance', { b: '0,0,0' }), N('set', 'setVar', { var: 'd' })],
      [A('st', 'mv'), A('mv', 'set'), W('p', 'out', 'd', 'a'), W('d', 'out', 'set', 'value')],
      { vars: [V('d', 'number', 0)] }
    )
    expect(vars(s, 0).d).toBeCloseTo(5)
  })
  it('Join writes numbers and object names into text', () => {
    const s = scene(
      [N('st', 'onStart'), N('j', 'join', { a: 'Hi ' }), N('o', 'objectRef', { obj: 'ball' }), N('set', 'setText', { obj: 'box' })],
      [A('st', 'set'), W('o', 'out', 'j', 'b'), W('j', 'out', 'set', 'text')]
    )
    expect(at(s, 'box', 0).text).toBe('Hi ball')
  })
  it('Compare can compare texts', () => {
    const s = scene(
      [N('st', 'onStart'), N('c', 'compare', { a: 'yes', op: '=', b: 'yes' }), N('set', 'setVar', { var: 'r' })],
      [A('st', 'set'), W('c', 'out', 'set', 'value')],
      { vars: [V('r', 'bool', 0)] }
    )
    expect(vars(s, 0).r).toBe(1)
  })
  it('live values show what every block reads right now', () => {
    const s = scene([N('n', 'number', { value: 2 }), N('m', 'multiply', { b: 3 }), N('mv', 'moveBy', { obj: 'box' })], [W('n', 'out', 'm', 'a'), W('m', 'out', 'mv', 'by')])
    const st = simulate(s, 0)
    const v = liveValues(s.scripts[0], 0, worldAt(s, st, 0))
    expect(v['m:out']).toBe(6)
    expect(v['mv:in:by']).toBe(6)
  })
  it('cycles of value wires evaluate without hanging', () => {
    const s = scene([N('a', 'add')], [W('a', 'out', 'a', 'a')])
    expect(liveValues(s.scripts[0], 1, null)['a:out']).toBe(0)
  })
})

describe('cached runtime', () => {
  it('scrubbing back and forth matches running from scratch', () => {
    const s = scene(
      [N('ev', 'everySeconds', { seconds: 0.5 }), N('inc', 'changeVar', { var: 'n', by: 1 }), N('cl', 'clone', { obj: 'box' })],
      [A('ev', 'inc'), A('inc', 'cl')],
      { vars: [V('n', 'number', 0)] }
    )
    setSimInput(s)
    for (const t of [3, 1, 9.3, 0.2, 9.3, 4.7]) {
      const want = simulate(s, t)
      expect(simAt(t).vars).toEqual(want.vars)
      expect(simAt(t).ever).toEqual(want.ever)
    }
  })
})

describe('presets and recipes', () => {
  const box = newObject('box', { name: 'Box' })
  const label = textObject('Score')
  const objects = [box, label].map((o) => O(o.id, { name: o.name, text: o.text?.content }))
  for (const kind of Object.keys(BEHAVIORS) as BehaviorKind[]) {
    it(`motion "${kind}" moves the object and stays finite`, () => {
      const sc = behaviorScript(kind, box, mk)
      const input: SimInput = { objects, scripts: [sc], variables: [], fps: 30 }
      const samples = Array.from({ length: 40 }, (_, i) => at(input, box.id, i * 0.137))
      const changed = (['px', 'py', 'pz', 'ry', 'rz', 'sx', 'opacity'] as const).some((p) => new Set(samples.map((r) => r[p].toFixed(4))).size > 1)
      expect(changed).toBe(true)
      for (const r of samples) expect(Number.isFinite(r.px + r.py + r.ry + r.sx + r.opacity)).toBe(true)
    })
  }
  for (const kind of Object.keys(RECIPES) as RecipeKind[]) {
    it(`recipe "${kind}" builds a working script`, () => {
      const target = RECIPES[kind].text ? label : box
      const r = recipeScript(kind, target, mk)
      expect(objectsUsed(r.script).has(target.id)).toBe(true)
      const input: SimInput = { objects, scripts: [r.script], variables: r.variables, fps: 30 }
      expect(() => simulate(input, 5)).not.toThrow()
    })
  }
  it('Make a row of copies makes four copies, further and further right', () => {
    const r = recipeScript('cloneRow', box, mk)
    const input: SimInput = { objects, scripts: [r.script], variables: r.variables, fps: 30 }
    const st = simulate(input, 3)
    expect(st.ever.length).toBe(4)
    const xs = st.ever.map((c) => at(input, c.id, 3).px)
    expect(xs.map((x) => +x.toFixed(2))).toEqual([1.6, 3.2, 4.8, 6.4])
  })
  it('Count on screen writes "Score: n" into the text', () => {
    const r = recipeScript('counterText', label, mk)
    const input: SimInput = { objects, scripts: [r.script], variables: r.variables, fps: 30 }
    expect(at(input, label.id, 0).text).toBe('Score: 0')
    expect(at(input, label.id, 3.1).text).toBe('Score: 3')
  })
  it('Change color every second shifts the color each second', () => {
    const r = recipeScript('colorCycle', { ...box, color: '#ff0000' }, mk)
    const input: SimInput = { objects, scripts: [r.script], variables: r.variables, fps: 30 }
    expect(at(input, box.id, 0.5).color).toBeUndefined()
    const c1 = at(input, box.id, 1).color, c2 = at(input, box.id, 2).color
    expect(c1).toMatch(/^#/)
    expect(c2).not.toBe(c1)
  })
})

describe('old projects', () => {
  it('an object script from before 0.7 becomes a project script that still works', () => {
    const graph: NodeGraph = {
      nodes: [
        { id: 'spin', type: 'spin', position: { x: 0, y: 0 }, data: { speed: 90 } },
        { id: 'out', type: 'output', position: { x: 300, y: 0 }, data: { prop: 'ry' } },
        { id: 'st', type: 'onStart', position: { x: 0, y: 200 }, data: {} },
        { id: 'hide', type: 'setVisible', position: { x: 300, y: 200 }, data: { obj: 'self', mode: 'hide' } }
      ],
      edges: [
        { id: 'e1', source: 'spin', sourceHandle: 'out', target: 'out', targetHandle: 'value' },
        { id: 'e2', source: 'st', sourceHandle: 'then', target: 'hide', targetHandle: 'run' }
      ]
    }
    const script = migrateObjectGraph({ id: 'box', name: 'Box' }, graph, mk)!
    expect(script.name).toBe('Box')
    expect(objectsUsed(script).has('box')).toBe(true)
    const input = scene([], [], { scripts: [script] })
    const r = at(input, 'box', 1)
    expect(r.ry).toBeCloseTo(90)
    expect(r.visible).toBe(false)
  })
  it('Show when, Set color and Set color variable are converted too', () => {
    const graph: NodeGraph = {
      nodes: [
        { id: 'b', type: 'bool', position: { x: 0, y: 0 }, data: { on: 0 } },
        { id: 'sw', type: 'visibleOut', position: { x: 0, y: 0 }, data: {} },
        { id: 'c', type: 'color', position: { x: 0, y: 0 }, data: { color: '#00ff00' } },
        { id: 'co', type: 'colorOut', position: { x: 0, y: 0 }, data: {} },
        { id: 'st', type: 'onStart', position: { x: 0, y: 0 }, data: {} },
        { id: 'sc', type: 'setColorVar', position: { x: 0, y: 0 }, data: { var: 'v', color: '#0000ff' } }
      ],
      edges: [
        { id: 'e1', source: 'b', sourceHandle: 'out', target: 'sw', targetHandle: 'cond' },
        { id: 'e2', source: 'c', sourceHandle: 'out', target: 'co', targetHandle: 'color' },
        { id: 'e3', source: 'st', sourceHandle: 'then', target: 'sc', targetHandle: 'run' }
      ]
    }
    const script = migrateObjectGraph({ id: 'box', name: 'Box' }, graph, mk)!
    const input = scene([], [], { scripts: [script], vars: [V('v', 'color', '#ffffff')] })
    expect(at(input, 'box', 0)).toMatchObject({ visible: false, color: '#00ff00' })
    expect(vars(input, 0).v).toBe('#0000ff')
  })
  it('opening an old file moves object scripts into the project', () => {
    const json = JSON.stringify({
      version: 1, name: 'Old', duration: 6, fps: 30, aspect: '16:9', background: '#000000', images: {}, fonts: {}, sounds: {}, clips: [],
      cameraId: 'cam', variables: [],
      objects: [
        { id: 'cam', name: 'Camera', kind: 'camera', color: '#fff', visible: true, base: {}, tracks: {}, graph: { nodes: [], edges: [] } },
        { id: 'box', name: 'Box', kind: 'box', color: '#fff', visible: true, base: {}, tracks: {}, graph: { nodes: [{ id: 'st', type: 'onStart', position: { x: 0, y: 0 }, data: {} }], edges: [], disabled: true } }
      ]
    })
    const p = parseProject(json)
    expect(p.scripts).toHaveLength(1)
    expect(p.scripts![0]).toMatchObject({ name: 'Box', disabled: true })
    expect(p.objects.every((o) => !('graph' in o))).toBe(true)
  })
})

describe('copying an object copies its scripts', () => {
  const a = { id: 'oa', name: 'Box', color: '#ff0000' }
  const spin = behaviorScript('spin', a, mk)
  const shared: Script = { id: 'sx', name: 'Both', nodes: [
    { id: 'x1', type: 'setVisible', position: { x: 0, y: 0 }, data: { obj: 'oa', mode: 'hide' } },
    { id: 'x2', type: 'positionOf', position: { x: 0, y: 0 }, data: { obj: 'ob' } }
  ], edges: [] }
  it('finds scripts that use only that object, in any object field', () => {
    expect(objectsUsed(shared)).toEqual(new Set(['oa', 'ob']))
    expect(scriptsOnlyFor([spin, shared], 'oa').map((s) => s.id)).toEqual([spin.id])
  })
  it('makes copies that work on the new object, with fresh ids and a matching name', () => {
    const [c] = retargetScripts([spin], a, { id: 'oc', name: 'Box copy' }, mk)
    expect(c.id).not.toBe(spin.id)
    expect(c.name).toBe('Box copy: spin forever')
    expect(c.nodes.map((n) => n.id)).not.toContain(spin.nodes[0].id)
    expect(c.nodes.find((n) => n.type === 'startMotion')!.data.obj).toBe('oc')
    expect(c.edges[0].source).toBe(c.nodes[0].id)
    expect(spin.nodes.find((n) => n.type === 'startMotion')!.data.obj).toBe('oa')
  })
})

describe('Set texture', () => {
  it('puts a picture on an object at a time, takes it off, and copies it to clones', () => {
    const input = scene(
      [N('st', 'atTime', { time: 1 }), N('tx', 'setTexture', { obj: 'box', image: 'img1', tiles: 3 }),
        N('st2', 'atTime', { time: 2 }), N('off', 'setTexture', { obj: 'box', image: '' }),
        N('cl', 'clone', { obj: 'box' })],
      [A('st', 'tx'), A('tx', 'cl'), A('st2', 'off')]
    )
    expect(at(input, 'box', 0.5).texture).toBeUndefined()
    const r = at(input, 'box', 1.5)
    expect(r.texture).toBe('img1')
    expect(r.textureTiles).toBe(3)
    expect(at(input, 'box~1', 1.5).texture).toBe('img1')
    expect(at(input, 'box', 2.5).texture).toBe('')
    expect(NODE_SPECS.setTexture.flowIn).toBe(true)
  })
})

describe('wait until and frame-by-frame repeats', () => {
  const time = (): GNode => N('t', 'time')
  it('Wait until carries on the frame the check turns true', () => {
    const s = scene(
      [N('st', 'onStart'), N('wu', 'waitUntil'), N('cmp', 'compare', { op: '≥', b: 2 }), time(), N('set', 'setVar', { var: 'r', value: 1 })],
      [A('st', 'wu'), A('wu', 'set'), W('t', 'out', 'cmp', 'a'), W('cmp', 'out', 'wu', 'cond')],
      { vars: [V('r', 'number', 0)] }
    )
    expect(vars(s, 1.9).r).toBe(0)
    expect(vars(s, 2).r).toBe(1)
  })
  it('Wait until goes straight on when the check is already true', () => {
    const s = scene([N('st', 'onStart'), N('wu', 'waitUntil', { cond: 1 }), N('set', 'setVar', { var: 'r', value: 1 })], [A('st', 'wu'), A('wu', 'set')], { vars: [V('r', 'number', 0)] })
    expect(vars(s, 0).r).toBe(1)
  })
  it('Repeat until loops once a frame until the check is true, then carries on', () => {
    // Count up every frame until n reaches 10, then mark done.
    const s = scene(
      [N('st', 'onStart'), N('ru', 'repeatUntil'), N('get', 'getVar', { var: 'n' }), N('cmp', 'compare', { op: '≥', b: 10 }), N('inc', 'changeVar', { var: 'n', by: 1 }), N('done', 'setVar', { var: 'd', value: 1 })],
      [A('st', 'ru'), A('ru', 'inc', 'loop'), A('ru', 'done'), W('get', 'out', 'cmp', 'a'), W('cmp', 'out', 'ru', 'cond')],
      { vars: [V('n', 'number', 0), V('d', 'number', 0)] }
    )
    expect(vars(s, 0).n).toBe(1)
    expect(vars(s, 5 / 30).n).toBe(6)
    expect(vars(s, 5 / 30).d).toBe(0)
    expect(vars(s, 2).n).toBe(10)
    expect(vars(s, 2).d).toBe(1)
  })
  it('Repeat while stops looping when the check goes false', () => {
    const s = scene(
      [N('st', 'onStart'), N('rw', 'repeatWhile'), N('cmp', 'compare', { op: '<', b: 1 }), time(), N('inc', 'changeVar', { var: 'n', by: 1 })],
      [A('st', 'rw'), A('rw', 'inc', 'loop'), W('t', 'out', 'cmp', 'a'), W('cmp', 'out', 'rw', 'cond')],
      { vars: [V('n', 'number', 0)] }
    )
    // Frames 0..29 are before 1s.
    expect(vars(s, 3).n).toBe(30)
  })
  it('Repeat for loops for that long, then carries on', () => {
    const s = scene(
      [N('st', 'onStart'), N('rf', 'repeatFor', { seconds: 0.5 }), N('inc', 'changeVar', { var: 'n', by: 1 }), N('done', 'setVar', { var: 'd', value: 1 })],
      [A('st', 'rf'), A('rf', 'inc', 'loop'), A('rf', 'done')],
      { vars: [V('n', 'number', 0), V('d', 'number', 0)] }
    )
    expect(vars(s, 0.4).d).toBe(0)
    expect(vars(s, 1).n).toBe(15)
    expect(vars(s, 1).d).toBe(1)
  })
  it('a Repeat until that never ends keeps going without freezing', () => {
    const s = scene(
      [N('st', 'onStart'), N('ru', 'repeatUntil', { cond: 0 }), N('mv', 'moveBy', { obj: 'box', by: '0,0.1,0', per: 'once' })],
      [A('st', 'ru'), A('ru', 'mv', 'loop')]
    )
    expect(at(s, 'box', 1).py).toBeCloseTo(3.1, 5)
  })
})
