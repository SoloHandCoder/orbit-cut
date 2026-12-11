export const ANIM_PROPS = [
  'px', 'py', 'pz', 'rx', 'ry', 'rz', 'sx', 'sy', 'sz', 'opacity', 'fov', 'tx', 'ty', 'tz', 'reveal'
] as const
export type AnimProp = (typeof ANIM_PROPS)[number]

export const PROP_LABELS: Record<AnimProp, string> = {
  px: 'Position X', py: 'Position Y', pz: 'Position Z',
  rx: 'Rotation X', ry: 'Rotation Y', rz: 'Rotation Z',
  sx: 'Scale X', sy: 'Scale Y', sz: 'Scale Z',
  opacity: 'Opacity', fov: 'Field of view',
  tx: 'Look at X', ty: 'Look at Y', tz: 'Look at Z',
  reveal: 'Text reveal'
}

export const DEFAULT_VALUES: Record<AnimProp, number> = {
  px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1,
  opacity: 1, fov: 50, tx: 0, ty: 0, tz: 0, reveal: 1
}

/** Cubic-bezier speed curve, same convention as CSS cubic-bezier(x1,y1,x2,y2). */
export interface Ease { x1: number; y1: number; x2: number; y2: number }

/** A keyframe. `ease` shapes the segment that STARTS at this keyframe. */
export interface Keyframe { id: string; t: number; v: number; ease: Ease }

export type Tracks = Partial<Record<AnimProp, Keyframe[]>>

export const SHAPE_KINDS = [
  'box', 'sphere', 'plane', 'cylinder', 'cone', 'pyramid', 'torus', 'ring', 'disc', 'capsule', 'gem', 'star', 'heart'
] as const
export type ShapeKind = (typeof SHAPE_KINDS)[number]
export type ObjectKind = ShapeKind | 'image' | 'camera' | 'text' | 'particles'
export const isShape = (k: ObjectKind): k is ShapeKind => (SHAPE_KINDS as readonly string[]).includes(k)

/** How a shape's surface looks. */
export type Finish = 'matte' | 'glossy' | 'metal' | 'glow' | 'wire'

export interface TextStyle {
  content: string
  /** A system font family name, or the id of an imported font (see Project.fonts). */
  font: string
  weight: number
  italic: boolean
  color: string
  align: 'left' | 'center' | 'right'
  /** Line height as a multiple of the font size. */
  lineHeight: number
  letterSpacing: number
  outlineColor: string
  outlineWidth: number
  background: string
  backgroundOpacity: number
}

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
export interface NodeGraph {
  nodes: GNode[]
  edges: GEdge[]
  /** Switched off in the scripting window: the blocks stay but do nothing. */
  disabled?: boolean
}

/** A value a script can keep and change over time. Shared by every object's script. */
export type VarType = 'number' | 'bool' | 'color'
export interface Variable {
  id: string
  name: string
  type: VarType
  /** Value at 0s: a number (bools are 0 or 1) or a #rrggbb color. */
  initial: number | string
}

export type GNodeType =
  | 'time' | 'number' | 'add' | 'multiply' | 'sin'
  | 'spin' | 'bob' | 'pulse' | 'wobble' | 'orbit' | 'output'
  | 'shake' | 'bounce' | 'heartbeat' | 'flicker' | 'sway'
  // events
  | 'onStart' | 'everyFrame' | 'everySeconds' | 'atTime' | 'whenTrue'
  // actions
  | 'setVar' | 'changeVar' | 'toggleVar' | 'setColorVar' | 'shiftColor' | 'setVisible' | 'ifGate' | 'repeat'
  // values and logic
  | 'getVar' | 'bool' | 'compare' | 'and' | 'or' | 'not' | 'subtract' | 'divide' | 'random' | 'color' | 'mixColor'
  // results
  | 'colorOut' | 'visibleOut'

export type OutputTarget = AnimProp | 'scale'

export interface SceneObject {
  id: string
  name: string
  kind: ObjectKind
  imageId?: string
  text?: TextStyle
  color: string
  /** Shapes only; matte when missing. */
  finish?: Finish
  visible: boolean
  base: Record<AnimProp, number>
  tracks: Tracks
  graph: NodeGraph
}

export interface ImageAsset { id: string; name: string; dataUrl: string; width: number; height: number }
export interface FontAsset { id: string; name: string; dataUrl: string }
export interface SoundAsset { id: string; name: string; dataUrl: string; duration: number }

/** A piece of a sound placed on the timeline. All times in seconds. */
export interface AudioClip {
  id: string
  soundId: string
  /** Where the clip begins on the timeline. */
  start: number
  /** How far into the sound file the clip begins (trim from the front). */
  offset: number
  /** How long the clip plays. */
  length: number
  /** 1 = original loudness. */
  volume: number
  fadeIn: number
  fadeOut: number
  muted: boolean
}

export type Aspect = '16:9' | '9:16' | '1:1'
export type BackgroundFit = 'fill' | 'fit' | 'stretch'

export interface Project {
  version: 1
  name: string
  duration: number
  fps: number
  aspect: Aspect
  background: string
  images: Record<string, ImageAsset>
  fonts: Record<string, FontAsset>
  sounds: Record<string, SoundAsset>
  clips: AudioClip[]
  objects: SceneObject[]
  cameraId: string
  /** A picture behind everything (an id in `images`); the background color shows around it. */
  backgroundImageId?: string
  /** fill: covers the frame, cropping; fit: shows the whole picture; stretch: fills it exactly. */
  backgroundFit?: BackgroundFit
  /** 0 = as is, 1 = black. */
  backgroundDim?: number
  /** Script variables (missing in files from before 0.6). */
  variables?: Variable[]
}

/** `color` is set when a script colors the object. */
export type Resolved = Record<AnimProp, number> & { visible: boolean; color?: string }
