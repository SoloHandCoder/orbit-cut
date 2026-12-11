import type { RevealBy, TextStyle } from './types'

/** Font size used when rasterizing text; world size = pixels / PX_PER_UNIT. */
export const TEXT_PX = 160
export const PX_PER_UNIT = 320

/** How many characters to show for a reveal amount (0..1). Whitespace counts, so typing has natural pauses. */
export function revealCount(content: string, reveal: number, by: RevealBy = 'letters'): number {
  const chars = Array.from(content)
  const r = Math.min(1, Math.max(0, reveal))
  if (by === 'letters') return Math.round(r * chars.length)
  // Words or lines: show whole pieces, each piece ending where the next one starts.
  const ends: number[] = []
  const isGap = (c: string): boolean => (by === 'lines' ? c === '\n' : /\s/.test(c))
  for (let i = 0; i < chars.length; i++) {
    if (!isGap(chars[i]) && (i + 1 === chars.length || isGap(chars[i + 1]))) ends.push(i + 1)
  }
  if (!ends.length) return r >= 1 ? chars.length : 0
  // A piece appears as soon as the reveal passes its share, so Type on shows the first word early.
  const n = Math.min(ends.length, Math.ceil(r * ends.length - 1e-9))
  return n <= 0 ? 0 : n === ends.length ? chars.length : ends[n - 1]
}

/** The text with only the first `count` characters (by grapheme-ish code points) visible. */
export function revealedText(content: string, reveal: number, by: RevealBy = 'letters'): string {
  return Array.from(content).slice(0, revealCount(content, reveal, by)).join('')
}

export function cssFont(style: TextStyle, family: string, px = TEXT_PX): string {
  return `${style.italic ? 'italic ' : ''}${style.weight} ${px}px ${JSON.stringify(family)}, "Segoe UI", sans-serif`
}

export const SYSTEM_FONTS = [
  'Segoe UI', 'Bahnschrift', 'Arial', 'Arial Black', 'Impact', 'Verdana', 'Trebuchet MS', 'Tahoma',
  'Georgia', 'Times New Roman', 'Palatino Linotype', 'Consolas', 'Courier New', 'Comic Sans MS', 'Segoe Script'
]
