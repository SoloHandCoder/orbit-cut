import type { AudioClip } from '../core/types'

/** Gain (0..volume) of a clip at clip-local time u, applying its fades. */
export function clipGainAt(c: AudioClip, u: number): number {
  if (u < 0 || u > c.length) return 0
  let g = c.volume
  if (c.fadeIn > 0 && u < c.fadeIn) g *= u / c.fadeIn
  if (c.fadeOut > 0 && u > c.length - c.fadeOut) g *= Math.max(0, (c.length - u) / c.fadeOut)
  return g
}

/** Downsample a channel into `buckets` peak values (0..1) for drawing a waveform. */
export function computePeaks(channels: Float32Array[], buckets: number): Float32Array {
  const len = channels[0]?.length ?? 0
  const out = new Float32Array(buckets)
  if (!len) return out
  const step = len / buckets
  for (let b = 0; b < buckets; b++) {
    const from = Math.floor(b * step), to = Math.min(len, Math.floor((b + 1) * step))
    // Look at up to ~256 samples per bucket: enough to catch peaks, cheap for long songs.
    const stride = Math.max(1, Math.floor((to - from) / 256))
    let m = 0
    for (const ch of channels) {
      for (let i = from; i < to; i += stride) {
        const v = Math.abs(ch[i])
        if (v > m) m = v
      }
    }
    out[b] = Math.min(1, m)
  }
  return out
}
