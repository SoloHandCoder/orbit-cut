import { cssFont, PX_PER_UNIT, revealCount, TEXT_PX } from '../core/text'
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

export interface TextLayout { width: number; height: number; scale: number; pad: number; lines: string[] }

/** Measures the full text so revealing it never shifts the layout. */
export function layoutText(ctx: CanvasRenderingContext2D, style: TextStyle, family: string): TextLayout {
  const lines = style.content.split('\n')
  ctx.font = cssFont(style, family)
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${style.letterSpacing}px`
  const pad = Math.ceil(TEXT_PX * 0.25 + style.outlineWidth)
  const lineH = TEXT_PX * style.lineHeight
  const w = Math.max(1, ...lines.map((l) => ctx.measureText(l || ' ').width)) + pad * 2
  const h = lines.length * lineH + pad * 2
  const scale = Math.min(1, MAX_SIDE / w, MAX_SIDE / h)
  return { width: Math.ceil(w * scale), height: Math.ceil(h * scale), scale, pad, lines }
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
  const W = layout.width / layout.scale, H = layout.height / layout.scale
  if (style.backgroundOpacity > 0) {
    ctx.globalAlpha = style.backgroundOpacity
    ctx.fillStyle = style.background
    const r = TEXT_PX * 0.18
    ctx.beginPath()
    ctx.roundRect(0, 0, W, H, r)
    ctx.fill()
    ctx.globalAlpha = 1
  }
  ctx.font = cssFont(style, family)
  ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${style.letterSpacing}px`
  ctx.textBaseline = 'middle'
  ctx.textAlign = style.align
  ctx.lineJoin = 'round'
  const lineH = TEXT_PX * style.lineHeight
  const x = style.align === 'left' ? layout.pad : style.align === 'right' ? W - layout.pad : W / 2
  let budget = revealCount(style.content, reveal, style.revealBy)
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
      ctx.strokeStyle = style.outlineColor
      ctx.lineWidth = style.outlineWidth * 2
      ctx.strokeText(shown, dx, y)
    }
    ctx.fillStyle = style.color
    ctx.fillText(shown, dx, y)
    ctx.textAlign = style.align
  })
}

export const worldSize = (l: TextLayout): { w: number; h: number } => ({ w: l.width / l.scale / PX_PER_UNIT, h: l.height / l.scale / PX_PER_UNIT })
