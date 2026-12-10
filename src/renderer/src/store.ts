import { create } from 'zustand'
import { applyTransition as applyT, type TransitionKind } from './core/transitions'
import { imageObject, newObject, newProject, parseProject } from './core/factory'
import { removeKeyAt, sampleTrack, setKey, moveKey as moveK, TIME_EPS } from './core/tracks'
import { uid } from './core/ids'
import { evaluateObject } from './core/evaluate'
import type { AnimProp, Ease, ImageAsset, NodeGraph, ObjectKind, Project, SceneObject } from './core/types'

export type GizmoMode = 'translate' | 'rotate' | 'scale'
export interface KeySel { objId: string; prop: AnimProp; keyId: string }

interface State {
  project: Project
  filePath: string | null
  dirty: boolean
  selectedId: string | null
  selectedKey: KeySel | null
  time: number
  playing: boolean
  autoKey: boolean
  view: 'free' | 'camera'
  gizmo: GizmoMode
  inspectorTab: 'properties' | 'transitions' | 'motion'
  scriptingOpen: boolean
  exporting: boolean
  toast: string | null
  past: Project[]
  future: Project[]

  /** Mutate the project. history=false for continuous drags (call beginEdit first). */
  edit: (fn: (p: Project) => Project, history?: boolean) => void
  beginEdit: () => void
  undo: () => void
  redo: () => void
  updateObject: (id: string, fn: (o: SceneObject) => SceneObject, history?: boolean) => void
  setProp: (id: string, prop: AnimProp, value: number, history?: boolean) => void
  toggleKey: (id: string, prop: AnimProp) => void
  addObject: (kind: ObjectKind) => void
  addImages: (imgs: { name: string; dataUrl: string }[]) => Promise<void>
  removeSelected: () => void
  duplicateSelected: () => void
  applyTransition: (kind: TransitionKind, duration: number) => void
  setKeyEase: (sel: KeySel, ease: Ease) => void
  setAllEases: (objId: string, ease: Ease) => void
  moveKey: (sel: KeySel, t: number) => void
  deleteKey: (sel: KeySel) => void
  setGraph: (id: string, g: NodeGraph, history?: boolean) => void
  setTime: (t: number) => void
  set: (p: Partial<State>) => void
  newFile: () => void
  open: () => Promise<void>
  openJson: (json: string, path: string | null) => void
  save: (as?: boolean) => Promise<void>
  flash: (msg: string) => void
}

const MAX_HISTORY = 120
const keyTime = (t: number): number => Math.round(t * 1000) / 1000

function loadImageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 })
    img.onerror = () => resolve({ width: 1, height: 1 })
    img.src = dataUrl
  })
}

export const useStore = create<State>()((set, get) => ({
  project: newProject(),
  filePath: null,
  dirty: false,
  selectedId: null,
  selectedKey: null,
  time: 0,
  playing: false,
  autoKey: true,
  view: 'free',
  gizmo: 'translate',
  inspectorTab: 'properties',
  scriptingOpen: false,
  exporting: false,
  toast: null,
  past: [],
  future: [],

  edit: (fn, history = true) =>
    set((s) => ({
      project: fn(s.project),
      dirty: true,
      ...(history ? { past: [...s.past, s.project].slice(-MAX_HISTORY), future: [] } : {})
    })),
  beginEdit: () => set((s) => ({ past: [...s.past, s.project].slice(-MAX_HISTORY), future: [] })),
  undo: () =>
    set((s) => {
      const prev = s.past[s.past.length - 1]
      if (!prev) return {}
      return { project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], dirty: true }
    }),
  redo: () =>
    set((s) => {
      const next = s.future[0]
      if (!next) return {}
      return { project: next, future: s.future.slice(1), past: [...s.past, s.project], dirty: true }
    }),

  updateObject: (id, fn, history = true) =>
    get().edit((p) => ({ ...p, objects: p.objects.map((o) => (o.id === id ? fn(o) : o)) }), history),

  setProp: (id, prop, value, history = true) => {
    if (!Number.isFinite(value)) return
    const { time, autoKey } = get()
    get().updateObject(id, (o) => {
      const keys = o.tracks[prop]
      if (keys && keys.length > 0) return { ...o, tracks: { ...o.tracks, [prop]: setKey(keys, keyTime(time), value) } }
      if (autoKey && time > TIME_EPS) {
        // First key at 0 holds the old value so the change animates from the start.
        const k0 = setKey(undefined, 0, o.base[prop])
        return { ...o, tracks: { ...o.tracks, [prop]: setKey(k0, keyTime(time), value) } }
      }
      return { ...o, base: { ...o.base, [prop]: value } }
    }, history)
  },

  toggleKey: (id, prop) => {
    const t = keyTime(get().time)
    get().updateObject(id, (o) => {
      const keys = o.tracks[prop] ?? []
      const has = keys.some((k) => Math.abs(k.t - t) < TIME_EPS)
      if (has) {
        const left = removeKeyAt(keys, t)
        const tracks = { ...o.tracks, [prop]: left }
        if (left.length === 0) {
          delete tracks[prop]
          return { ...o, tracks, base: { ...o.base, [prop]: sampleTrack(keys, t, o.base[prop]) } }
        }
        return { ...o, tracks }
      }
      return { ...o, tracks: { ...o.tracks, [prop]: setKey(keys, t, sampleTrack(keys, t, o.base[prop])) } }
    })
  },

  addObject: (kind) => {
    const colors = ['#ff4d8d', '#4dd2ff', '#ffd24d', '#7cff6b', '#b18cff']
    const o = newObject(kind, { color: colors[Math.floor(Math.random() * colors.length)] })
    if (kind === 'plane') { o.base.sx = 3; o.base.sy = 2 }
    get().edit((p) => ({ ...p, objects: [...p.objects, o] }))
    set({ selectedId: o.id })
  },

  addImages: async (imgs) => {
    if (imgs.length === 0) return
    const assets: ImageAsset[] = await Promise.all(
      imgs.map(async (i) => ({ id: uid('img'), name: i.name, dataUrl: i.dataUrl, ...(await loadImageSize(i.dataUrl)) }))
    )
    const objs = assets.map((a, i) => {
      const o = imageObject(a)
      o.base.px = (i - (assets.length - 1) / 2) * 0.6
      o.base.pz = -i * 0.05
      return o
    })
    get().edit((p) => ({
      ...p,
      images: { ...p.images, ...Object.fromEntries(assets.map((a) => [a.id, a])) },
      objects: [...p.objects, ...objs]
    }))
    set({ selectedId: objs[objs.length - 1].id })
  },

  removeSelected: () => {
    const { selectedId, project } = get()
    if (!selectedId || selectedId === project.cameraId) return
    get().edit((p) => ({ ...p, objects: p.objects.filter((o) => o.id !== selectedId) }))
    set({ selectedId: null, selectedKey: null })
  },

  duplicateSelected: () => {
    const { selectedId, project } = get()
    const src = project.objects.find((o) => o.id === selectedId)
    if (!src || src.kind === 'camera') return
    const copy: SceneObject = JSON.parse(JSON.stringify(src))
    copy.id = uid('o')
    copy.name = `${src.name} copy`
    copy.base.px += 0.5
    for (const p of Object.keys(copy.tracks) as AnimProp[]) {
      copy.tracks[p] = copy.tracks[p]!.map((k) => ({ ...k, id: uid('k'), v: p === 'px' ? k.v + 0.5 : k.v }))
    }
    get().edit((p) => ({ ...p, objects: [...p.objects, copy] }))
    set({ selectedId: copy.id })
  },

  applyTransition: (kind, duration) => {
    const { selectedId, time } = get()
    if (!selectedId) return
    get().updateObject(selectedId, (o) => applyT(o, kind, keyTime(time), duration))
    const end = get().time + duration
    const p = get().project
    if (end > p.duration) get().edit((pp) => ({ ...pp, duration: Math.ceil(end) }), false)
  },

  setKeyEase: (sel, ease) =>
    get().updateObject(sel.objId, (o) => ({
      ...o,
      tracks: { ...o.tracks, [sel.prop]: (o.tracks[sel.prop] ?? []).map((k) => (k.id === sel.keyId ? { ...k, ease } : k)) }
    }), false),

  setAllEases: (objId, ease) =>
    get().updateObject(objId, (o) => ({
      ...o,
      tracks: Object.fromEntries(Object.entries(o.tracks).map(([p, ks]) => [p, ks!.map((k) => ({ ...k, ease }))]))
    })),

  moveKey: (sel, t) =>
    get().updateObject(sel.objId, (o) => ({
      ...o, tracks: { ...o.tracks, [sel.prop]: moveK(o.tracks[sel.prop] ?? [], sel.keyId, keyTime(t)) }
    }), false),

  deleteKey: (sel) => {
    get().updateObject(sel.objId, (o) => {
      const keys = o.tracks[sel.prop] ?? []
      const k = keys.find((x) => x.id === sel.keyId)
      const left = keys.filter((x) => x.id !== sel.keyId)
      const tracks = { ...o.tracks, [sel.prop]: left }
      if (left.length === 0) {
        delete tracks[sel.prop]
        return { ...o, tracks, base: { ...o.base, [sel.prop]: k?.v ?? o.base[sel.prop] } }
      }
      return { ...o, tracks }
    })
    set({ selectedKey: null })
  },

  setGraph: (id, g, history = true) => get().updateObject(id, (o) => ({ ...o, graph: g }), history),

  setTime: (t) => set((s) => ({ time: Math.min(Math.max(0, t), s.project.duration) })),
  set: (p) => set(p),

  newFile: () => {
    if (get().dirty && !confirm('Discard unsaved changes?')) return
    set({ project: newProject(), filePath: null, dirty: false, selectedId: null, selectedKey: null, time: 0, past: [], future: [] })
  },
  open: async () => {
    if (get().dirty && !confirm('Discard unsaved changes?')) return
    const r = await window.api.openProject()
    if (r) get().openJson(r.json, r.path)
  },
  openJson: (json, path) => {
    try {
      const p = parseProject(json)
      set({ project: p, filePath: path, dirty: false, selectedId: null, selectedKey: null, time: 0, past: [], future: [] })
    } catch (e) {
      alert(`Could not open project: ${(e as Error).message}`)
    }
  },
  save: async (as = false) => {
    const { project, filePath } = get()
    const path = await window.api.saveProject({ path: as ? null : filePath, json: JSON.stringify(project), name: project.name })
    if (path) {
      set({ filePath: path, dirty: false })
      get().flash('Saved')
    }
  },
  flash: (msg) => {
    set({ toast: msg })
    setTimeout(() => get().toast === msg && set({ toast: null }), 2200)
  }
}))

/** Current resolved value of a property, including behaviors. */
export const resolvedProp = (o: SceneObject, prop: AnimProp, t: number): number => evaluateObject(o, t)[prop]
