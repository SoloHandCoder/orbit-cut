import { describe, expect, it } from 'vitest'
import { revealedText, revealCount } from '../text'
import { audibleClips, buildAudioFilter } from '../audioMix'
import { applyTransition, TRANSITIONS, transitionAllowed } from '../transitions'
import { evaluateObject } from '../evaluate'
import { newClip, newObject, parseProject, textObject } from '../factory'
import type { AudioClip } from '../types'

const sound = { id: 's1', name: 'beat', dataUrl: '', duration: 10 }
const clip = (o: Partial<AudioClip> = {}): AudioClip => ({ ...newClip(sound), ...o })

describe('text reveal', () => {
  it('shows nothing at 0 and everything at 1', () => {
    expect(revealedText('Hello', 0)).toBe('')
    expect(revealedText('Hello', 1)).toBe('Hello')
  })
  it('rounds to whole characters', () => expect(revealCount('abcd', 0.5)).toBe(2))
  it('reveals whole words', () => {
    expect(revealedText('one two three', 0, 'words')).toBe('')
    expect(revealedText('one two three', 0.01, 'words')).toBe('one')
    expect(revealedText('one two three', 0.34, 'words')).toBe('one two')
    expect(revealedText('one two three', 0.9, 'words')).toBe('one two three')
    expect(revealedText('one two three', 1, 'words')).toBe('one two three')
  })
  it('reveals whole lines', () => {
    expect(revealedText('Hello there\nsecond line', 0.4, 'lines')).toBe('Hello there')
    expect(revealedText('Hello there\nsecond line', 0.6, 'lines')).toBe('Hello there\nsecond line')
  })
  it('does not split emoji', () => expect(revealedText('a😀b', 0.67)).toBe('a😀'))
  it('clamps out-of-range values', () => {
    expect(revealedText('abc', -1)).toBe('')
    expect(revealedText('abc', 3)).toBe('abc')
  })
  it('type on animates reveal 0 -> 1', () => {
    const t = applyTransition(textObject('Hi'), 'typeOn', 1, 2)
    expect(evaluateObject(t, 1).reveal).toBe(0)
    expect(evaluateObject(t, 2).reveal).toBeCloseTo(0.5)
    expect(evaluateObject(t, 3).reveal).toBe(1)
  })
  it('type transitions are only offered for text', () => {
    expect(transitionAllowed(TRANSITIONS.typeOn, 'text')).toBe(true)
    expect(transitionAllowed(TRANSITIONS.typeOn, 'box')).toBe(false)
    expect(transitionAllowed(TRANSITIONS.fadeIn, 'box')).toBe(true)
  })
  it('old projects without text/audio fields still load', () => {
    const old = { version: 1, name: 'x', duration: 3, fps: 30, aspect: '16:9', background: '#000', images: {}, objects: [newObject('camera')], cameraId: '' }
    const p = parseProject(JSON.stringify(old))
    expect(p.clips).toEqual([])
    expect(p.sounds).toEqual({})
    expect(p.fonts).toEqual({})
  })
})

describe('audio mix filter', () => {
  it('returns null with no clips', () => expect(buildAudioFilter([], 5)).toBeNull())
  it('single clip: trim, delay and pad to the video length', () => {
    const f = buildAudioFilter([{ clip: clip({ start: 1.5, offset: 2, length: 3 }), inputIndex: 1 }], 6)!
    expect(f).toContain('[1:a]atrim=start=2:duration=3')
    expect(f).toContain('adelay=1500|1500')
    expect(f).toContain('apad,atrim=duration=6[aout]')
  })
  it('cuts a clip that runs past the end of the video', () => {
    const f = buildAudioFilter([{ clip: clip({ start: 4, length: 10 }), inputIndex: 1 }], 6)!
    expect(f).toContain('duration=2')
  })
  it('handles a clip that starts before zero', () => {
    const f = buildAudioFilter([{ clip: clip({ start: -1, offset: 0, length: 4 }), inputIndex: 1 }], 6)!
    expect(f).toContain('atrim=start=1:duration=3')
    expect(f).not.toContain('adelay')
  })
  it('fades and volume', () => {
    const f = buildAudioFilter([{ clip: clip({ length: 4, fadeIn: 0.5, fadeOut: 1, volume: 0.5 }), inputIndex: 1 }], 6)!
    expect(f).toContain('afade=t=in:st=0:d=0.5')
    expect(f).toContain('afade=t=out:st=3:d=1')
    expect(f).toContain('volume=0.5')
  })
  it('mixes several clips without lowering their volume', () => {
    const f = buildAudioFilter([{ clip: clip(), inputIndex: 1 }, { clip: clip({ start: 2 }), inputIndex: 2 }], 6)!
    expect(f).toContain('[c0][c1]amix=inputs=2:normalize=0')
  })
  it('skips muted, silent and out-of-range clips', () => {
    const cs = [clip({ muted: true }), clip({ volume: 0 }), clip({ start: 7 }), clip({ start: -20, length: 5 }), clip()]
    expect(audibleClips(cs, 6)).toHaveLength(1)
  })
})

describe('clip gain', async () => {
  const { clipGainAt, computePeaks } = await import('../../audio/gain')
  const c = clip({ length: 4, fadeIn: 1, fadeOut: 2, volume: 0.5 })
  it('ramps in, holds, ramps out', () => {
    expect(clipGainAt(c, 0)).toBe(0)
    expect(clipGainAt(c, 0.5)).toBeCloseTo(0.25)
    expect(clipGainAt(c, 1.5)).toBeCloseTo(0.5)
    expect(clipGainAt(c, 3)).toBeCloseTo(0.25)
    expect(clipGainAt(c, 4)).toBeCloseTo(0)
  })
  it('is silent outside the clip', () => expect(clipGainAt(c, 5)).toBe(0))
  it('peaks pick the loudest sample per bucket', () => {
    const p = computePeaks([new Float32Array([0, 0.5, 0, 0, -0.9, 0, 0, 0])], 2)
    expect(p[0]).toBeCloseTo(0.5)
    expect(p[1]).toBeCloseTo(0.9)
  })
})
