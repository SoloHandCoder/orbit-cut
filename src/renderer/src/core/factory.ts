import { uid } from './ids'
import { DEFAULT_VALUES, type ImageAsset, type ObjectKind, type Project, type SceneObject } from './types'

export function newObject(kind: ObjectKind, extra: Partial<SceneObject> = {}): SceneObject {
  const names: Record<ObjectKind, string> = { image: 'Image', box: 'Box', sphere: 'Sphere', plane: 'Plane', camera: 'Camera' }
  return {
    id: uid('o'), name: names[kind], kind, color: '#7c5cff', visible: true,
    base: { ...DEFAULT_VALUES }, tracks: {}, graph: { nodes: [], edges: [] }, ...extra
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

export function newProject(): Project {
  const cam = newObject('camera', { name: 'Camera' })
  cam.base.pz = 8
  cam.base.py = 0.5
  const box = newObject('box', { name: 'Box', color: '#ff4d8d' })
  return {
    version: 1, name: 'Untitled', duration: 6, fps: 30, aspect: '16:9', background: '#0d0f1a',
    images: {}, objects: [cam, box], cameraId: cam.id
  }
}

/** Validates/migrates a loaded project; throws on garbage. */
export function parseProject(json: string): Project {
  const p = JSON.parse(json) as Project
  if (!p || p.version !== 1 || !Array.isArray(p.objects)) throw new Error('Not an Orbit Cut project file')
  for (const o of p.objects) {
    o.base = { ...DEFAULT_VALUES, ...o.base }
    o.tracks ??= {}
    o.graph ??= { nodes: [], edges: [] }
  }
  if (!p.objects.some((o) => o.id === p.cameraId)) {
    const cam = newObject('camera')
    cam.base.pz = 8
    p.objects.unshift(cam)
    p.cameraId = cam.id
  }
  p.images ??= {}
  return p
}
