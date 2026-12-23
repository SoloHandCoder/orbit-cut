import { describe, expect, it } from 'vitest'
import { defaultPath, pathAt, pathLength, pathPolyline, pathProgress, PATH_SHAPES, shapePoints, type PathShape } from '../camPath'
import { capacity, emitterPreset, hash01, particlesAt, normalizeEmitter } from '../particles'
import { evaluateObject, simInputOf } from '../evaluate'
import { emitterObject, newObject, newProject, parseProject } from '../factory'
import { setSimInput } from '../sim'
import { EASE_PRESETS } from '../presets'
import { EMITTER_PRESETS, type CameraPath, type Vec3 } from '../types'
import { applyTransition } from '../transitions'

const straight = (): CameraPath => ({ enabled: true, points: [[0, 0, 0], [5, 0, 0], [10, 0, 0]], start: 1, end: 3, ease: EASE_PRESETS.Linear, look: 'keys' })
const dist = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('camera paths', () => {
  it('passes through every point and holds the ends outside its time range', () => {
    const p = straight()
    expect(pathAt(p, 0)!.pos[0]).toBeCloseTo(0, 5)
    expect(pathAt(p, 1)!.pos[0]).toBeCloseTo(0, 5)
    expect(pathAt(p, 2)!.pos[0]).toBeCloseTo(5, 2)
    expect(pathAt(p, 3)!.pos[0]).toBeCloseTo(10, 5)
    expect(pathAt(p, 9)!.pos[0]).toBeCloseTo(10, 5)
  })
  it('moves at an even speed with a linear speed curve, even when points are unevenly spaced', () => {
    const p: CameraPath = { ...straight(), points: [[0, 0, 0], [1, 0, 0], [10, 0, 0]] }
    const xs = [1.5, 2, 2.5].map((t) => pathAt(p, t)!.pos[0])
    expect(xs[0]).toBeCloseTo(2.5, 1)
    expect(xs[1]).toBeCloseTo(5, 1)
    expect(xs[2]).toBeCloseTo(7.5, 1)
  })
  it('follows the speed curve (ease in starts slow)', () => {
    const p = { ...straight(), ease: EASE_PRESETS['Ease in'] }
    expect(pathProgress(p, 1.5)).toBeLessThan(0.2)
    expect(pathProgress(p, 3)).toBeCloseTo(1)
  })
  it('is smooth: no sudden jumps between nearby frames', () => {
    const p: CameraPath = { ...straight(), points: [[0, 0, 0], [3, 2, -1], [5, -1, 2], [9, 1, 0]] }
    let prev = pathAt(p, 1)!.pos
    const len = pathLength(p)
    for (let i = 1; i <= 120; i++) {
      const cur = pathAt(p, 1 + (2 * i) / 120)!.pos
      expect(dist(prev, cur)).toBeLessThan((len / 120) * 1.6)
      prev = cur
    }
  })
  it('closed paths come back to the start', () => {
    const p: CameraPath = { ...straight(), closed: true, points: shapePoints('orbit', [0, 0, 0], 5, 1).points }
    expect(dist(pathAt(p, 1)!.pos, pathAt(p, 3)!.pos)).toBeLessThan(1e-3)
    expect(dist(pathAt(p, 1)!.pos, pathAt(p, 2)!.pos)).toBeGreaterThan(5)
  })
  it('heading points along the path', () => {
    const at = pathAt(straight(), 2)!
    expect(at.dir[0]).toBeCloseTo(1, 3)
  })
  it('is off when disabled or with fewer than two points', () => {
    expect(pathAt({ ...straight(), enabled: false }, 2)).toBeNull()
    expect(pathAt({ ...straight(), points: [[1, 1, 1]] }, 2)).toBeNull()
  })
  it('every ready-made shape gives a finite path', () => {
    for (const k of Object.keys(PATH_SHAPES) as PathShape[]) {
      const { points } = shapePoints(k, [1, 0, -2], 6, 1)
      expect(points.length).toBeGreaterThan(2)
      for (const q of pathPolyline({ points })) expect(q.every(Number.isFinite)).toBe(true)
    }
  })
  it('the camera takes its position from the path and looks at the chosen object', () => {
    const p = newProject()
    const box = newObject('box')
    box.base.px = 3
    box.base.py = 1
    p.objects.push(box)
    const cam = p.objects[0]
    cam.camPath = { ...straight(), look: 'target', lookAtId: box.id }
    setSimInput(simInputOf(p))
    const r = evaluateObject(cam, 2)
    expect(r.px).toBeCloseTo(5, 2)
    expect([r.tx, r.ty, r.tz]).toEqual([3, 1, 0])
    const ahead = evaluateObject({ ...cam, camPath: { ...cam.camPath, look: 'ahead' } }, 2)
    expect(ahead.tx).toBeGreaterThan(ahead.px)
  })
  it('a default path starts at the camera', () => {
    const d = defaultPath([0, 1, 8], [0, 0, 0], 6)
    expect(d.points[0]).toEqual([0, 1, 8])
    expect(d.end).toBe(6)
  })
  it('old projects load unchanged and a path survives save and load', () => {
    const p = newProject()
    p.objects[0].camPath = straight()
    const back = parseProject(JSON.stringify(p))
    expect(back.objects[0].camPath).toMatchObject({ points: straight().points, start: 1, end: 3, look: 'keys' })
    const old = parseProject(JSON.stringify(newProject()))
    expect(old.objects[0].camPath).toBeUndefined()
  })
})

describe('particles', () => {
  it('hash is spread evenly and repeatable', () => {
    let sum = 0
    for (let i = 0; i < 4000; i++) sum += hash01(7, i, 3)
    expect(sum / 4000).toBeGreaterThan(0.47)
    expect(sum / 4000).toBeLessThan(0.53)
    expect(hash01(7, 12, 3)).toBe(hash01(7, 12, 3))
    expect(hash01(7, 12, 3)).not.toBe(hash01(8, 12, 3))
  })
  for (const preset of EMITTER_PRESETS) {
    it(`${preset}: the same moment always gives the same particles`, () => {
      const e = emitterPreset(preset, 42)
      const a = particlesAt(e, 2.345, 6)
      const b = particlesAt(e, 2.345, 6)
      expect(a.count).toBeGreaterThan(0)
      expect(a.count).toBe(b.count)
      expect([...a.pos.subarray(0, a.count * 3)]).toEqual([...b.pos.subarray(0, b.count * 3)])
      expect([...a.alpha.subarray(0, a.count)]).toEqual([...b.alpha.subarray(0, b.count)])
      for (let i = 0; i < a.count * 3; i++) expect(Number.isFinite(a.pos[i])).toBe(true)
      expect(a.count).toBeLessThanOrEqual(capacity(e))
    })
  }
  it('does not depend on which frames were drawn before (seeking works)', () => {
    const e = emitterPreset('sparks', 3)
    particlesAt(e, 0.5, 6)
    particlesAt(e, 4, 6)
    const later = particlesAt(e, 1.2, 6)
    const fresh = particlesAt(emitterPreset('sparks', 3), 1.2, 6)
    expect([...later.pos.subarray(0, later.count * 3)]).toEqual([...fresh.pos.subarray(0, fresh.count * 3)])
  })
  it('nothing before the start, burst right at it, and emitting stops at the end', () => {
    const e = { ...emitterPreset('confetti', 1), start: 1, end: 2, rate: 50, burst: 30 }
    expect(particlesAt(e, 0.9, 6).count).toBe(0)
    expect(particlesAt(e, 1.01, 6).count).toBeGreaterThanOrEqual(30)
    // Everything born before 2s has died by 2s + lifetime.
    expect(particlesAt(e, 2 + e.lifetime + 0.01, 6).count).toBe(0)
  })
  it('gravity pulls particles down over their life', () => {
    const e = { ...emitterPreset('confetti', 1), rate: 0, burst: 50, spread: 0, speed: 0, wobble: 0, drag: 0 }
    const a = particlesAt(e, 0.5, 6), b = particlesAt(e, 1.5, 6)
    expect(b.pos[1]).toBeLessThan(a.pos[1])
  })
  it('different seeds give different particles', () => {
    const a = particlesAt(emitterPreset('snow', 1), 3, 6)
    const b = particlesAt(emitterPreset('snow', 2), 3, 6)
    expect(a.pos[0]).not.toBe(b.pos[0])
  })
  it('settings missing from a file are filled from the preset', () => {
    const e = normalizeEmitter({ preset: 'bubbles', rate: 5 })
    expect(e.rate).toBe(5)
    expect(e.shape).toBe('ring')
    expect(e.colors.length).toBeGreaterThan(0)
  })
  it('emitter objects survive save and load', () => {
    const p = newProject()
    p.objects.push(emitterObject('sparks'))
    const back = parseProject(JSON.stringify(p))
    expect(back.objects[1].emitter?.preset).toBe('sparks')
    expect(back.objects[1].kind).toBe('particles')
  })
})

describe('stepped transitions', () => {
  it('glitch in jumps around before landing', () => {
    const o = newObject('box')
    const a = applyTransition(o, 'glitchIn', 0, 1)
    expect(a.tracks.px!.length).toBe(7)
    expect(evaluateObject(a, 1).px).toBeCloseTo(0)
  })
  it('pop out grows a little before shrinking away', () => {
    const a = applyTransition(newObject('box'), 'popOut', 0, 1)
    expect(evaluateObject(a, 0.5).sx).toBeCloseTo(1.25)
    expect(evaluateObject(a, 1).sx).toBeCloseTo(0)
  })
})
