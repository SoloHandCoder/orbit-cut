import type { TextStyle } from './types'

/** Font size used when rasterizing text; world size = pixels / PX_PER_UNIT. */
export const TEXT_PX = 160
export const PX_PER_UNIT = 320

/** How many characters to show for a reveal amount (0..1). Whitespace counts, so typing has natural pauses. */
export function revealCount(content: string, reveal: number): number {
  const chars = Array.from(content)
  return Math.round(Math.min(1, Math.max(0, reveal)) * chars.length)
}

/** The text with only the first `count` characters (by grapheme-ish code points) visible. */
export function revealedText(content: string, reveal: number): string {
  return Array.from(content).slice(0, revealCount(content, reveal)).join('')
}

export function cssFont(style: TextStyle, family: string, px = TEXT_PX): string {
  return `${style.italic ? 'italic ' : ''}${style.weight} ${px}px ${JSON.stringify(family)}, "Segoe UI", sans-serif`
}

export const SYSTEM_FONTS = [
  'Segoe UI', 'Bahnschrift', 'Arial', 'Arial Black', 'Impact', 'Verdana', 'Trebuchet MS', 'Tahoma',
  'Georgia', 'Times New Roman', 'Palatino Linotype', 'Consolas', 'Courier New', 'Comic Sans MS', 'Segoe Script'
]
