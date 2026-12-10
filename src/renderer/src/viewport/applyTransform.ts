import * as THREE from 'three'
import type { Resolved } from '../core/types'

const D2R = Math.PI / 180

export function applyToMesh(obj: THREE.Object3D, r: Resolved): void {
  obj.position.set(r.px, r.py, r.pz)
  obj.rotation.set(r.rx * D2R, r.ry * D2R, r.rz * D2R)
  obj.scale.set(nz(r.sx), nz(r.sy), nz(r.sz))
  obj.visible = r.visible
}

export function applyToCamera(cam: THREE.PerspectiveCamera, r: Resolved): void {
  cam.position.set(r.px, r.py, r.pz)
  cam.up.set(0, 1, 0)
  const target = new THREE.Vector3(r.tx, r.ty, r.tz)
  if (target.distanceToSquared(cam.position) < 1e-8) target.z -= 1
  cam.lookAt(target)
  cam.rotateZ(r.rz * D2R)
  if (cam.fov !== r.fov) {
    cam.fov = r.fov
    cam.updateProjectionMatrix()
  }
}

/** Three.js hates exact zero scale (singular matrices); keep it tiny instead. */
const nz = (v: number): number => (Math.abs(v) < 1e-5 ? 1e-5 : v)

export const ASPECT_RATIO: Record<string, number> = { '16:9': 16 / 9, '9:16': 9 / 16, '1:1': 1 }
