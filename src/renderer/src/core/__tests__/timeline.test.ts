import { describe, expect, it } from 'vitest'
import { contentEnd, growDuration, rulerLabel, rulerSteps } from '../timeline'
import { newProject, newObject } from '../factory'
import { setKey } from '../tracks'

const withKeyAt = (t: number) => {
  const p = newProject()
  const o = newObject('box')
  o.tracks.px = setKey(setKey(undefined, 0, 0), t, 1)
  return { ...p, objects: [...p.objects, o] }
}

describe('timeline', () => {
  it('content end is the last keyframe or clip', () => {
    expect(contentEnd(withKeyAt(9.2))).toBeCloseTo(9.2)
    const p = { ...withKeyAt(2), clips: [{ id: 'a', soundId: 's', start: 3, offset: 0, length: 20, volume: 1, fadeIn: 0, fadeOut: 0, muted: false }] }
    expect(contentEnd(p)).toBeCloseTo(23)
  })
  it('grows the video when content moves past the end', () => {
    const prev = withKeyAt(4)
    const next = withKeyAt(12.34)
    expect(growDuration(prev, next).duration).toBeCloseTo(12.4)
  })
  it('leaves a trimmed end alone when content did not move further out', () => {
    const p = withKeyAt(12)
    const trimmed = { ...p, duration: 8 }
    expect(growDuration(p, trimmed).duration).toBe(8)
    const renamed = { ...trimmed, name: 'x' }
    expect(growDuration(trimmed, renamed).duration).toBe(8)
  })
  it('ruler steps stay readable at any zoom', () => {
    for (const pps of [4, 10, 20, 50, 120, 400]) {
      const { label, minor } = rulerSteps(pps)
      expect(label * pps).toBeGreaterThanOrEqual(64)
      expect(label % minor).toBeCloseTo(0)
    }
    expect(rulerLabel(75)).toBe('1:15')
    expect(rulerLabel(3)).toBe('3s')
    expect(rulerLabel(0.5)).toBe('0.5s')
  })
})
