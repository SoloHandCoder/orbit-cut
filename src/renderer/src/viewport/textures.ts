import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()
export function getTexture(id: string, dataUrl: string): THREE.Texture {
  let t = cache.get(id)
  if (!t) {
    t = new THREE.TextureLoader().load(dataUrl)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    cache.set(id, t)
  }
  return t
}
