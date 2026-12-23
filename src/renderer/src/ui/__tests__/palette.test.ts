import { describe, expect, it } from 'vitest'
import { fuzzyScore } from '../fuzzy'
import { splitTip } from '../Tooltip'

describe('command search', () => {
  it('finds words in order and ranks direct hits first', () => {
    expect(fuzzyScore('box', 'Add › Shapes › Box')).toBeGreaterThan(0)
    expect(fuzzyScore('asb', 'Add › Shapes › Box')).toBeGreaterThan(0)
    expect(fuzzyScore('zzz', 'Add › Shapes › Box')).toBe(-1)
    expect(fuzzyScore('exp', 'Export video…')).toBeGreaterThan(fuzzyScore('exp', 'Add › Shapes › Spring (expand)'))
  })
  it('prefers matches at the start of a word', () => {
    expect(fuzzyScore('cam', 'Camera view')).toBeGreaterThan(fuzzyScore('cam', 'Select Webcam'))
  })
  it('an empty search matches everything', () => {
    expect(fuzzyScore('', 'Anything')).toBe(0)
  })
})

describe('tooltips', () => {
  it('splits a trailing shortcut into keys', () => {
    expect(splitTip('New project (Ctrl+N)')).toEqual({ text: 'New project', keys: 'Ctrl+N' })
    expect(splitTip('Move (W)')).toEqual({ text: 'Move', keys: 'W' })
    expect(splitTip('Redo (Ctrl+Shift+Z)')).toEqual({ text: 'Redo', keys: 'Ctrl+Shift+Z' })
    expect(splitTip('Close (Esc)')).toEqual({ text: 'Close', keys: 'Esc' })
  })
  it('leaves ordinary brackets alone', () => {
    expect(splitTip('Zoom (or Ctrl + scroll on the timeline)')).toEqual({ text: 'Zoom (or Ctrl + scroll on the timeline)' })
    expect(splitTip('Start screen: templates and recent projects')).toEqual({ text: 'Start screen: templates and recent projects' })
  })
})
