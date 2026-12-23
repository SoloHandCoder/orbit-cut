import { cleanGpuName } from '../core/gpuName'
import * as THREE from 'three'
import { sceneCamera } from './SceneObjects'
import { applyAll } from './registry'
import { backgroundTexture } from './background'
import { useStore } from '../store'
import { aspectRatio, type Aspect } from '../core/types'
import { evaluateObject } from '../core/evaluate'
import { fxActive, fxValues, PostFx } from './postfx'
import { allLoaded } from './loading'
import { exportSeekers } from './videos'

let ctx: { gl: THREE.WebGLRenderer; scene: THREE.Scene } | null = null
export const setExportContext = (c: typeof ctx): void => {
  ctx = c
}

/** The graphics card the 3D view renders on, as the driver names it (or null if it won't say). */
export function gpuName(): string | null {
  const gl = ctx?.gl.getContext()
  if (!gl) return null
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const raw = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  return cleanGpuName(raw)
}

export const RESOLUTIONS = { '720p': 720, '1080p': 1080, '4K': 2160 } as const
export type ResolutionKey = keyof typeof RESOLUTIONS
/** A preset name, or a custom short-side height in pixels. */
export type Resolution = ResolutionKey | number

export const MIN_SHORT = 144, MAX_LONG = 7680

/** Pixels on the short side. */
export const shortSide = (res: Resolution): number => (typeof res === 'number' ? res : RESOLUTIONS[res] ?? 1080)

/** Output size for an aspect and the short-side resolution. Always even, never past 8K on the long side. */
export function exportSize(aspect: Aspect, res: Resolution): { width: number; height: number } {
  const even = (n: number): number => Math.max(2, Math.round(n / 2) * 2)
  const r = aspectRatio(aspect)
  let short = Math.max(MIN_SHORT, shortSide(res))
  const longFor = (s: number): number => s * Math.max(r, 1 / r)
  if (longFor(short) > MAX_LONG) short = MAX_LONG / Math.max(r, 1 / r)
  const a = even(short), b = even(longFor(short))
  return r >= 1 ? { width: b, height: a } : { width: a, height: b }
}

/** A label for a resolution: "1080p", or "1440p" for a custom one. */
export const resLabel = (res: Resolution): string => (typeof res === 'number' ? `${res}p` : res)

export interface ExportJob {
  width: number
  height: number
  fps: number
  duration: number
  onFrame: (pixels: Uint8Array, index: number, total: number) => Promise<void>
  shouldStop: () => boolean
  /** Leave the background out: see-through pixels (for WebM, MOV and PNG with alpha). */
  transparent?: boolean
}

/**
 * WebGL blends see-through things into a clear (alpha 0) frame as premultiplied color: a half-faded
 * white comes out as grey. Video files with alpha expect straight color, so divide it back out.
 */
export function unpremultiply(px: Uint8Array): void {
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3]
    if (a === 255 || a === 0) continue
    const k = 255 / a
    px[i] = Math.min(255, Math.round(px[i] * k))
    px[i + 1] = Math.min(255, Math.round(px[i + 1] * k))
    px[i + 2] = Math.min(255, Math.round(px[i + 2] * k))
  }
}

/** Renders every frame offscreen through the scene camera. Deterministic: frame i is time i/fps. */
export async function renderFrames(job: ExportJob): Promise<boolean> {
  if (!ctx) throw new Error('Viewport not ready')
  const { gl, scene } = ctx
  const { width, height, fps } = job
  const total = Math.max(1, Math.round(job.duration * fps))
  // 8x multisampling where the graphics card has it (three.js lowers it to what the card allows).
  const target = new THREE.WebGLRenderTarget(width, height, { samples: 8, colorSpace: THREE.SRGBColorSpace, type: THREE.UnsignedByteType })
  const cam = sceneCamera.clone()
  cam.layers.set(0)
  const pixels = new Uint8Array(width * height * 4)
  const prevTarget = gl.getRenderTarget()
  const prevBackground = scene.background
  const project = useStore.getState().project
  const background = job.transparent ? null : backgroundTexture(project, width / height) ?? new THREE.Color(project.background)
  const prevClear = gl.getClearColor(new THREE.Color())
  const prevAlpha = gl.getClearAlpha()
  if (job.transparent) gl.setClearColor(0x000000, 0)
  const camObj = project.objects.find((o) => o.id === project.cameraId)
  // Camera effects: made on the first frame that needs them, and written into a plain target to read back.
  let fx: PostFx | null = null
  let fxTarget: THREE.WebGLRenderTarget | null = null
  try {
    // Models and videos load in the background; wait for them, then for the meshes to be placed.
    await allLoaded()
    for (let k = 0; k < 3; k++) await new Promise((r) => requestAnimationFrame(r))
    for (let i = 0; i < total; i++) {
      if (job.shouldStop()) return false
      const t = i / fps
      applyAll(t)
      if (exportSeekers.size) await Promise.all([...exportSeekers.values()].map((seek) => seek(t)))
      cam.copy(sceneCamera)
      cam.layers.set(0)
      cam.aspect = width / height
      cam.updateProjectionMatrix()
      // The background picture is composed for the video's shape, not the editor's.
      scene.background = background
      const v = camObj ? fxValues(evaluateObject(camObj, t), t) : null
      if (v && fxActive(v)) {
        fx ??= new PostFx(gl, { width, height })
        fxTarget ??= new THREE.WebGLRenderTarget(width, height, { type: THREE.UnsignedByteType })
        fx.draw(scene, cam, v)
        fx.renderTo(fxTarget)
        gl.readRenderTargetPixels(fxTarget, 0, 0, width, height, pixels)
      } else {
        gl.setRenderTarget(target)
        gl.clear()
        gl.render(scene, cam)
        gl.readRenderTargetPixels(target, 0, 0, width, height, pixels)
      }
      if (job.transparent) unpremultiply(pixels)
      await job.onFrame(pixels, i, total)
    }
    return true
  } finally {
    gl.setRenderTarget(prevTarget)
    gl.setClearColor(prevClear, prevAlpha)
    scene.background = prevBackground
    target.dispose()
    fx?.dispose()
    fxTarget?.dispose()
  }
}
