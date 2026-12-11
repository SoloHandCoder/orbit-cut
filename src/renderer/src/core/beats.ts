/**
 * Finds the beat of a piece of music: how fast it goes (BPM) and when each beat lands.
 * Works on raw samples so it can be tested without audio hardware.
 */
export interface BeatInfo { bpm: number; beats: number[] }

const HOP = 512

/** How strongly something new starts in each short slice of the sound (bass weighted, like a kick drum). */
export function onsetEnvelope(channels: Float32Array[], sampleRate: number): Float32Array {
  const n = channels[0]?.length ?? 0
  const frames = Math.floor(n / HOP)
  const env = new Float32Array(frames)
  // A gentle low-pass picks out the kick and bass; the full signal catches snares and claps.
  const a = Math.exp((-2 * Math.PI * 180) / sampleRate)
  let lp = 0
  let prevLow = 0, prevAll = 0
  for (let f = 0; f < frames; f++) {
    let low = 0, all = 0
    for (let i = f * HOP; i < (f + 1) * HOP; i++) {
      let x = 0
      for (const ch of channels) x += ch[i]
      x /= channels.length
      lp = a * lp + (1 - a) * x
      low += lp * lp
      all += x * x
    }
    const l = Math.log1p(low * 1000), al = Math.log1p(all * 1000)
    env[f] = Math.max(0, l - prevLow) + 0.5 * Math.max(0, al - prevAll)
    prevLow = l
    prevAll = al
  }
  return env
}

export function findBeats(channels: Float32Array[], sampleRate: number, duration = (channels[0]?.length ?? 0) / sampleRate): BeatInfo | null {
  const env = onsetEnvelope(channels, sampleRate)
  if (env.length < 64) return null
  const fps = sampleRate / HOP
  let mean = 0
  for (const v of env) mean += v
  mean /= env.length
  const e = env.map((v) => v - mean)

  // Tempo: the delay at which the onsets repeat best, between 70 and 180 BPM, nudged toward ~120.
  const minLag = Math.floor((fps * 60) / 180), maxLag = Math.ceil((fps * 60) / 70)
  const score = new Float64Array(maxLag + 2)
  let best = -1, bestLag = 0
  for (let lag = minLag; lag <= maxLag + 1; lag++) {
    let sum = 0
    for (let i = lag; i < e.length; i++) sum += e[i] * e[i - lag]
    sum /= e.length - lag
    score[lag] = sum
    if (lag > maxLag) continue
    const bpm = (fps * 60) / lag
    const weight = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2)
    if (sum * weight > best) {
      best = sum * weight
      bestLag = lag
    }
  }
  if (best <= 0) return null
  // Refine between frames with a parabola through the peak.
  const y0 = score[bestLag - 1], y1 = score[bestLag], y2 = score[bestLag + 1]
  const d = y0 - 2 * y1 + y2
  const lag = bestLag + (d < 0 ? (0.5 * (y0 - y2)) / d : 0)

  // Phase: where to start the grid so it lands on the most onsets.
  const at = (x: number): number => {
    const i = Math.round(x)
    return Math.max(env[i - 1] ?? 0, env[i] ?? 0, env[i + 1] ?? 0)
  }
  let bestPhase = 0, bestHit = -1
  for (let ph = 0; ph < lag; ph += 0.5) {
    let hit = 0
    for (let x = ph; x < env.length; x += lag) hit += at(x)
    if (hit > bestHit) {
      bestHit = hit
      bestPhase = ph
    }
  }
  // Fine-tune: find the real hit near each grid point (with sub-slice accuracy), then fit a straight
  // line through them. That corrects both the start and the spacing, so beats don't drift late in a song.
  const xs: number[] = [], ys: number[] = []
  let k = 0
  for (let x = bestPhase; x < env.length; x += lag, k++) {
    const i = Math.round(x)
    let bj = 0
    for (let j = -2; j <= 2; j++) if ((env[i + j] ?? -1) > (env[i + bj] ?? -1)) bj = j
    const c = i + bj
    if ((env[c] ?? 0) <= mean) continue
    const a0 = env[c - 1] ?? 0, a1 = env[c], a2 = env[c + 1] ?? 0
    const dd = a0 - 2 * a1 + a2
    xs.push(k)
    ys.push(c + (dd < 0 ? (0.5 * (a0 - a2)) / dd : 0))
  }
  let phase = bestPhase, stepFrames = lag
  if (xs.length >= 4) {
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length
    let sxy = 0, sxx = 0
    for (let i = 0; i < xs.length; i++) {
      sxy += (xs[i] - mx) * (ys[i] - my)
      sxx += (xs[i] - mx) ** 2
    }
    const slope = sxy / sxx
    if (Math.abs(slope - lag) < lag * 0.05) {
      stepFrames = slope
      phase = my - slope * mx
    }
  }
  const step = stepFrames / fps
  // A hit shows up in the slice it falls in; aim for the middle of that slice.
  const first = phase / fps + HOP / sampleRate / 2
  const beats: number[] = []
  for (let i = Math.ceil(-first / step); first + i * step < duration; i++) beats.push(Math.round((first + i * step) * 1000) / 1000)
  return { bpm: Math.round((60 / step) * 10) / 10, beats }
}

/** Beat times on the timeline from every placed clip of analysed sounds, sorted, in seconds. */
export function timelineBeats(
  clips: { soundId: string; start: number; offset: number; length: number; muted?: boolean }[],
  sounds: Record<string, { beats?: number[] }>
): number[] {
  const out: number[] = []
  for (const c of clips) {
    const beats = sounds[c.soundId]?.beats
    if (!beats) continue
    for (const b of beats) {
      if (b < c.offset - 1e-6 || b > c.offset + c.length + 1e-6) continue
      out.push(Math.round((c.start + b - c.offset) * 1000) / 1000)
    }
  }
  out.sort((a, b) => a - b)
  return out.filter((t, i) => i === 0 || t - out[i - 1] > 0.02)
}
