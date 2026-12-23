import { timelineBeats } from './core/beats'
import { create } from 'zustand'
import { applyTransition as applyT, TRANSITIONS, transitionAllowed, type TransitionKind } from './core/transitions'
import { imageObject, modelObject, newClip, newObject, newProject, parseProject, textObject, videoObject } from './core/factory'
import { loadModel } from './viewport/models'
import { probeVideo } from './viewport/videos'
import { audio } from './audio/engine'
import { removeKeyAt, sampleTrack, setKey, moveKey as moveK, TIME_EPS } from './core/tracks'
import { uid } from './core/ids'
import { evaluateObject } from './core/evaluate'
import { setSimInput } from './core/sim'
import { simInputOf } from './core/evaluate'
import { freeScriptName, newScript, retargetScripts, scriptsOnlyFor } from './core/scripts'
import { fromTemplate, type TemplateId } from './core/templates'
import { contentEnd, growDuration, MAX_DURATION } from './core/timeline'
import { findBeats } from './core/beats'
import { useSettings } from './appSettings'
import { areaOf, defaultAreaFor, movePanel, tabsOf } from './ui/dock/layout'
import type { DockArea, PanelId } from '../../shared/settings'

/** Where each kind of file lives in a project. */
const ASSET_KEY = { image: 'images', sound: 'sounds', font: 'fonts', model: 'models', video: 'videos' } as const
import type { AnimProp, Aspect, AssetKind, AudioClip, Ease, Finish, FontAsset, ImageAsset, ModelAsset, VideoAsset, ObjectKind, Project, Script, SceneObject, SoundAsset, TextStyle, Variable } from './core/types'

export type SettingsSection = 'updates' | 'general' | 'appearance' | 'editor' | 'export' | 'performance' | 'shortcuts' | 'about'
export type GizmoMode = 'translate' | 'rotate' | 'scale'
export interface KeySel { objId: string; prop: AnimProp; keyId: string }

interface State {
  project: Project
  filePath: string | null
  dirty: boolean
  /** Videos waiting to be exported one after another (kept until the app closes). */
  exportQueue: ExportJobSpec[]
  selectedId: string | null
  /** Every selected object when more than one is picked (includes selectedId). See selectionOf. */
  selectedIds: string[]
  /** Select an object: only it, toggle it in the selection (Ctrl), or everything between (Shift). */
  pick: (id: string | null, mode?: 'only' | 'toggle' | 'range') => void
  selectAll: () => void
  /** Show or hide every selected object (or just the one given). */
  setVisible: (ids: string[], visible: boolean) => void
  selectedKey: KeySel | null
  selectedClipId: string | null
  time: number
  playing: boolean
  autoKey: boolean
  view: 'free' | 'camera'
  gizmo: GizmoMode
  inspectorTab: 'properties' | 'effects' | 'transitions' | 'motion'
  /** What the left column shows: the scene list or Project files. */
  /** The tab showing in each panel area (the first one if not set). */
  activeTabs: Partial<Record<DockArea, PanelId | 'viewport'>>
  /** Bring a panel to the front of its area, opening it if it was closed. */
  showPanel: (panel: PanelId) => void
  /** Put scripting inside this window (in the middle, next to the 3D view) and close its own window. */
  dockScripting: () => void
  /** Take scripting out into its own window. */
  undockScripting: () => void
  scriptingOpen: boolean
  exporting: boolean
  toast: string | null
  lastAutosave: number | null
  welcomeOpen: boolean
  settingsOpen: SettingsSection | null
  shortcutsOpen: boolean
  renamingId: string | null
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
  addObject: (kind: ObjectKind, at?: { x: number; y: number; z: number }) => void
  copySelected: () => void
  paste: () => void
  canPaste: () => boolean
  /** Put position, rotation or scale back to the default and drop its keyframes. */
  resetTransform: (id: string, part: 'position' | 'rotation' | 'scale') => void
  /** Move an object to a spot just in front of the camera (keyed if it's animated). */
  bringToCamera: (id: string) => void
  setFinish: (id: string, finish: Finish) => void
  /** Ask the free view to fly to the selected object. */
  focusSelected: () => void
  focusNonce: number
  addImages: (imgs: { name: string; dataUrl: string }[]) => Promise<void>
  /** Puts a picture behind the scene, or removes it with null. */
  setBackgroundImage: (img: { name: string; dataUrl: string } | null) => Promise<void>
  addText: () => void
  /** Adds pictures, sounds or fonts to Project files without putting them in the scene. Returns their ids. */
  addToLibrary: (kind: AssetKind, files: { name: string; dataUrl: string }[]) => Promise<string[]>
  /** Opens a file picker and adds what was chosen to Project files. */
  importToLibrary: (kind: AssetKind) => Promise<string[]>
  /** Puts something from Project files into the scene: a picture panel, a clip at the playhead, a text in that font. */
  placeAsset: (kind: AssetKind, id: string) => void
  renameAsset: (kind: AssetKind, id: string, name: string) => void
  /** Deletes a file and everything that uses it (panels, clips); textures and fonts fall back. */
  removeAsset: (kind: AssetKind, id: string) => void
  /** Wraps a picture around a shape (null takes it off). The first texture also turns the tint white. */
  setTexture: (objId: string, imageId: string | null) => void
  /** Finds the tempo and beats of a sound (also done when a sound is added). Returns the BPM, or null. */
  detectBeats: (soundId: string, quiet?: boolean) => Promise<number | null>
  /** Puts a video's sound on the timeline where its first panel starts. */
  addVideoSound: (videoId: string) => Promise<void>
  updateText: (id: string, patch: Partial<TextStyle>, history?: boolean) => void
  addFont: (f: { name: string; dataUrl: string }) => string
  addSounds: (files: { name: string; dataUrl: string }[]) => Promise<void>
  updateClip: (id: string, patch: Partial<AudioClip>, history?: boolean) => void
  removeClip: (id: string) => void
  fitDurationToAudio: () => void
  removeSelected: () => void
  /** Move an object to a new index in the scene list. */
  reorderObject: (id: string, to: number) => void
  /** Jump the playhead to the previous (-1) or next (1) keyframe of the selection, or of everything. */
  jumpToKey: (dir: -1 | 1) => void
  jumpToBeat: (dir: -1 | 1) => void
  duplicateSelected: () => void
  /** Adds a transition at the playhead to every selected object; `stagger` starts each one that much later. */
  applyTransition: (kind: TransitionKind, duration: number, stagger?: number) => void
  /** Spread the selected objects evenly along an axis, between the outermost two. */
  spreadSelected: (axis: 'px' | 'py' | 'pz') => void
  /** Give every selected object the same value. */
  setPropMany: (ids: string[], prop: AnimProp, v: number, history?: boolean) => void
  setKeyEase: (sel: KeySel, ease: Ease) => void
  setAllEases: (objId: string, ease: Ease) => void
  moveKey: (sel: KeySel, t: number) => void
  deleteKey: (sel: KeySel) => void
  /** The script shown in the scripting window. */
  selectedScriptId: string | null
  setVariables: (vars: Variable[], history?: boolean) => void
  /** Adds a script (and its variables, in one undo step) and opens it. Returns its id. */
  addScript: (script?: Partial<Script>, addVars?: Variable[]) => string
  updateScript: (id: string, fn: (s: Script) => Script, history?: boolean) => void
  deleteScript: (id: string) => void
  setTime: (t: number) => void
  setDuration: (d: number, history?: boolean) => void
  /** Set the video length to end right where the last keyframe or clip ends. */
  fitDuration: () => void
  set: (p: Partial<State>) => void
  newFile: () => Promise<void>
  open: () => Promise<void>
  openJson: (json: string, path: string | null, opts?: { dirty?: boolean }) => boolean
  openPath: (path: string) => Promise<boolean>
  newFromTemplate: (id: TemplateId) => Promise<void>
  /** If there are unsaved changes, ask to save them. False means the user cancelled. */
  confirmLeave: () => Promise<boolean>
  save: (as?: boolean) => Promise<void>
  flash: (msg: string) => void
}

const MAX_HISTORY = 120
/** Copied object, with the image or font it needs so it can be pasted into another project. */
let clipboard: ClipItem[] | null = null

/** Variables a set of scripts reads or changes. */
function variablesUsed(scripts: Script[], all: Variable[]): Variable[] {
  const ids = new Set<string>()
  for (const sc of scripts) for (const n of sc.nodes) for (const [k, v] of Object.entries(n.data)) if ((k === 'var' || k.startsWith('$')) && typeof v === 'string') ids.add(v)
  return all.filter((v) => ids.has(v.id))
}
/** The selection with anything that no longer exists in `p` left out (set together with p, so nothing holds a removed object). */
function liveSelection(s: { selectedId: string | null; selectedIds: string[] }, p: Project): { selectedId: string | null; selectedIds: string[] } {
  const has = (id: string): boolean => p.objects.some((o) => o.id === id)
  const ids = s.selectedIds.filter(has)
  return { selectedId: s.selectedId && has(s.selectedId) ? s.selectedId : ids[ids.length - 1] ?? null, selectedIds: ids }
}

/** A deep copy with new ids, nudged sideways along X (its keyframes too). */
function cloneObject(src: SceneObject, shift: number): SceneObject {
  const copy: SceneObject = JSON.parse(JSON.stringify(src))
  copy.id = uid('o')
  copy.base.px += shift
  for (const p of Object.keys(copy.tracks) as AnimProp[]) {
    copy.tracks[p] = copy.tracks[p]!.map((k) => ({ ...k, id: uid('k'), v: p === 'px' ? k.v + shift : k.v }))
  }
  return copy
}

/** Click-to-select with modifiers: Ctrl/Cmd toggles, Shift adds a range (or toggles in the 3D view). */
export function pickWith(id: string, e: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean } | undefined, range = false): void {
  const st = useStore.getState()
  if (e?.ctrlKey || e?.metaKey) st.pick(id, 'toggle')
  else if (e?.shiftKey) st.pick(id, range ? 'range' : 'toggle')
  else st.pick(id, 'only')
}

/** Right-click keeps a multi-selection when it lands on one of its members. */
export function pickForMenu(id: string): void {
  const st = useStore.getState()
  if (!selectionOf(st).includes(id)) st.pick(id, 'only')
  else useStore.setState({ selectedId: id, selectedClipId: null })
}

/** One video to export: its shape, size, frame rate, quality and where it goes. */
export interface ExportJobSpec {
  id: string; aspect: Aspect; res: '720p' | '1080p' | '4K' | number; fps: number; quality: 'high' | 'standard'; path: string
  // Added in 0.9: the kind of file (MP4 when missing) and a see-through background.
  format?: import('./core/exportFormats').ExportFormat
  transparent?: boolean
}

/** The selected objects: several when picked with Ctrl/Shift, else just the selected one. */
export function selectionOf(s: { selectedId: string | null; selectedIds: string[] }): string[] {
  if (s.selectedId && s.selectedIds.length > 1 && s.selectedIds.includes(s.selectedId)) return s.selectedIds
  return s.selectedId ? [s.selectedId] : []
}

type ClipItem = { obj: SceneObject; image?: ImageAsset; font?: FontAsset; scripts: Script[]; variables: Variable[] }

/** Editor state reset whenever a different project is loaded. */
const FRESH = { selectedId: null, selectedIds: [] as string[], selectedScriptId: null, selectedKey: null, selectedClipId: null, time: 0, playing: false, past: [], future: [] }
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
  exportQueue: [],
  selectedId: null,
  selectedIds: [],
  pick: (id, mode = 'only') => {
    const s = get()
    if (!id) return set({ selectedId: null, selectedIds: [], selectedKey: null })
    const cam = s.project.cameraId
    const cur = selectionOf(s).filter((x) => x !== cam)
    if (mode === 'toggle' && id !== cam) {
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]
      return set({ selectedIds: next, selectedId: next.includes(id) ? id : next[next.length - 1] ?? null, selectedKey: null, selectedClipId: null })
    }
    if (mode === 'range' && id !== cam && s.selectedId && s.selectedId !== cam) {
      const order = s.project.objects.map((o) => o.id)
      const a = order.indexOf(s.selectedId), b = order.indexOf(id)
      if (a >= 0 && b >= 0) {
        const range = order.slice(Math.min(a, b), Math.max(a, b) + 1).filter((x) => x !== cam)
        return set({ selectedIds: [...new Set([...cur, ...range])], selectedId: id, selectedKey: null, selectedClipId: null })
      }
    }
    set({ selectedId: id, selectedIds: [id], selectedClipId: null })
  },
  selectAll: () => {
    const ids = get().project.objects.filter((o) => o.id !== get().project.cameraId).map((o) => o.id)
    set({ selectedIds: ids, selectedId: ids[ids.length - 1] ?? null, selectedKey: null, selectedClipId: null })
  },
  setVisible: (ids, visible) =>
    get().edit((p) => ({ ...p, objects: p.objects.map((o) => (ids.includes(o.id) ? { ...o, visible } : o)) })),
  selectedKey: null,
  selectedClipId: null,
  time: 0,
  playing: false,
  autoKey: true,
  view: 'free',
  gizmo: 'translate',
  inspectorTab: 'properties',
  activeTabs: {},
  scriptingOpen: false,
  exporting: false,
  toast: null,
  lastAutosave: null,
  welcomeOpen: false,
  settingsOpen: null,
  shortcutsOpen: false,
  renamingId: null,
  focusNonce: 0,
  past: [],
  future: [],

  edit: (fn, history = true) =>
    set((s) => ({
      project: growDuration(s.project, fn(s.project)),
      dirty: true,
      ...(history ? { past: [...s.past, s.project].slice(-MAX_HISTORY), future: [] } : {})
    })),
  beginEdit: () => set((s) => ({ past: [...s.past, s.project].slice(-MAX_HISTORY), future: [] })),
  undo: () =>
    set((s) => {
      const prev = s.past[s.past.length - 1]
      if (!prev) return {}
      return { project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future], dirty: true, ...liveSelection(s, prev) }
    }),
  redo: () =>
    set((s) => {
      const next = s.future[0]
      if (!next) return {}
      return { project: next, future: s.future.slice(1), past: [...s.past, s.project], dirty: true, ...liveSelection(s, next) }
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

  addObject: (kind, at) => {
    const colors = ['#ff4d8d', '#4dd2ff', '#ffd24d', '#7cff6b', '#b18cff', '#ff8a3d']
    const o = newObject(kind, { color: kind === 'particles' ? '#ffffff' : colors[Math.floor(Math.random() * colors.length)] })
    if (kind === 'plane') { o.base.sx = 3; o.base.sy = 2 }
    if (at && kind !== 'particles') {
      o.base.px = +at.x.toFixed(2)
      o.base.py = +(at.y + 0.5).toFixed(2)
      o.base.pz = +at.z.toFixed(2)
    }
    get().edit((p) => ({ ...p, objects: [...p.objects, o] }))
    set({ selectedId: o.id, selectedKey: null, selectedClipId: null })
  },

  copySelected: () => {
    const { project } = get()
    const objs = selectionOf(get()).map((id) => project.objects.find((x) => x.id === id)).filter((o): o is SceneObject => !!o && o.kind !== 'camera')
    if (!objs.length) return
    clipboard = objs.map((o) => {
      const font = o.text && project.fonts[o.text.font]
      const scripts: Script[] = JSON.parse(JSON.stringify(scriptsOnlyFor(project.scripts ?? [], o.id)))
      return {
        obj: JSON.parse(JSON.stringify(o)),
        image: o.imageId ? project.images[o.imageId] : undefined,
        font: font || undefined,
        scripts,
        variables: variablesUsed(scripts, project.variables ?? [])
      }
    })
    const label = objs.length === 1 ? objs[0].name : `${objs.length} objects`
    // Replace an old picture on the system clipboard, so Ctrl+V pastes this object.
    window.api?.clipboardWriteText?.(`Orbit Cut: ${label}`).catch(() => {})
    get().flash(`Copied ${label}`)
  },
  canPaste: () => clipboard !== null,
  paste: () => {
    if (!clipboard?.length) return
    const items = clipboard
    const copies = items.map(({ obj }) => cloneObject(obj, 0.4))
    get().edit((p) => {
      let images = p.images, fonts = p.fonts, scripts = [...(p.scripts ?? [])], variables = [...(p.variables ?? [])]
      items.forEach(({ obj, image, font, scripts: own, variables: vars }, i) => {
        // Bring the image or font along when pasting into a different project.
        if (image && !images[image.id]) images = { ...images, [image.id]: image }
        if (font && !fonts[font.id]) fonts = { ...fonts, [font.id]: font }
        // Scripts that only worked on the copied object come along, working on the copy.
        scripts = [...scripts, ...retargetScripts(own, obj, copies[i], uid)]
        variables = [...variables, ...vars.filter((v) => !variables.some((x) => x.id === v.id))]
      })
      return { ...p, images, fonts, objects: [...p.objects, ...copies], scripts, variables }
    })
    set({ selectedId: copies[copies.length - 1].id, selectedIds: copies.map((c) => c.id) })
  },

  resetTransform: (id, part) => {
    const props: AnimProp[] = part === 'position' ? ['px', 'py', 'pz'] : part === 'rotation' ? ['rx', 'ry', 'rz'] : ['sx', 'sy', 'sz']
    get().updateObject(id, (o) => {
      const fresh = newObject(o.kind)
      const tracks = { ...o.tracks }
      const base = { ...o.base }
      for (const p of props) {
        delete tracks[p]
        base[p] = fresh.base[p]
      }
      if (o.kind === 'plane' && part === 'scale') { base.sx = 3; base.sy = 2 }
      return { ...o, tracks, base }
    })
  },

  bringToCamera: (id) => {
    const s = get()
    const cam = s.project.objects.find((o) => o.id === s.project.cameraId)
    if (!cam || id === cam.id) return
    const r = evaluateObject(cam, s.time)
    const dir = { x: r.tx - r.px, y: r.ty - r.py, z: r.tz - r.pz }
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1
    const d = Math.min(4, len)
    const at = { px: r.px + (dir.x / len) * d, py: r.py + (dir.y / len) * d, pz: r.pz + (dir.z / len) * d }
    s.beginEdit()
    for (const [p, v] of Object.entries(at) as [AnimProp, number][]) get().setProp(id, p, +v.toFixed(3), false)
  },

  setFinish: (id, finish) => get().updateObject(id, (o) => ({ ...o, finish })),
  focusSelected: () => set((s) => ({ focusNonce: s.focusNonce + 1 })),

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

  setBackgroundImage: async (img) => {
    if (!img) {
      get().edit((p) => ({ ...p, backgroundImageId: undefined }))
      return
    }
    const asset: ImageAsset = { id: uid('img'), name: img.name, dataUrl: img.dataUrl, ...(await loadImageSize(img.dataUrl)) }
    get().edit((p) => ({ ...p, images: { ...p.images, [asset.id]: asset }, backgroundImageId: asset.id }))
  },

  addToLibrary: async (kind, files) => {
    const ids: string[] = []
    if (kind === 'image') {
      const assets: ImageAsset[] = await Promise.all(files.map(async (f) => ({ id: uid('img'), name: f.name, dataUrl: f.dataUrl, ...(await loadImageSize(f.dataUrl)) })))
      get().edit((p) => ({ ...p, images: { ...p.images, ...Object.fromEntries(assets.map((a) => [a.id, a])) } }))
      ids.push(...assets.map((a) => a.id))
    } else if (kind === 'sound') {
      const sounds: SoundAsset[] = []
      for (const f of files) {
        const id = uid('snd')
        try {
          sounds.push({ id, name: f.name, dataUrl: f.dataUrl, duration: (await audio.load({ id, dataUrl: f.dataUrl })).duration })
        } catch {
          get().flash(`"${f.name}" could not be read as audio`)
        }
      }
      if (sounds.length) get().edit((p) => ({ ...p, sounds: { ...p.sounds, ...Object.fromEntries(sounds.map((x) => [x.id, x])) } }))
      ids.push(...sounds.map((x) => x.id))
      for (const x of sounds) void get().detectBeats(x.id, true)
    } else if (kind === 'model') {
      const models: ModelAsset[] = []
      for (const f of files) {
        const id = uid('mdl')
        try {
          const m = await loadModel(id, f.dataUrl)
          models.push({ id, name: f.name, dataUrl: f.dataUrl, animations: m.animations.map((a, i) => a.name || `Animation ${i + 1}`) })
        } catch {
          get().flash(`"${f.name}" could not be read. Use .glb, or a .gltf or .obj with everything in one file.`)
        }
      }
      if (models.length) get().edit((p) => ({ ...p, models: { ...p.models, ...Object.fromEntries(models.map((x) => [x.id, x])) } }))
      ids.push(...models.map((x) => x.id))
    } else if (kind === 'video') {
      const videos: VideoAsset[] = []
      for (const f of files) {
        try {
          videos.push({ id: uid('vid'), name: f.name, dataUrl: f.dataUrl, ...(await probeVideo(f.dataUrl)) })
        } catch {
          get().flash(`"${f.name}" can't be played here. Try an MP4 (H.264) or WebM video.`)
        }
      }
      if (videos.length) get().edit((p) => ({ ...p, videos: { ...p.videos, ...Object.fromEntries(videos.map((x) => [x.id, x])) } }))
      ids.push(...videos.map((x) => x.id))
    } else {
      for (const f of files) ids.push(get().addFont(f))
    }
    if (ids.length) get().flash(`Added ${ids.length} ${ids.length === 1 ? 'file' : 'files'} to Project files`)
    return ids
  },

  importToLibrary: async (kind) => {
    const api = window.api
    const files =
      kind === 'image' ? await api.importImages()
      : kind === 'sound' ? await api.importAudio()
      : kind === 'model' ? await api.importModels()
      : kind === 'video' ? await api.importVideos()
      : [await api.importFont()].filter((x): x is { name: string; dataUrl: string } => !!x)
    return files.length ? get().addToLibrary(kind, files) : []
  },

  placeAsset: (kind, id) => {
    const p0 = get().project
    if (kind === 'image') {
      const a = p0.images[id]
      if (!a) return
      const o = imageObject(a)
      get().edit((p) => ({ ...p, objects: [...p.objects, o] }))
      set({ selectedId: o.id, inspectorTab: 'properties' })
    } else if (kind === 'sound') {
      const snd = p0.sounds[id]
      if (!snd) return
      const clip = newClip(snd, Math.round(get().time * 1000) / 1000)
      get().edit((p) => ({ ...p, clips: [...p.clips, clip] }))
      set({ selectedClipId: clip.id, selectedKey: null })
    } else if (kind === 'model' || kind === 'video') {
      const o = kind === 'model' ? (p0.models[id] ? modelObject(p0.models[id]) : null) : p0.videos[id] ? videoObject(p0.videos[id], Math.round(get().time * 1000) / 1000) : null
      if (!o) return
      get().edit((p) => ({ ...p, objects: [...p.objects, o] }))
      set({ selectedId: o.id, inspectorTab: 'properties' })
    } else {
      const f = p0.fonts[id]
      if (!f) return
      const sel = p0.objects.find((o) => o.id === get().selectedId && o.kind === 'text')
      if (sel) get().updateText(sel.id, { font: f.id })
      else {
        const o = textObject(f.name)
        o.text!.font = f.id
        get().edit((p) => ({ ...p, objects: [...p.objects, o] }))
        set({ selectedId: o.id, inspectorTab: 'properties' })
      }
    }
  },

  renameAsset: (kind, id, name) =>
    get().edit((p) => {
      const key = ASSET_KEY[kind]
      const bag = p[key] as Record<string, { name: string }>
      if (!bag[id] || !name.trim()) return p
      return { ...p, [key]: { ...bag, [id]: { ...bag[id], name: name.trim() } } }
    }),

  removeAsset: (kind, id) => {
    get().edit((p) => {
      if (kind === 'image') {
        const images = { ...p.images }
        delete images[id]
        return {
          ...p,
          images,
          backgroundImageId: p.backgroundImageId === id ? undefined : p.backgroundImageId,
          objects: p.objects.filter((o) => !(o.kind === 'image' && o.imageId === id)).map((o) => (o.textureId === id ? { ...o, textureId: undefined } : o))
        }
      }
      if (kind === 'model' || kind === 'video') {
        const key = ASSET_KEY[kind]
        const bag = { ...p[key] }
        delete bag[id]
        return { ...p, [key]: bag, objects: p.objects.filter((o) => (kind === 'model' ? o.modelId : o.videoId) !== id) }
      }
      if (kind === 'sound') {
        const sounds = { ...p.sounds }
        delete sounds[id]
        return { ...p, sounds, clips: p.clips.filter((c) => c.soundId !== id) }
      }
      const fonts = { ...p.fonts }
      delete fonts[id]
      return { ...p, fonts, objects: p.objects.map((o) => (o.text?.font === id ? { ...o, text: { ...o.text, font: 'Segoe UI' } } : o)) }
    })
    const { selectedId, selectedClipId, project } = get()
    if (selectedId && !project.objects.some((o) => o.id === selectedId)) set({ selectedId: null })
    if (selectedClipId && !project.clips.some((c) => c.id === selectedClipId)) set({ selectedClipId: null })
  },

  detectBeats: async (soundId, quiet = false) => {
    const snd = get().project.sounds[soundId]
    if (!snd) return null
    let info: ReturnType<typeof findBeats> = null
    try {
      const buf = await audio.load(snd)
      const chans = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i))
      info = findBeats(chans, buf.sampleRate, buf.duration)
    } catch {
      info = null
    }
    // Stored without an undo step: it's a fact about the file, not an edit.
    set((st) => {
      const cur = st.project.sounds[soundId]
      if (!cur) return {}
      return { project: { ...st.project, sounds: { ...st.project.sounds, [soundId]: { ...cur, bpm: info?.bpm, beats: info?.beats ?? [] } } } }
    })
    if (!quiet) get().flash(info ? `${snd.name}: ${info.bpm} BPM, ${info.beats.length} beats` : `No steady beat found in ${snd.name}`)
    return info?.bpm ?? null
  },

  addVideoSound: async (videoId) => {
    const v = get().project.videos[videoId]
    if (!v) return
    const id = uid('snd')
    let duration = 0
    try {
      duration = (await audio.load({ id, dataUrl: v.dataUrl })).duration
    } catch {
      get().flash(`"${v.name}" has no sound that can be used`)
      return
    }
    const snd: SoundAsset = { id, name: `${v.name} (sound)`, dataUrl: v.dataUrl, duration }
    const panel = get().project.objects.find((o) => o.videoId === videoId)
    const clip = newClip(snd, panel?.videoStart ?? 0)
    get().edit((p) => ({ ...p, sounds: { ...p.sounds, [id]: snd }, clips: [...p.clips, clip] }))
    set({ selectedClipId: clip.id })
    void get().detectBeats(id, true)
    get().flash(`Added the sound of ${v.name} to the timeline`)
  },

  setTexture: (objId, imageId) =>
    get().updateObject(objId, (o) => ({
      ...o,
      textureId: imageId ?? undefined,
      // Show the picture's own colors the first time; the color then works as a tint.
      color: imageId && !o.textureId ? '#ffffff' : o.color,
      textureTiles: imageId ? o.textureTiles ?? 1 : o.textureTiles
    })),

  addText: () => {
    const o = textObject('Your text')
    get().edit((p) => ({ ...p, objects: [...p.objects, o] }))
    set({ selectedId: o.id, inspectorTab: 'properties' })
  },

  updateText: (id, patch, history = true) =>
    get().updateObject(id, (o) => {
      const text = { ...o.text!, ...patch }
      const autoName = o.name === (o.text?.content.split('\n')[0].slice(0, 24) || 'Text')
      return { ...o, text, name: autoName && patch.content !== undefined ? patch.content.split('\n')[0].slice(0, 24) || 'Text' : o.name }
    }, history),

  addFont: (f) => {
    const existing = Object.values(get().project.fonts).find((x) => x.name === f.name)
    if (existing) return existing.id
    const id = uid('font')
    get().edit((p) => ({ ...p, fonts: { ...p.fonts, [id]: { id, name: f.name, dataUrl: f.dataUrl } } }))
    return id
  },

  addSounds: async (files) => {
    for (const f of files) {
      const id = uid('snd')
      let duration = 0
      try {
        duration = (await audio.load({ id, dataUrl: f.dataUrl })).duration
      } catch {
        alert(`"${f.name}" could not be read as audio.`)
        continue
      }
      const sound: SoundAsset = { id, name: f.name, dataUrl: f.dataUrl, duration }
      const start = get().project.clips.length ? Math.round(get().time * 1000) / 1000 : 0
      const clip = newClip(sound, start)
      get().edit((p) => ({ ...p, sounds: { ...p.sounds, [id]: sound }, clips: [...p.clips, clip] }))
      set({ selectedClipId: clip.id, selectedKey: null })
      void get().detectBeats(id, true)
    }
  },

  updateClip: (id, patch, history = true) =>
    get().edit((p) => ({ ...p, clips: p.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)) }), history),

  removeClip: (id) => {
    get().edit((p) => {
      // The sound stays in Project files, so it can be placed again.
      return { ...p, clips: p.clips.filter((c) => c.id !== id) }
    })
    set({ selectedClipId: null })
  },

  fitDurationToAudio: () => {
    const end = Math.max(0, ...get().project.clips.map((c) => c.start + c.length))
    if (end > 0) get().edit((p) => ({ ...p, duration: Math.round(Math.min(MAX_DURATION, end) * 10) / 10 }))
  },

  removeSelected: () => {
    const { project, selectedClipId } = get()
    if (selectedClipId) return get().removeClip(selectedClipId)
    const ids = selectionOf(get()).filter((id) => id !== project.cameraId)
    if (!ids.length) return
    // Let go of the selection first, so the gizmo never holds an object that is gone.
    set({ selectedId: null, selectedIds: [], selectedKey: null })
    get().edit((p) => ({ ...p, objects: p.objects.filter((o) => !ids.includes(o.id)) }))
  },

  duplicateSelected: () => {
    const { project } = get()
    const srcs = selectionOf(get()).map((id) => project.objects.find((o) => o.id === id)).filter((o): o is SceneObject => !!o && o.kind !== 'camera')
    if (!srcs.length) return
    const copies = srcs.map((src) => ({ ...cloneObject(src, 0.5), name: `${src.name} copy` }))
    get().edit((p) => ({
      ...p,
      objects: [...p.objects, ...copies],
      scripts: [...(p.scripts ?? []), ...srcs.flatMap((src, i) => retargetScripts(scriptsOnlyFor(p.scripts ?? [], src.id), src, copies[i], uid))]
    }))
    set({ selectedId: copies[copies.length - 1].id, selectedIds: copies.map((c) => c.id) })
  },

  applyTransition: (kind, duration, stagger = 0) => {
    const { time, project } = get()
    const ids = selectionOf(get()).filter((id) => {
      const o = project.objects.find((x) => x.id === id)
      return !!o && (id !== project.cameraId || selectionOf(get()).length === 1) && transitionAllowed(TRANSITIONS[kind], o.kind)
    })
    if (!ids.length) return
    get().edit((p) => ({
      ...p,
      objects: p.objects.map((o) => {
        const i = ids.indexOf(o.id)
        return i < 0 ? o : applyT(o, kind, keyTime(time + i * stagger), duration)
      })
    }))
  },

  spreadSelected: (axis) => {
    const s = get()
    const objs = selectionOf(s).map((id) => s.project.objects.find((o) => o.id === id)).filter((o): o is SceneObject => !!o && o.id !== s.project.cameraId)
    if (objs.length < 3) return
    const at = (o: SceneObject): number => evaluateObject(o, s.time)[axis]
    const sorted = [...objs].sort((a, b) => at(a) - at(b))
    const lo = at(sorted[0]), hi = at(sorted[sorted.length - 1])
    s.beginEdit()
    sorted.forEach((o, i) => get().setProp(o.id, axis, +(lo + ((hi - lo) * i) / (sorted.length - 1)).toFixed(3), false))
  },

  setPropMany: (ids, prop, v, history = true) => {
    if (history) get().beginEdit()
    for (const id of ids) get().setProp(id, prop, v, false)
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

  reorderObject: (id, to) =>
    get().edit((p) => {
      const from = p.objects.findIndex((o) => o.id === id)
      if (from < 0) return p
      const objects = [...p.objects]
      const [o] = objects.splice(from, 1)
      objects.splice(Math.max(0, Math.min(objects.length, to > from ? to - 1 : to)), 0, o)
      return objects.every((x, i) => x === p.objects[i]) ? p : { ...p, objects }
    }),

  jumpToKey: (dir) => {
    const s = get()
    const objs = s.selectedId ? s.project.objects.filter((o) => o.id === s.selectedId) : s.project.objects
    const times = [...new Set(objs.flatMap((o) => Object.values(o.tracks).flatMap((k) => (k ?? []).map((x) => x.t))))].sort((a, b) => a - b)
    const eps = 1e-3
    const t = dir > 0 ? times.find((x) => x > s.time + eps) : [...times].reverse().find((x) => x < s.time - eps)
    if (t !== undefined) set({ time: t, playing: false })
  },

  jumpToBeat: (dir) => {
    const s = get()
    const times = timelineBeats(s.project.clips, s.project.sounds)
    const eps = 1e-3
    const t = dir > 0 ? times.find((x) => x > s.time + eps) : [...times].reverse().find((x) => x < s.time - eps)
    if (t !== undefined) set({ time: t, playing: false })
  },

  selectedScriptId: null,
  setVariables: (vars, history = true) => get().edit((p) => ({ ...p, variables: vars }), history),
  addScript: (script = {}, addVars = []) => {
    const scripts = get().project.scripts ?? []
    const s = { ...newScript(freeScriptName(scripts), uid), ...script }
    if (scripts.some((x) => x.name === s.name)) s.name = freeScriptName(scripts, s.name)
    get().edit((p) => ({ ...p, scripts: [...(p.scripts ?? []), s], variables: [...(p.variables ?? []), ...addVars] }))
    set({ selectedScriptId: s.id })
    return s.id
  },
  updateScript: (id, fn, history = true) =>
    get().edit((p) => ({ ...p, scripts: (p.scripts ?? []).map((s) => (s.id === id ? fn(s) : s)) }), history),
  deleteScript: (id) => {
    get().edit((p) => ({ ...p, scripts: (p.scripts ?? []).filter((s) => s.id !== id) }))
    if (get().selectedScriptId === id) set({ selectedScriptId: get().project.scripts?.[0]?.id ?? null })
  },

  // The playhead can go past the end of the video: the timeline is open-ended.
  setTime: (t) => set({ time: Math.min(Math.max(0, t), MAX_DURATION) }),
  setDuration: (d, history = true) => get().edit((p) => ({ ...p, duration: Math.round(Math.min(MAX_DURATION, Math.max(0.5, d)) * 100) / 100 }), history),
  fitDuration: () => {
    const end = contentEnd(get().project)
    if (end > 0) get().setDuration(Math.ceil(end * 10 - 1e-6) / 10)
  },
  set: (p) => set(p),
  showPanel: (panel) => {
    const st = useSettings.getState()
    let layout = st.settings.layout
    let area = areaOf(layout, panel)
    if (!area) {
      area = defaultAreaFor(layout, panel)
      layout = movePanel(layout, panel, area)
      st.update({ layout })
    }
    set((s) => ({ activeTabs: { ...s.activeTabs, [area!]: panel } }))
  },
  dockScripting: () => {
    get().showPanel('scripting')
    window.api.closeScripting()
  },
  undockScripting: () => {
    const st = useSettings.getState()
    const layout = st.settings.layout
    const area = areaOf(layout, 'scripting')
    if (area) {
      st.update({ layout: { ...layout, [area]: layout[area].filter((p) => p !== 'scripting') } })
      if (get().activeTabs[area] === 'scripting') set((s) => ({ activeTabs: { ...s.activeTabs, [area]: tabsOf(layout, area)[0] } }))
    }
    void window.api.openScripting()
  },

  newFile: () => get().newFromTemplate('blank'),
  confirmLeave: async () => {
    if (!get().dirty) return true
    const answer = await window.api.confirmDiscard(get().project.name)
    if (answer === 'cancel') return false
    if (answer === 'save') {
      await get().save()
      return !get().dirty
    }
    return true
  },
  newFromTemplate: async (id) => {
    if (!(await get().confirmLeave())) return
    set({ ...FRESH, project: fromTemplate(id), filePath: null, dirty: false, welcomeOpen: false })
  },
  open: async () => {
    if (!(await get().confirmLeave())) return
    const r = await window.api.openProject()
    if (r) get().openJson(r.json, r.path)
  },
  openPath: async (path) => {
    if (!(await get().confirmLeave())) return false
    const r = await window.api.openPath(path)
    if (!r) {
      get().flash("Couldn't open that file. It may have been moved or deleted.")
      return false
    }
    return get().openJson(r.json, r.path)
  },
  openJson: (json, path, opts) => {
    try {
      const p = parseProject(json)
      set({ ...FRESH, project: p, filePath: path, dirty: !!opts?.dirty, welcomeOpen: false })
      for (const snd of Object.values(p.sounds)) {
        audio.load(snd).catch(() => {})
        // Projects from before 0.8 have no beats stored: find them once, quietly.
        if (!snd.beats) void get().detectBeats(snd.id, true)
      }
      return true
    } catch (e) {
      alert(`Could not open project: ${(e as Error).message}`)
      return false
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

// Keep the script runtime pointed at the open project, before anything renders it.
setSimInput(simInputOf(useStore.getState().project))
useStore.subscribe((s, prev) => {
  if (s.project !== prev.project) setSimInput(simInputOf(s.project))
})

/** Current resolved value of a property, including behaviors. */
export const resolvedProp = (o: SceneObject, prop: AnimProp, t: number): number => evaluateObject(o, t)[prop]

/** Whether a panel is the one showing in its area right now. */
export function panelShowing(s: Pick<State, 'activeTabs'>, panel: PanelId): boolean {
  const layout = useSettings.getState().settings.layout
  const area = areaOf(layout, panel)
  if (!area) return false
  const tabs = tabsOf(layout, area)
  const active = s.activeTabs[area]
  return (active && tabs.includes(active) ? active : tabs[0]) === panel
}
