import { applyCase, cssFont, PX_PER_UNIT, revealCount, TEXT_PX, wrapText } from '../core/text'
import type { FontAsset, TextStyle } from '../core/types'

const MAX_SIDE = 4096
const loaded = new Map<string, Promise<void>>()

/** The CSS family to draw with: imported fonts get a private family name. */
export const fontFamily = (style: TextStyle, fonts: Record<string, FontAsset>): string =>
  fonts[style.font] ? `OrbitFont_${style.font}` : style.font

export function ensureFont(style: TextStyle, fonts: Record<string, FontAsset>): Promise<void> {
  const asset = fonts[style.font]
  const family = fontFamily(style, fonts)
  const key = `${family}|${style.weight}|${style.italic}`
  let p = loaded.get(key)
  if (!p) {
    p = (async () => {
      if (asset && ![...document.fonts].some((f) => f.family === family)) {
        try {
          const face = new FontFace(family, `url(${asset.dataUrl})`)
          document.fonts.add(await face.load())
        } catch {
          // A broken font file falls back to the system font instead of breaking the text.
        }
      }
      await document.fonts.load(cssFont(style, family, 40)).catch(() => {})
    })()
    loaded.set(key, p)
  }
  return p
}

export interface TextLayout {
  width: number; height: number; scale: number; pad: number; lines: string[]
  /** The text as drawn: case changed and wrapped. Same length as the original. */
  text: string
  /** Extra room on each side for the shadow, inside the canvas but outside the box. */
  shadowPad: number
}

const shadowOn = (s: TextStyle): boolean => (s.shadowOpacity ?? 0) > 0

/** Measures the full text so revealing it never shifts the layout. */
export function layoutText(ctx: CanvasRenderingContext2D, style: TextStyle, family: string): TextLayout {
  ctx.font = cssFont(style, family)
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${style.letterSpacing}px`
  const cased = applyCase(style.content, style.textCase)
  const text = wrapText(cased, (style.wrapWidth ?? 0) * PX_PER_UNIT, (l) => ctx.measureText(l).width)
  const lines = text.split('\n')
  const pad = Math.ceil(TEXT_PX * 0.25 * (style.boxPadding ?? 1) + style.outlineWidth)
  const shadowPad = shadowOn(style) ? Math.ceil((style.shadowBlur ?? 0) * 2 + Math.max(Math.abs(style.shadowX ?? 0), Math.abs(style.shadowY ?? 0))) : 0
  const lineH = TEXT_PX * style.lineHeight
  const w = Math.max(1, ...lines.map((l) => ctx.measureText(l || ' ').width)) + pad * 2 + shadowPad * 2
  const h = lines.length * lineH + pad * 2 + shadowPad * 2
  const scale = Math.min(1, MAX_SIDE / w, MAX_SIDE / h)
  return { width: Math.ceil(w * scale), height: Math.ceil(h * scale), scale, pad, lines, text, shadowPad }
}

function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1, 7), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a))})`
}

/** Draws text with only `reveal` (0..1) of its characters showing. */
export function drawText(canvas: HTMLCanvasElement, style: TextStyle, family: string, reveal: number, layout: TextLayout): void {
  const ctx = canvas.getContext('2d')!
  if (canvas.width !== layout.width || canvas.height !== layout.height) {
    canvas.width = layout.width
    canvas.height = layout.height
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(layout.scale, 0, 0, layout.scale, 0, 0)
  const sp = layout.shadowPad
  // Everything is drawn inside the shadow margin; W and H are the box.
  ctx.setTransform(layout.scale, 0, 0, layout.scale, sp * layout.scale, sp * layout.scale)
  const W = layout.width / layout.scale - sp * 2, H = layout.height / layout.scale - sp * 2
  const shadow = (on: boolean): void => {
    if (on && shadowOn(style)) {
      // Canvas shadows ignore the transform, so they are scaled by hand.
      ctx.shadowColor = alpha(style.shadowColor ?? '#000000', style.shadowOpacity ?? 0)
      ctx.shadowBlur = (style.shadowBlur ?? 0) * layout.scale
      ctx.shadowOffsetX = (style.shadowX ?? 0) * layout.scale
      ctx.shadowOffsetY = (style.shadowY ?? 0) * layout.scale
    } else {
      ctx.shadowColor = 'transparent'
      ctx.shadowBlur = ctx.shadowOffsetX = ctx.shadowOffsetY = 0
    }
  }
  if (style.backgroundOpacity > 0) {
    ctx.globalAlpha = style.backgroundOpacity
    ctx.fillStyle = style.background
    const half = Math.min(W, H) / 2
    const r = style.boxRadius === undefined ? Math.min(TEXT_PX * 0.18, half) : half * Math.min(1, Math.max(0, style.boxRadius))
    shadow(true)
    ctx.beginPath()
    ctx.roundRect(0, 0, W, H, r)
    ctx.fill()
    shadow(false)
    ctx.globalAlpha = 1
  }
  ctx.font = cssFont(style, family)
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${style.letterSpacing}px`
  ctx.textBaseline = 'middle'
  ctx.textAlign = style.align
  ctx.lineJoin = 'round'
  const lineH = TEXT_PX * style.lineHeight
  const x = style.align === 'left' ? layout.pad : style.align === 'right' ? W - layout.pad : W / 2
  let budget = revealCount(layout.text, reveal, style.revealBy)
  let fill: string | CanvasGradient = style.color
  if (style.gradient) {
    const g = style.gradientDir === 'across'
      ? ctx.createLinearGradient(layout.pad, 0, W - layout.pad, 0)
      : ctx.createLinearGradient(0, layout.pad, 0, H - layout.pad)
    g.addColorStop(0, style.color)
    g.addColorStop(1, style.gradient)
    fill = g
  }
  // With a box, the box casts the shadow; without one, the letters do.
  const letterShadow = !(style.backgroundOpacity > 0)
  layout.lines.forEach((line, i) => {
    const chars = Array.from(line)
    const shown = chars.slice(0, Math.max(0, budget)).join('')
    budget -= chars.length + 1 // the newline counts as a character
    if (!shown) return
    const y = layout.pad + lineH * (i + 0.5)
    // Keep alignment of the full line while typing: draw the visible part where it will end up.
    let dx = x
    if (style.align !== 'left' && shown.length < line.length) {
      const full = ctx.measureText(line).width
      const left = style.align === 'center' ? x - full / 2 : x - full
      ctx.textAlign = 'left'
      dx = left
    }
    if (style.outlineWidth > 0) {
      shadow(letterShadow)
      ctx.strokeStyle = style.outlineColor
      ctx.lineWidth = style.outlineWidth * 2
      ctx.strokeText(shown, dx, y)
    }
    // The fill casts the shadow only when there is no outline under it.
    shadow(letterShadow && !(style.outlineWidth > 0))
    ctx.fillStyle = fill
    ctx.fillText(shown, dx, y)
    if (style.underline) {
      const wShown = ctx.measureText(shown).width
      const start = ctx.textAlign === 'left' ? dx : ctx.textAlign === 'center' ? dx - wShown / 2 : dx - wShown
      ctx.fillRect(start, y + TEXT_PX * 0.42, wShown, Math.max(4, TEXT_PX * 0.06))
    }
    shadow(false)
    ctx.textAlign = style.align
  })
}

export const worldSize = (l: TextLayout): { w: number; h: number } => ({ w: l.width / l.scale / PX_PER_UNIT, h: l.height / l.scale / PX_PER_UNIT })
