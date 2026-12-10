import * as THREE from 'three'
import type { ShapeKind } from '../core/types'

function star(points = 5, outer = 0.62, inner = 0.27): THREE.Shape {
  const s = new THREE.Shape()
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = Math.PI / 2 + (i * Math.PI) / points
    const x = Math.cos(a) * r, y = Math.sin(a) * r
    if (i === 0) s.moveTo(x, y)
    else s.lineTo(x, y)
  }
  s.closePath()
  return s
}

function heart(): THREE.Shape {
  const s = new THREE.Shape()
  s.moveTo(0, -0.55)
  s.bezierCurveTo(-0.1, -0.42, -0.62, -0.12, -0.62, 0.2)
  s.bezierCurveTo(-0.62, 0.48, -0.36, 0.62, -0.18, 0.58)
  s.bezierCurveTo(-0.08, 0.56, 0, 0.48, 0, 0.38)
  s.bezierCurveTo(0, 0.48, 0.08, 0.56, 0.18, 0.58)
  s.bezierCurveTo(0.36, 0.62, 0.62, 0.48, 0.62, 0.2)
  s.bezierCurveTo(0.62, -0.12, 0.1, -0.42, 0, -0.55)
  return s
}

const extrude = (shape: THREE.Shape): THREE.BufferGeometry => {
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 4, curveSegments: 24 })
  g.center()
  return g
}

const cache = new Map<ShapeKind, THREE.BufferGeometry>()

/** Shared geometry per shape, each about one unit across so Scale reads the same for every shape. */
export function shapeGeometry(kind: ShapeKind): THREE.BufferGeometry {
  let g = cache.get(kind)
  if (g) return g
  switch (kind) {
    case 'box': g = new THREE.BoxGeometry(1, 1, 1); break
    case 'sphere': g = new THREE.SphereGeometry(0.6, 48, 32); break
    case 'plane': g = new THREE.PlaneGeometry(1, 1); break
    case 'cylinder': g = new THREE.CylinderGeometry(0.5, 0.5, 1, 48); break
    case 'cone': g = new THREE.ConeGeometry(0.55, 1.1, 48); break
    case 'pyramid': g = new THREE.ConeGeometry(0.7, 1.1, 4); g.rotateY(Math.PI / 4); break
    case 'torus': g = new THREE.TorusGeometry(0.45, 0.17, 32, 96); break
    case 'ring': g = new THREE.RingGeometry(0.32, 0.6, 64); break
    case 'disc': g = new THREE.CircleGeometry(0.6, 64); break
    case 'capsule': g = new THREE.CapsuleGeometry(0.33, 0.6, 8, 24); break
    case 'gem': g = new THREE.OctahedronGeometry(0.65, 0); g.scale(1, 1.25, 1); break
    case 'star': g = extrude(star()); break
    case 'heart': g = extrude(heart()); break
  }
  cache.set(kind, g)
  return g
}

/** Flat shapes show from both sides. */
export const DOUBLE_SIDED: ReadonlySet<ShapeKind> = new Set(['plane', 'ring', 'disc'])

/** Star field: points scattered through a wide box around the origin. Deterministic, so exports match. */
export function starfieldGeometry(count = 1800): THREE.BufferGeometry {
  const pos = new Float32Array(count * 3)
  let seed = 7
  const rnd = (): number => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  // A thick shell around the scene: stars surround everything like a sky,
  // and none sit in the middle where the subject and camera usually are.
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1
    const a = rnd() * Math.PI * 2
    const r = 12 + rnd() * 14
    const ring = Math.sqrt(1 - u * u)
    pos[i * 3] = Math.cos(a) * ring * r
    pos[i * 3 + 1] = u * r
    pos[i * 3 + 2] = Math.sin(a) * ring * r
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  return g
}
