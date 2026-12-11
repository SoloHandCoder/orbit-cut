import * as THREE from 'three'
import { sceneCamera } from './SceneObjects'
import { applyAll } from './registry'
import { backgroundTexture } from './background'
import { useStore } from '../store'
import type { Aspect } from '../core/types'

let ctx: { gl: THREE.WebGLRenderer; scene: THREE.Scene } | null = null
export const setExportContext = (c: typeof ctx): void => {
  ctx = c
}

export const RESOLUTIONS = { '720p': 720, '1080p': 1080, '4K': 2160 } as const
export type ResolutionKey = keyof typeof RESOLUTIONS

/** Output size for an aspect and the short-side resolution. Always even. */
export function exportSize(aspect: Aspect, res: ResolutionKey): { width: number; height: number } {
  const short = RESOLUTIONS[res]
  const even = (n: number): number => Math.round(n / 2) * 2
  if (aspect === '1:1') return { width: short, height: short }
  const long = even((short * 16) / 9)
  return aspect === '16:9' ? { width: long, height: short } : { width: short, height: long }
}

export interface ExportJob {
  width: number
  height: number
  fps: number
  duration: number
  onFrame: (pixels: Uint8Array, index: number, total: number) => Promise<void>
  shouldStop: () => boolean
}

/** Renders every frame offscreen through the scene camera. Deterministic: frame i is time i/fps. */
export async function renderFrames(job: ExportJob): Promise<boolean> {
  if (!ctx) throw new Error('Viewport not ready')
  const { gl, scene } = ctx
  const { width, height, fps } = job
  const total = Math.max(1, Math.round(job.duration * fps))
  const target = new THREE.WebGLRenderTarget(width, height, { samples: 4, colorSpace: THREE.SRGBColorSpace, type: THREE.UnsignedByteType })
  const cam = sceneCamera.clone()
  cam.layers.set(0)
  const pixels = new Uint8Array(width * height * 4)
  const prevTarget = gl.getRenderTarget()
  const prevBackground = scene.background
  const project = useStore.getState().project
  const background = backgroundTexture(project, width / height) ?? new THREE.Color(project.background)
  try {
    for (let i = 0; i < total; i++) {
      if (job.shouldStop()) return false
      const t = i / fps
      applyAll(t)
      cam.copy(sceneCamera)
      cam.layers.set(0)
      cam.aspect = width / height
      cam.updateProjectionMatrix()
      // The background picture is composed for the video's shape, not the editor's.
      scene.background = background
      gl.setRenderTarget(target)
      gl.clear()
      gl.render(scene, cam)
      gl.readRenderTargetPixels(target, 0, 0, width, height, pixels)
      await job.onFrame(pixels, i, total)
    }
    return true
  } finally {
    gl.setRenderTarget(prevTarget)
    scene.background = prevBackground
    target.dispose()
  }
}
