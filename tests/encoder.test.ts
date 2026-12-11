import { describe, expect, it } from 'vitest'
import { execFileSync } from 'child_process'
import { existsSync, mkdtempSync, statSync } from 'fs'
import { createRequire } from 'module'
import { tmpdir } from 'os'
import { join } from 'path'
import { Encoder, parseProgress } from '../src/main/ffmpeg'

const bin: string = createRequire(import.meta.url)('ffmpeg-static')
const probe = (file: string): string => {
  try {
    execFileSync(bin, ['-hide_banner', '-i', file], { encoding: 'utf8', stdio: 'pipe' })
  } catch (e) {
    return String((e as { stderr: string }).stderr)
  }
  return ''
}

describe('MP4 encoder', () => {
  it('encodes RGBA frames into an H.264 mp4 of the right size and length', async () => {
    const out = join(mkdtempSync(join(tmpdir(), 'oc-')), 'test.mp4')
    const w = 320, h = 180, fps = 30
    const enc = new Encoder({ path: out, width: w, height: h, fps }, bin)
    for (let f = 0; f < 30; f++) {
      const px = new Uint8Array(w * h * 4)
      for (let i = 0; i < px.length; i += 4) { px[i] = (f * 8) % 255; px[i + 1] = 80; px[i + 2] = 200; px[i + 3] = 255 }
      await enc.write(px)
    }
    await enc.finish()
    expect(statSync(out).size).toBeGreaterThan(1000)
    const info = probe(out)
    expect(info).toMatch(/h264/)
    expect(info).toMatch(/320x180/)
    expect(info).toMatch(/Duration: 00:00:01\.00/)
  }, 30000)

  it('rejects odd dimensions', () => {
    expect(() => new Encoder({ path: '/tmp/x.mp4', width: 321, height: 180, fps: 30 }, bin)).toThrow(/even/)
  })

  it('rejects frames of the wrong size', async () => {
    const out = join(mkdtempSync(join(tmpdir(), 'oc-')), 'bad.mp4')
    const enc = new Encoder({ path: out, width: 64, height: 64, fps: 30 }, bin)
    await expect(enc.write(new Uint8Array(10))).rejects.toThrow(/expected/)
    enc.cancel()
  })

  it('cancel removes the partial file', async () => {
    const out = join(mkdtempSync(join(tmpdir(), 'oc-')), 'cancel.mp4')
    const enc = new Encoder({ path: out, width: 64, height: 64, fps: 30 }, bin)
    await enc.write(new Uint8Array(64 * 64 * 4))
    enc.cancel()
    await new Promise((r) => setTimeout(r, 900))
    expect(existsSync(out)).toBe(false)
  })
})

describe('MP4 encoder with audio', () => {
  it('mixes a delayed, trimmed clip into an AAC track the same length as the video', async () => {
    const { buildAudioFilter } = await import('../src/renderer/src/core/audioMix')
    const dir = mkdtempSync(join(tmpdir(), 'oc-'))
    const wav = join(dir, 'tone.wav')
    execFileSync(bin, ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5', wav])
    const filter = buildAudioFilter([{ clip: { id: 'c', soundId: 's', start: 0.5, offset: 1, length: 3, volume: 0.8, fadeIn: 0.2, fadeOut: 0.2, muted: false }, inputIndex: 1 }], 2)!
    const out = join(dir, 'with-audio.mp4')
    const w = 160, h = 90
    const enc = new Encoder({ path: out, width: w, height: h, fps: 30, audio: { files: [wav], filter } }, bin)
    for (let f = 0; f < 60; f++) await enc.write(new Uint8Array(w * h * 4).fill(120))
    await enc.finish()
    const info = probe(out)
    expect(info).toMatch(/Audio: aac/)
    expect(info).toMatch(/h264/)
    expect(info).toMatch(/Duration: 00:00:02\.0/)
  }, 30000)
})

describe('ffmpeg progress', () => {
  it('reads the last progress line', () => {
    const out = 'frame=   10 fps=0.0 q=0.0 size=       0kB time=00:00:00.00 bitrate=N/A speed=   0x\r' +
      'frame=  120 fps= 45 q=21.0 size=    1024kB time=00:00:03.90 bitrate=2150.3kbits/s speed=1.46x\r'
    expect(parseProgress(out)).toEqual({ frames: 120, fps: 45, bytes: 1024 * 1024, kbps: 2150.3, speed: 1.46 })
    expect(parseProgress('frame=5 fps=12 size=2MiB bitrate=1.0kbits/s speed=0.5x')?.bytes).toBe(2 * 1024 * 1024)
    expect(parseProgress('Input #0, rawvideo')).toBeNull()
  })
})
