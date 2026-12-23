import { describe, expect, it } from 'vitest'
import { draftSize, FORMAT_ORDER, FORMATS, isTransparent, LiveSizeEstimate, suggestedName } from '../exportFormats'
import { unpremultiply } from '../../viewport/exporter'

describe('export formats', () => {
  it('every format has a label, blurb and size guess', () => {
    for (const f of FORMAT_ORDER) {
      expect(FORMATS[f].label.length).toBeGreaterThan(1)
      expect(FORMATS[f].bytesPerMpx).toBeGreaterThan(0)
    }
  })
  it('draft is half size and still even', () => {
    expect(draftSize(1920, 1080)).toEqual({ width: 960, height: 540 })
    const s = draftSize(1080, 1350)
    expect(s.width % 2).toBe(0)
    expect(s.height % 2).toBe(0)
    expect(Math.min(...Object.values(draftSize(256, 144)))).toBeGreaterThanOrEqual(144)
  })
  it('suggested names carry the right extension', () => {
    expect(suggestedName('My clip', 'gif')).toBe('My clip.gif')
    expect(suggestedName('My clip', 'png')).toBe('My clip frames')
    expect(suggestedName('a/b', 'webm')).toBe('a b.webm')
    expect(suggestedName('', 'mov')).toBe('orbit-cut.mov')
  })
  it('only WebM, MOV and PNG can be see-through', () => {
    expect(isTransparent('webm', true)).toBe(true)
    expect(isTransparent('mp4', true)).toBe(false)
    expect(isTransparent('gif', true)).toBe(false)
    expect(isTransparent('png', false)).toBe(false)
  })
})

describe('live file size estimate', () => {
  // A video whose first frame is huge (a full picture) and the rest are small.
  const bytesAt = (f: number): number => 250000 + 9000 * f
  const total = 300
  const truth = bytesAt(total)
  it('is not fooled by big first frames', () => {
    const est = new LiveSizeEstimate(total, 0)
    for (let f = 2; f <= 40; f += 2) est.add(f, bytesAt(f))
    const naive = (bytesAt(40) / 40) * total
    expect(naive / truth).toBeGreaterThan(1.5)
    expect(Math.abs(est.value()! / truth - 1)).toBeLessThan(0.15)
  })
  it('leans on the guess from before starting early on, then on what it measures', () => {
    const est = new LiveSizeEstimate(total, truth * 2)
    est.add(4, bytesAt(4))
    est.add(10, bytesAt(10))
    expect(est.value()!).toBeGreaterThan(truth * 1.4)
    for (let f = 12; f <= 150; f += 3) est.add(f, bytesAt(f))
    expect(Math.abs(est.value()! / truth - 1)).toBeLessThan(0.08)
  })
  it('waits for a few frames and ignores repeats and nonsense', () => {
    const est = new LiveSizeEstimate(total, 0)
    est.add(0, 0)
    est.add(3, 1000)
    expect(est.value()).toBeNull()
    est.add(3, 500)
    est.add(NaN, 10)
    expect(est.value()).toBeNull()
  })
  it('never guesses less than what is already written', () => {
    const est = new LiveSizeEstimate(100, 10)
    for (let f = 10; f <= 100; f += 10) est.add(f, 5000 * f)
    expect(est.value()!).toBeGreaterThanOrEqual(5000 * 100 * 0.99)
  })
})

describe('see-through frames', () => {
  it('unpremultiplies half-covered pixels and leaves solid and empty ones alone', () => {
    const px = new Uint8Array([100, 50, 25, 128, 10, 20, 30, 255, 0, 0, 0, 0])
    unpremultiply(px)
    expect([...px.subarray(0, 4)]).toEqual([199, 100, 50, 128])
    expect([...px.subarray(4, 8)]).toEqual([10, 20, 30, 255])
    expect([...px.subarray(8)]).toEqual([0, 0, 0, 0])
  })
})
