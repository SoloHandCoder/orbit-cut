export const ANIM_PROPS = [
  'px', 'py', 'pz', 'rx', 'ry', 'rz', 'sx', 'sy', 'sz', 'opacity', 'fov', 'tx', 'ty', 'tz'
] as const
export type AnimProp = (typeof ANIM_PROPS)[number]

export const PROP_LABELS: Record<AnimProp, string> = {
  px: 'Position X', py: 'Position Y', pz: 'Position Z',
  rx: 'Rotation X', ry: 'Rotation Y', rz: 'Rotation Z',
  sx: 'Scale X', sy: 'Scale Y', sz: 'Scale Z',
  opacity: 'Opacity', fov: 'Field of view',
  tx: 'Look at X', ty: 'Look at Y', tz: 'Look at Z'
}

export const DEFAULT_VALUES: Record<AnimProp, number> = {
  px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1,
  opacity: 1, fov: 50, tx: 0, ty: 0, tz: 0
}

/** Cubic-bezier speed curve, same convention as CSS cubic-bezier(x1,y1,x2,y2). */
export interface Ease { x1: number; y1: number; x2: number; y2: number }

/** A keyframe. `ease` shapes the segment that STARTS at this keyframe. */
export interface Keyframe { id: string; t: number; v: number; ease: Ease }

export type Tracks = Partial<Record<AnimProp, Keyframe[]>>

export type ObjectKind = 'image' | 'box' | 'sphere' | 'plane' | 'camera'

export interface GNode {
  id: string
  type: GNodeType
  position: { x: number; y: number }
  data: Record<string, number | string>
}
export interface GEdge {
  id: string
  source: string
  sourceHandle?: string | null
  target: string
  targetHandle?: string | null
}
export interface NodeGraph { nodes: GNode[]; edges: GEdge[] }

export type GNodeType =
  | 'time' | 'number' | 'add' | 'multiply' | 'sin'
  | 'spin' | 'bob' | 'pulse' | 'wobble' | 'orbit' | 'output'

export type OutputTarget = AnimProp | 'scale'

export interface SceneObject {
  id: string
  name: string
  kind: ObjectKind
  imageId?: string
  color: string
  visible: boolean
  base: Record<AnimProp, number>
  tracks: Tracks
  graph: NodeGraph
}

export interface ImageAsset { id: string; name: string; dataUrl: string; width: number; height: number }

export type Aspect = '16:9' | '9:16' | '1:1'

export interface Project {
  version: 1
  name: string
  duration: number
  fps: number
  aspect: Aspect
  background: string
  images: Record<string, ImageAsset>
  objects: SceneObject[]
  cameraId: string
}

export type Resolved = Record<AnimProp, number> & { visible: boolean }
