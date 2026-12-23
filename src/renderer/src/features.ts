/**
 * Editor state and actions for the 0.9 features (camera paths, particle emitters, safe zones),
 * kept apart from the main store. Project changes still go through useStore, so undo works.
 */
import { create } from 'zustand'
import { useStore } from './store'
import { emitterObject } from './core/factory'
import { defaultPath } from './core/camPath'
import { evaluateObject } from './core/evaluate'
import type { CameraPath, EmitterPreset, EmitterSettings, SceneObject, Vec3 } from './core/types'

/** Platform screens whose buttons and captions can be shown over Camera view. */
export type SafeZone = 'off' | 'tiktok' | 'shorts' | 'reels' | 'youtube'

interface FeatureState {
  /** The camera path point being dragged in the free view (null: none). */
  pathPoint: number | null
  /** Show the camera path's line and handles in the free view even when the camera isn't selected. */
  showPath: boolean
  safeZone: SafeZone
  /** The export window's file kind and see-through choice, kept while the app is open. */
  exportFormat: import('./core/exportFormats').ExportFormat
  exportTransparent: boolean
  set: (p: Partial<Omit<FeatureState, 'set'>>) => void
}

export const useFeatures = create<FeatureState>()((set) => ({
  pathPoint: null,
  showPath: true,
  safeZone: 'off',
  exportFormat: 'mp4',
  exportTransparent: true,
  set: (p) => set(p)
}))

// A different project: nothing of the old path is being edited any more.
useStore.subscribe((s, prev) => {
  if (s.project.cameraId !== prev.project.cameraId) useFeatures.setState({ pathPoint: null })
  else if (s.selectedId !== prev.selectedId && s.selectedId !== s.project.cameraId && useFeatures.getState().pathPoint !== null) useFeatures.setState({ pathPoint: null })
})

const camera = (): SceneObject | undefined => {
  const p = useStore.getState().project
  return p.objects.find((o) => o.id === p.cameraId)
}

/** Change the camera's path (undefined removes it). */
export function setCamPath(fn: (path: CameraPath | undefined, cam: SceneObject) => CameraPath | undefined, history = true): void {
  const cam = camera()
  if (!cam) return
  useStore.getState().updateObject(cam.id, (o) => {
    const next = fn(o.camPath, o)
    const copy = { ...o }
    if (next) copy.camPath = next
    else delete copy.camPath
    return copy
  }, history)
}

/** Give the camera a path starting where it is now, aimed at what it looks at. */
export function createCamPath(): void {
  const s = useStore.getState()
  const cam = camera()
  if (!cam) return
  const r = evaluateObject(cam, s.time)
  const path = defaultPath([r.px, r.py, r.pz], [r.tx, r.ty, r.tz], s.project.duration)
  // Aim at the first thing in the scene, if there is anything.
  const first = s.project.objects.find((o) => o.id !== cam.id && o.visible && o.kind !== 'particles')
  path.lookAtId = first?.id ?? null
  if (!first) path.look = 'keys'
  setCamPath(() => path)
  useFeatures.setState({ pathPoint: null, showPath: true })
}

export function movePathPoint(i: number, p: Vec3, history = false): void {
  setCamPath((path) => (path ? { ...path, points: path.points.map((q, k) => (k === i ? p : q)) } : path), history)
}

/** Adds a point after `after` (or at the end): halfway to the next one, or carried on past the last. */
export function insertPathPoint(after: number | null): void {
  setCamPath((path) => {
    if (!path) return path
    const pts = path.points
    const i = after === null ? pts.length - 1 : Math.min(after, pts.length - 1)
    let p: Vec3
    if (pts.length === 0) p = [0, 1, 6]
    else if (i < pts.length - 1) p = mid(pts[i], pts[i + 1])
    else if (pts.length === 1) p = [pts[0][0] + 2, pts[0][1], pts[0][2]]
    else {
      const a = pts[pts.length - 2], b = pts[pts.length - 1]
      p = [b[0] + (b[0] - a[0]) * 0.7, b[1] + (b[1] - a[1]) * 0.7, b[2] + (b[2] - a[2]) * 0.7]
    }
    const next = [...pts.slice(0, i + 1), round(p), ...pts.slice(i + 1)]
    useFeatures.setState({ pathPoint: i + 1 })
    return { ...path, points: next }
  })
}

/** Adds the free view's current spot as the next path point. */
export function addPointAt(p: Vec3): void {
  setCamPath((path) => (path ? { ...path, points: [...path.points, round(p)] } : path))
  const n = camera()?.camPath?.points.length ?? 1
  useFeatures.setState({ pathPoint: n - 1 })
}

export function removePathPoint(i: number): void {
  setCamPath((path) => (path ? { ...path, points: path.points.filter((_, k) => k !== i) } : path))
  useFeatures.setState({ pathPoint: null })
}

const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
const round = (p: Vec3): Vec3 => [+p[0].toFixed(3), +p[1].toFixed(3), +p[2].toFixed(3)]

/** Adds a particle emitter (at a spot on the floor if given) and selects it. */
export function addEmitter(preset: EmitterPreset, at?: { x: number; y: number; z: number }): string {
  const o = emitterObject(preset)
  if (at && preset !== 'snow' && preset !== 'dust') {
    o.base.px = +at.x.toFixed(2)
    o.base.py = +at.y.toFixed(2)
    o.base.pz = +at.z.toFixed(2)
  }
  const s = useStore.getState()
  s.edit((p) => ({ ...p, objects: [...p.objects, o] }))
  s.set({ selectedId: o.id, selectedIds: [o.id], selectedKey: null, selectedClipId: null })
  return o.id
}

export function updateEmitter(id: string, patch: Partial<EmitterSettings>, history = true): void {
  useStore.getState().updateObject(id, (o) => (o.emitter ? { ...o, emitter: { ...o.emitter, ...patch } } : o), history)
}

// For tests and tools.
if (typeof window !== 'undefined') (window as unknown as { __orbitFeatures?: unknown }).__orbitFeatures = { useFeatures, setCamPath, createCamPath, addEmitter, updateEmitter, insertPathPoint, removePathPoint, movePathPoint }
