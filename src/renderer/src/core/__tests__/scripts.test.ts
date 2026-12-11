import { describe, expect, it } from 'vitest'
import { hexToHsl, mixColors, shiftColor } from '../color'
import { addRecipe, evalGraphDetailed, NODE_SPECS, RECIPES, type RecipeKind } from '../graph'
import { setSimInput, simAt, simulate, type SimInput } from '../sim'
import { evaluateObject } from '../evaluate'
import { newObject } from '../factory'
import type { GNode, GNodeType, NodeGraph, Variable } from '../types'

let n = 0
const mk = (p: string): string => `${p}${++n}`
const node = (id: string, type: GNodeType, data: Record<string, number | string> = {}): GNode =>
  ({ id, type, position: { x: 0, y: 0 }, data: { ...NODE_SPECS[type].fields, ...data } })
const wire = (source: string, sourceHandle: string, target: string, targetHandle: string) =>
  ({ id: mk('e'), source, sourceHandle, target, targetHandle })
const scene = (graph: NodeGraph, variables: Variable[] = [], extra: SimInput['objects'] = []): SimInput =>
  ({ fps: 30, variables, objects: [{ id: 'self', visible: true, graph }, ...extra] })

const count: Variable = { id: 'c', name: 'Count', type: 'number', initial: 0 }
const flag: Variable = { id: 'f', name: 'On', type: 'bool', initial: 0 }
const tint: Variable = { id: 'k', name: 'Tint', type: 'color', initial: '#ff0000' }

describe('colors', () => {
  it('shifts hue around the wheel and keeps saturation', () => {
    const [h, s] = hexToHsl(shiftColor('#ff0000', 120))
    expect(h).toBeCloseTo(120, 0)
    expect(s).toBeCloseTo(1, 2)
    expect(shiftColor('#ff0000', 360)).toBe('#ff0000')
  })
  it('lightens and mixes', () => {
    expect(hexToHsl(shiftColor('#804040', 0, 0.2))[2]).toBeGreaterThan(hexToHsl('#804040')[2])
    expect(mixColors('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mixColors('#000000', '#ffffff', 5)).toBe('#ffffff')
  })
})

describe('events and variables', () => {
  it('On start runs once at 0s', () => {
    const g = { nodes: [node('s', 'onStart'), node('a', 'changeVar', { var: 'c', by: 1 })], edges: [wire('s', 'then', 'a', 'run')] }
    expect(simulate(scene(g, [count]), 0).vars.c).toBe(1)
    expect(simulate(scene(g, [count]), 5).vars.c).toBe(1)
  })

  it('Every few seconds fires on each multiple, not at 0s', () => {
    const g = { nodes: [node('s', 'everySeconds', { seconds: 1 }), node('a', 'changeVar', { var: 'c', by: 1 })], edges: [wire('s', 'then', 'a', 'run')] }
    expect(simulate(scene(g, [count]), 0.99).vars.c).toBe(0)
    expect(simulate(scene(g, [count]), 1).vars.c).toBe(1)
    expect(simulate(scene(g, [count]), 3.5).vars.c).toBe(3)
  })

  it('Every frame fires once per frame; change by a minus number takes away', () => {
    const g = { nodes: [node('s', 'everyFrame'), node('a', 'changeVar', { var: 'c', by: -2 })], edges: [wire('s', 'then', 'a', 'run')] }
    // Frames 0..30 inclusive at 1s.
    expect(simulate(scene(g, [count]), 1).vars.c).toBe(-62)
  })

  it('At time fires once when reached', () => {
    const g = { nodes: [node('s', 'atTime', { time: 2 }), node('a', 'setVar', { var: 'c', value: 7 })], edges: [wire('s', 'then', 'a', 'run')] }
    expect(simulate(scene(g, [count]), 1.9).vars.c).toBe(0)
    expect(simulate(scene(g, [count]), 2).vars.c).toBe(7)
  })

  it('actions chain with then, and Set variable reads a plugged-in value', () => {
    const g = {
      nodes: [node('s', 'onStart'), node('a', 'setVar', { var: 'c', value: 3 }), node('b', 'changeVar', { var: 'c' }), node('g', 'getVar', { var: 'c' })],
      edges: [wire('s', 'then', 'a', 'run'), wire('a', 'then', 'b', 'run'), wire('g', 'out', 'b', 'by')]
    }
    // Set to 3, then add itself: 6.
    expect(simulate(scene(g, [count]), 0).vars.c).toBe(6)
  })

  it('If follows the true or false wire', () => {
    const g = {
      nodes: [
        node('s', 'everySeconds', { seconds: 1 }),
        node('if', 'ifGate'),
        node('get', 'getVar', { var: 'c' }),
        node('cmp', 'compare', { op: '<', b: 3 }),
        node('inc', 'changeVar', { var: 'c', by: 1 }),
        node('flag', 'setVar', { var: 'f', value: 1 })
      ],
      edges: [wire('s', 'then', 'if', 'run'), wire('get', 'out', 'cmp', 'a'), wire('cmp', 'out', 'if', 'cond'), wire('if', 'true', 'inc', 'run'), wire('if', 'false', 'flag', 'run')]
    }
    const at3 = simulate(scene(g, [count, flag]), 3)
    expect(at3.vars.c).toBe(3)
    expect(at3.vars.f).toBe(0)
    const at4 = simulate(scene(g, [count, flag]), 4)
    expect(at4.vars.c).toBe(3)
    expect(at4.vars.f).toBe(1)
  })

  it('Repeat runs its loop wire N times, then carries on', () => {
    const g = {
      nodes: [node('s', 'onStart'), node('r', 'repeat', { times: 4 }), node('inc', 'changeVar', { var: 'c', by: 1 }), node('done', 'toggleVar', { var: 'f' })],
      edges: [wire('s', 'then', 'r', 'run'), wire('r', 'loop', 'inc', 'run'), wire('r', 'then', 'done', 'run')]
    }
    const s = simulate(scene(g, [count, flag]), 0)
    expect(s.vars.c).toBe(4)
    expect(s.vars.f).toBe(1)
  })

  it('a runaway loop is cut off instead of freezing', () => {
    const g = {
      nodes: [node('s', 'everyFrame'), node('r', 'repeat', { times: 1000 }), node('r2', 'repeat', { times: 1000 }), node('inc', 'changeVar', { var: 'c', by: 1 })],
      edges: [wire('s', 'then', 'r', 'run'), wire('r', 'loop', 'r2', 'run'), wire('r2', 'loop', 'inc', 'run')]
    }
    const t0 = performance.now()
    const s = simulate(scene(g, [count]), 0.1)
    expect(performance.now() - t0).toBeLessThan(2000)
    expect(s.vars.c).toBeGreaterThan(0)
    expect(s.vars.c).toBeLessThan(5000 * 4)
  })

  it('When it becomes true fires on each false-to-true switch', () => {
    const g = {
      nodes: [node('w', 'whenTrue'), node('wave', 'sin', { amp: 1, freq: 1 }), node('cmp', 'compare', { op: '>', b: 0.5 }), node('inc', 'changeVar', { var: 'c', by: 1 })],
      edges: [wire('wave', 'out', 'cmp', 'a'), wire('cmp', 'out', 'w', 'cond'), wire('w', 'then', 'inc', 'run')]
    }
    // The wave rises past 0.5 once per second.
    expect(simulate(scene(g, [count]), 3.9).vars.c).toBe(4)
  })

  it('colors: set and shift a color variable', () => {
    const g = {
      nodes: [node('s', 'onStart'), node('set', 'setColorVar', { var: 'k', color: '#00ff00' }), node('e', 'everySeconds', { seconds: 1 }), node('sh', 'shiftColor', { var: 'k', hue: 120 })],
      edges: [wire('s', 'then', 'set', 'run'), wire('e', 'then', 'sh', 'run')]
    }
    expect(simulate(scene(g, [tint]), 0).vars.k).toBe('#00ff00')
    expect(simulate(scene(g, [tint]), 1).vars.k).toBe('#0000ff')
    expect(simulate(scene(g, [tint]), 2).vars.k).toBe('#ff0000')
  })

  it('show / hide / toggle objects, including other objects', () => {
    const g = {
      nodes: [node('s', 'onStart'), node('h', 'setVisible', { obj: 'other', mode: 'hide' }), node('e', 'everySeconds', { seconds: 1 }), node('t', 'setVisible', { obj: 'self', mode: 'toggle' })],
      edges: [wire('s', 'then', 'h', 'run'), wire('e', 'then', 't', 'run')]
    }
    const other = { id: 'other', visible: true, graph: { nodes: [], edges: [] } }
    expect(simulate(scene(g, [], [other]), 0).visible).toEqual({ other: false })
    expect(simulate(scene(g, [], [other]), 1).visible.self).toBe(false)
    expect(simulate(scene(g, [], [other]), 2).visible.self).toBe(true)
  })

  it('a switched-off script does nothing', () => {
    const g = { disabled: true, nodes: [node('s', 'onStart'), node('a', 'changeVar', { var: 'c', by: 1 })], edges: [wire('s', 'then', 'a', 'run')] }
    expect(simulate(scene(g, [count]), 1).vars.c).toBe(0)
  })

  it('actions without a variable picked are ignored', () => {
    const g = { nodes: [node('s', 'everyFrame'), node('a', 'changeVar', { var: '' }), node('b', 'shiftColor', { var: 'c' })], edges: [wire('s', 'then', 'a', 'run'), wire('a', 'then', 'b', 'run')] }
    expect(simulate(scene(g, [count]), 1).vars).toEqual({ c: 0 })
  })
})

describe('logic blocks', () => {
  const run = (nodes: GNode[], edges: ReturnType<typeof wire>[], key: string) => evalGraphDetailed({ nodes, edges }, 0).values[key]
  it('compare, and, or, not, true/false', () => {
    expect(run([node('c', 'compare', { a: 2, op: '≥', b: 2 })], [], 'c:out')).toBe(1)
    expect(run([node('c', 'compare', { a: 1, op: '≠', b: 1 })], [], 'c:out')).toBe(0)
    const t = node('t', 'bool', { on: 1 }), f = node('f', 'bool', { on: 0 })
    expect(run([t, f, node('x', 'and')], [wire('t', 'out', 'x', 'a'), wire('f', 'out', 'x', 'b')], 'x:out')).toBe(0)
    expect(run([t, f, node('x', 'or')], [wire('t', 'out', 'x', 'a'), wire('f', 'out', 'x', 'b')], 'x:out')).toBe(1)
    expect(run([f, node('x', 'not')], [wire('f', 'out', 'x', 'in')], 'x:out')).toBe(1)
  })
  it('subtract, divide by zero, random stays in range and repeats', () => {
    const a = node('a', 'number', { value: 6 }), b = node('b', 'number', { value: 0 })
    expect(run([a, b, node('x', 'divide')], [wire('a', 'out', 'x', 'a'), wire('b', 'out', 'x', 'b')], 'x:out')).toBe(0)
    expect(run([a, b, node('x', 'subtract')], [wire('a', 'out', 'x', 'a'), wire('b', 'out', 'x', 'b')], 'x:out')).toBe(6)
    const r = node('r', 'random', { min: 5, max: 10 })
    for (let t = 0; t < 3; t += 0.1) {
      const v = evalGraphDetailed({ nodes: [r], edges: [] }, t).values['r:out'] as number
      expect(v).toBeGreaterThanOrEqual(5)
      expect(v).toBeLessThanOrEqual(10)
      expect(evalGraphDetailed({ nodes: [r], edges: [] }, t).values['r:out']).toBe(v)
    }
  })
  it('Set color and Show when results', () => {
    const g = { nodes: [node('c', 'color', { color: '#123456' }), node('o', 'colorOut'), node('b', 'bool', { on: 0 }), node('v', 'visibleOut')], edges: [wire('c', 'out', 'o', 'color'), wire('b', 'out', 'v', 'cond')] }
    const r = evalGraphDetailed(g, 0)
    expect(r.color).toBe('#123456')
    expect(r.visible).toBe(false)
  })
})

describe('runtime cache', () => {
  it('scrubbing forward, back and jumping gives the same answers as running from scratch', () => {
    const g = {
      nodes: [node('e', 'everySeconds', { seconds: 0.5 }), node('a', 'changeVar', { var: 'c', by: 1 }), node('f', 'everyFrame'), node('sh', 'shiftColor', { var: 'k', hue: 3 })],
      edges: [wire('e', 'then', 'a', 'run'), wire('f', 'then', 'sh', 'run')]
    }
    const input = scene(g, [count, tint])
    setSimInput(input)
    for (const t of [0, 3.3, 1.2, 40, 39.9, 12, 0.5, 80]) {
      const want = simulate(input, t)
      const got = simAt(t)
      expect(got.vars).toEqual(want.vars)
    }
  })

  it('evaluateObject applies a script color and a script hide', () => {
    const o = newObject('box')
    o.graph = {
      nodes: [node('s', 'onStart'), node('h', 'setVisible', { mode: 'hide' }), node('c', 'color', { color: '#00ff00' }), node('out', 'colorOut')],
      edges: [wire('s', 'then', 'h', 'run'), wire('c', 'out', 'out', 'color')]
    }
    setSimInput({ fps: 30, objects: [o] })
    const r = evaluateObject(o, 1)
    expect(r.visible).toBe(false)
    expect(r.color).toBe('#00ff00')
  })
})

describe('recipes', () => {
  for (const k of Object.keys(RECIPES) as RecipeKind[]) {
    it(`${k} makes a script that does something`, () => {
      const { graph, variables } = addRecipe({ nodes: [], edges: [] }, k, { objName: 'Box', color: '#ff0000', mkId: mk })
      const input: SimInput = { fps: 30, variables, objects: [{ id: 'self', visible: true, graph }] }
      const changed = [0.25, 1, 2.1, 3.3, 6].some((t) => {
        const s = simulate(input, t)
        const r = evalGraphDetailed(graph, t, { state: s, fps: 30 })
        const a = simulate(input, 0)
        return JSON.stringify(s) !== JSON.stringify(a) || r.color !== evalGraphDetailed(graph, 0, { state: a, fps: 30 }).color || Object.keys(r.offsets).length > 0
      })
      expect(changed).toBe(true)
      for (const v of variables) expect(v.name.startsWith('Box ')).toBe(true)
    })
  }
  it('count up stops at 5', () => {
    const { graph, variables } = addRecipe({ nodes: [], edges: [] }, 'countUp', { objName: 'Box', color: '#ff0000', mkId: mk })
    const s = simulate({ fps: 30, variables, objects: [{ id: 'self', visible: true, graph }] }, 20)
    expect(s.vars[variables[0].id]).toBe(5)
  })
})
