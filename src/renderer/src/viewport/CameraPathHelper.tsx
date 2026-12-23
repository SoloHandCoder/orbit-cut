import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { TransformControls } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useStore } from '../store'
import { movePathPoint, useFeatures } from '../features'
import { pathAt, pathPolyline } from '../core/camPath'
import type { SceneObject } from '../core/types'

const LAYER = 1
const PATH_COLOR = '#4dd2ff'

/**
 * The camera's path in the free view: the curve, a handle on every point (click one to drag it) and
 * a dot where the camera is at the playhead. Lives on the helper layer, so it never shows in Camera
 * view or in exports.
 */
export function CameraPathHelper({ obj, show }: { obj: SceneObject; show: boolean }): JSX.Element | null {
  const path = obj.camPath!
  const selected = useStore((s) => s.selectedId === obj.id)
  const showPath = useFeatures((s) => s.showPath)
  const active = useFeatures((s) => s.pathPoint)
  const visible = show && (selected || showPath)
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry()
    const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: PATH_COLOR, dashSize: 0.25, gapSize: 0.12, transparent: true, opacity: 0.9 }))
    l.layers.set(LAYER)
    l.frustumCulled = false
    l.raycast = () => {}
    return l
  }, [])
  useEffect(() => {
    const pts = pathPolyline(path, 220).map((p) => new THREE.Vector3(...p))
    line.geometry.setFromPoints(pts)
    line.computeLineDistances()
    ;(line.material as THREE.LineDashedMaterial).opacity = path.enabled ? 0.9 : 0.35
  }, [line, path])
  useEffect(() => () => {
    line.geometry.dispose()
    ;(line.material as THREE.Material).dispose()
  }, [line])

  // Where the camera is on the path right now.
  const dot = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const at = pathAt(path.enabled ? path : { ...path, enabled: true }, useStore.getState().time)
    if (dot.current && at) dot.current.position.set(...at.pos)
  })

  if (!visible) return null
  return (
    <group>
      <primitive object={line} />
      <mesh ref={dot} layers={LAYER} raycast={() => {}}>
        <sphereGeometry args={[0.09, 16, 12]} />
        <meshBasicMaterial color="#ffd24d" />
      </mesh>
      {path.points.map((p, i) => (
        <PathHandle key={i} index={i} pos={p} active={active === i} camId={obj.id} />
      ))}
    </group>
  )
}

function PathHandle({ index, pos, active, camId }: { index: number; pos: [number, number, number]; active: boolean; camId: string }): JSX.Element {
  const [mesh, setMesh] = useState<THREE.Mesh | null>(null)
  const dragging = useRef(false)
  // Follow the stored point, except while the gizmo is moving it.
  useEffect(() => {
    if (mesh && !dragging.current) mesh.position.set(...pos)
  }, [mesh, pos])
  return (
    <>
      <mesh
        ref={setMesh}
        layers={LAYER}
        position={pos}
        onClick={(e) => {
          e.stopPropagation()
          if (e.delta > 4) return
          useStore.getState().set({ selectedId: camId, selectedIds: [camId], selectedClipId: null })
          useFeatures.setState({ pathPoint: active ? null : index })
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[active ? 0.13 : 0.1, 20, 14]} />
        <meshBasicMaterial color={active ? '#ffffff' : index === 0 ? '#7cff6b' : PATH_COLOR} />
      </mesh>
      {active && mesh && (
        <TransformControls
          object={mesh}
          mode="translate"
          size={0.7}
          onMouseDown={() => {
            dragging.current = true
            useStore.getState().beginEdit()
          }}
          onMouseUp={() => {
            dragging.current = false
          }}
          onObjectChange={() => movePathPoint(index, [+mesh.position.x.toFixed(3), +mesh.position.y.toFixed(3), +mesh.position.z.toFixed(3)])}
        />
      )}
    </>
  )
}
