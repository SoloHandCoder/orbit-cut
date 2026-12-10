import type { AudioClip, SoundAsset } from '../core/types'
import { clipGainAt, computePeaks } from './gain'

/** Peaks per second of audio kept for waveforms. */
const PEAKS_PER_SEC = 60
const LATENCY = 0.04

/**
 * Plays audio clips and is also the playback clock: while playing, the timeline time comes from
 * the audio hardware clock, so picture and sound never drift apart.
 */
class AudioEngine {
  private ctx: AudioContext | null = null
  private buffers = new Map<string, AudioBuffer>()
  private loading = new Map<string, Promise<AudioBuffer>>()
  readonly peaks = new Map<string, Float32Array>()
  private nodes: AudioScheduledSourceNode[] = []
  private anchorCtx = 0
  private anchorTime = 0
  private running = false
  private listeners = new Set<() => void>()

  private context(): AudioContext {
    if (!this.ctx) this.ctx = new AudioContext({ latencyHint: 'interactive' })
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
    return this.ctx
  }

  /** Notified when a sound finishes decoding (so waveforms can redraw). */
  onLoaded(cb: () => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  async load(sound: Pick<SoundAsset, 'id' | 'dataUrl'>): Promise<AudioBuffer> {
    const have = this.buffers.get(sound.id)
    if (have) return have
    let p = this.loading.get(sound.id)
    if (!p) {
      p = (async () => {
        const res = await fetch(sound.dataUrl)
        const buf = await this.context().decodeAudioData(await res.arrayBuffer())
        this.buffers.set(sound.id, buf)
        const chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i))
        this.peaks.set(sound.id, computePeaks(chans, Math.max(1, Math.ceil(buf.duration * PEAKS_PER_SEC))))
        this.listeners.forEach((l) => l())
        return buf
      })()
      this.loading.set(sound.id, p)
      p.catch(() => this.loading.delete(sound.id))
    }
    return p
  }

  get isRunning(): boolean {
    return this.running
  }

  /** Current timeline time while playing. */
  now(): number {
    if (!this.running || !this.ctx) return this.anchorTime
    return this.anchorTime + Math.max(0, this.ctx.currentTime - this.anchorCtx)
  }

  play(from: number, clips: AudioClip[], sounds: Record<string, SoundAsset>): void {
    this.stopSources()
    const ctx = this.context()
    this.anchorCtx = ctx.currentTime + LATENCY
    this.anchorTime = from
    this.running = true
    for (const c of clips) {
      if (c.muted || c.volume <= 0) continue
      const buf = this.buffers.get(c.soundId)
      const snd = sounds[c.soundId]
      if (!buf) {
        if (snd) this.load(snd).catch(() => {})
        continue
      }
      const lead = Math.max(0, from - c.start)
      const remaining = Math.min(c.length - lead, buf.duration - c.offset - lead)
      if (remaining <= 0.01) continue
      const when = this.anchorCtx + Math.max(0, c.start - from)
      const src = ctx.createBufferSource()
      src.buffer = buf
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(clipGainAt(c, lead), when)
      const points = [c.fadeIn, c.length - c.fadeOut, c.length].filter((u) => u > lead + 1e-3).sort((a, b) => a - b)
      for (const u of points) gain.gain.linearRampToValueAtTime(clipGainAt(c, Math.min(u, c.length - 1e-4)), when + (u - lead))
      src.connect(gain).connect(ctx.destination)
      src.start(when, c.offset + lead, remaining)
      this.nodes.push(src)
    }
  }

  stop(): void {
    if (this.running) this.anchorTime = this.now()
    this.running = false
    this.stopSources()
  }

  private stopSources(): void {
    for (const n of this.nodes) {
      try {
        n.stop()
        n.disconnect()
      } catch {
        /* already stopped */
      }
    }
    this.nodes = []
  }
}

export const audio = new AudioEngine()

export function decodeDuration(dataUrl: string): Promise<{ duration: number }> {
  return audio.load({ id: `probe:${dataUrl.length}:${dataUrl.slice(-32)}`, dataUrl }).then((b) => ({ duration: b.duration }))
}
