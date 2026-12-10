import type { AudioClip } from './types'

export interface MixInput { clip: AudioClip; inputIndex: number }

const r3 = (n: number): string => (Math.round(n * 1000) / 1000).toString()

/** Clips that are audible somewhere inside 0..duration. */
export function audibleClips(clips: AudioClip[], duration: number): AudioClip[] {
  return clips.filter((c) => !c.muted && c.length > 0.001 && c.volume > 0 && c.start < duration && c.start + c.length > 0)
}

/**
 * ffmpeg filter graph mixing clips into one stereo track named [aout], exactly `duration` seconds long.
 * Each clip: trim from the source, fade, set volume, delay to its timeline position.
 */
export function buildAudioFilter(inputs: MixInput[], duration: number): string | null {
  if (inputs.length === 0) return null
  const parts: string[] = []
  const labels: string[] = []
  inputs.forEach(({ clip, inputIndex }, i) => {
    // A clip that starts before 0 is trimmed so it begins at 0.
    const lead = Math.max(0, -clip.start)
    const start = Math.max(0, clip.start)
    const length = Math.min(clip.length - lead, duration - start)
    if (length <= 0.001) return
    const f = [`atrim=start=${r3(clip.offset + lead)}:duration=${r3(length)}`, 'asetpts=PTS-STARTPTS', 'aformat=sample_rates=48000:channel_layouts=stereo']
    const fi = Math.min(clip.fadeIn, length)
    const fo = Math.min(clip.fadeOut, length)
    if (fi > 0) f.push(`afade=t=in:st=0:d=${r3(fi)}`)
    if (fo > 0) f.push(`afade=t=out:st=${r3(length - fo)}:d=${r3(fo)}`)
    if (clip.volume !== 1) f.push(`volume=${r3(clip.volume)}`)
    const ms = Math.round(start * 1000)
    if (ms > 0) f.push(`adelay=${ms}|${ms}`)
    const label = `c${i}`
    parts.push(`[${inputIndex}:a]${f.join(',')}[${label}]`)
    labels.push(`[${label}]`)
  })
  if (labels.length === 0) return null
  const mix = labels.length === 1 ? `${labels[0]}anull` : `${labels.join('')}amix=inputs=${labels.length}:normalize=0:dropout_transition=0`
  parts.push(`${mix},apad,atrim=duration=${r3(duration)}[aout]`)
  return parts.join(';')
}
