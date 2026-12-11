/** Small color helpers for scripts. Colors are #rrggbb strings. */

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v))

export function parseHex(c: string): [number, number, number] {
  let h = String(c).trim().replace('#', '')
  if (h.length === 3) h = h.split('').map((x) => x + x).join('')
  const n = /^[0-9a-f]{6}$/i.test(h) ? parseInt(h, 16) : 0xffffff
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function toHex(r: number, g: number, b: number): string {
  const f = (v: number): string => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${f(r)}${f(g)}${f(b)}`
}

/** Hue in degrees 0..360, saturation and lightness 0..1. */
export function hexToHsl(c: string): [number, number, number] {
  const [r, g, b] = parseHex(c).map((v) => v / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h *= 60
  return [h, s, l]
}

export function hslToHex(h: number, s: number, l: number): string {
  h = ((h % 360) + 360) % 360
  s = clamp01(s)
  l = clamp01(l)
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255)
}

/** Turns the hue by `deg` degrees and changes lightness by `light` (-1..1). */
export function shiftColor(c: string, deg: number, light = 0): string {
  const [h, s, l] = hexToHsl(c)
  return hslToHex(h + deg, s, l + light)
}

/** Blends a toward b; amount 0 = a, 1 = b. */
export function mixColors(a: string, b: string, amount: number): string {
  const t = clamp01(amount)
  const x = parseHex(a), y = parseHex(b)
  return toHex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t)
}

/** Hue in degrees 0..360, saturation and value 0..1. */
export function hexToHsv(c: string): [number, number, number] {
  const [r, g, b] = parseHex(c).map((v) => v / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return [h, max === 0 ? 0 : d / max, max]
}

export function hsvToHex(h: number, s: number, v: number): string {
  s = clamp01(s)
  v = clamp01(v)
  const f = (n: number): number => {
    const k = (n + (((h % 360) + 360) % 360) / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return toHex(f(5) * 255, f(3) * 255, f(1) * 255)
}

/** A #rrggbb from what someone typed (#abc, abc, ABCDEF…), or null if it isn't a color. */
export function normalizeHex(text: string): string | null {
  let h = text.trim().replace(/^#/, '')
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split('').map((x) => x + x).join('')
  return /^[0-9a-f]{6}$/i.test(h) ? `#${h.toLowerCase()}` : null
}
