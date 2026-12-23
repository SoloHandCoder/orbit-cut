import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import { existsSync, rmSync, statSync, unlinkSync } from 'fs'
import { join } from 'path'
import type { ExportFormat } from '../renderer/src/core/exportFormats'

export function ffmpegPath(): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const p: string = require('ffmpeg-static')
  return p.replace('app.asar', 'app.asar.unpacked')
}

/** What ffmpeg last said about its progress. */
export interface EncodeProgress {
  frames: number
  /** Frames encoded per second. */
  fps: number
  /** Bytes written so far. */
  bytes: number
  /** Kilobits per second of video so far. */
  kbps: number
  /** How many times faster than real time. */
  speed: number
}

/** Reads the last "frame= … fps= … size= … bitrate= … speed=" line of ffmpeg's output. */
export function parseProgress(text: string): EncodeProgress | null {
  const lines = text.split(/[\r\n]+/).filter((l) => l.includes('frame='))
  const l = lines[lines.length - 1]
  if (!l) return null
  const num = (re: RegExp): number => {
    const m = l.match(re)
    return m ? parseFloat(m[1]) : 0
  }
  const size = l.match(/size=\s*([\d.]+)\s*(kB|KiB|MB|MiB|B)?/i)
  const unit = (size?.[2] ?? 'kB').toLowerCase()
  const bytes = size ? parseFloat(size[1]) * (unit.startsWith('m') ? 1024 * 1024 : unit === 'b' ? 1 : 1024) : 0
  return { frames: num(/frame=\s*(\d+)/), fps: num(/fps=\s*([\d.]+)/), bytes, kbps: num(/bitrate=\s*([\d.]+)/), speed: num(/speed=\s*([\d.]+)x/) }
}

/** A hardware encoder name, or the CPU. */
export type Codec = 'libx264' | 'h264_nvenc' | 'h264_qsv' | 'h264_amf'
export const HW_CODECS: Record<'nvidia' | 'intel' | 'amd', Codec> = { nvidia: 'h264_nvenc', intel: 'h264_qsv', amd: 'h264_amf' }

/** ffmpeg settings for each encoder at each quality. Hardware encoders get settings that look about like the CPU ones. */
export function codecArgs(codec: Codec, quality: 'high' | 'standard'): string[] {
  const hi = quality !== 'standard'
  switch (codec) {
    case 'h264_nvenc': return ['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', hi ? '19' : '25', '-b:v', '0', '-pix_fmt', 'yuv420p']
    case 'h264_qsv': return ['-c:v', 'h264_qsv', '-preset', 'medium', '-global_quality', hi ? '20' : '26', '-pix_fmt', 'nv12']
    case 'h264_amf': return ['-c:v', 'h264_amf', '-quality', 'quality', '-rc', 'cqp', '-qp_i', hi ? '18' : '24', '-qp_p', hi ? '20' : '26', '-pix_fmt', 'yuv420p']
    default: return ['-c:v', 'libx264', '-preset', 'medium', '-crf', hi ? '17' : '23', '-pix_fmt', 'yuv420p']
  }
}

/** Whether ffmpeg can actually use a hardware encoder here: encodes a few tiny frames with it. */
export function probeCodec(codec: Codec, bin = ffmpegPath()): Promise<boolean> {
  return new Promise((resolve) => {
    const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=256x256:r=30', '-frames:v', '3', ...codecArgs(codec, 'high'), '-f', 'null', '-'])
    const t = setTimeout(() => { p.kill(); resolve(false) }, 8000)
    p.on('error', () => { clearTimeout(t); resolve(false) })
    p.on('close', (code) => { clearTimeout(t); resolve(code === 0) })
  })
}

export interface EncodeOptions {
  path: string
  width: number
  height: number
  fps: number
  quality?: 'high' | 'standard'
  /** Which encoder; the CPU (libx264) if left out. Only used for MP4. */
  codec?: Codec
  /** Audio files (become inputs 1..n) and a filter graph producing [aout]. */
  audio?: { files: string[]; filter: string }
  /** What kind of file to make; MP4 if left out. For 'png', `path` is a folder. */
  format?: ExportFormat
  /** Keep the see-through background (WebM, MOV and PNG only). */
  transparent?: boolean
}

/** Where the pictures of a PNG export go inside its folder. */
export const pngPattern = (dir: string): string => join(dir, 'frame_%05d.png')

/**
 * The whole ffmpeg command line for an export: raw RGBA frames come in on stdin (bottom-up rows, as
 * WebGL reads them), audio files are inputs 1..n.
 */
export function buildArgs(opts: EncodeOptions): string[] {
  const { width, height, fps } = opts
  const format = opts.format ?? 'mp4'
  const alpha = !!opts.transparent && (format === 'webm' || format === 'mov' || format === 'png')
  const args = ['-y', '-stats_period', '0.5', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-r', String(fps), '-i', '-']
  const wantsAudio = format !== 'gif' && format !== 'png'
  const audio = wantsAudio && opts.audio && opts.audio.files.length > 0 ? opts.audio : null
  if (audio) for (const f of audio.files) args.push('-i', f)
  // The video filter: always flip (WebGL rows run bottom-up), then whatever the format needs.
  let vf = '[0:v]vflip'
  if (format === 'gif') vf += ',split[g0][g1];[g0]palettegen=stats_mode=diff:max_colors=256[pal];[g1][pal]paletteuse=dither=sierra2_4a:diff_mode=rectangle'
  vf += '[vout]'
  args.push('-filter_complex', audio ? `${vf};${audio.filter}` : vf, '-map', '[vout]')
  if (audio) args.push('-map', '[aout]')
  const hi = opts.quality !== 'standard'
  switch (format) {
    case 'gif':
      args.push('-loop', '0', '-f', 'gif', opts.path)
      return args
    case 'png':
      args.push('-c:v', 'png', '-pix_fmt', alpha ? 'rgba' : 'rgb24', '-start_number', '1', '-f', 'image2', pngPattern(opts.path))
      return args
    case 'webm':
      args.push('-c:v', 'libvpx-vp9', '-pix_fmt', alpha ? 'yuva420p' : 'yuv420p', '-b:v', '0', '-crf', hi ? '24' : '33', '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1')
      if (alpha) args.push('-auto-alt-ref', '0')
      if (audio) args.push('-c:a', 'libopus', '-b:a', '160k', '-shortest')
      args.push('-f', 'webm', opts.path)
      return args
    case 'mov':
      args.push('-c:v', 'prores_ks', '-profile:v', alpha ? '4444' : (hi ? '3' : '2'), '-pix_fmt', alpha ? 'yuva444p10le' : 'yuv422p10le', '-vendor', 'apl0')
      if (alpha) args.push('-alpha_bits', '16')
      if (audio) args.push('-c:a', 'pcm_s16le', '-shortest')
      args.push('-f', 'mov', opts.path)
      return args
    case 'draft':
      args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'fastdecode', '-crf', '27', '-pix_fmt', 'yuv420p')
      if (audio) args.push('-c:a', 'aac', '-b:a', '128k', '-shortest')
      args.push('-movflags', '+faststart', '-flush_packets', '1', opts.path)
      return args
    default:
      args.push(...codecArgs(opts.codec ?? 'libx264', opts.quality ?? 'high'))
      if (audio) args.push('-c:a', 'aac', '-b:a', '192k', '-shortest')
      args.push('-movflags', '+faststart', '-flush_packets', '1', opts.path)
      return args
  }
}

/** Streams raw RGBA frames (bottom-up rows, as read from WebGL) into an H.264 MP4. */
export class Encoder {
  private proc: ChildProcessWithoutNullStreams
  private stderr = ''
  private done: Promise<void>
  /** Latest progress from ffmpeg, for the export details. */
  progress: EncodeProgress | null = null
  /** The ffmpeg process id, for its CPU and memory use. */
  get pid(): number | undefined {
    return this.proc.pid
  }
  readonly frameBytes: number

  constructor(private opts: EncodeOptions, bin = ffmpegPath()) {
    const { width, height } = opts
    const f = opts.format ?? 'mp4'
    if ((f === 'mp4' || f === 'draft' || f === 'webm' || f === 'mov') && (width % 2 || height % 2)) throw new Error('Width and height must be even for video')
    this.frameBytes = width * height * 4
    this.proc = spawn(bin, buildArgs(opts))
    this.proc.stderr.on('data', (d) => {
      this.stderr = (this.stderr + d.toString()).slice(-4000)
      this.progress = parseProgress(this.stderr.slice(-600)) ?? this.progress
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
        if (existsSync(this.opts.path)) {
          if (statSync(this.opts.path).isDirectory()) rmSync(this.opts.path, { recursive: true, force: true })
          else unlinkSync(this.opts.path)
        }
      } catch {
        /* file may be locked briefly on Windows */
      }
    }, 500)
  }
}
