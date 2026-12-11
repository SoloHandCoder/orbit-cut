import { describe, expect, it } from 'vitest'
import { hexToHsv, hsvToHex, normalizeHex } from '../color'
import { newProject, newObject, imageObject } from '../factory'
import { assetUsage, dataUrlBytes, fmtBytes, kindOfFile } from '../../ui/files'

describe('color picker math', () => {
  it('round-trips colors through hue, saturation and value', () => {
    for (const c of ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000', '#9d7bff', '#123456', '#f5b83d']) {
      expect(hsvToHex(...hexToHsv(c))).toBe(c)
    }
    expect(hexToHsv('#ff0000')).toEqual([0, 1, 1])
    expect(hsvToHex(120, 1, 1)).toBe('#00ff00')
    expect(hsvToHex(360, 1, 1)).toBe('#ff0000')
  })
  it('reads typed hex codes', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc')
    expect(normalizeHex('  ff8800 ')).toBe('#ff8800')
    expect(normalizeHex('#ff88')).toBeNull()
    expect(normalizeHex('red')).toBeNull()
  })
})

describe('Project files', () => {
  it('knows file kinds by name', () => {
    expect(kindOfFile('a.PNG')).toBe('image')
    expect(kindOfFile('song.mp3')).toBe('sound')
    expect(kindOfFile('Font.woff2')).toBe('font')
    expect(kindOfFile('notes.txt')).toBeNull()
  })
  it('says where a picture, sound or font is used', () => {
    const p = newProject()
    const img = { id: 'img1', name: 'Sky', dataUrl: 'data:image/png;base64,AAAA', width: 2, height: 2 }
    p.images.img1 = img
    expect(assetUsage(p, 'image', 'img1')).toEqual({ count: 0, text: '' })
    const panel = imageObject(img)
    const box = { ...newObject('box'), textureId: 'img1' }
    p.objects.push(panel, box)
    p.backgroundImageId = 'img1'
    p.scripts = [{ id: 's', name: 'S', nodes: [{ id: 'n', type: 'setTexture', position: { x: 0, y: 0 }, data: { image: 'img1' } }], edges: [] }]
    expect(assetUsage(p, 'image', 'img1')).toEqual({ count: 4, text: '1 panel, 1 texture, background, 1 script' })
    p.clips.push({ id: 'c', soundId: 'snd', start: 0, offset: 0, length: 1, volume: 1, fadeIn: 0, fadeOut: 0, muted: false })
    expect(assetUsage(p, 'sound', 'snd').text).toBe('1 clip')
  })
  it('sizes', () => {
    expect(dataUrlBytes('data:image/png;base64,AAAA')).toBe(3)
    expect(fmtBytes(1536)).toBe('2 KB')
    expect(fmtBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
})
