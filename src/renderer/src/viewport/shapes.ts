import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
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

function poly(pts: [number, number][]): THREE.Shape {
  const s = new THREE.Shape()
  pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)))
  s.closePath()
  return s
}

const arrow = (): THREE.Shape => poly([[-0.6, -0.14], [0.1, -0.14], [0.1, -0.36], [0.62, 0], [0.1, 0.36], [0.1, 0.14], [-0.6, 0.14]])
const plus = (): THREE.Shape => {
  const a = 0.18, b = 0.56
  return poly([[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]])
}
const bolt = (): THREE.Shape => poly([[0.1, 0.62], [-0.36, -0.04], [-0.04, -0.04], [-0.14, -0.62], [0.36, 0.1], [0.04, 0.1]])

function moon(): THREE.Shape {
  const s = new THREE.Shape()
  s.absarc(0, 0, 0.6, Math.PI * 0.32, Math.PI * 1.68, false)
  s.absarc(0.3, 0, 0.5, Math.PI * 1.45, Math.PI * 0.55, true)
  return s
}

/** A teardrop outline, spun round its axis. */
function teardrop(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const a = t * Math.PI
    pts.push(new THREE.Vector2(Math.sin(a) * 0.48 * Math.pow(Math.sin(a / 2), 1.6), -Math.cos(a) * 0.62))
  }
  const g = new THREE.LatheGeometry(pts, 48)
  g.rotateZ(Math.PI)
  return g
}

/** A coil, about one unit tall. */
function spring(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = []
  for (let i = 0; i <= 160; i++) {
    const t = i / 160, a = t * Math.PI * 2 * 4
    pts.push(new THREE.Vector3(Math.cos(a) * 0.4, t - 0.5, Math.sin(a) * 0.4))
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 320, 0.07, 12, false)
}

/** A ramp: a triangle extruded sideways. */
function wedge(): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(poly([[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]]), { depth: 1, bevelEnabled: false })
  g.center()
  return g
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
    default: g = new THREE.BoxGeometry(1, 1, 1); break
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
    case 'roundedBox': g = new RoundedBoxGeometry(1, 1, 1, 5, 0.14); break
    case 'tube': {
      // An open pipe: the outline of a ring, spun round.
      const pts = [new THREE.Vector2(0.32, -0.5), new THREE.Vector2(0.5, -0.5), new THREE.Vector2(0.5, 0.5), new THREE.Vector2(0.32, 0.5), new THREE.Vector2(0.32, -0.5)]
      g = new THREE.LatheGeometry(pts, 64)
      break
    }
    case 'hexagon': g = new THREE.CylinderGeometry(0.55, 0.55, 0.5, 6); break
    case 'wedge': g = wedge(); break
    case 'knot': g = new THREE.TorusKnotGeometry(0.36, 0.11, 200, 24); break
    case 'spring': g = spring(); break
    case 'arrow': g = extrude(arrow()); break
    case 'plus': g = extrude(plus()); break
    case 'moon': g = extrude(moon()); break
    case 'bolt': g = extrude(bolt()); break
    case 'teardrop': g = teardrop(); break
    case 'icosphere': g = new THREE.IcosahedronGeometry(0.6, 1); break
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
