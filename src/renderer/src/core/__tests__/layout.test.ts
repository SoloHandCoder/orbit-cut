import { describe, expect, it } from 'vitest'
import { areaOf, closePanel, defaultAreaFor, movePanel, tabsOf } from '../../ui/dock/layout'
import { DEFAULT_LAYOUT, normalizeLayout } from '../../../../shared/settings'

describe('panel layout', () => {
  it('starts with the usual layout', () => {
    expect(areaOf(DEFAULT_LAYOUT, 'outliner')).toBe('left')
    expect(areaOf(DEFAULT_LAYOUT, 'timeline')).toBe('bottom')
    expect(areaOf(DEFAULT_LAYOUT, 'scripting')).toBeNull()
    expect(tabsOf(DEFAULT_LAYOUT, 'center')).toEqual(['viewport'])
  })
  it('moves a panel and keeps it in one place only', () => {
    const l = movePanel(DEFAULT_LAYOUT, 'files', 'right')
    expect(l.left).toEqual(['outliner'])
    expect(l.right).toEqual(['inspector', 'files'])
    const l2 = movePanel(l, 'files', 'right', 0)
    expect(l2.right).toEqual(['files', 'inspector'])
    const l3 = movePanel(l2, 'scripting', 'center')
    expect(tabsOf(l3, 'center')).toEqual(['viewport', 'scripting'])
    // The original isn't changed.
    expect(DEFAULT_LAYOUT.left).toEqual(['outliner', 'files'])
  })
  it('never closes the timeline or properties', () => {
    expect(closePanel(DEFAULT_LAYOUT, 'timeline')).toBe(DEFAULT_LAYOUT)
    expect(areaOf(closePanel(DEFAULT_LAYOUT, 'files'), 'files')).toBeNull()
  })
  it('reopens panels in a sensible place', () => {
    expect(defaultAreaFor(DEFAULT_LAYOUT, 'scripting')).toBe('center')
    expect(defaultAreaFor(movePanel(DEFAULT_LAYOUT, 'outliner', 'right'), 'files')).toBe('right')
  })
  it('repairs a broken stored layout', () => {
    expect(normalizeLayout(null)).toEqual(DEFAULT_LAYOUT)
    const fixed = normalizeLayout({ left: ['outliner', 'outliner', 'bogus'], right: [], bottom: [], center: ['files'], leftWidth: 9999 })
    expect(fixed.left).toEqual(['outliner'])
    expect(fixed.center).toEqual(['files'])
    expect(fixed.bottom).toEqual(['timeline'])
    expect(fixed.right).toEqual(['inspector'])
    expect(fixed.leftWidth).toBe(520)
  })
})
