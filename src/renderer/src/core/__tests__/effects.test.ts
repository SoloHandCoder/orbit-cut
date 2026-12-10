import { describe, expect, it } from 'vitest'
import { addBehavior, BEHAVIORS, evalGraph, type BehaviorKind } from '../graph'
import { applyTransition, TRANSITIONS, type TransitionKind, type TransitionSpec } from '../transitions'
import { evaluateObject } from '../evaluate'
import { newObject } from '../factory'
import { SHAPE_KINDS } from '../types'

let n = 0
const id = (p: string): string => `${p}${n++}`

describe('motion presets', () => {
  for (const k of Object.keys(BEHAVIORS) as BehaviorKind[]) {
    it(`${k} moves over time and stays finite`, () => {
      const g = addBehavior({ nodes: [], edges: [] }, k, id)
      const samples = Array.from({ length: 60 }, (_, i) => evalGraph(g, i * 0.137))
      const target = BEHAVIORS[k].outputs[0][1]
      const vals = samples.map((s) => s[target] ?? 0)
      for (const v of vals) expect(Number.isFinite(v)).toBe(true)
      expect(Math.max(...vals) - Math.min(...vals)).toBeGreaterThan(0)
    })
  }
  it('flicker is deterministic so exports match the preview', () => {
    const g = addBehavior({ nodes: [], edges: [] }, 'flicker', id)
    expect(evalGraph(g, 3.21)).toEqual(evalGraph(g, 3.21))
  })
  it('flicker only ever dims, never brightens', () => {
    const g = addBehavior({ nodes: [], edges: [] }, 'flicker', id)
    for (let t = 0; t < 10; t += 0.05) expect(evalGraph(g, t).opacity ?? 0).toBeLessThanOrEqual(0)
  })
  it('bounce never goes below the rest position', () => {
    const g = addBehavior({ nodes: [], edges: [] }, 'bounce', id)
    for (let t = 0; t < 5; t += 0.05) expect(evalGraph(g, t).py ?? 0).toBeGreaterThanOrEqual(0)
  })
  it('heartbeat repeats every beat', () => {
    const g = addBehavior({ nodes: [], edges: [] }, 'heartbeat', id)
    const beat = 60 / 70
    expect(evalGraph(g, 0.3).scale).toBeCloseTo(evalGraph(g, 0.3 + beat).scale!, 5)
  })
})

describe('transitions', () => {
  for (const k of Object.keys(TRANSITIONS) as TransitionKind[]) {
    it(`${k} starts or ends away from rest and lands back exactly`, () => {
      const kind = (TRANSITIONS[k] as TransitionSpec).only?.[0] ?? 'box'
      const o = newObject(kind)
      o.base.px = 1
      const a = applyTransition(o, k, 1, 0.8)
      const rest = evaluateObject(o, 0)
      const restTime = TRANSITIONS[k].dir === 'in' ? 1.8 : 1
      const awayTime = TRANSITIONS[k].dir === 'in' ? 1 : 1.8
      const atRest = evaluateObject(a, restTime)
      const away = evaluateObject(a, awayTime)
      for (const p of Object.keys(TRANSITIONS[k].deltas) as (keyof typeof rest)[]) {
        expect(atRest[p]).toBeCloseTo(rest[p] as number, 5)
      }
      expect(Object.keys(TRANSITIONS[k].deltas).some((p) => Math.abs((away as never)[p] - (rest as never)[p]) > 1e-6)).toBe(true)
    })
  }
})

describe('shapes', () => {
  it('every shape kind has a name', () => {
    for (const k of SHAPE_KINDS) expect(newObject(k).name.length).toBeGreaterThan(1)
  })
})

import * as THREE from 'three'
import { shapeGeometry, starfieldGeometry } from '../../viewport/shapes'
describe('shape geometry', () => {
  for (const k of SHAPE_KINDS) {
    it(`${k} is about one unit across`, () => {
      const g = shapeGeometry(k)
      g.computeBoundingBox()
      const size = g.boundingBox!.getSize(new THREE.Vector3())
      const biggest = Math.max(size.x, size.y, size.z)
      expect(biggest).toBeGreaterThan(0.8)
      expect(biggest).toBeLessThan(1.7)
      expect(g.getAttribute('position').count).toBeGreaterThan(2)
    })
  }
  it('star field keeps clear of the middle of the scene', () => {
    const p = starfieldGeometry(400).getAttribute('position').array
    for (let i = 0; i < p.length; i += 3) {
      const r = Math.hypot(p[i], p[i + 1], p[i + 2])
      expect(r).toBeGreaterThanOrEqual(12)
      expect(r).toBeLessThanOrEqual(26)
    }
  })
  it('star field is the same every time', () => {
    const a = starfieldGeometry(50).getAttribute('position').array
    const b = starfieldGeometry(50).getAttribute('position').array
    expect([...a]).toEqual([...b])
  })
})
