import { describe, expect, it } from 'vitest'
import { checkScript, defaultData, easeValue, estimateSize, formatNumber, liveValues, messagesOf, NODE_GROUPS, NODE_SPECS, tidyLayout, type Val } from '../graph'
import { cloneOf, lookAngles, resolveObject, simulate, worldAt, type SimInput, type SimObject } from '../sim'
import { recipeScript, type RecipeKind } from '../scripts'
import { DEFAULT_VALUES, type GEdge, type GNode, type GNodeType, type Script, type Variable } from '../types'

let k = 0
const mk = (p: string): string => `${p}${k++}`
const N = (id: string, type: GNodeType, data: Record<string, number | string> = {}): GNode =>
  ({ id, type, position: { x: 0, y: 0 }, data: { ...defaultData(type), ...data } })
const A = (a: string, b: string, h = 'then'): GEdge => ({ id: `${a}>${b}:${h}`, source: a, sourceHandle: h, target: b, targetHandle: 'run' })
const W = (a: string, ah: string, b: string, bh: string): GEdge => ({ id: `${a}.${ah}>${b}.${bh}`, source: a, sourceHandle: ah, target: b, targetHandle: bh })
const O = (id: string, extra: Partial<SimObject> = {}): SimObject =>
  ({ id, name: id, visible: true, color: '#ffffff', base: { ...DEFAULT_VALUES }, tracks: {}, ...extra })
const V = (id: string, type: Variable['type'], initial: Variable['initial']): Variable => ({ id, name: id, type, initial })

function scene(nodes: GNode[], edges: GEdge[], opts: { vars?: Variable[]; objects?: SimObject[]; scripts?: Script[]; beats?: number[] } = {}): SimInput {
  return {
    objects: opts.objects ?? [O('box'), O('ball', { base: { ...DEFAULT_VALUES, px: 3 } }), O('cam', { base: { ...DEFAULT_VALUES, pz: 8 } })],
    scripts: [{ id: 'main', name: 'Main', nodes, edges }, ...(opts.scripts ?? [])],
    variables: opts.vars ?? [],
    fps: 30,
    beats: opts.beats
  }
}
function at(input: SimInput, id: string, t: number) {
  const o = input.objects.find((x) => x.id === cloneOf(id))!
  return resolveObject(o, id, simulate(input, t), t)
}
const vars = (input: SimInput, t: number): Record<string, Val> => simulate(input, t).vars
/** The value a value block feeds into a variable on every frame. */
function valueOf(nodes: GNode[], edges: GEdge[], t: number, opts: Parameters<typeof scene>[2] = {}): Val {
  const s = scene([N('f', 'everyFrame'), N('set', 'setVar', { var: 'out' }), ...nodes], [A('f', 'set'), ...edges], { vars: [V('out', 'text', '')], ...opts })
  s.variables = [{ id: 'out', name: 'out', type: 'number', initial: 0 }]
  return vars(s, t).out
}

describe('new blocks are complete', () => {
  it('every new block has a one-line description and a palette group', () => {
    const listed = new Set(NODE_GROUPS.flatMap((g) => g.types))
    for (const t of ['glideTo', 'glideTurn', 'glideSize', 'glideProp', 'glideColor', 'lookAt', 'cameraLookAt', 'cameraZoom', 'resetTimer', 'forEachClone',
      'deleteAllClones', 'stopwatch', 'lerp', 'mapRange', 'ease', 'progress', 'oscillate', 'randomInt', 'randomChoice', 'mod', 'formatNumber', 'textFormat',
      'beatPhase', 'cloneCount'] as GNodeType[]) {
      expect(NODE_SPECS[t].help.length, t).toBeGreaterThan(10)
      expect(NODE_SPECS[t].help.includes('\n'), t).toBe(false)
      expect(listed.has(t), t).toBe(true)
    }
  })
  it('notes and frames are not blocks: hidden from the palette, never run', () => {
    expect(NODE_SPECS.note.decor && NODE_SPECS.note.hidden).toBe(true)
    expect(NODE_SPECS.frame.decor && NODE_SPECS.frame.hidden).toBe(true)
    const s = scene([N('st', 'onStart'), N('n', 'note', { text: 'hi' }), N('fr', 'frame'), N('mv', 'moveBy', { obj: 'box', by: '1,0,0' })], [A('st', 'mv')])
    expect(at(s, 'box', 1).px).toBe(1)
  })
})

describe('eases', () => {
  it('start at 0 and end at 1', () => {
    for (const e of ['smooth', 'linear', 'in', 'out', 'back', 'bounce', 'elastic']) {
      expect(easeValue(e, 0), e).toBeCloseTo(0)
      expect(easeValue(e, 1), e).toBeCloseTo(1)
      expect(easeValue(e, -3), e).toBeCloseTo(0)
      expect(easeValue(e, 7), e).toBeCloseTo(1)
    }
    expect(easeValue('linear', 0.25)).toBe(0.25)
    expect(easeValue('smooth', 0.5)).toBeCloseTo(0.5)
    expect(easeValue('in', 0.5)).toBeLessThan(0.5)
    expect(easeValue('out', 0.5)).toBeGreaterThan(0.5)
    // Overshoot goes past the end before settling.
    expect(Math.max(...Array.from({ length: 50 }, (_, i) => easeValue('back', i / 50)))).toBeGreaterThan(1)
  })
})

describe('glides', () => {
  it('Glide to moves smoothly over the seconds, then holds and carries on', () => {
    const s = scene(
      [N('st', 'onStart'), N('g', 'glideTo', { obj: 'box', to: '4,0,0', seconds: 2, ease: 'linear' }), N('hide', 'setVisible', { obj: 'ball', mode: 'hide' })],
      [A('st', 'g'), A('g', 'hide')]
    )
    expect(at(s, 'box', 0).px).toBeCloseTo(0)
    expect(at(s, 'box', 1).px).toBeCloseTo(2)
    expect(at(s, 'box', 2).px).toBeCloseTo(4)
    expect(at(s, 'box', 5).px).toBeCloseTo(4)
    // "Then" waits for the glide.
    expect(at(s, 'ball', 1.9).visible).toBe(true)
    expect(at(s, 'ball', 2).visible).toBe(false)
  })
  it('a glide starts from where the object is, keyframes and moves included', () => {
    const s = scene(
      [N('st', 'onStart'), N('mv', 'moveBy', { obj: 'ball', by: '1,0,0' }), N('g', 'glideTo', { obj: 'ball', to: '0,0,0', seconds: 1, ease: 'linear' })],
      [A('st', 'mv'), A('mv', 'g')]
    )
    expect(at(s, 'ball', 0).px).toBeCloseTo(4)
    expect(at(s, 'ball', 0.5).px).toBeCloseTo(2)
    expect(at(s, 'ball', 1).px).toBeCloseTo(0)
  })
  it('two glides chained in a loop go back and forth forever', () => {
    const s = scene(
      [N('st', 'onStart'), N('a', 'glideTo', { obj: 'box', to: '2,0,0', seconds: 1, ease: 'linear' }), N('b', 'glideTo', { obj: 'box', to: '0,0,0', seconds: 1, ease: 'linear' })],
      [A('st', 'a'), A('a', 'b'), A('b', 'a')]
    )
    expect(at(s, 'box', 1).px).toBeCloseTo(2)
    expect(at(s, 'box', 1.5).px).toBeCloseTo(1)
    expect(at(s, 'box', 2).px).toBeCloseTo(0)
    expect(at(s, 'box', 9).px).toBeCloseTo(2)
  })
  it('Glide size, Glide turn and Glide property', () => {
    const s = scene(
      [N('st', 'onStart'), N('sz', 'glideSize', { obj: 'box', size: 3, seconds: 1, ease: 'linear' }), N('tr', 'glideTurn', { obj: 'ball', to: '0,90,0', seconds: 1, ease: 'linear' }),
        N('op', 'glideProp', { obj: 'cam', prop: 'opacity', value: 0, seconds: 2, ease: 'linear' })],
      [A('st', 'sz'), A('st', 'tr'), A('st', 'op')]
    )
    expect(at(s, 'box', 0.5).sx).toBeCloseTo(2)
    expect(at(s, 'box', 0.5).sz).toBeCloseTo(2)
    expect(at(s, 'ball', 0.5).ry).toBeCloseTo(45)
    expect(at(s, 'cam', 1).opacity).toBeCloseTo(0.5)
    expect(at(s, 'cam', 3).opacity).toBeCloseTo(0)
  })
  it('0 seconds jumps straight there and carries on at once', () => {
    const s = scene(
      [N('st', 'onStart'), N('g', 'glideTo', { obj: 'box', to: '5,0,0', seconds: 0 }), N('hide', 'setVisible', { obj: 'box', mode: 'hide' })],
      [A('st', 'g'), A('g', 'hide')]
    )
    expect(at(s, 'box', 0).px).toBe(5)
    expect(at(s, 'box', 0).visible).toBe(false)
  })
  it('Move to during a glide stops the glide', () => {
    const s = scene(
      [N('st', 'onStart'), N('g', 'glideTo', { obj: 'box', to: '4,0,0', seconds: 2, ease: 'linear' }), N('ev', 'atTime', { time: 1 }), N('mv', 'moveTo', { obj: 'box', to: '-1,0,0' })],
      [A('st', 'g'), A('ev', 'mv')]
    )
    expect(at(s, 'box', 1.5).px).toBe(-1)
  })
  it('Fade color to blends between the colors', () => {
    const s = scene([N('st', 'onStart'), N('c', 'glideColor', { obj: 'box', color: '#000000', seconds: 1, ease: 'linear' })], [A('st', 'c')])
    expect(at(s, 'box', 0).color).toBe('#ffffff')
    const mid = at(s, 'box', 0.5).color!
    expect(parseInt(mid.slice(1, 3), 16)).toBeGreaterThan(80)
    expect(parseInt(mid.slice(1, 3), 16)).toBeLessThan(180)
    expect(at(s, 'box', 2).color).toBe('#000000')
  })
  it('Zoom camera glides the field of view', () => {
    const s = scene([N('st', 'onStart'), N('z', 'cameraZoom', { obj: 'cam', fov: 30, seconds: 2, ease: 'linear' })], [A('st', 'z')])
    expect(at(s, 'cam', 1).fov).toBeCloseTo(40)
    expect(at(s, 'cam', 3).fov).toBeCloseTo(30)
    expect(NODE_SPECS.cameraZoom.camera).toBe(true)
  })
  it('a clone made mid-glide starts where the original is and stays there', () => {
    const s = scene(
      [N('st', 'onStart'), N('g', 'glideTo', { obj: 'box', to: '2,0,0', seconds: 2, ease: 'linear' }), N('ev', 'atTime', { time: 1 }), N('cl', 'clone', { obj: 'box' })],
      [A('st', 'g'), A('ev', 'cl')]
    )
    expect(at(s, 'box~1', 1.5).px).toBeCloseTo(1)
    expect(at(s, 'box', 2).px).toBeCloseTo(2)
  })
})

describe('facing and the camera', () => {
  it('lookAngles turns +Z toward the direction, staying upright', () => {
    const toward = ([rx, ry]: number[]): number[] => {
      const a = (rx * Math.PI) / 180, b = (ry * Math.PI) / 180
      return [Math.sin(b), -Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a)]
    }
    for (const d of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0.6, 0.48, -0.64], [0, 0.7071, 0.7071], [0.3, -0.4, 0.866]]) {
      const len = Math.hypot(d[0], d[1], d[2])
      const u = d.map((x) => x / len)
      const r = lookAngles(u[0], u[1], u[2])
      toward(r).forEach((x, i) => expect(x, `${d}`).toBeCloseTo(u[i], 4))
      expect(Math.abs(r[0]), 'upright').toBeLessThanOrEqual(90.0001)
    }
    expect(lookAngles(0, 0, -1)[1]).toBeCloseTo(180)
  })
  it('Face toward turns an object to face another, every frame', () => {
    const s = scene(
      [N('f', 'everyFrame'), N('look', 'lookAt', { obj: 'box', how: 'side' }), N('p', 'positionOf', { obj: 'ball' })],
      [A('f', 'look'), W('p', 'out', 'look', 'at')]
    )
    expect(at(s, 'box', 0.5).ry).toBeCloseTo(90)
    const back = scene([N('st', 'onStart'), N('look', 'lookAt', { obj: 'box', at: '0,0,-5' })], [A('st', 'look')])
    expect(at(back, 'box', 0).ry).toBeCloseTo(180)
    expect(at(back, 'box', 0).rx).toBeCloseTo(0)
  })
  it('Point camera at sets where the camera looks', () => {
    const s = scene(
      [N('f', 'everyFrame'), N('aim', 'cameraLookAt', { obj: 'cam' }), N('p', 'positionOf', { obj: 'ball' })],
      [A('f', 'aim'), W('p', 'out', 'aim', 'at')]
    )
    const c = at(s, 'cam', 1)
    expect([c.tx, c.ty, c.tz]).toEqual([3, 0, 0])
  })
})

describe('timers, clones and loops', () => {
  it('Stopwatch counts from 0s, and from each Reset stopwatch', () => {
    const nodes = [N('sw', 'stopwatch', { name: 'Lap' })]
    expect(valueOf(nodes, [W('sw', 'out', 'set', 'value')], 1.5)).toBeCloseTo(1.5)
    const reset = [N('ev', 'atTime', { time: 2 }), N('r', 'resetTimer', { name: 'lap ' })]
    expect(valueOf([...nodes, ...reset], [W('sw', 'out', 'set', 'value'), A('ev', 'r')], 3.5)).toBeCloseTo(1.5)
  })
  it('For each clone runs once per copy, with its number', () => {
    const s = scene(
      [N('st', 'onStart'), N('rep', 'repeat', { times: 3 }), N('cl', 'clone', { obj: 'box' }), N('ev', 'atTime', { time: 1 }), N('each', 'forEachClone', { obj: 'box' }),
        N('mv', 'moveBy', {}), N('sum', 'changeVar', { var: 'n' })],
      [A('st', 'rep'), A('rep', 'cl', 'loop'), A('ev', 'each'), A('each', 'mv', 'loop'), W('each', 'clone', 'mv', 'obj'), W('each', 'index', 'mv', 'by'),
        A('mv', 'sum'), W('each', 'index', 'sum', 'by')],
      { vars: [V('n', 'number', 0)] }
    )
    expect(at(s, 'box~1', 2).px).toBe(1)
    expect(at(s, 'box~3', 2).px).toBe(3)
    expect(at(s, 'box', 2).px).toBe(0)
    expect(vars(s, 2).n).toBe(6)
  })
  it('Delete all clones removes every copy; Number of clones counts them', () => {
    const s = scene(
      [N('st', 'onStart'), N('rep', 'repeat', { times: 4 }), N('cl', 'clone', { obj: 'box' }), N('ev', 'atTime', { time: 1 }), N('del', 'deleteAllClones', { obj: 'box' }),
        N('f', 'everyFrame'), N('set', 'setVar', { var: 'n' }), N('cnt', 'cloneCount', { obj: 'box' })],
      [A('st', 'rep'), A('rep', 'cl', 'loop'), A('ev', 'del'), A('f', 'set'), W('cnt', 'out', 'set', 'value')],
      { vars: [V('n', 'number', 0)] }
    )
    expect(vars(s, 0.5).n).toBe(4)
    expect(at(s, 'box~2', 0.5).visible).toBe(true)
    expect(vars(s, 1.5).n).toBe(0)
    expect(at(s, 'box~2', 1.5).visible).toBe(false)
    expect(at(s, 'box', 1.5).visible).toBe(true)
  })
})

describe('new values', () => {
  const v = (type: GNodeType, data: Record<string, number | string>, t = 0, opts: Parameters<typeof scene>[2] = {}, handle = 'out'): Val =>
    valueOf([N('x', type, data)], [W('x', handle, 'set', 'value')], t, opts)
  it('Blend mixes numbers and positions', () => {
    expect(v('lerp', { a: 0, b: 10, amount: 0.25 })).toBe(2.5)
    const s2 = scene([N('f', 'everyFrame'), N('set', 'setVar', { var: 'p' }), N('va', 'vector', { x: 2, y: 4, z: 6 }), N('x', 'lerp', { a: 0, amount: 0.5 })],
      [A('f', 'set'), W('x', 'out', 'set', 'value'), W('va', 'out', 'x', 'b')], { vars: [V('p', 'vector', [0, 0, 0])] })
    expect(vars(s2, 0).p).toEqual([1, 2, 3])
  })
  it('Map range, with and without staying inside', () => {
    expect(v('mapRange', { in: 0.5, fromLo: 0, fromHi: 1, toLo: 0, toHi: 360 })).toBe(180)
    expect(v('mapRange', { in: 2, fromLo: 0, fromHi: 1, toLo: 0, toHi: 10 })).toBe(10)
    expect(v('mapRange', { in: 2, fromLo: 0, fromHi: 1, toLo: 0, toHi: 10, clamp: '0' })).toBe(20)
    expect(v('mapRange', { in: 5, fromLo: 1, fromHi: 1, toLo: 3, toHi: 9 })).toBe(3)
  })
  it('Ease and Progress', () => {
    expect(v('ease', { in: 0.5, ease: 'linear' })).toBe(0.5)
    expect(v('progress', { start: 1, length: 2, ease: 'linear' }, 0.5)).toBe(0)
    expect(v('progress', { start: 1, length: 2, ease: 'linear' }, 2)).toBeCloseTo(0.5)
    expect(v('progress', { start: 1, length: 2, ease: 'linear' }, 4)).toBe(1)
  })
  it('Back and forth goes from one number to the other and back', () => {
    const d = { from: 2, to: 4, seconds: 1, style: 'straight' }
    expect(v('oscillate', d, 0)).toBeCloseTo(2)
    expect(v('oscillate', d, 0.5)).toBeCloseTo(3)
    expect(v('oscillate', d, 1)).toBeCloseTo(4)
    expect(v('oscillate', d, 1.5)).toBeCloseTo(3)
    expect(v('oscillate', { ...d, style: 'smooth' }, 0.5)).toBeCloseTo(3)
    expect(v('oscillate', { ...d, style: 'smooth' }, 0.25)).toBeLessThan(2.5)
  })
  it('Random whole number stays whole and in range, the same every run', () => {
    const seen = new Set<number>()
    for (let i = 0; i < 60; i++) {
      const x = v('randomInt', { min: 1, max: 6 }, i / 30) as number
      expect(Number.isInteger(x)).toBe(true)
      expect(x).toBeGreaterThanOrEqual(1)
      expect(x).toBeLessThanOrEqual(6)
      seen.add(x)
    }
    expect(seen.size).toBeGreaterThan(3)
    expect(v('randomInt', { min: 1, max: 6 }, 0.4)).toBe(v('randomInt', { min: 1, max: 6 }, 0.4))
  })
  it('Pick at random picks one of the filled-in values', () => {
    const s = scene([N('f', 'everyFrame'), N('set', 'setVar', { var: 'w' }), N('x', 'randomChoice', { a: 'red', b: 'blue', c: '' })],
      [A('f', 'set'), W('x', 'out', 'set', 'value')], { vars: [V('w', 'text', '')] })
    const seen = new Set(Array.from({ length: 40 }, (_, i) => vars(s, i / 30).w))
    expect([...seen].sort()).toEqual(['blue', 'red'])
  })
  it('Remainder counts round, also for minus numbers', () => {
    expect(v('mod', { a: 7, b: 3 })).toBe(1)
    expect(v('mod', { a: -1, b: 3 })).toBe(2)
    expect(v('mod', { a: 5, b: 0 })).toBe(0)
  })
  it('Beat progress goes 0 → 1 between beats', () => {
    expect(v('beatPhase', {}, 1.3, { beats: [1, 1.5, 2] })).toBeCloseTo(0.6)
    expect(v('beatPhase', {}, 0.5, { beats: [1, 1.5, 2] })).toBe(0)
    expect(v('beatPhase', {}, 3, { beats: [1, 1.5, 2] })).toBe(0)
  })
  it('Format number and Fill in text write values out', () => {
    expect(formatNumber(3.14159, 'decimals', 2)).toBe('3.14')
    expect(formatNumber(7, 'zeros', 3)).toBe('007')
    expect(formatNumber(65.4, 'time', 0)).toBe('1:05')
    expect(formatNumber(3.45, 'time', 1)).toBe('0:03.5')
    expect(formatNumber(0.256, 'percent', 0)).toBe('26%')
    const s = scene([N('f', 'everyFrame'), N('set', 'setVar', { var: 'w' }), N('x', 'textFormat', { template: '{a} of {B}', a: 3, b: 10 })],
      [A('f', 'set'), W('x', 'out', 'set', 'value')], { vars: [V('w', 'text', '')] })
    expect(vars(s, 0).w).toBe('3 of 10')
  })
  it('live values show For each clone and the new values', () => {
    const input = scene([N('t', 'mapRange', { in: 0.5 })], [])
    const st = simulate(input, 0)
    const lv = liveValues(input.scripts[0], 0, worldAt(input, st, 0), 30)
    expect(lv['t:out']).toBe(5)
  })
})

describe('checking scripts', () => {
  const ctx = { variables: [{ id: 'n', type: 'number' as const }], objects: ['box'] }
  it('flags missing objects and variables as errors, loose ends as warnings', () => {
    const g = {
      nodes: [N('st', 'onStart'), N('mv', 'moveBy', { obj: '' }), N('chg', 'changeVar', { var: '' }), N('alone', 'setVisible', { obj: 'box' }), N('ev', 'everyFrame'),
        N('gone', 'setColor', { obj: 'deleted' }), N('ok', 'setSize', { obj: 'box' }), N('note', 'note')],
      edges: [A('st', 'mv'), A('mv', 'chg'), A('chg', 'gone'), A('gone', 'ok')]
    }
    const issues = checkScript(g, ctx)
    expect(issues.mv.level).toBe('error')
    expect(issues.mv.msg).toMatch(/Pick an object/)
    expect(issues.chg.msg).toMatch(/Pick a variable/)
    expect(issues.alone).toEqual({ level: 'warn', msg: expect.stringMatching(/Nothing starts/) })
    expect(issues.ev.level).toBe('warn')
    expect(issues.gone.msg).toMatch(/deleted/)
    expect(issues.ok).toBeUndefined()
    expect(issues.st).toBeUndefined()
    expect(issues.note).toBeUndefined()
  })
  it('a wired or variable-bound object input is fine', () => {
    const g = { nodes: [N('st', 'onStart'), N('mv', 'moveBy', { $obj: 'n' }), N('lc', 'lastClone'), N('mv2', 'moveBy')], edges: [A('st', 'mv'), A('mv', 'mv2'), W('lc', 'out', 'mv2', 'obj')] }
    const issues = checkScript(g, ctx)
    expect(issues.mv).toBeUndefined()
    expect(issues.mv2).toBeUndefined()
  })
  it('messages nobody hears (or sends) are warned about', () => {
    const a = { nodes: [N('st', 'onStart'), N('send', 'broadcast', { message: 'Go' })], edges: [A('st', 'send')] }
    const b = { nodes: [N('on', 'onMessage', { message: 'stop' }), N('mv', 'moveBy', { obj: 'box' })], edges: [A('on', 'mv')] }
    const m = messagesOf([a, b])
    expect(checkScript(a, { ...ctx, ...m }).send.msg).toMatch(/listens/)
    expect(checkScript(b, { ...ctx, ...m }).on.msg).toMatch(/sends/)
    const c = { nodes: [N('on', 'onMessage', { message: 'GO ' }), N('mv', 'moveBy', { obj: 'box' })], edges: [A('on', 'mv')] }
    expect(checkScript(a, { ...ctx, ...messagesOf([a, c]) }).send).toBeUndefined()
  })
})

describe('tidy up', () => {
  it('lays a chain out left to right, values left of what they feed, without overlaps', () => {
    const nodes = [N('ev', 'everySeconds'), N('gate', 'ifGate'), N('cmp', 'compare'), N('inc', 'changeVar'), N('grow', 'changeSize'), N('lone', 'onStart'), N('note', 'note')]
    nodes.forEach((n, i) => (n.position = { x: (i * 137) % 400, y: (i * 91) % 300 }))
    const g = { nodes, edges: [A('ev', 'gate'), W('cmp', 'out', 'gate', 'cond'), A('gate', 'inc', 'true'), A('inc', 'grow')] }
    const p = tidyLayout(g)
    expect(p.note).toBeUndefined()
    expect(p.ev.x).toBeLessThan(p.gate.x)
    expect(p.gate.x).toBeLessThan(p.inc.x)
    expect(p.inc.x).toBeLessThan(p.grow.x)
    expect(p.cmp.x).toBeLessThan(p.gate.x)
    expect(p.ev.y).toBe(p.gate.y)
    expect(p.gate.y).toBe(p.grow.y)
    // The lone event is a separate piece, below the first.
    expect(p.lone.y).toBeGreaterThan(p.cmp.y)
    const boxes = Object.entries(p).map(([id, q]) => ({ id, ...q, ...estimateSize(nodes.find((n) => n.id === id)!) }))
    for (const a of boxes) for (const b of boxes) {
      if (a.id >= b.id) continue
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
      expect(overlap, `${a.id} / ${b.id}`).toBe(false)
    }
  })
  it('copes with loops', () => {
    const g = { nodes: [N('st', 'onStart'), N('w', 'wait'), N('inc', 'changeVar')], edges: [A('st', 'w'), A('w', 'inc'), A('inc', 'w')] }
    const p = tidyLayout(g)
    expect(p.st.x).toBeLessThan(p.w.x)
    expect(p.w.x).toBeLessThan(p.inc.x)
  })
})

describe('new recipes', () => {
  const objects = [O('box', { base: { ...DEFAULT_VALUES, px: 1, sx: 2, sy: 2, sz: 2 } }), O('label', { text: 'x' }), O('cam', { base: { ...DEFAULT_VALUES, pz: 8 } })]
  const info = (id: string) => ({ id, name: id, color: '#ff0000', cameraId: 'cam', base: objects.find((o) => o.id === id)!.base })
  const run = (kind: RecipeKind, id = 'box') => {
    const r = recipeScript(kind, info(id), mk)
    return { input: { objects, scripts: [r.script], variables: r.variables, fps: 30 } as SimInput, r }
  }
  it('every new recipe has no mistakes in it', () => {
    for (const kind of ['fadeIn', 'popIn', 'glideLoop', 'colorFade', 'faceCamera', 'cameraFollow', 'cameraPush', 'stopwatchText', 'beatHop', 'cloneWave'] as RecipeKind[]) {
      const { r } = run(kind, kind === 'stopwatchText' ? 'label' : 'box')
      const issues = checkScript(r.script, { variables: r.variables, objects: objects.map((o) => o.id) })
      expect(issues, kind).toEqual({})
    }
  })
  it('Fade in starts invisible and fades in', () => {
    const { input } = run('fadeIn')
    expect(at(input, 'box', 0).opacity).toBe(0)
    expect(at(input, 'box', 0.5).opacity).toBeCloseTo(0.5, 1)
    expect(at(input, 'box', 2).opacity).toBe(1)
    expect(at(input, 'box', 6).opacity).toBe(0)
  })
  it('Pop in grows from 0 to its own size', () => {
    const { input } = run('popIn')
    expect(at(input, 'box', 0).sx).toBeCloseTo(0)
    expect(at(input, 'box', 1).sx).toBeCloseTo(2)
  })
  it('Glide back and forth moves from its own place', () => {
    const { input } = run('glideLoop')
    expect(at(input, 'box', 1).px).toBeCloseTo(3)
    expect(at(input, 'box', 2).px).toBeCloseTo(1)
  })
  it('Camera follows it points the camera at the object', () => {
    const { input } = run('cameraFollow')
    expect(at(input, 'cam', 0.5).tx).toBe(1)
  })
  it('Slow camera zoom pushes in over 4 seconds', () => {
    const { input } = run('cameraPush')
    expect(at(input, 'cam', 2).fov).toBeLessThan(50)
    expect(at(input, 'cam', 4).fov).toBeCloseTo(32)
  })
  it('Stopwatch on screen shows the time running', () => {
    const { input } = run('stopwatchText', 'label')
    expect(at(input, 'label', 3.4).text).toBe('0:03.4')
  })
  it('Row of copies doing the wave: 5 copies that bob one after another', () => {
    const { input } = run('cloneWave')
    const st = simulate(input, 1)
    expect(st.ever.length).toBe(5)
    const ys = [1, 2, 3].map((i) => at(input, `box~${i}`, 1).py)
    expect(new Set(ys.map((y) => y.toFixed(3))).size).toBe(3)
    expect(at(input, 'box~5', 1).px).toBeCloseTo(1 + 1.4 * 5)
  })
  it('Hop on the beat jumps on the beat', () => {
    const { input } = run('beatHop')
    input.beats = [1, 2, 3]
    expect(at(input, 'box', 1).py).toBeCloseTo(0.6)
    expect(at(input, 'box', 1.9).py).toBeLessThan(0.1)
  })
})

describe('the runtime remembers what ran', () => {
  it('lists the blocks that ran on the latest frame', () => {
    const s = scene([N('ev', 'everySeconds', { seconds: 1 }), N('mv', 'moveBy', { obj: 'box' }), N('f', 'everyFrame')], [A('ev', 'mv')])
    expect(simulate(s, 1).ran.sort()).toEqual(['ev', 'f', 'mv'])
    expect(simulate(s, 1.5).ran).toEqual(['f'])
  })
})
