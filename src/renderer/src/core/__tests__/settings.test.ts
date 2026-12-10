import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, MAX_RECENT, normalizeSettings, pushRecent } from '../../../../shared/settings'

describe('settings', () => {
  it('falls back to defaults for missing or broken files', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings('garbage')).toEqual(DEFAULT_SETTINGS)
  })
  it('keeps valid values and drops bad ones', () => {
    const s = normalizeSettings({ autosaveMinutes: 5, exportFps: 25, previewQuality: 'fast', showGrid: 'yes', recent: [{ path: 'a.orbit', name: 'a' }, { nope: 1 }] })
    expect(s.autosaveMinutes).toBe(5)
    expect(s.exportFps).toBe(DEFAULT_SETTINGS.exportFps)
    expect(s.previewQuality).toBe('fast')
    expect(s.showGrid).toBe(true)
    expect(s.recent).toHaveLength(1)
  })
  it('recent list is deduped, newest first and capped', () => {
    let list = pushRecent([], { path: 'C:\\a\\x.orbit', name: 'x', openedAt: 1 })
    list = pushRecent(list, { path: 'c:/a/X.orbit', name: 'x', openedAt: 2 })
    expect(list).toHaveLength(1)
    expect(list[0].openedAt).toBe(2)
    for (let i = 0; i < 20; i++) list = pushRecent(list, { path: `${i}.orbit`, name: String(i), openedAt: i })
    expect(list).toHaveLength(MAX_RECENT)
    expect(list[0].path).toBe('19.orbit')
  })
})

import { shortFolder } from '../../ui/Welcome'
describe('shortFolder', () => {
  it('keeps the last two folders', () => {
    expect(shortFolder('C:\\Users\\me\\Videos\\clips\\x.orbit')).toBe('…\\Videos\\clips')
    expect(shortFolder('/home/me/Videos/clips/x.orbit')).toBe('…/Videos/clips')
    expect(shortFolder('/tmp/x.orbit')).toBe('/tmp')
  })
})
