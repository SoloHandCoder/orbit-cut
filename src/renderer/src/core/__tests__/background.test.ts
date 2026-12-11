import { describe, expect, it } from 'vitest'
import { fitRect } from '../../viewport/background'
import { fitsWire } from '../../scripting/BlockSearch'

describe('background picture placement', () => {
  it('stretch fills the frame', () => {
    expect(fitRect(1, 16 / 9, 'stretch')).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })
  it('fill covers the frame: a square picture in a wide frame is cropped top and bottom', () => {
    const r = fitRect(1, 16 / 9, 'fill')
    expect(r.w).toBe(1)
    expect(r.h).toBeCloseTo(16 / 9)
    expect(r.y).toBeCloseTo((1 - 16 / 9) / 2)
  })
  it('fit shows all of it: a square picture in a wide frame has bars left and right', () => {
    const r = fitRect(1, 16 / 9, 'fit')
    expect(r.h).toBe(1)
    expect(r.w).toBeCloseTo(9 / 16)
    expect(r.x).toBeCloseTo((1 - 9 / 16) / 2)
  })
  it('a wide picture in a tall frame', () => {
    expect(fitRect(16 / 9, 9 / 16, 'fit').w).toBe(1)
    expect(fitRect(16 / 9, 9 / 16, 'fill').h).toBe(1)
  })
  it('a broken size falls back to stretch', () => {
    expect(fitRect(NaN, 1, 'fill')).toEqual({ x: 0, y: 0, w: 1, h: 1 })
  })
})

describe('block search after dropping a wire', () => {
  it('a Then wire offers blocks that can run', () => {
    const from = { nodeId: 'a', handleId: 'then', side: 'source' as const, flow: true }
    expect(fitsWire('setVar', from)).toBe(true)
    expect(fitsWire('ifGate', from)).toBe(true)
    expect(fitsWire('compare', from)).toBe(false)
    expect(fitsWire('onStart', from)).toBe(false)
  })
  it('a value wire offers blocks with inputs', () => {
    const from = { nodeId: 'a', handleId: 'out', side: 'source' as const, flow: false }
    expect(fitsWire('compare', from)).toBe(true)
    expect(fitsWire('setColor', from)).toBe(true)
    expect(fitsWire('number', from)).toBe(false)
  })
  it('a wire dragged back from an input offers blocks with outputs', () => {
    expect(fitsWire('number', { nodeId: 'a', handleId: 'a', side: 'target', flow: false })).toBe(true)
    expect(fitsWire('setColor', { nodeId: 'a', handleId: 'a', side: 'target', flow: false })).toBe(false)
    expect(fitsWire('colorOut', { nodeId: 'a', handleId: 'a', side: 'target', flow: false })).toBe(false)
    expect(fitsWire('everySeconds', { nodeId: 'a', handleId: 'run', side: 'target', flow: true })).toBe(true)
    expect(fitsWire('setVar', { nodeId: 'a', handleId: 'run', side: 'target', flow: true })).toBe(true)
  })
})
