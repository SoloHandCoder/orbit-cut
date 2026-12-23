import { useShallow } from 'zustand/react/shallow'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, TransformControls, Grid } from '@react-three/drei'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import * as THREE from 'three'
import { pickForMenu, selectionOf, useStore } from '../store'
import { evaluateObject } from '../core/evaluate'
import { sampleTrack } from '../core/tracks'
import { aspectRatio, type AnimProp } from '../core/types'
import { HELPER_LAYER, meshRefs, sceneCamera, SceneObjects } from './SceneObjects'
import { Menu, type MenuItem } from '../ui/Menu'
import { objectMenu, sceneMenu } from '../ui/sceneMenus'
import { applyAll } from './registry'
import { setExportContext } from './exporter'
import { fxActive, fxValues, PostFx } from './postfx'
import { backgroundTexture, onBackgroundLoaded } from './background'
import { playbackTick } from '../audio/playback'
import { useSettings } from '../appSettings'
import { fly, FLY_KEYS, flyStep } from './fly'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { useFeatures } from '../features'
import { SafeZoneOverlay } from './SafeZones'

/** Soft studio reflections so glossy and metal shapes have something to reflect. Built locally, no downloads. */
function StudioLight(): null {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.45
    return () => {
      scene.environment = null
      env.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])
  return null
}

const DPR = { full: [1, 2], balanced: [1, 1.25], fast: [0.75, 0.75] } as const

const R2D = 180 / Math.PI
const freeCam = new THREE.PerspectiveCamera(45, 1, 0.05, 2000)
// For tests: where the free view's camera is.
;(window as unknown as { __orbitFreeCam?: () => number[] }).__orbitFreeCam = () => freeCam.position.toArray()
freeCam.position.set(7, 5, 11)
freeCam.layers.enable(HELPER_LAYER)
/** Where the free view's camera is, rounded (for adding it to a camera path). */
export const freeViewPosition = (): [number, number, number] => [+freeCam.position.x.toFixed(3), +freeCam.position.y.toFixed(3), +freeCam.position.z.toFixed(3)]

/**
 * Draws the view. Camera effects show in Camera view; the free view always shows the plain scene.
 * Owning the render (priority 1) means react-three-fiber no longer draws on its own.
 */
function Render(): null {
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const viewport = useThree((s) => s.viewport)
  const fx = useMemo(() => new PostFx(gl), [gl])
  useEffect(() => () => fx.dispose(), [fx])
  useEffect(() => fx.setSize(size.width, size.height, viewport.dpr), [fx, size.width, size.height, viewport.dpr])
  useFrame(({ scene, camera }) => {
    const s = useStore.getState()
    if (s.exporting) return
    const cam = s.view === 'camera' ? s.project.objects.find((o) => o.id === s.project.cameraId) : undefined
    const v = cam ? fxValues(evaluateObject(cam, s.time), s.time) : null
    if (v && fxActive(v)) fx.draw(scene, camera, v)
    else gl.render(scene, camera)
  }, 1)
  return null
}

function Driver(): null {
  useFrame((_, delta) => {
    const s = useStore.getState()
    if (s.exporting) return
    if (s.playing) s.setTime(playbackTick())
    void delta
    applyAll(useStore.getState().time)
  }, -1)
  return null
}

/** Where a screen point lands on the floor (y = 0), or a spot in front of the view if it misses. */
let groundAt: (clientX: number, clientY: number) => { x: number; y: number; z: number } = () => ({ x: 0, y: 0, z: 0 })
/** Id of the visible object under a screen point, if any. */
let pickAt: (clientX: number, clientY: number) => string | null = () => null

function Picker(): null {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    groundAt = (cx, cy) => {
      const r = gl.domElement.getBoundingClientRect()
      const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1)
      const ray = new THREE.Raycaster()
      ray.setFromCamera(ndc, camera)
      const hit = new THREE.Vector3()
      if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit) && hit.distanceTo(ray.ray.origin) < 60) return { x: hit.x, y: 0, z: hit.z }
      const p = ray.ray.at(6, new THREE.Vector3())
      return { x: p.x, y: p.y - 0.5, z: p.z }
    }
    pickAt = (cx, cy) => {
      const r = gl.domElement.getBoundingClientRect()
      const ray = new THREE.Raycaster()
      ray.layers.enableAll()
      ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera)
      const owner = new Map<THREE.Object3D, string>()
      for (const [id, o] of meshRefs) owner.set(o, id)
      const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent))
      for (const hit of ray.intersectObjects([...meshRefs.values()], true)) {
        if (!shown(hit.object)) continue
        for (let o: THREE.Object3D | null = hit.object; o; o = o.parent) {
          const id = owner.get(o)
          if (id) return id
        }
      }
      return null
    }
    // For tests and tools: where an object appears on screen.
    ;(window as unknown as { __orbitScreenOf?: (id: string) => { x: number; y: number } | null }).__orbitScreenOf = (id) => {
      const o = meshRefs.get(id)
      if (!o) return null
      const v = o.getWorldPosition(new THREE.Vector3()).project(camera)
      const r = gl.domElement.getBoundingClientRect()
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }
    }
  }, [camera, gl])
  return null
}

/** F / "Focus": glide the free view so the selected object is centred. */
function FocusOnSelected(): null {
  const nonce = useStore((s) => s.focusNonce)
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  // Only a new request moves the view: the controls are made again on every switch back from
  // Camera view, and that must not jump the view to whatever happens to be selected.
  const seen = useRef(nonce)
  useEffect(() => {
    if (seen.current === nonce) return
    seen.current = nonce
    const id = useStore.getState().selectedId
    const obj = id ? meshRefs.get(id) : undefined
    if (!obj || !controls) return
    const box = new THREE.Box3().setFromObject(obj)
    const center = box.isEmpty() ? obj.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3())
    const size = box.isEmpty() ? 1 : box.getSize(new THREE.Vector3()).length()
    const dir = freeCam.position.clone().sub(controls.target).normalize()
    const toPos = center.clone().add(dir.multiplyScalar(Math.max(2.5, size * 1.6)))
    const fromPos = freeCam.position.clone(), fromT = controls.target.clone()
    const t0 = performance.now()
    let raf = 0
    const step = (): void => {
      const k = Math.min(1, (performance.now() - t0) / 350)
      const e = 1 - (1 - k) ** 3
      freeCam.position.lerpVectors(fromPos, toPos, e)
      controls.target.lerpVectors(fromT, center, e)
      controls.update()
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    if (useStore.getState().view !== 'free') useStore.getState().set({ view: 'free' })
    return () => cancelAnimationFrame(raf)
  }, [nonce, controls])
  return null
}

/** Hold the right mouse button and use WASD (Q/E down/up, Shift faster) to fly the free view. */
function FlyControls(): null {
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null
  const speed = useSettings((s) => s.settings.flySpeed)
  const shift = useRef(false)
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      shift.current = e.shiftKey
      const k = e.key.toLowerCase()
      if (!fly.held || !FLY_KEYS.has(k)) return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      fly.keys.add(k)
      fly.used = true
      e.preventDefault()
    }
    const up = (e: KeyboardEvent): void => {
      shift.current = e.shiftKey
      fly.keys.delete(e.key.toLowerCase())
    }
    const release = (): void => {
      fly.held = false
      fly.keys.clear()
    }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', release)
    const pUp = (e: PointerEvent): void => { if (e.button === 2) release() }
    window.addEventListener('pointerup', pUp)
    return () => {
      window.removeEventListener('pointerup', pUp)
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', release)
    }
  }, [])
  useFrame((_, dt) => {
    if (!controls || fly.keys.size === 0 || !fly.held) return
    const fwd = controls.target.clone().sub(freeCam.position)
    const move = flyStep(fly.keys, fwd, Math.min(dt, 0.1), speed, shift.current)
    freeCam.position.add(move)
    controls.target.add(move)
    controls.update()
  })
  return null
}

/** Frames drawn per second, for Settings > Performance > Show the frame rate. */
const fpsMeter = { frames: 0, since: performance.now(), value: 0 }
function FpsSampler(): null {
  useFrame(() => {
    fpsMeter.frames++
    const now = performance.now()
    if (now - fpsMeter.since >= 500) {
      fpsMeter.value = (fpsMeter.frames * 1000) / (now - fpsMeter.since)
      fpsMeter.frames = 0
      fpsMeter.since = now
    }
  })
  return null
}
function FpsBadge(): JSX.Element {
  const [v, setV] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setV(fpsMeter.value), 500)
    return () => clearInterval(id)
  }, [])
  return <div className="fps-badge" aria-label="Frame rate">{v ? Math.round(v) : '–'} fps</div>
}

function CameraSwitch(): null {
  const view = useStore((s) => s.view)
  const aspect = useStore((s) => s.project.aspect)
  const set = useThree((s) => s.set)
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const cam = view === 'camera' ? sceneCamera : freeCam
    cam.aspect = size.width / Math.max(1, size.height)
    cam.updateProjectionMatrix()
    set({ camera: cam })
  }, [view, size, set, aspect])
  useEffect(() => setExportContext({ gl, scene }), [gl, scene])
  return null
}

/** Outlines every selected object other than the one with the gizmo, so a multi-selection is visible. */
function SelectionBoxes(): JSX.Element | null {
  const ids = useStore(useShallow((s) => selectionOf(s).filter((id) => id !== s.selectedId)))
  const exporting = useStore((s) => s.exporting)
  const helpers = useMemo(
    () =>
      ids.map(() => {
        const h = new THREE.Box3Helper(new THREE.Box3(), new THREE.Color('#9d7bff'))
        h.layers.set(HELPER_LAYER)
        h.raycast = () => {}
        return h
      }),
    [ids]
  )
  useEffect(() => () => helpers.forEach((h) => h.dispose()), [helpers])
  useFrame(() => {
    helpers.forEach((h, i) => {
      const m = meshRefs.get(ids[i])
      h.visible = !!m && m.visible
      if (m) h.box.setFromObject(m)
    })
  })
  if (!ids.length || exporting) return null
  return <>{helpers.map((h, i) => <primitive key={ids[i]} object={h} />)}</>
}

function Gizmo(): JSX.Element | null {
  const selectedId = useStore((s) => s.selectedId)
  const mode = useStore((s) => s.gizmo)
  const view = useStore((s) => s.view)
  const objects = useStore((s) => s.project.objects)
  const isCam = useStore((s) => s.selectedId === s.project.cameraId)
  const camOnPath = useStore((s) => s.selectedId === s.project.cameraId && !!s.project.objects.find((o) => o.id === s.project.cameraId)?.camPath?.enabled)
  const editingPath = useFeatures((s) => s.pathPoint !== null)
  const moveSnap = useSettings((s) => s.settings.moveSnap)
  const rotateSnap = useSettings((s) => s.settings.rotateSnap)
  const [target, setTarget] = useState<THREE.Object3D | undefined>()
  useEffect(() => {
    // Mesh refs register in child effects; pick them up on the next frame.
    const id = requestAnimationFrame(() => setTarget(selectedId ? meshRefs.get(selectedId) : undefined))
    return () => cancelAnimationFrame(id)
  }, [selectedId, objects])
  if (!target || !selectedId || (view === 'camera' && isCam)) return null
  // A camera on a path is placed by the path; its points have their own handles.
  if (isCam && (camOnPath || editingPath)) return null
  // Until the new mesh is picked up, don't hold on to one that may have just been removed.
  if (meshRefs.get(selectedId) !== target || !target.parent) return null

  const onChange = (): void => {
    const s = useStore.getState()
    const obj = s.project.objects.find((o) => o.id === selectedId)
    const mesh = meshRefs.get(selectedId)
    if (!obj || !mesh) return
    const r = evaluateObject(obj, s.time)
    const now: Partial<Record<AnimProp, number>> =
      obj.kind === 'camera'
        ? { px: mesh.position.x, py: mesh.position.y, pz: mesh.position.z }
        : {
            px: mesh.position.x, py: mesh.position.y, pz: mesh.position.z,
            rx: mesh.rotation.x * R2D, ry: mesh.rotation.y * R2D, rz: mesh.rotation.z * R2D,
            sx: mesh.scale.x, sy: mesh.scale.y, sz: mesh.scale.z
          }
    // Everything else that is selected moves, turns or grows by the same amount.
    const others = selectionOf(s).filter((id) => id !== selectedId && id !== s.project.cameraId)
    for (const [p, v] of Object.entries(now) as [AnimProp, number][]) {
      const delta = v - r[p]
      if (Math.abs(delta) < 1e-5) continue
      const base = sampleTrack(obj.tracks[p], s.time, obj.base[p])
      s.setProp(selectedId, p, +(base + delta).toFixed(4), false)
      for (const id of others) {
        const o = useStore.getState().project.objects.find((x) => x.id === id)
        if (!o) continue
        const ob = sampleTrack(o.tracks[p], s.time, o.base[p])
        // Scale grows in proportion, so small and big things stay in step.
        const next = p[0] === 's' && Math.abs(r[p]) > 1e-6 ? ob * (v / r[p]) : ob + delta
        useStore.getState().setProp(id, p, +next.toFixed(4), false)
      }
    }
  }

  return (
    <TransformControls
      object={target}
      mode={isCam ? 'translate' : mode}
      size={0.8}
      translationSnap={moveSnap > 0 ? moveSnap : null}
      rotationSnap={rotateSnap > 0 ? (rotateSnap * Math.PI) / 180 : null}
      scaleSnap={moveSnap > 0 ? moveSnap : null}
      onMouseDown={() => useStore.getState().beginEdit()}
      onObjectChange={onChange}
    />
  )
}

/** Background color, or the background picture composed for this view's shape. */
function SceneBackground(): JSX.Element | null {
  const bg = useStore((s) => s.project.background)
  const imageId = useStore((s) => s.project.backgroundImageId)
  const asset = useStore((s) => (s.project.backgroundImageId ? s.project.images[s.project.backgroundImageId] : undefined))
  const fit = useStore((s) => s.project.backgroundFit)
  const dim = useStore((s) => s.project.backgroundDim)
  const { scene, size, invalidate } = useThree()
  const [loaded, bump] = useReducer((x: number) => x + 1, 0)
  useEffect(() => onBackgroundLoaded(bump), [])
  useEffect(() => {
    const tex = backgroundTexture(useStore.getState().project, size.width / Math.max(1, size.height))
    scene.background = tex ?? new THREE.Color(bg)
    invalidate()
  }, [bg, imageId, asset, fit, dim, size.width, size.height, loaded, scene, invalidate])
  return null
}

export function Viewport(): JSX.Element {
  const view = useStore((s) => s.view)
  const aspect = useStore((s) => s.project.aspect)
  const exporting = useStore((s) => s.exporting)
  const set = useStore((s) => s.set)
  const showGrid = useSettings((s) => s.settings.showGrid)
  const guides = useSettings((s) => s.settings.framingGuides)
  const quality = useSettings((s) => s.settings.previewQuality)
  const showFps = useSettings((s) => s.settings.showFps)
  const wrap = useRef<HTMLDivElement>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const rightDown = useRef<{ x: number; y: number } | null>(null)
  const ratio = aspectRatio(aspect)
  const style = useMemo(
    () => (view === 'camera' ? { aspectRatio: String(ratio), maxWidth: '100%', maxHeight: '100%', width: ratio >= 1 ? '100%' : 'auto', height: ratio >= 1 ? 'auto' : '100%' } : { width: '100%', height: '100%' }),
    [view, ratio]
  )

  return (
    <div
      className="viewport"
      ref={wrap}
      onPointerDownCapture={(e) => {
        if (e.button === 2) {
          rightDown.current = { x: e.clientX, y: e.clientY }
          fly.held = useStore.getState().view === 'free'
          fly.used = false
        }
      }}
      onPointerUpCapture={(e) => {
        // Right-drag pans the view, so the menu opens on release, and only if the mouse barely moved.
        // (The native contextmenu event fires on press on macOS and Linux, too early to tell.)
        const d = rightDown.current
        if (e.button !== 2 || !d) return
        rightDown.current = null
        fly.held = false
        fly.keys.clear()
        if (fly.used) return
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4 || exporting) return
        const id = pickAt(e.clientX, e.clientY)
        if (id) pickForMenu(id)
        setMenu({ x: e.clientX, y: e.clientY, items: id ? objectMenu(id) : sceneMenu(groundAt(e.clientX, e.clientY)) })
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className={`viewport-frame ${view}`} style={style}>
        <Canvas
          flat
          dpr={[...DPR[quality]] as [number, number]}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
          camera={freeCam}
          onPointerMissed={(e) => e.button === 0 && set({ selectedId: null })}
          onCreated={({ raycaster }) => raycaster.layers.enableAll()}
        >
          <SceneBackground />
          <ambientLight intensity={0.7} />
          <directionalLight position={[5, 8, 6]} intensity={2.2} />
          <directionalLight position={[-6, 3, -4]} intensity={0.6} color="#9db4ff" />
          {view === 'free' && showGrid && (
            <Grid args={[40, 40]} cellSize={0.5} sectionSize={2.5} cellColor="#262a40" sectionColor="#3b4266" fadeDistance={45} infiniteGrid layers={HELPER_LAYER} position={[0, -0.001, 0]} />
          )}
          <SceneObjects showHelpers={view === 'free' && !exporting} />
          {!exporting && <Gizmo />}
          {view === 'free' && <SelectionBoxes />}
          {view === 'free' && <OrbitControls makeDefault enableDamping dampingFactor={0.12} />}
          <StudioLight />
          <Picker />
          <FocusOnSelected />
          {showFps && <FpsSampler />}
          {view === 'free' && <FlyControls />}
          <CameraSwitch />
          <Driver />
          <Render />
        </Canvas>
        {view === 'camera' && guides && !exporting && (
          <div className="guides" aria-hidden>
            <i className="v1" /><i className="v2" /><i className="h1" /><i className="h2" />
            <b className="safe" />
          </div>
        )}
        {view === 'camera' && !exporting && <SafeZoneOverlay />}
      </div>
      {showFps && !exporting && <FpsBadge />}
      {menu && <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
      <div className="viewport-badge">{view === 'camera' ? `Camera view, ${aspect}` : 'Free view'}</div>
    </div>
  )
}
