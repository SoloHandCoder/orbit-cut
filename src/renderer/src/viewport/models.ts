import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { trackLoad } from './loading'

export interface LoadedModel { scene: THREE.Object3D; animations: THREE.AnimationClip[] }

const cache = new Map<string, Promise<LoadedModel>>()

/** Largest side of a model after loading, in scene units, so every model starts at a usable size. */
const MODEL_SIZE = 2

async function parse(dataUrl: string): Promise<LoadedModel> {
  const buf = await (await fetch(dataUrl)).arrayBuffer()
  let scene: THREE.Object3D
  let animations: THREE.AnimationClip[] = []
  // Tell the formats apart by their contents: dropped files don't always say what they are.
  const head = new Uint8Array(buf, 0, Math.min(64, buf.byteLength))
  const magic = String.fromCharCode(...head.subarray(0, 4))
  const firstChar = String.fromCharCode(...head).trimStart()[0]
  if (magic !== 'glTF' && firstChar !== '{') {
    scene = new OBJLoader().parse(new TextDecoder().decode(buf))
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) m.material = new THREE.MeshStandardMaterial({ color: '#d9d9e3', roughness: 0.6, metalness: 0.05 })
    })
  } else {
    const gltf = await new GLTFLoader().parseAsync(buf, '')
    scene = gltf.scene
    animations = gltf.animations
  }
  // Centre it on the origin and scale it so its largest side is MODEL_SIZE.
  const box = new THREE.Box3().setFromObject(scene)
  const wrap = new THREE.Group()
  if (!box.isEmpty()) {
    const size = box.getSize(new THREE.Vector3())
    const k = MODEL_SIZE / Math.max(size.x, size.y, size.z, 1e-6)
    scene.position.sub(box.getCenter(new THREE.Vector3()))
    wrap.scale.setScalar(k)
  }
  wrap.add(scene)
  let meshes = 0
  wrap.traverse((o) => void ((o as THREE.Mesh).isMesh && meshes++))
  if (!meshes) throw new Error('No shapes in this file')
  return { scene: wrap, animations }
}

/** Parses a model file once; later calls share the result. */
export function loadModel(id: string, dataUrl: string): Promise<LoadedModel> {
  let p = cache.get(id)
  if (!p) {
    p = trackLoad(parse(dataUrl))
    cache.set(id, p)
    p.catch(() => cache.delete(id))
  }
  return p
}

/** One placed copy of a model: its own objects, materials and animation player. */
export interface ModelInstance {
  root: THREE.Object3D
  mixer: THREE.AnimationMixer | null
  clips: THREE.AnimationClip[]
  materials: { m: THREE.Material & { color?: THREE.Color; opacity: number }; color: THREE.Color | null; transparent: boolean }[]
  playing: string
}

export function instantiate(model: LoadedModel): ModelInstance {
  const root = cloneSkinned(model.scene)
  const materials: ModelInstance['materials'] = []
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const own = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => {
      const c = m.clone() as THREE.Material & { color?: THREE.Color; opacity: number }
      materials.push({ m: c, color: c.color ? c.color.clone() : null, transparent: c.transparent })
      return c
    })
    mesh.material = Array.isArray(mesh.material) ? own : own[0]
  })
  return { root, mixer: model.animations.length ? new THREE.AnimationMixer(root) : null, clips: model.animations, materials, playing: '' }
}

const tmp = new THREE.Color()
/** Poses a placed model for time t: animation, tint and opacity. Deterministic, so exports match the preview. */
export function poseModel(inst: ModelInstance, t: number, anim: string, speed: number, tint: string, opacity: number): void {
  if (inst.mixer) {
    if (inst.playing !== anim) {
      inst.mixer.stopAllAction()
      const clip = inst.clips.find((c) => c.name === anim)
      if (clip) inst.mixer.clipAction(clip).play()
      inst.playing = anim
    }
    inst.mixer.setTime(anim ? Math.max(0, t * speed) : 0)
  }
  tmp.set(tint)
  for (const x of inst.materials) {
    if (x.color && x.m.color) x.m.color.copy(x.color).multiply(tmp)
    const fade = opacity < 0.999
    x.m.opacity = opacity
    if (x.m.transparent !== (fade || x.transparent)) {
      x.m.transparent = fade || x.transparent
      x.m.depthWrite = !fade
      x.m.needsUpdate = true
    }
  }
}
