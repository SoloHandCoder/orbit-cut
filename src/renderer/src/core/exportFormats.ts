/** The kinds of file Orbit Cut can export, and the live file-size estimate shown while exporting. */

export type ExportFormat = 'mp4' | 'draft' | 'gif' | 'png' | 'webm' | 'mov'

export interface FormatInfo {
  label: string
  blurb: string
  /** File extension, or '' for a folder of pictures. */
  ext: string
  /** never: always has a background; optional: see-through if asked; */
  alpha: 'never' | 'optional'
  audio: boolean
  /** Name in the save dialog's file type list. */
  filterName: string
  /** Rough bytes per megapixel per frame, for the estimate before exporting. */
  bytesPerMpx: number
}

export const FORMATS: Record<ExportFormat, FormatInfo> = {
  mp4: { label: 'MP4', blurb: 'Plays everywhere. Best for posting', ext: 'mp4', alpha: 'never', audio: true, filterName: 'MP4 video', bytesPerMpx: 22000 },
  draft: { label: 'Draft MP4', blurb: 'Half size and fast, for a quick check', ext: 'mp4', alpha: 'never', audio: true, filterName: 'MP4 video', bytesPerMpx: 9000 },
  gif: { label: 'GIF', blurb: 'Loops anywhere, no sound. Keep it short', ext: 'gif', alpha: 'never', audio: false, filterName: 'GIF animation', bytesPerMpx: 140000 },
  webm: { label: 'WebM', blurb: 'See-through background for CapCut and editors', ext: 'webm', alpha: 'optional', audio: true, filterName: 'WebM video', bytesPerMpx: 30000 },
  mov: { label: 'MOV ProRes', blurb: 'See-through, top quality for editors. Big files', ext: 'mov', alpha: 'optional', audio: true, filterName: 'QuickTime movie', bytesPerMpx: 650000 },
  png: { label: 'PNG frames', blurb: 'A folder with one picture per frame', ext: '', alpha: 'optional', audio: false, filterName: 'Folder', bytesPerMpx: 1400000 }
}

export const FORMAT_ORDER: ExportFormat[] = ['mp4', 'draft', 'gif', 'webm', 'mov', 'png']

/** GIF sizes (short side) and frame rates: big GIFs get huge fast. */
export const GIF_SIZES = [240, 360, 480, 720] as const
export const GIF_FPS = [10, 15, 20, 24] as const

/** Draft exports render at half size (still even, never below 144 on the short side). */
export function draftSize(width: number, height: number): { width: number; height: number } {
  const k = Math.max(0.5, 144 / Math.min(width, height))
  const even = (n: number): number => Math.max(2, Math.round(n / 2) * 2)
  return { width: even(width * Math.min(1, k)), height: even(height * Math.min(1, k)) }
}

/** The name to suggest when saving: "Name.mp4", or "Name frames" for a folder of pictures. */
export function suggestedName(name: string, format: ExportFormat): string {
  const base = (name || 'orbit-cut').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'orbit-cut'
  if (format === 'png') return `${base} frames`
  if (format === 'draft') return `${base} draft.mp4`
  return `${base}.${FORMATS[format].ext}`
}

/** Whether the background should be see-through for this format and choice. */
export const isTransparent = (format: ExportFormat, wanted: boolean): boolean => FORMATS[format].alpha === 'optional' && wanted

/**
 * The finished file's size worked out while exporting. The first frames of a video are the biggest
 * (the encoder starts with a full picture), so dividing the size so far by the frames so far guesses
 * far too high early on. This uses the cost of the most recent frames instead, leans on the estimate
 * made before starting until a good part is done, and smooths what it shows.
 */
export class LiveSizeEstimate {
  private samples: [number, number][] = []
  private shown: number | null = null

  constructor(private total: number, private prior: number) {}

  /** What the encoder has written: frames encoded and bytes so far. */
  add(frames: number, bytes: number): void {
    if (!(frames > 0) || !(bytes > 0)) return
    const last = this.samples[this.samples.length - 1]
    if (last && frames <= last[0]) {
      if (frames === last[0]) last[1] = Math.max(last[1], bytes)
      return
    }
    this.samples.push([frames, bytes])
    if (this.samples.length > 400) this.samples.splice(1, 1)
    this.update()
  }

  private update(): void {
    const s = this.samples
    const [f, b] = s[s.length - 1]
    if (f < 8 || s.length < 2) return
    // Bytes per frame over the more recent half of what has been encoded.
    let h = s[0]
    for (const x of s) {
      if (x[0] <= f / 2) h = x
      else break
    }
    if (h[0] >= f) h = s[s.length - 2]
    const rate = Math.max(0, (b - h[1]) / Math.max(1, f - h[0]))
    const raw = b + rate * Math.max(0, this.total - f)
    const w = this.prior > 0 ? Math.min(1, (f / Math.max(1, this.total)) * 4) : 1
    const est = Math.max(b, this.prior * (1 - w) + raw * w)
    this.shown = Math.max(b, this.shown === null ? est : this.shown * 0.7 + est * 0.3)
  }

  /** The current guess in bytes, or null until there is enough to go on. */
  value(): number | null {
    return this.shown
  }
}
