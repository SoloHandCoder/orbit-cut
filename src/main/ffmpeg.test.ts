import { describe, expect, it } from 'vitest'
import { buildArgs } from './ffmpeg'

const base = { path: '/tmp/out.x', width: 640, height: 360, fps: 30 }
const audio = { files: ['/tmp/a.mp3'], filter: '[1:a]anull[aout]' }

describe('ffmpeg command lines', () => {
  it('MP4 keeps the old behavior: flipped, x264, faststart', () => {
    const a = buildArgs({ ...base, path: '/tmp/o.mp4' })
    expect(a.join(' ')).toContain('vflip')
    expect(a).toContain('libx264')
    expect(a).toContain('+faststart')
    expect(a.at(-1)).toBe('/tmp/o.mp4')
  })
  it('MP4 with audio maps the mix', () => {
    const a = buildArgs({ ...base, audio })
    expect(a).toContain('[aout]')
    expect(a).toContain('aac')
  })
  it('GIF builds a palette from the whole clip and drops audio', () => {
    const a = buildArgs({ ...base, format: 'gif', audio })
    const fc = a[a.indexOf('-filter_complex') + 1]
    expect(fc).toContain('palettegen')
    expect(fc).toContain('paletteuse')
    expect(a).not.toContain('[aout]')
    expect(a).toContain('gif')
  })
  it('see-through WebM uses VP9 with an alpha channel', () => {
    const a = buildArgs({ ...base, format: 'webm', transparent: true, audio })
    expect(a).toContain('libvpx-vp9')
    expect(a[a.indexOf('-pix_fmt', a.indexOf('-c:v')) + 1]).toBe('yuva420p')
    expect(a).toContain('libopus')
  })
  it('WebM without see-through has no alpha', () => {
    const a = buildArgs({ ...base, format: 'webm', transparent: false })
    expect(a).not.toContain('yuva420p')
  })
  it('see-through MOV is ProRes 4444 with alpha', () => {
    const a = buildArgs({ ...base, format: 'mov', transparent: true })
    expect(a).toContain('prores_ks')
    expect(a[a.indexOf('-profile:v') + 1]).toBe('4444')
    expect(a).toContain('yuva444p10le')
  })
  it('PNG frames go into the folder as numbered pictures, with alpha when asked', () => {
    const a = buildArgs({ ...base, path: '/tmp/frames', format: 'png', transparent: true })
    expect(a.at(-1)).toMatch(/frames[\\/]frame_%05d\.png$/)
    expect(a).toContain('rgba')
    expect(buildArgs({ ...base, path: '/tmp/frames', format: 'png' })).toContain('rgb24')
  })
  it('draft is fast x264', () => {
    const a = buildArgs({ ...base, format: 'draft' })
    expect(a[a.indexOf('-preset') + 1]).toBe('ultrafast')
  })
  it('MP4 never gets alpha even when asked', () => {
    expect(buildArgs({ ...base, transparent: true })).not.toContain('yuva420p')
  })
})

