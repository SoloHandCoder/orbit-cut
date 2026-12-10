import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, TransformControls, Grid } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useStore } from '../store'
import { evaluateObject } from '../core/evaluate'
import { sampleTrack } from '../core/tracks'
import type { AnimProp } from '../core/types'
import { HELPER_LAYER, meshRefs, sceneCamera, SceneObjects } from './SceneObjects'
import { applyAll } from './registry'
import { ASPECT_RATIO } from './applyTransform'
import { setExportContext } from './exporter'
import { playbackTick } from '../audio/playback'
import { useSettings } from '../appSettings'

const DPR = { full: [1, 2], balanced: [1, 1.25], fast: [0.75, 0.75] } as const

const R2D = 180 / Math.PI
const freeCam = new THREE.PerspectiveCamera(45, 1, 0.05, 2000)
freeCam.position.set(7, 5, 11)
freeCam.layers.enable(HELPER_LAYER)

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

function Gizmo(): JSX.Element | null {
  const selectedId = useStore((s) => s.selectedId)
  const mode = useStore((s) => s.gizmo)
  const view = useStore((s) => s.view)
  const objects = useStore((s) => s.project.objects)
  const isCam = useStore((s) => s.selectedId === s.project.cameraId)
  const moveSnap = useSettings((s) => s.settings.moveSnap)
  const rotateSnap = useSettings((s) => s.settings.rotateSnap)
  const [target, setTarget] = useState<THREE.Object3D | undefined>()
  useEffect(() => {
    // Mesh refs register in child effects; pick them up on the next frame.
    const id = requestAnimationFrame(() => setTarget(selectedId ? meshRefs.get(selectedId) : undefined))
    return () => cancelAnimationFrame(id)
  }, [selectedId, objects])
  if (!target || !selectedId || (view === 'camera' && isCam)) return null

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
    for (const [p, v] of Object.entries(now) as [AnimProp, number][]) {
      const delta = v - r[p]
      if (Math.abs(delta) < 1e-5) continue
      const base = sampleTrack(obj.tracks[p], s.time, obj.base[p])
      s.setProp(selectedId, p, +(base + delta).toFixed(4), false)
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

export function Viewport(): JSX.Element {
  const view = useStore((s) => s.view)
  const aspect = useStore((s) => s.project.aspect)
  const bg = useStore((s) => s.project.background)
  const exporting = useStore((s) => s.exporting)
  const set = useStore((s) => s.set)
  const showGrid = useSettings((s) => s.settings.showGrid)
  const guides = useSettings((s) => s.settings.framingGuides)
  const quality = useSettings((s) => s.settings.previewQuality)
  const wrap = useRef<HTMLDivElement>(null)
  const ratio = ASPECT_RATIO[aspect]
  const style = useMemo(
    () => (view === 'camera' ? { aspectRatio: String(ratio), maxWidth: '100%', maxHeight: '100%', width: ratio >= 1 ? '100%' : 'auto', height: ratio >= 1 ? 'auto' : '100%' } : { width: '100%', height: '100%' }),
    [view, ratio]
  )

  return (
    <div className="viewport" ref={wrap}>
      <div className={`viewport-frame ${view}`} style={style}>
        <Canvas
          flat
          dpr={[...DPR[quality]] as [number, number]}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
          camera={freeCam}
          onPointerMissed={(e) => e.button === 0 && set({ selectedId: null })}
          onCreated={({ raycaster }) => raycaster.layers.enableAll()}
        >
          <color attach="background" args={[bg]} />
          <ambientLight intensity={0.7} />
          <directionalLight position={[5, 8, 6]} intensity={2.2} />
          <directionalLight position={[-6, 3, -4]} intensity={0.6} color="#9db4ff" />
          {view === 'free' && showGrid && (
            <Grid args={[40, 40]} cellSize={0.5} sectionSize={2.5} cellColor="#262a40" sectionColor="#3b4266" fadeDistance={45} infiniteGrid layers={HELPER_LAYER} position={[0, -0.001, 0]} />
          )}
          <SceneObjects showHelpers={view === 'free' && !exporting} />
          {!exporting && <Gizmo />}
          {view === 'free' && <OrbitControls makeDefault enableDamping dampingFactor={0.12} />}
          <CameraSwitch />
          <Driver />
        </Canvas>
        {view === 'camera' && guides && !exporting && (
          <div className="guides" aria-hidden>
            <i className="v1" /><i className="v2" /><i className="h1" /><i className="h2" />
            <b className="safe" />
          </div>
        )}
      </div>
      <div className="viewport-badge">{view === 'camera' ? `Camera view, ${aspect}` : 'Free view'}</div>
    </div>
  )
}
