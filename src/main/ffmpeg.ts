import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { existsSync, unlinkSync } from 'fs'

export function ffmpegPath(): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const p: string = require('ffmpeg-static')
  return p.replace('app.asar', 'app.asar.unpacked')
}

export interface EncodeOptions {
  path: string
  width: number
  height: number
  fps: number
  quality?: 'high' | 'standard'
  /** Audio files (become inputs 1..n) and a filter graph producing [aout]. */
  audio?: { files: string[]; filter: string }
}

/** Streams raw RGBA frames (bottom-up rows, as read from WebGL) into an H.264 MP4. */
export class Encoder {
  private proc: ChildProcessWithoutNullStreams
  private stderr = ''
  private done: Promise<void>
  readonly frameBytes: number

  constructor(private opts: EncodeOptions, bin = ffmpegPath()) {
    const { width, height, fps } = opts
    if (width % 2 || height % 2) throw new Error('Width and height must be even for H.264')
    this.frameBytes = width * height * 4
    const crf = opts.quality === 'standard' ? '23' : '17'
    const args = ['-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-r', String(fps), '-i', '-']
    const audio = opts.audio && opts.audio.files.length > 0 ? opts.audio : null
    if (audio) {
      for (const f of audio.files) args.push('-i', f)
      args.push('-filter_complex', `[0:v]vflip[vout];${audio.filter}`, '-map', '[vout]', '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k', '-shortest')
    } else {
      args.push('-vf', 'vflip')
    }
    args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', crf, '-pix_fmt', 'yuv420p', '-movflags', '+faststart', opts.path)
    this.proc = spawn(bin, args)
    this.proc.stderr.on('data', (d) => {
      this.stderr = (this.stderr + d.toString()).slice(-4000)
    })
    this.proc.stdin.on('error', () => {})
    this.done = new Promise((resolve, reject) => {
      this.proc.on('error', reject)
      this.proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}\n${this.stderr}`))))
    })
    this.done.catch(() => {})
  }

  async write(frame: Uint8Array): Promise<void> {
    if (frame.byteLength !== this.frameBytes) throw new Error(`Frame is ${frame.byteLength} bytes, expected ${this.frameBytes}`)
    if (!this.proc.stdin.write(Buffer.from(frame.buffer, frame.byteOffset, frame.byteLength))) {
      await new Promise<void>((resolve, reject) => {
        this.proc.stdin.once('drain', resolve)
        this.done.catch(reject)
      })
    }
  }

  async finish(): Promise<void> {
    this.proc.stdin.end()
    await this.done
  }

  cancel(): void {
    this.proc.stdin.destroy()
    this.proc.kill('SIGKILL')
    setTimeout(() => {
      try {
        if (existsSync(this.opts.path)) unlinkSync(this.opts.path)
      } catch {
        /* file may be locked briefly on Windows */
      }
    }, 500)
  }
}
