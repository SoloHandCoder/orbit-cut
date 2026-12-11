import { describe, expect, it } from 'vitest'
import { estimateExport, fmtDuration, learnFromExport, NO_LEARNED } from '../estimate'
import { aspectRatio, parseAspect } from '../types'
import { exportSize } from '../../viewport/exporter'
import { parseFps, parseShort } from '../../ui/ExportPickers'

const job = { width: 1920, height: 1080, fps: 30, duration: 10, quality: 'high' as const, audio: false }

describe('export estimates', () => {
  it('bigger and longer exports take longer and make bigger files', () => {
    const a = estimateExport(job)
    const b = estimateExport({ ...job, width: 3840, height: 2160 })
    const c = estimateExport({ ...job, duration: 20 })
    expect(b.seconds).toBeGreaterThan(a.seconds)
    expect(b.bytes).toBeGreaterThan(a.bytes * 3)
    expect(c.bytes).toBeGreaterThan(a.bytes * 1.9)
    expect(estimateExport({ ...job, quality: 'standard' }).bytes).toBeLessThan(a.bytes)
  })
  it('audio adds to the size', () => {
    expect(estimateExport({ ...job, audio: true }).bytes - estimateExport(job).bytes).toBeCloseTo(240000, -3)
  })
  it('the range is wide before anything is measured, narrower after', () => {
    const before = estimateExport(job)
    expect(before.measuredTime).toBe(false)
    const learned = learnFromExport(NO_LEARNED, { ...job, secs: 60, fileBytes: 12_000_000 })
    const after = estimateExport(job, learned)
    expect(after.measuredTime).toBe(true)
    expect(after.measuredSize).toBe(true)
    // Learning from an export of the same job predicts it again closely.
    expect(after.seconds).toBeGreaterThan(50)
    expect(after.seconds).toBeLessThan(70)
    expect(after.bytes).toBeGreaterThan(11_000_000)
    expect(after.bytes).toBeLessThan(13_000_000)
    expect(after.bytesRange[1] / after.bytesRange[0]).toBeLessThan(before.bytesRange[1] / before.bytesRange[0])
    // Only that quality's size is learned.
    expect(estimateExport({ ...job, quality: 'standard' }, learned).measuredSize).toBe(false)
  })
  it('formats durations', () => {
    expect(fmtDuration(8)).toBe('8 s')
    expect(fmtDuration(125)).toBe('2 min 5 s')
    expect(fmtDuration(3720)).toBe('1 h 2 min')
  })
})

describe('custom export sizes', () => {
  it('reads shapes', () => {
    expect(parseAspect('4:5')).toBe('4:5')
    expect(parseAspect(' 21 x 9 ')).toBe('21:9')
    expect(parseAspect('2.39:1')).toBe('2.39:1')
    expect(parseAspect('0:5')).toBeNull()
    expect(parseAspect('20:1')).toBeNull()
    expect(parseAspect('wide')).toBeNull()
    expect(aspectRatio('4:5')).toBeCloseTo(0.8)
    expect(aspectRatio('nonsense')).toBeCloseTo(16 / 9)
  })
  it('keeps the presets exactly as before', () => {
    expect(exportSize('16:9', '1080p')).toEqual({ width: 1920, height: 1080 })
    expect(exportSize('9:16', '1080p')).toEqual({ width: 1080, height: 1920 })
    expect(exportSize('1:1', '4K')).toEqual({ width: 2160, height: 2160 })
    expect(exportSize('16:9', '720p')).toEqual({ width: 1280, height: 720 })
  })
  it('makes custom sizes even and caps them at 8K', () => {
    expect(exportSize('4:5', 1080)).toEqual({ width: 1080, height: 1350 })
    expect(exportSize('21:9', 1440)).toEqual({ width: 3360, height: 1440 })
    const huge = exportSize('8:1', 4320)
    expect(huge.width).toBeLessThanOrEqual(7680)
    expect(huge.width % 2 + huge.height % 2).toBe(0)
  })
  it('reads custom resolutions and frame rates', () => {
    expect(parseShort('1440')).toBe('1440')
    expect(parseShort('1440p')).toBe('1440')
    expect(parseShort('50')).toBeNull()
    expect(parseFps('25')).toBe('25')
    expect(parseFps('29.97')).toBe('29.97')
    expect(parseFps('0')).toBeNull()
    expect(parseFps('500')).toBeNull()
  })
})

import { applyCase, wrapText } from '../text'
describe('text case and wrapping', () => {
  it('changes case without changing length', () => {
    expect(applyCase('hello big world', 'upper')).toBe('HELLO BIG WORLD')
    expect(applyCase('Hello World', 'lower')).toBe('hello world')
    expect(applyCase('hello big\nworld', 'title')).toBe('Hello Big\nWorld')
    expect(applyCase('straße', 'upper').length).toBe('straße'.length)
    expect(applyCase('Same', 'none')).toBe('Same')
    expect(applyCase('Same', undefined)).toBe('Same')
  })
  it('wraps at spaces and keeps the length', () => {
    const w = (s: string): number => s.length * 10
    const out = wrapText('one two three four', 105, w)
    expect(out).toBe('one two\nthree four')
    expect(out.length).toBe('one two three four'.length)
    expect(wrapText('averyveryverylongword x', 50, w)).toBe('averyveryverylongword\nx')
    expect(wrapText('keep\nlines', 0, w)).toBe('keep\nlines')
  })
})
