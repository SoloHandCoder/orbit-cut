/** Before-export guesses of how long an export takes and how big the file is, learned from past exports. */

import type { ExportLearned } from '../../../shared/settings'
export type { ExportLearned }

export const NO_LEARNED: ExportLearned = { msPerMpx: null, bytesPerMpx: { high: null, standard: null } }

/** Starting guesses, used until this computer has exported something. */
const GUESS_MS_PER_MPX = 24
const GUESS_BYTES_PER_MPX = { high: 22000, standard: 9000 }
/** AAC at 192 kb/s. */
export const AUDIO_BYTES_PER_SEC = 24000

export interface ExportJobShape { width: number; height: number; fps: number; duration: number; quality: 'high' | 'standard'; audio: boolean }

export interface Estimate {
  frames: number
  /** Best guess, and a range around it. */
  seconds: number
  secondsRange: [number, number]
  bytes: number
  bytesRange: [number, number]
  /** True when the guess comes from exports on this computer. */
  measuredTime: boolean
  measuredSize: boolean
}

export function estimateExport(j: ExportJobShape, learned: ExportLearned = NO_LEARNED): Estimate {
  const frames = Math.max(1, Math.round(j.duration * j.fps))
  const mpx = (j.width * j.height) / 1e6
  const msPer = learned.msPerMpx ?? GUESS_MS_PER_MPX
  // A small fixed cost per frame (reading pixels back, handing them to ffmpeg) plus a part that grows with size.
  const seconds = (frames * (4 + msPer * mpx)) / 1000 + 1.5
  const bpm = learned.bytesPerMpx[j.quality] ?? GUESS_BYTES_PER_MPX[j.quality]
  const bytes = frames * mpx * bpm + (j.audio ? j.duration * AUDIO_BYTES_PER_SEC : 0) + 4096
  const measuredTime = learned.msPerMpx !== null
  const measuredSize = learned.bytesPerMpx[j.quality] !== null
  // How much the video moves changes the size a lot, so the range stays wide until it has been measured.
  return {
    frames, seconds, bytes, measuredTime, measuredSize,
    secondsRange: measuredTime ? [seconds * 0.75, seconds * 1.35] : [seconds * 0.4, seconds * 3],
    bytesRange: measuredSize ? [bytes * 0.6, bytes * 1.6] : [bytes * 0.35, bytes * 2]
  }
}

/** Fold a finished export into what has been learned (half old, half new, so one odd export doesn't swing it). */
export function learnFromExport(prev: ExportLearned, done: ExportJobShape & { secs: number; fileBytes: number }): ExportLearned {
  const frames = Math.max(1, Math.round(done.duration * done.fps))
  const mpx = (done.width * done.height) / 1e6
  const blend = (old: number | null, now: number): number => (old === null ? now : old * 0.5 + now * 0.5)
  const ms = Math.max(0.5, ((done.secs - 1.5) * 1000) / frames - 4) / mpx
  // Tiny test exports are mostly header; never let that make the video part zero.
  const videoBytes = Math.max(done.fileBytes * 0.3, done.fileBytes - (done.audio ? done.duration * AUDIO_BYTES_PER_SEC : 0) - 4096)
  const next: ExportLearned = { msPerMpx: blend(prev.msPerMpx, ms), bytesPerMpx: { ...prev.bytesPerMpx } }
  if (done.fileBytes > 0) next.bytesPerMpx[done.quality] = blend(prev.bytesPerMpx[done.quality], videoBytes / frames / mpx)
  return next
}

export function fmtDuration(secs: number): string {
  const s = Math.max(1, Math.round(secs))
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60), r = s % 60
  if (m < 60) return r ? `${m} min ${r} s` : `${m} min`
  const h = Math.floor(m / 60)
  return `${h} h ${m % 60} min`
}
