import { useCallback, useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { evaluateObject } from '../core/evaluate'
import { isShape, type SceneObject } from '../core/types'
import { DOUBLE_SIDED, shapeGeometry, starfieldGeometry } from './shapes'
import { applyToCamera, applyToMesh } from './applyTransform'
import { appliers } from './registry'
import { getTexture } from './textures'
import { drawText, ensureFont, fontFamily, layoutText, worldSize, type TextLayout } from './textCanvas'
import { revealCount } from '../core/text'

export const HELPER_LAYER = 1

export const meshRefs = new Map<string, THREE.Object3D>()


let starfield: THREE.BufferGeometry | null = null
let starDot: THREE.Texture | null = null
/** Soft round dot, so stars near the camera read as glows rather than squares. */
function starDotTexture(): THREE.Texture {
  if (starDot) return starDot
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.35, 'rgba(255,255,255,0.85)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  starDot = new THREE.CanvasTexture(c)
  starDot.colorSpace = THREE.SRGBColorSpace
  return starDot
}
const noRaycast = (): void => {}
/** Last color applied to each material, so it is only set when it changes. */
const scriptColor = new WeakMap<THREE.Material, string>()

function ObjectMesh({ obj }: { obj: SceneObject }): JSX.Element {
  const ref = useRef<THREE.Mesh>(null)
  const matRef = useRef<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>(null)
  const image = useStore((s) => (obj.imageId ? s.project.images[obj.imageId] : undefined))
  const select = useStore((s) => s.set)

  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    meshRefs.set(obj.id, mesh)
    // React may have just reset the material's color from props; make the applier set it again.
    if (matRef.current) scriptColor.delete(matRef.current)
    appliers.set(obj.id, (t) => {
      const r = evaluateObject(obj, t)
      applyToMesh(mesh, r)
      const m = matRef.current
      if (m) {
        m.opacity = r.opacity
        m.transparent = r.opacity < 1 || obj.kind === 'image'
        m.depthWrite = r.opacity >= 0.999
        // A script color tints images and replaces a shape's own color.
        const want = r.color ?? (obj.kind === 'image' && image ? '#ffffff' : obj.color)
        if (scriptColor.get(m) !== want) {
          m.color.set(want)
          scriptColor.set(m, want)
        }
      }
    })
    appliers.get(obj.id)!(useStore.getState().time)
    return () => {
      appliers.delete(obj.id)
      meshRefs.delete(obj.id)
    }
  }, [obj, image])

  const onClick = (e: { stopPropagation: () => void; delta: number }): void => {
    e.stopPropagation()
    if (e.delta < 4) select({ selectedId: obj.id })
  }

  if (obj.kind === 'particles') {
    starfield ??= starfieldGeometry()
    // Not clickable: it fills the whole view and would swallow clicks meant for other things.
    return (
      <points ref={ref as never} geometry={starfield} raycast={noRaycast}>
        <pointsMaterial ref={matRef as never} color={obj.color} map={starDotTexture()} size={0.16} sizeAttenuation transparent alphaTest={0.01} depthWrite={false} toneMapped={false} />
      </points>
    )
  }

  if (obj.kind === 'image') {
    const tex = image ? getTexture(image.id, image.dataUrl) : null
    return (
      <mesh ref={ref} onClick={onClick}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={matRef as never} map={tex} color={tex ? '#ffffff' : obj.color} side={THREE.DoubleSide} transparent alphaTest={0.01} toneMapped={false} />
      </mesh>
    )
  }
  if (!isShape(obj.kind)) return <group />
  const side = DOUBLE_SIDED.has(obj.kind) ? THREE.DoubleSide : THREE.FrontSide
  const finish = obj.finish ?? 'matte'
  return (
    <mesh ref={ref} geometry={shapeGeometry(obj.kind)} onClick={onClick}>
      {finish === 'glow' || finish === 'wire' ? (
        <meshBasicMaterial key={finish} ref={matRef as never} color={obj.color} wireframe={finish === 'wire'} side={side} toneMapped={false} />
      ) : (
        <meshStandardMaterial
          key="std"
          ref={matRef as never}
          color={obj.color}
          roughness={finish === 'glossy' ? 0.12 : finish === 'metal' ? 0.22 : 0.55}
          metalness={finish === 'metal' ? 1 : 0.05}
          flatShading={obj.kind === 'gem'}
          side={side}
        />
      )}
    </mesh>
  )
}

function TextMesh({ obj }: { obj: SceneObject }): JSX.Element {
  const group = useRef<THREE.Group>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const fonts = useStore((s) => s.project.fonts)
  const select = useStore((s) => s.set)
  const style = obj.text!
  const canvas = useMemo(() => document.createElement('canvas'), [])
  const state = useRef<{ tex: THREE.CanvasTexture | null; layout: TextLayout | null; shown: number; family: string }>({ tex: null, layout: null, shown: -1, family: '' })

  // (Re)layout when the style or fonts change. A new texture is made because its size may change.
  const redraw = useCallback(() => {
    const st = state.current
    const family = fontFamily(style, fonts)
    const layout = layoutText(canvas.getContext('2d')!, style, family)
    const r = evaluateObject(obj, useStore.getState().time).reveal
    drawText(canvas, style, family, r, layout)
    st.tex?.dispose()
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    st.tex = tex
    st.layout = layout
    st.family = family
    st.shown = revealCount(style.content, r)
    if (mat.current) {
      mat.current.map = tex
      mat.current.needsUpdate = true
    }
    const { w, h } = worldSize(layout)
    mesh.current?.scale.set(w, h, 1)
  }, [canvas, fonts, obj, style])

  useEffect(() => {
    redraw()
    let alive = true
    ensureFont(style, fonts).then(() => alive && redraw())
    return () => {
      alive = false
    }
  }, [redraw, style, fonts])

  useEffect(() => () => state.current.tex?.dispose(), [])

  useEffect(() => {
    const g = group.current
    if (!g) return
    meshRefs.set(obj.id, g)
    if (mat.current) scriptColor.delete(mat.current)
    appliers.set(obj.id, (t) => {
      const r = evaluateObject(obj, t)
      applyToMesh(g, r)
      const m = mat.current
      if (m) {
        m.opacity = r.opacity
        // Text is drawn in its own color; a script color tints it.
        const want = r.color ?? '#ffffff'
        if (scriptColor.get(m) !== want) {
          m.color.set(want)
          scriptColor.set(m, want)
        }
      }
      const st = state.current
      const n = revealCount(style.content, r.reveal)
      if (st.layout && n !== st.shown && st.tex) {
        drawText(canvas, style, st.family, r.reveal, st.layout)
        st.tex.needsUpdate = true
        st.shown = n
      }
    })
    appliers.get(obj.id)!(useStore.getState().time)
    return () => {
      appliers.delete(obj.id)
      meshRefs.delete(obj.id)
    }
  }, [obj, style, canvas])

  return (
    <group ref={group} onClick={(e) => { e.stopPropagation(); if (e.delta < 4) select({ selectedId: obj.id }) }}>
      <mesh ref={mesh}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={mat} transparent side={THREE.DoubleSide} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  )
}

/** The scene camera. Exposes itself so the viewport can look through it and the exporter can copy it. */
export const sceneCamera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 1000)

function CameraRig({ obj, showHelper }: { obj: SceneObject; showHelper: boolean }): JSX.Element {
  const helperRef = useRef<THREE.Group>(null)
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3))
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#ffd24d', transparent: true, opacity: 0.45 }))
    l.layers.set(HELPER_LAYER)
    l.frustumCulled = false
    return l
  }, [])
  const lineRef = useRef<THREE.Line>(line)
  const select = useStore((s) => s.set)
  useEffect(() => {
    meshRefs.set(obj.id, helperRef.current!)
    appliers.set(obj.id, (t) => {
      const r = evaluateObject(obj, t)
      applyToCamera(sceneCamera, r)
      const g = helperRef.current
      if (g) {
        g.position.copy(sceneCamera.position)
        g.quaternion.copy(sceneCamera.quaternion)
      }
      const l = lineRef.current
      if (l) {
        const pos = l.geometry.getAttribute('position') as THREE.BufferAttribute
        pos.setXYZ(0, r.px, r.py, r.pz)
        pos.setXYZ(1, r.tx, r.ty, r.tz)
        pos.needsUpdate = true
      }
    })
    appliers.get(obj.id)!(useStore.getState().time)
    return () => {
      appliers.delete(obj.id)
      meshRefs.delete(obj.id)
    }
  }, [obj])
  return (
    <>
      <group ref={helperRef} visible={showHelper} onClick={(e) => { e.stopPropagation(); select({ selectedId: obj.id }) }}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.25]} layers={HELPER_LAYER}>
          <coneGeometry args={[0.28, 0.5, 4, 1, true]} />
          <meshBasicMaterial color="#ffd24d" wireframe />
        </mesh>
        <mesh layers={HELPER_LAYER}>
          <boxGeometry args={[0.3, 0.22, 0.22]} />
          <meshBasicMaterial color="#ffd24d" />
        </mesh>
      </group>
      <primitive object={line} visible={showHelper} />
    </>
  )
}

export function SceneObjects({ showHelpers }: { showHelpers: boolean }): JSX.Element {
  const objects = useStore((s) => s.project.objects)
  const cameraId = useStore((s) => s.project.cameraId)
  return (
    <>
      {objects.map((o) =>
        o.id === cameraId ? <CameraRig key={o.id} obj={o} showHelper={showHelpers} /> : o.kind === 'text' ? <TextMesh key={o.id} obj={o} /> : <ObjectMesh key={o.id} obj={o} />
      )}
    </>
  )
}
