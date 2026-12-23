import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { pickWith, useStore } from '../store'
import { evaluateObject } from '../core/evaluate'
import { capacity, emptyFrame, particlesAt } from '../core/particles'
import type { ParticleShape, SceneObject } from '../core/types'
import { applyToMesh } from './applyTransform'
import { appliers } from './registry'

/** Which picture each particle is drawn as, in the shader. */
const SHAPE_ID: Record<ParticleShape, number> = { paper: 0, dot: 1, ring: 2, streak: 3, heart: 4 }

const vertexShader = /* glsl */ `
  attribute vec3 iPos;
  attribute vec3 iVel;
  attribute vec3 iColor;
  attribute float iSize;
  attribute float iAlpha;
  attribute float iAngle;
  attribute float iTumble;
  uniform float uShape;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vShade;
  void main() {
    vUv = position.xy + 0.5;
    vColor = iColor;
    vAlpha = iAlpha * uOpacity;
    vShade = 0.55 + 0.45 * abs(iTumble);
    vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
    // Particles grow with the emitter's scale but always face the camera.
    float sc = length(modelViewMatrix[0].xyz);
    vec2 q = position.xy;
    float ang = iAngle;
    if (uShape > 2.5 && uShape < 3.5) {
      // Sparks stretch along the way they move on screen.
      vec3 vv = mat3(modelViewMatrix) * iVel;
      float sp = length(vv.xy);
      ang = atan(vv.y, vv.x);
      q.x *= 1.0 + min(sp * 0.35, 7.0);
    } else if (uShape < 0.5) {
      // Paper confetti flips over as it falls.
      q.x *= iTumble;
      q.y *= 0.62;
    }
    float c = cos(ang), s = sin(ang);
    q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    mv.xy += q * iSize * sc;
    gl_Position = projectionMatrix * mv;
  }`

const fragmentShader = /* glsl */ `
  uniform float uShape;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vShade;
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float a = 1.0;
    vec3 col = vColor;
    if (uShape < 0.5) {
      col *= vShade;
    } else if (uShape < 1.5) {
      a = smoothstep(1.0, 0.15, r);
    } else if (uShape < 2.5) {
      // A bubble: a bright rim, a faint inside and a little highlight.
      a = smoothstep(1.0, 0.86, r) * (0.25 + 0.75 * smoothstep(0.55, 0.92, r));
      a += smoothstep(0.22, 0.0, length(p - vec2(-0.17, 0.17))) * 0.9;
    } else if (uShape < 3.5) {
      a = smoothstep(1.0, 0.0, r) * smoothstep(1.0, 0.4, abs(p.y) * 2.0);
    } else {
      // A heart, from a distance function.
      vec2 h = vec2(p.x * 2.2, (p.y + 0.06) * 2.2);
      h.y -= sqrt(abs(h.x)) * 0.5;
      float d = length(h) - 0.62;
      a = smoothstep(0.04, -0.04, d);
    }
    a *= vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
    #include <colorspace_fragment>
  }`

/** A particle emitter: an instanced quad per particle, posed from time alone every frame. */
export function EmitterMesh({ obj, cloneId, helperLayer, refs }: { obj: SceneObject; cloneId?: string; helperLayer: number; refs: Map<string, THREE.Object3D> }): JSX.Element {
  const id = cloneId ?? obj.id
  const group = useRef<THREE.Group>(null)
  const e = obj.emitter!
  const cap = capacity(e)
  const built = useMemo(() => {
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    const frame = emptyFrame(cap)
    const colors = new Float32Array(cap * 3)
    const attr = (name: string, arr: Float32Array, size: number): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(arr, size)
      a.setUsage(THREE.DynamicDrawUsage)
      geo.setAttribute(name, a)
      return a
    }
    const attrs = [attr('iPos', frame.pos, 3), attr('iVel', frame.vel, 3), attr('iColor', colors, 3), attr('iSize', frame.size, 1), attr('iAlpha', frame.alpha, 1), attr('iAngle', frame.angle, 1), attr('iTumble', frame.tumble, 1)]
    geo.instanceCount = 0
    const mat = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uShape: { value: 0 }, uOpacity: { value: 1 } }
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.raycast = () => {}
    return { geo, mat, mesh, frame, colors, attrs }
  }, [cap])
  useEffect(() => () => {
    built.geo.dispose()
    built.mat.dispose()
  }, [built])

  useEffect(() => {
    const g = group.current
    if (!g) return
    const { mat, geo, frame, colors, attrs } = built
    mat.uniforms.uShape.value = SHAPE_ID[e.shape] ?? 1
    mat.blending = e.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    mat.needsUpdate = true
    refs.set(id, g)
    const palette = e.colors.map((c) => new THREE.Color(c))
    let tint: { hex: string; c: THREE.Color } | null = null
    appliers.set(id, (t) => {
      const r = evaluateObject(obj, t, id)
      applyToMesh(g, r)
      mat.uniforms.uOpacity.value = r.opacity
      if (!r.visible) return
      particlesAt(e, t, useStore.getState().project.duration, frame)
      if (r.color && tint?.hex !== r.color) tint = { hex: r.color, c: new THREE.Color(r.color) }
      for (let i = 0; i < frame.count; i++) {
        const c = r.color && tint ? tint.c : palette[frame.color[i]] ?? palette[0]
        colors[i * 3] = c.r
        colors[i * 3 + 1] = c.g
        colors[i * 3 + 2] = c.b
      }
      for (const a of attrs) a.needsUpdate = true
      geo.instanceCount = frame.count
    })
    appliers.get(id)!(useStore.getState().time)
    return () => {
      appliers.delete(id)
      refs.delete(id)
    }
  }, [obj, e, built, id, refs])

  // A small marker, only in the free view, so the emitter can be clicked, moved and aimed.
  const area = Math.min(e.area, 16)
  return (
    <group ref={group} onClick={(ev) => { ev.stopPropagation(); if (ev.delta < 4) pickWith(obj.id, ev.nativeEvent) }}>
      <primitive object={built.mesh} />
      <mesh layers={helperLayer}>
        <octahedronGeometry args={[0.16, 0]} />
        <meshBasicMaterial color="#ffd24d" wireframe />
      </mesh>
      <mesh layers={helperLayer} position={[0, 0.32, 0]}>
        <coneGeometry args={[0.06, 0.2, 8]} />
        <meshBasicMaterial color="#ffd24d" />
      </mesh>
      {area > 0.45 && (
        <mesh layers={helperLayer} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[area, area]} />
          <meshBasicMaterial color="#ffd24d" wireframe transparent opacity={0.3} />
        </mesh>
      )}
    </group>
  )
}

