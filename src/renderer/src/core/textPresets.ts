import type { TextStyle } from './types'

export interface TextPreset {
  id: string
  label: string
  /** What the preset changes; the words themselves are kept. */
  style: Partial<TextStyle>
}

const NONE: Partial<TextStyle> = {
  outlineWidth: 0, backgroundOpacity: 0, italic: false, letterSpacing: 0, lineHeight: 1.15,
  textCase: 'none', gradient: null, shadowOpacity: 0, underline: false
}

/** Ready-made looks for text. Each one replaces the style but keeps what you typed. */
export const TEXT_PRESETS: TextPreset[] = [
  { id: 'title', label: 'Big title', style: { ...NONE, font: 'Arial Black', weight: 900, color: '#ffffff', align: 'center', letterSpacing: -2, lineHeight: 1 } },
  { id: 'caption', label: 'Caption', style: { ...NONE, font: 'Arial Black', weight: 900, color: '#ffffff', align: 'center', outlineColor: '#000000', outlineWidth: 10 } },
  { id: 'subtitle', label: 'Subtitle', style: { ...NONE, font: 'Segoe UI', weight: 600, color: '#ffffff', align: 'center', background: '#000000', backgroundOpacity: 0.6 } },
  { id: 'lower', label: 'Lower third', style: { ...NONE, font: 'Bahnschrift', weight: 600, color: '#ffffff', align: 'left', background: '#16161d', backgroundOpacity: 0.85, letterSpacing: 2 } },
  { id: 'neon', label: 'Neon', style: { ...NONE, font: 'Segoe UI', weight: 300, color: '#e9fdff', align: 'center', outlineColor: '#21d4fd', outlineWidth: 6, letterSpacing: 6 } },
  { id: 'gold', label: 'Gold serif', style: { ...NONE, font: 'Georgia', weight: 700, italic: true, color: '#f6c453', align: 'center', outlineColor: '#4a2b00', outlineWidth: 3 } },
  { id: 'wide', label: 'Wide caps', style: { ...NONE, font: 'Bahnschrift', weight: 300, color: '#ffffff', align: 'center', letterSpacing: 40 } },
  { id: 'type', label: 'Typewriter', style: { ...NONE, font: 'Courier New', weight: 700, color: '#eaeaea', align: 'left' } },
  { id: 'sticker', label: 'Sticker', style: { ...NONE, font: 'Impact', weight: 400, color: '#ffe14d', align: 'center', outlineColor: '#1a1a1a', outlineWidth: 14, letterSpacing: 1 } },
  { id: 'hand', label: 'Handwritten', style: { ...NONE, font: 'Segoe Script', weight: 700, color: '#ffffff', align: 'center' } },
  { id: 'sunset', label: 'Sunset', style: { ...NONE, font: 'Arial Black', weight: 900, color: '#ffd36e', gradient: '#ff4f8b', gradientDir: 'down', align: 'center', letterSpacing: -1, lineHeight: 1 } },
  { id: 'shadow', label: 'Drop shadow', style: { ...NONE, font: 'Bahnschrift', weight: 700, color: '#ffffff', align: 'center', shadowColor: '#000000', shadowOpacity: 0.75, shadowBlur: 24, shadowX: 8, shadowY: 12 } },
  { id: 'label', label: 'Label', style: { ...NONE, font: 'Segoe UI', weight: 700, color: '#111111', align: 'center', textCase: 'upper', letterSpacing: 6, background: '#ffffff', backgroundOpacity: 1, boxRadius: 1, boxPadding: 1.2 } }
]

/** Whether the text currently looks like a preset (its style fields all match). */
export function presetMatches(style: TextStyle, preset: TextPreset): boolean {
  // Fields added later are missing from older text; missing means the same as off.
  const missing = NONE as Record<string, unknown>
  return Object.entries(preset.style).every(([k, v]) => ((style as unknown as Record<string, unknown>)[k] ?? missing[k]) === v)
}
