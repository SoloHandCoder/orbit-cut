import { migrateObjectGraph } from './scripts'
import { uid } from './ids'
import { DEFAULT_VALUES, type AudioClip, type ImageAsset, type ModelAsset, type VideoAsset, type ObjectKind, type Project, type SceneObject, type SoundAsset, type TextStyle } from './types'

export const DEFAULT_TEXT: TextStyle = {
  content: 'Your text', font: 'Segoe UI', weight: 700, italic: false, color: '#ffffff', align: 'center',
  lineHeight: 1.15, letterSpacing: 0, outlineColor: '#000000', outlineWidth: 0, background: '#000000', backgroundOpacity: 0
}

export function textObject(content = 'Your text'): SceneObject {
  return newObject('text', { name: content.split('\n')[0].slice(0, 24) || 'Text', text: { ...DEFAULT_TEXT, content } })
}

export function newClip(sound: SoundAsset, start = 0): AudioClip {
  return { id: uid('a'), soundId: sound.id, start, offset: 0, length: sound.duration, volume: 1, fadeIn: 0, fadeOut: 0, muted: false }
}

/** The display name for a kind of object. */
export const kindName = (k: ObjectKind): string => newObject(k).name

export function newObject(kind: ObjectKind, extra: Partial<SceneObject> = {}): SceneObject {
  const names: Record<ObjectKind, string> = {
    image: 'Image', box: 'Box', sphere: 'Sphere', plane: 'Plane', camera: 'Camera', text: 'Text',
    cylinder: 'Cylinder', cone: 'Cone', pyramid: 'Pyramid', torus: 'Torus', ring: 'Ring', disc: 'Disc',
    capsule: 'Capsule', gem: 'Gem', star: 'Star', heart: 'Heart', particles: 'Star field', model: '3D model', video: 'Video',
    roundedBox: 'Rounded box', tube: 'Tube', hexagon: 'Hexagon', wedge: 'Wedge', knot: 'Knot', spring: 'Spring', arrow: 'Arrow',
    plus: 'Plus', moon: 'Moon', bolt: 'Lightning bolt', teardrop: 'Teardrop', icosphere: 'Low-poly ball'
  }
  return {
    id: uid('o'), name: names[kind], kind, color: '#7c5cff', visible: true,
    base: { ...DEFAULT_VALUES }, tracks: {}, ...extra
  }
}

export function imageObject(img: ImageAsset): SceneObject {
  const o = newObject('image', { name: img.name, imageId: img.id })
  const aspect = img.width / Math.max(1, img.height)
  const h = 2.4
  o.base.sx = +(h * aspect).toFixed(3)
  o.base.sy = h
  o.base.sz = 1
  return o
}

export function modelObject(m: ModelAsset): SceneObject {
  return newObject('model', { name: m.name, modelId: m.id, modelAnim: m.animations[0] ?? '', modelSpeed: 1, color: '#ffffff' })
}

export function videoObject(v: VideoAsset, start = 0): SceneObject {
  const o = newObject('video', { name: v.name, videoId: v.id, videoStart: start, videoLoop: true, videoSpeed: 1, color: '#ffffff' })
  const aspect = v.width / Math.max(1, v.height)
  const h = 2.4
  o.base.sx = +(h * aspect).toFixed(3)
  o.base.sy = h
  o.base.sz = 1
  return o
}

export function newProject(): Project {
  const cam = newObject('camera', { name: 'Camera' })
  cam.base.pz = 8
  cam.base.py = 0.5
  return {
    version: 1, name: 'Untitled', duration: 6, fps: 30, aspect: '16:9', background: '#0d0f1a',
    images: {}, fonts: {}, sounds: {}, models: {}, videos: {}, clips: [], objects: [cam], cameraId: cam.id, variables: [], scripts: []
  }
}

/** Validates/migrates a loaded project; throws on garbage. */
export function parseProject(json: string): Project {
  const p = JSON.parse(json) as Project
  if (!p || p.version !== 1 || !Array.isArray(p.objects)) throw new Error('Not an Orbit Cut project file')
  for (const o of p.objects) {
    o.base = { ...DEFAULT_VALUES, ...o.base }
    o.tracks ??= {}
  }
  if (!p.objects.some((o) => o.id === p.cameraId)) {
    const cam = newObject('camera')
    cam.base.pz = 8
    p.objects.unshift(cam)
    p.cameraId = cam.id
  }
  p.images ??= {}
  p.fonts ??= {}
  p.sounds ??= {}
  p.models ??= {}
  p.videos ??= {}
  p.clips ??= []
  p.variables ??= []
  p.scripts ??= []
  // Before 0.7 each object had its own script; now scripts belong to the project.
  for (const o of p.objects) {
    if (o.graph) {
      const script = migrateObjectGraph(o, o.graph, uid)
      if (script) p.scripts.push(script)
      delete o.graph
    }
  }
  for (const o of p.objects) if (o.kind === 'text') o.text = { ...DEFAULT_TEXT, ...o.text }
  return p
}
