import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()
/** Textures made from one picture that wait for it to finish loading. */
const waiting = new Map<string, THREE.Texture[]>()
const loaded = new Set<string>()

export function getTexture(id: string, dataUrl: string): THREE.Texture {
  let t = cache.get(id)
  if (!t) {
    t = new THREE.TextureLoader().load(dataUrl, () => {
      loaded.add(id)
      for (const x of waiting.get(id) ?? []) x.needsUpdate = true
      waiting.delete(id)
    })
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    cache.set(id, t)
  }
  return t
}

const tiled = new Map<string, THREE.Texture>()
/** A picture repeated `tiles` times across each face (shares the loaded image with getTexture). */
export function getTiledTexture(id: string, dataUrl: string, tiles: number): THREE.Texture {
  const key = `${id}|${tiles}`
  let t = tiled.get(key)
  if (!t) {
    const base = getTexture(id, dataUrl)
    t = base.clone()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(tiles, tiles)
    if (loaded.has(id)) t.needsUpdate = true
    else waiting.set(id, [...(waiting.get(id) ?? []), t])
    tiled.set(key, t)
  }
  return t
}
