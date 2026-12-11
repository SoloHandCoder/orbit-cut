import { describe, expect, it } from 'vitest'
import { findBeats, timelineBeats } from '../beats'

/** A drum loop: a kick (low thump) on every beat and a hi-hat between, with a little noise. */
function drums(bpm: number, seconds: number, startAt = 0, rate = 22050): Float32Array {
  const out = new Float32Array(Math.round(seconds * rate))
  const step = 60 / bpm
  let seed = 1
  const noise = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
  for (let i = 0; i < out.length; i++) out[i] = noise() * 0.01
  for (let t = startAt; t < seconds; t += step / 2) {
    const kick = Math.abs(((t - startAt) / step) % 1) < 1e-6 || Math.abs(((t - startAt) / step) % 1 - 1) < 1e-6
    const s0 = Math.round(t * rate)
    for (let k = 0; k < rate * 0.15 && s0 + k < out.length; k++) {
      const env = Math.exp(-k / (rate * (kick ? 0.05 : 0.01)))
      out[s0 + k] += kick ? Math.sin((2 * Math.PI * 60 * k) / rate) * env * 0.9 : noise() * env * 0.25
    }
  }
  return out
}

describe('beat finding', () => {
  for (const bpm of [90, 120, 128, 150]) {
    it(`finds ${bpm} BPM and lands on the kicks`, () => {
      const r = findBeats([drums(bpm, 12, 0.25)], 22050)!
      expect(r).not.toBeNull()
      expect(Math.abs(r.bpm - bpm)).toBeLessThan(1.5)
      const step = 60 / bpm
      // Every found beat is within 30 ms of a kick.
      for (const b of r.beats) {
        const k = Math.round((b - 0.25) / step)
        expect(Math.abs(b - (0.25 + k * step))).toBeLessThan(0.03)
      }
      expect(r.beats.length).toBeGreaterThan(Math.floor((12 - 0.25) / step) - 2)
    })
  }
  it('gives up on silence', () => {
    expect(findBeats([new Float32Array(22050 * 4)], 22050)).toBeNull()
  })
  it('places beats where clips sit on the timeline, trimmed', () => {
    const sounds = { s: { beats: [0, 0.5, 1, 1.5, 2, 2.5] } }
    expect(timelineBeats([{ soundId: 's', start: 3, offset: 1, length: 1 }], sounds)).toEqual([3, 3.5, 4])
    expect(timelineBeats([{ soundId: 'x', start: 0, offset: 0, length: 9 }], sounds)).toEqual([])
  })
})
