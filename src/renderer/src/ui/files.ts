import type { AssetKind, Project } from '../core/types'
import { panelShowing, useStore } from '../store'

export const IMG_EXT = /\.(png|jpe?g|webp|gif|bmp|svg)$/i
export const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i
export const FONT_EXT = /\.(ttf|otf|woff2?)$/i
export const MODEL_EXT = /\.(glb|gltf|obj)$/i
export const VIDEO_EXT = /\.(mp4|m4v|webm|mov|mkv)$/i

export const readAsDataUrl = (f: File): Promise<{ name: string; dataUrl: string }> =>
  new Promise((resolve) => {
    const r = new FileReader()
    r.onload = () => resolve({ name: f.name.replace(/\.[^.]+$/, ''), dataUrl: String(r.result) })
    r.readAsDataURL(f)
  })

export const kindOfFile = (name: string): AssetKind | null =>
  IMG_EXT.test(name) ? 'image' : AUDIO_EXT.test(name) ? 'sound' : FONT_EXT.test(name) ? 'font'
  : MODEL_EXT.test(name) ? 'model' : VIDEO_EXT.test(name) ? 'video' : null

/** Drag data for a file dragged out of Project files. */
export const ASSET_DRAG = 'application/x-orbit-asset'

/** Where a file is used, in words ("2 panels, background"), and how many places. */
export function assetUsage(p: Project, kind: AssetKind, id: string): { count: number; text: string } {
  const parts: string[] = []
  const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`
  if (kind === 'image') {
    const panels = p.objects.filter((o) => o.kind === 'image' && o.imageId === id).length
    const textured = p.objects.filter((o) => o.textureId === id).length
    const scripted = (p.scripts ?? []).filter((s) => s.nodes.some((n) => n.type === 'setTexture' && n.data.image === id)).length
    if (panels) parts.push(plural(panels, 'panel', 'panels'))
    if (textured) parts.push(plural(textured, 'texture', 'textures'))
    if (p.backgroundImageId === id) parts.push('background')
    if (scripted) parts.push(plural(scripted, 'script', 'scripts'))
    return { count: panels + textured + scripted + (p.backgroundImageId === id ? 1 : 0), text: parts.join(', ') }
  }
  if (kind === 'model' || kind === 'video') {
    const n = p.objects.filter((o) => (kind === 'model' ? o.modelId : o.videoId) === id).length
    return { count: n, text: n ? plural(n, 'in the scene', 'in the scene') : '' }
  }
  if (kind === 'sound') {
    const clips = p.clips.filter((c) => c.soundId === id).length
    return { count: clips, text: clips ? plural(clips, 'clip', 'clips') : '' }
  }
  const texts = p.objects.filter((o) => o.text?.font === id).length
  return { count: texts, text: texts ? plural(texts, 'text', 'texts') : '' }
}

export const fmtBytes = (n: number): string =>
  n < 1024 ? `${Math.round(n)} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(0)} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} MB` : `${(n / 1024 ** 3).toFixed(2)} GB`

/** Rough size of a file stored as a data URL. */
export const dataUrlBytes = (url: string): number => Math.round(((url.length - url.indexOf(',') - 1) * 3) / 4)

/** A picture's name from the HTML a browser puts on the clipboard (alt text or file name). */
function nameFromHtml(html: string): string {
  const alt = html.match(/<img[^>]+alt="([^"]{2,60})"/i)?.[1]
  if (alt) return alt
  const src = html.match(/<img[^>]+src="([^"]+)"/i)?.[1] ?? ''
  if (src.startsWith('data:')) return ''
  try {
    const file = decodeURIComponent(new URL(src).pathname.split('/').pop() ?? '').replace(/\.[a-z0-9]+$/i, '')
    return /^[\w\- .()]{2,60}$/.test(file) ? file : ''
  } catch {
    return ''
  }
}

/**
 * Ctrl+V: a picture on the clipboard (copied in a browser or another app) or a copied link to one goes
 * into Project files, and into the scene as a panel unless Project files is showing. Anything else pastes
 * a copied object.
 */
export async function pasteFromClipboard(data: DataTransfer | null): Promise<void> {
  const s = useStore.getState()
  const placeToo = !panelShowing(s, 'files')
  const add = async (pics: { name: string; dataUrl: string }[]): Promise<void> => {
    const ids = await s.addToLibrary('image', pics)
    if (placeToo) for (const id of ids) s.placeAsset('image', id)
    s.flash(placeToo ? `Pasted ${pics.length === 1 ? `"${pics[0].name}"` : `${pics.length} pictures`} into the scene and Project files` : `Pasted into Project files`)
  }
  const files = [...(data?.files ?? [])].filter((f) => f.type.startsWith('image/') || IMG_EXT.test(f.name))
  if (files.length) {
    const html = data?.getData('text/html') ?? ''
    const pics = await Promise.all(files.map(readAsDataUrl))
    const fromHtml = nameFromHtml(html)
    for (const p of pics) if (!p.name || /^image$/i.test(p.name)) p.name = fromHtml || 'Pasted picture'
    return add(pics)
  }
  const text = (data?.getData('text/plain') ?? '').trim()
  if (/^https?:\/\/\S+$/i.test(text)) {
    const pic = await window.api.fetchImage(text)
    if (pic) return add([pic])
  }
  s.paste()
}
