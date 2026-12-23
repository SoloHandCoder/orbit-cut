import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { pickWith, useStore } from '../store'
import { evaluateObject } from '../core/evaluate'
import { clonesUpTo } from '../core/sim'
import { isShape, type Resolved, type SceneObject } from '../core/types'
import { DOUBLE_SIDED, shapeGeometry, starfieldGeometry } from './shapes'
import { applyToCamera, applyToMesh } from './applyTransform'
import { appliers } from './registry'
import { getTexture, getTiledTexture } from './textures'
import { drawText, ensureFont, fontFamily, layoutText, worldSize, type TextLayout } from './textCanvas'
import { revealCount } from '../core/text'
import { instantiate, loadModel, poseModel, type ModelInstance } from './models'
import { dropPlayer, exportSeekers, getPlayer, seekExactly, videoTime } from './videos'
import { EmitterMesh } from './Emitter'
import { CameraPathHelper } from './CameraPathHelper'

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

/**
 * The picture on a shape (its texture) or on an image panel. A script's Set texture overrides it;
 * an empty id takes the texture off (an image panel then keeps its own picture).
 */
function applyTexture(m: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial, obj: SceneObject, r: Resolved): void {
  const images = useStore.getState().project.images
  const scripted = r.texture !== undefined
  const own = obj.kind === 'image' ? obj.imageId : obj.textureId
  let id = scripted ? r.texture : own
  if (obj.kind === 'image' && !id) id = own
  const tiles = scripted ? r.textureTiles ?? 1 : obj.textureTiles ?? 1
  const img = id ? images[id] : undefined
  const map = !img ? null : obj.kind === 'image' ? getTexture(img.id, img.dataUrl) : getTiledTexture(img.id, img.dataUrl, tiles)
  if (m.map !== map) {
    m.map = map
    m.needsUpdate = true
  }
}

/** `cloneId` draws a copy made by a script, posed from that copy's own script state. */
function ObjectMesh({ obj, cloneId }: { obj: SceneObject; cloneId?: string }): JSX.Element {
  const id = cloneId ?? obj.id
  const ref = useRef<THREE.Mesh>(null)
  const matRef = useRef<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>(null)
  const image = useStore((s) => (obj.imageId ? s.project.images[obj.imageId] : undefined))

  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    meshRefs.set(id, mesh)
    // React may have just reset the material's color from props; make the applier set it again.
    if (matRef.current) scriptColor.delete(matRef.current)
    appliers.set(id, (t) => {
      const r = evaluateObject(obj, t, id)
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
        if (obj.kind !== 'particles') applyTexture(m, obj, r)
      }
    })
    appliers.get(id)!(useStore.getState().time)
    return () => {
      appliers.delete(id)
      meshRefs.delete(id)
    }
  }, [obj, image, id])

  const onClick = (e: { stopPropagation: () => void; delta: number; nativeEvent?: MouseEvent }): void => {
    e.stopPropagation()
    if (e.delta < 4) pickWith(obj.id, e.nativeEvent)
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

/** A 3D model from Project files. Each copy gets its own animation player. */
function ModelMesh({ obj, cloneId }: { obj: SceneObject; cloneId?: string }): JSX.Element {
  const id = cloneId ?? obj.id
  const group = useRef<THREE.Group>(null)
  const asset = useStore((s) => (obj.modelId ? s.project.models[obj.modelId] : undefined))
  const [inst, setInst] = useState<ModelInstance | null>(null)
  useEffect(() => {
    let alive = true
    setInst(null)
    if (asset) loadModel(asset.id, asset.dataUrl).then((m) => alive && setInst(instantiate(m)), () => {})
    return () => {
      alive = false
    }
  }, [asset])
  useEffect(() => {
    const g = group.current
    if (!g) return
    meshRefs.set(id, g)
    appliers.set(id, (t) => {
      const r = evaluateObject(obj, t, id)
      applyToMesh(g, r)
      if (inst) poseModel(inst, t, obj.modelAnim ?? '', obj.modelSpeed ?? 1, r.color ?? obj.color, r.opacity)
    })
    appliers.get(id)!(useStore.getState().time)
    return () => {
      appliers.delete(id)
      meshRefs.delete(id)
    }
  }, [obj, inst, id])
  return (
    <group ref={group} onClick={(e) => { e.stopPropagation(); if (e.delta < 4) pickWith(obj.id, e.nativeEvent) }}>
      {inst ? <primitive object={inst.root} /> : (
        // Shown while the file loads, or if it can't be read.
        <mesh><boxGeometry args={[1, 1, 1]} /><meshBasicMaterial color="#5b5f78" wireframe /></mesh>
      )}
    </group>
  )
}

/** A video on a flat panel. Plays along with the timeline; exports seek to every frame exactly. */
function VideoMesh({ obj, cloneId }: { obj: SceneObject; cloneId?: string }): JSX.Element {
  const id = cloneId ?? obj.id
  const ref = useRef<THREE.Mesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const asset = useStore((s) => (obj.videoId ? s.project.videos[obj.videoId] : undefined))
  const player = useMemo(() => (asset ? getPlayer(`${id}:${asset.id}`, asset) : null), [asset, id])
  useEffect(() => () => {
    if (asset) dropPlayer(`${id}:${asset.id}`)
  }, [asset, id])
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    meshRefs.set(id, mesh)
    if (player && asset) exportSeekers.set(id, (t) => seekExactly(player, videoTime(obj, asset.duration, t)))
    appliers.set(id, (t) => {
      const r = evaluateObject(obj, t, id)
      applyToMesh(mesh, r)
      const m = mat.current
      if (m) {
        m.opacity = r.opacity
        m.color.set(r.color ?? '#ffffff')
      }
      if (!player || !asset) return
      const s = useStore.getState()
      if (s.exporting) return
      const el = player.el
      const want = videoTime(obj, asset.duration, t)
      const live = s.playing && t >= (obj.videoStart ?? 0)
      if (live) {
        el.playbackRate = obj.videoSpeed ?? 1
        el.loop = obj.videoLoop ?? true
        if (el.paused) {
          el.currentTime = want
          void el.play().catch(() => {})
        } else if (Math.abs(el.currentTime - want) > 0.25 && Math.abs(el.currentTime - want) < asset.duration - 0.25) el.currentTime = want
      } else {
        if (!el.paused) el.pause()
        if (Math.abs(el.currentTime - want) > 0.02 && !el.seeking) el.currentTime = want
      }
    })
    appliers.get(id)!(useStore.getState().time)
    return () => {
      appliers.delete(id)
      meshRefs.delete(id)
      exportSeekers.delete(id)
    }
  }, [obj, id, player, asset])
  return (
    <mesh ref={ref} onClick={(e) => { e.stopPropagation(); if (e.delta < 4) pickWith(obj.id, e.nativeEvent) }}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial ref={mat} map={player?.tex ?? null} color={player ? '#ffffff' : '#20222c'} side={THREE.DoubleSide} transparent toneMapped={false} />
    </mesh>
  )
}

function TextMesh({ obj, cloneId }: { obj: SceneObject; cloneId?: string }): JSX.Element {
  const id = cloneId ?? obj.id
  const group = useRef<THREE.Group>(null)
  const mesh = useRef<THREE.Mesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  const fonts = useStore((s) => s.project.fonts)
  const style = obj.text!
  const canvas = useMemo(() => document.createElement('canvas'), [])
  const state = useRef<{ tex: THREE.CanvasTexture | null; layout: TextLayout | null; shown: number; family: string; content: string }>({ tex: null, layout: null, shown: -1, family: '', content: '' })

  // (Re)layout when the style or fonts change. A new texture is made because its size may change.
  // A script's Set text replaces the words; everything else about the style stays.
  const redraw = useCallback((content?: string) => {
    const st = state.current
    const r0 = evaluateObject(obj, useStore.getState().time, id)
    const words = content ?? r0.text ?? style.content
    const shown = { ...style, content: words }
    const family = fontFamily(shown, fonts)
    const layout = layoutText(canvas.getContext('2d')!, shown, family)
    const r = r0.reveal
    drawText(canvas, shown, family, r, layout)
    st.content = words
    st.tex?.dispose()
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 8
    st.tex = tex
    st.layout = layout
    st.family = family
    st.shown = revealCount(words, r, style.revealBy)
    if (mat.current) {
      mat.current.map = tex
      mat.current.needsUpdate = true
    }
    const { w, h } = worldSize(layout)
    mesh.current?.scale.set(w, h, 1)
  }, [canvas, fonts, obj, style, id])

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
    meshRefs.set(id, g)
    if (mat.current) scriptColor.delete(mat.current)
    appliers.set(id, (t) => {
      const r = evaluateObject(obj, t, id)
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
      const words = r.text ?? style.content
      if (words !== st.content) {
        redraw(words)
        return
      }
      const n = revealCount(words, r.reveal, style.revealBy)
      if (st.layout && n !== st.shown && st.tex) {
        drawText(canvas, { ...style, content: words }, st.family, r.reveal, st.layout)
        st.tex.needsUpdate = true
        st.shown = n
      }
    })
    appliers.get(id)!(useStore.getState().time)
    return () => {
      appliers.delete(id)
      meshRefs.delete(id)
    }
  }, [obj, style, canvas, id, redraw])

  return (
    <group ref={group} onClick={(e) => { e.stopPropagation(); if (e.delta < 4) pickWith(obj.id, e.nativeEvent) }}>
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
      <group ref={helperRef} visible={showHelper} onClick={(e) => { e.stopPropagation(); pickWith(obj.id, e.nativeEvent) }}>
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
      {obj.camPath && <CameraPathHelper obj={obj} show={showHelper} />}
    </>
  )
}

/**
 * Copies made by Clone blocks. A mesh is kept ready for every copy the scripts make up to the end of
 * the video (or the playhead, if later), so exporting never has to wait for new meshes; copies that
 * don't exist yet, or were deleted, are hidden.
 */
function useClones(): { id: string; of: string }[] {
  const project = useStore((s) => s.project)
  const horizon = useStore((s) => Math.max(s.project.duration, Math.ceil(s.time)))
  return useMemo(() => {
    if (!(project.scripts ?? []).some((x) => !x.disabled && x.nodes.some((n) => n.type === 'clone'))) return []
    return clonesUpTo(horizon).slice()
  }, [project, horizon])
}

function Thing({ obj, cloneId }: { obj: SceneObject; cloneId?: string }): JSX.Element {
  if (obj.kind === 'text') return <TextMesh obj={obj} cloneId={cloneId} />
  if (obj.kind === 'model') return <ModelMesh obj={obj} cloneId={cloneId} />
  if (obj.kind === 'video') return <VideoMesh obj={obj} cloneId={cloneId} />
  if (obj.kind === 'particles' && obj.emitter) return <EmitterMesh obj={obj} cloneId={cloneId} helperLayer={HELPER_LAYER} refs={meshRefs} />
  return <ObjectMesh obj={obj} cloneId={cloneId} />
}

export function SceneObjects({ showHelpers }: { showHelpers: boolean }): JSX.Element {
  const objects = useStore((s) => s.project.objects)
  const images = useStore((s) => s.project.images)
  // Load every picture up front, so a script can switch textures without a blank frame (also in exports).
  useEffect(() => {
    for (const img of Object.values(images)) getTexture(img.id, img.dataUrl)
  }, [images])
  const cameraId = useStore((s) => s.project.cameraId)
  const clones = useClones()
  const byId = new Map(objects.map((o) => [o.id, o]))
  return (
    <>
      {objects.map((o) =>
        o.id === cameraId ? <CameraRig key={o.id} obj={o} showHelper={showHelpers} /> : <Thing key={o.id} obj={o} />
      )}
      {clones.map((c) => {
        const o = byId.get(c.of)
        if (!o || o.id === cameraId) return null
        return <Thing key={c.id} obj={o} cloneId={c.id} />
      })}
    </>
  )
}
