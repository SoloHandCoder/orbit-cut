import { describe, expect, it } from 'vitest'
import { cubicBezierEase } from '../bezier'
import { sampleTrack, setKey } from '../tracks'
import { EASE_PRESETS } from '../presets'
import { applyTransition } from '../transitions'
import { addBehavior, evalGraph, evalGraphDetailed, freeSpot } from '../graph'
import { evaluateObject } from '../evaluate'
import { newObject, newProject, parseProject } from '../factory'
import type { Keyframe, NodeGraph } from '../types'

const k = (t: number, v: number, ease = EASE_PRESETS.Linear): Keyframe => ({ id: `k${t}`, t, v, ease })
let i = 0
const mk = (p: string): string => `${p}${i++}`

describe('bezier speed curve', () => {
  it('linear is identity', () => expect(cubicBezierEase(0, 0, 1, 1)(0.5)).toBeCloseTo(0.5))
  it('ease in starts slow', () => expect(cubicBezierEase(0.42, 0, 1, 1)(0.5)).toBeLessThan(0.5))
  it('ease out starts fast', () => expect(cubicBezierEase(0, 0, 0.58, 1)(0.5)).toBeGreaterThan(0.5))
  it('hits endpoints', () => {
    const f = cubicBezierEase(0.34, 1.56, 0.64, 1)
    expect(f(0)).toBe(0)
    expect(f(1)).toBe(1)
  })
  it('overshoot goes past 1', () => expect(cubicBezierEase(0.34, 1.56, 0.64, 1)(0.6)).toBeGreaterThan(1))
  it('clamps x handles outside 0..1 so it stays monotonic in time', () => {
    const f = cubicBezierEase(-2, 0, 3, 1)
    expect(Number.isFinite(f(0.3))).toBe(true)
    expect(f(0.2)).toBeLessThanOrEqual(f(0.8))
  })
})

describe('keyframe tracks', () => {
  it('empty uses fallback', () => expect(sampleTrack([], 1, 7)).toBe(7))
  it('single key holds', () => expect(sampleTrack([k(1, 3)], 5, 0)).toBe(3))
  it('clamps before first and after last', () => {
    const keys = [k(1, 0), k(2, 10)]
    expect(sampleTrack(keys, 0, 99)).toBe(0)
    expect(sampleTrack(keys, 9, 99)).toBe(10)
  })
  it('interpolates linearly', () => expect(sampleTrack([k(0, 0), k(2, 10)], 1, 0)).toBeCloseTo(5))
  it('uses the ease of the segment start key', () =>
    expect(sampleTrack([k(0, 0, EASE_PRESETS['Ease in']), k(1, 10)], 0.5, 0)).toBeLessThan(5))
  it('identical times never NaN', () => {
    const v = sampleTrack([k(1, 0), k(1, 5), k(2, 6)], 1, 0)
    expect(Number.isNaN(v)).toBe(false)
  })
  it('setKey replaces at same time and keeps order', () => {
    let keys = setKey(undefined, 2, 1)
    keys = setKey(keys, 1, 0)
    keys = setKey(keys, 2, 5)
    expect(keys.map((x) => [x.t, x.v])).toEqual([[1, 0], [2, 5]])
  })
})

describe('transitions', () => {
  it('fly in ends exactly at the resting position', () => {
    const o = newObject('box')
    o.base.px = 2
    const r = applyTransition(o, 'flyInLeft', 1, 0.5)
    expect(evaluateObject(r, 1).px).toBeCloseTo(-6)
    expect(evaluateObject(r, 1.5).px).toBeCloseTo(2)
    expect(evaluateObject(r, 1).opacity).toBe(0)
  })
  it('fade out starts at current opacity and ends at 0', () => {
    const r = applyTransition(newObject('box'), 'fadeOut', 2, 1)
    expect(evaluateObject(r, 2).opacity).toBe(1)
    expect(evaluateObject(r, 3).opacity).toBe(0)
  })
})

describe('node graph', () => {
  it('spin behavior = speed * t on ry', () => {
    const g = addBehavior({ nodes: [], edges: [] }, 'spin', mk)
    expect(evalGraph(g, 2).ry).toBeCloseTo(180)
  })
  it('detailed evaluation reports each node value for live display', () => {
    const g = addBehavior({ nodes: [], edges: [] }, 'spin', mk)
    const { values, offsets } = evalGraphDetailed(g, 1)
    expect(values[`${g.nodes[0].id}:out`]).toBeCloseTo(90)
    expect(values[`${g.nodes[1].id}:value`]).toBeCloseTo(90)
    expect(offsets.ry).toBeCloseTo(90)
  })
  it('unconnected nodes still report a value', () => {
    const g: NodeGraph = { nodes: [{ id: 'b', type: 'bob', position: { x: 0, y: 0 }, data: { amp: 1, freq: 0.25 } }], edges: [] }
    expect(evalGraphDetailed(g, 1).values['b:out']).toBeCloseTo(1)
  })
  it('orbit starts at the origin offset (0,0)', () => {
    const g = addBehavior({ nodes: [], edges: [] }, 'orbit', mk)
    const o = evalGraph(g, 0)
    expect(o.px).toBeCloseTo(0)
    expect(o.pz).toBeCloseTo(0)
  })
  it('cycles evaluate without hanging', () => {
    const g: NodeGraph = {
      nodes: [
        { id: 'a', type: 'add', position: { x: 0, y: 0 }, data: {} },
        { id: 'o', type: 'output', position: { x: 0, y: 0 }, data: { prop: 'px' } }
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'a', targetHandle: 'a' },
        { id: 'e2', source: 'a', target: 'o', targetHandle: 'value' }
      ]
    }
    expect(evalGraph(g, 1).px).toBe(0)
  })
  it('dangling edge is ignored', () => {
    const g: NodeGraph = {
      nodes: [{ id: 'o', type: 'output', position: { x: 0, y: 0 }, data: { prop: 'px' } }],
      edges: [{ id: 'e', source: 'missing', target: 'o', targetHandle: 'value' }]
    }
    expect(evalGraph(g, 1)).toEqual({})
  })
  it('pulse adds to all scale axes', () => {
    const o = newObject('box')
    o.graph = addBehavior(o.graph, 'pulse', mk)
    const r = evaluateObject(o, 0.25)
    expect(r.sx).toBeCloseTo(1.1)
    expect(r.sz).toBeCloseTo(1.1)
  })
})

describe('project file', () => {
  it('round-trips', () => {
    const p = newProject()
    const back = parseProject(JSON.stringify(p))
    expect(back.objects.length).toBe(p.objects.length)
  })
  it('rejects garbage', () => expect(() => parseProject('{"hello":1}')).toThrow())
})

describe('block placement', () => {
  it('keeps the requested spot when empty', () => expect(freeSpot({ nodes: [], edges: [] }, { x: 5, y: 5 })).toEqual({ x: 5, y: 5 }))
  it('moves off an occupied spot', () => {
    const g: NodeGraph = { nodes: [{ id: 'a', type: 'spin', position: { x: 0, y: 0 }, data: {} }], edges: [] }
    const p = freeSpot(g, { x: 10, y: 10 })
    expect(Math.abs(p.x) >= 230 || Math.abs(p.y) >= 170).toBe(true)
  })
})
