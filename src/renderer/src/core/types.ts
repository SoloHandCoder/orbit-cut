export const ANIM_PROPS = [
  'px', 'py', 'pz', 'rx', 'ry', 'rz', 'sx', 'sy', 'sz', 'opacity', 'fov', 'tx', 'ty', 'tz', 'reveal',
  // Camera effects (post-processing), keyframed like anything else.
  'bloom', 'exposure', 'contrast', 'saturation', 'warmth', 'vignette', 'grain', 'fringe',
  // Added in 0.9: more camera effects.
  'blur', 'glitch', 'scanlines', 'pixelate', 'burn'
] as const
export type AnimProp = (typeof ANIM_PROPS)[number]

export const PROP_LABELS: Record<AnimProp, string> = {
  px: 'Position X', py: 'Position Y', pz: 'Position Z',
  rx: 'Rotation X', ry: 'Rotation Y', rz: 'Rotation Z',
  sx: 'Scale X', sy: 'Scale Y', sz: 'Scale Z',
  opacity: 'Opacity', fov: 'Field of view',
  tx: 'Look at X', ty: 'Look at Y', tz: 'Look at Z',
  reveal: 'Text reveal',
  bloom: 'Bloom', exposure: 'Exposure', contrast: 'Contrast', saturation: 'Saturation', warmth: 'Warmth',
  vignette: 'Vignette', grain: 'Film grain', fringe: 'Color fringe',
  blur: 'Blur', glitch: 'Glitch', scanlines: 'Scanlines', pixelate: 'Pixelate', burn: 'Film burn'
}

/** Effect props: only the camera uses them. */
export const EFFECT_PROPS = ['bloom', 'exposure', 'contrast', 'saturation', 'warmth', 'vignette', 'grain', 'fringe', 'blur', 'glitch', 'scanlines', 'pixelate', 'burn'] as const
export type EffectProp = (typeof EFFECT_PROPS)[number]

export const DEFAULT_VALUES: Record<AnimProp, number> = {
  px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1,
  opacity: 1, fov: 50, tx: 0, ty: 0, tz: 0, reveal: 1,
  bloom: 0, exposure: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 0, grain: 0, fringe: 0,
  blur: 0, glitch: 0, scanlines: 0, pixelate: 0, burn: 0
}

/** Cubic-bezier speed curve, same convention as CSS cubic-bezier(x1,y1,x2,y2). */
export interface Ease { x1: number; y1: number; x2: number; y2: number }

/** A keyframe. `ease` shapes the segment that STARTS at this keyframe. */
export interface Keyframe { id: string; t: number; v: number; ease: Ease }

export type Tracks = Partial<Record<AnimProp, Keyframe[]>>

export const SHAPE_KINDS = [
  'box', 'sphere', 'plane', 'cylinder', 'cone', 'pyramid', 'torus', 'ring', 'disc', 'capsule', 'gem', 'star', 'heart',
  'roundedBox', 'tube', 'hexagon', 'wedge', 'knot', 'spring', 'arrow', 'plus', 'moon', 'bolt', 'teardrop', 'icosphere'
] as const
export type ShapeKind = (typeof SHAPE_KINDS)[number]
export type ObjectKind = ShapeKind | 'image' | 'camera' | 'text' | 'particles' | 'model' | 'video'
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
  /** How Text reveal (and Type on/off) uncovers the text: a letter, a word or a line at a time. */
  revealBy?: RevealBy
  // Added in 0.8.5; missing in older projects means off.
  textCase?: TextCase
  /** A second color: the fill fades from `color` to this one. */
  gradient?: string | null
  gradientDir?: 'down' | 'across'
  shadowColor?: string
  /** 0 = no shadow. */
  shadowOpacity?: number
  shadowBlur?: number
  shadowX?: number
  shadowY?: number
  /** Wrap lines longer than this, in scene units. 0 = never wrap. */
  wrapWidth?: number
  underline?: boolean
  /** Corner roundness of the background box, 0..1. */
  boxRadius?: number
  /** Room around the text inside the background box, as a multiple of the usual. */
  boxPadding?: number
}
export type TextCase = 'none' | 'upper' | 'lower' | 'title'
export type RevealBy = 'letters' | 'words' | 'lines'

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

/** A named script. Scripts belong to the project, not to an object: any block can work on any object. */
export interface Script extends NodeGraph {
  id: string
  name: string
}

export type Vec3 = [number, number, number]

/** A value scripts can keep and change over time. Shared by every script. */
export type VarType = 'number' | 'bool' | 'color' | 'text' | 'vector' | 'object'
export interface Variable {
  id: string
  name: string
  type: VarType
  /**
   * Value at 0s: a number (true/false are 1 or 0), a #rrggbb color, a text, an [x, y, z] position,
   * or an object's id ('' for none).
   */
  initial: number | string | Vec3
}

export type GNodeType =
  // events
  | 'onStart' | 'everyFrame' | 'everySeconds' | 'atTime' | 'whenTrue' | 'onMessage' | 'onBeat'
  // flow
  | 'ifGate' | 'repeat' | 'wait' | 'broadcast' | 'waitUntil' | 'repeatUntil' | 'repeatWhile' | 'repeatFor'
  // variable actions
  | 'setVar' | 'changeVar' | 'toggleVar' | 'shiftColor'
  // object actions
  | 'setVisible' | 'showIf' | 'setColor' | 'setText' | 'setTexture' | 'moveTo' | 'moveBy' | 'turnTo' | 'turnBy'
  | 'setSize' | 'changeSize' | 'setProp' | 'changeProp' | 'offsetProp' | 'startMotion' | 'stopMotion'
  | 'clone' | 'deleteClone' | 'resetObject'
  // values
  | 'getVar' | 'objectRef' | 'lastClone' | 'positionOf' | 'rotationOf' | 'sizeOf' | 'propertyOf' | 'colorOf' | 'textOf'
  | 'isVisible' | 'distance'
  | 'time' | 'frameTime' | 'beatPulse' | 'beatCount' | 'number' | 'add' | 'subtract' | 'multiply' | 'divide' | 'round' | 'abs' | 'min' | 'max'
  | 'clamp' | 'random' | 'sin'
  | 'vector' | 'splitVector'
  | 'bool' | 'compare' | 'and' | 'or' | 'not'
  | 'text' | 'join'
  | 'color' | 'mixColor'
  // waves: values that move over time
  | 'spin' | 'bob' | 'pulse' | 'wobble' | 'orbit' | 'shake' | 'bounce' | 'heartbeat' | 'flicker' | 'sway'
  // only in files from before 0.7, converted on load
  | 'output' | 'colorOut' | 'visibleOut' | 'setColorVar'
  // 0.9 scripting: smooth changes, camera, timers, clones, more math and text, notes and frames
  | 'glideTo' | 'glideTurn' | 'glideSize' | 'glideProp' | 'glideColor' | 'lookAt' | 'cameraLookAt' | 'cameraZoom'
  | 'resetTimer' | 'forEachClone' | 'deleteAllClones'
  | 'stopwatch' | 'lerp' | 'mapRange' | 'ease' | 'progress' | 'oscillate' | 'randomInt' | 'randomChoice' | 'mod'
  | 'formatNumber' | 'textFormat' | 'beatPhase' | 'cloneCount'
  | 'note' | 'frame'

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
  /** Shapes only: a picture from the project (an id in `images`) wrapped around the shape. */
  textureId?: string
  /** How many times the texture repeats across each face; 1 when missing. */
  textureTiles?: number
  /** 3D models: the model file (an id in `models`). */
  modelId?: string
  /** 3D models: which of the file's animations plays ('' or missing: none). */
  modelAnim?: string
  /** 3D models: animation speed, 1 = as made. */
  modelSpeed?: number
  /** Video panels: the video file (an id in `videos`). */
  videoId?: string
  /** Video panels: when on the timeline the video starts playing, in seconds. */
  videoStart?: number
  /** Video panels: start again from the beginning when it ends (otherwise it holds the last frame). */
  videoLoop?: boolean
  /** Video panels: playback speed, 1 = normal. */
  videoSpeed?: number
  visible: boolean
  base: Record<AnimProp, number>
  tracks: Tracks
  /** Only in files from before 0.7: the object's own script. Turned into a project script on load. */
  graph?: NodeGraph
  /** Camera only (0.9): a curved path the camera flies along. Missing = keyframes only. */
  camPath?: CameraPath
  /** Particle emitters (0.9): kind 'particles' with this set emits; without it the object is the star field. */
  emitter?: EmitterSettings
}

/** How the camera aims while it flies a path. */
export type PathLook = 'target' | 'ahead' | 'keys'

/** A smooth curve through `points` that the camera flies along between `start` and `end` seconds. */
export interface CameraPath {
  enabled: boolean
  points: Vec3[]
  start: number
  end: number
  /** Speed along the path over time (same curves as keyframes). */
  ease: Ease
  /** target: keeps an object in the middle; ahead: looks where it is going; keys: the usual Looks at. */
  look: PathLook
  /** The object to look at when `look` is 'target'. */
  lookAtId?: string | null
  /** Back to the first point at the end. */
  closed?: boolean
}

export const EMITTER_PRESETS = ['confetti', 'sparks', 'snow', 'dust', 'bubbles', 'hearts'] as const
export type EmitterPreset = (typeof EMITTER_PRESETS)[number]
export type ParticleShape = 'paper' | 'dot' | 'ring' | 'streak' | 'heart'

/** Everything about a particle emitter. Particles are worked out from time alone, so preview and export match. */
export interface EmitterSettings {
  preset: EmitterPreset
  shape: ParticleShape
  /** New particles per second. */
  rate: number
  /** Particles let out at once at `start`. */
  burst: number
  /** Starting speed, units per second. */
  speed: number
  /** 0 = straight up (along the emitter's Y), 1 = in every direction. */
  spread: number
  /** Pull down per second² (negative floats up). */
  gravity: number
  /** Sideways push per second². */
  wind: number
  /** Slows particles down; 0 = none. */
  drag: number
  /** Seconds each particle lives. */
  lifetime: number
  /** Particle size in scene units. */
  size: number
  /** 0..1: how much sizes differ. */
  sizeVariation: number
  /** Particles pick from these colors. */
  colors: string[]
  /** Width of the area particles start from (a box this wide and deep). */
  area: number
  /** Turning and tumbling, 0..1. */
  spin: number
  /** Side-to-side drift, like snow, 0..1. */
  wobble: number
  /** Glow (adds light) instead of covering what is behind. */
  additive: boolean
  /** When emitting starts and stops, in seconds (end 0 or less = until the end). */
  start: number
  end: number
  seed: number
}

/** The three kinds of file kept in Project files. */
export type AssetKind = 'image' | 'sound' | 'font' | 'model' | 'video'

export interface ImageAsset { id: string; name: string; dataUrl: string; width: number; height: number }
export interface FontAsset { id: string; name: string; dataUrl: string }
export interface SoundAsset {
  id: string; name: string; dataUrl: string; duration: number
  /** Found by beat detection: tempo, and each beat's time in the sound file (seconds). */
  bpm?: number
  beats?: number[]
}
/** A 3D model file (.glb, .gltf with everything inside it, or .obj) and the names of its animations. */
export interface ModelAsset { id: string; name: string; dataUrl: string; animations: string[] }
export interface VideoAsset { id: string; name: string; dataUrl: string; duration: number; width: number; height: number; /** A small still for Project files. */ poster?: string }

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

/** Frame shape as "width:height", e.g. '16:9', '9:16', '1:1', or any custom one like '4:5' or '2.39:1'. */
export type Aspect = string
export const ASPECT_PRESETS = ['16:9', '9:16', '1:1'] as const

/** Width divided by height. Anything unreadable counts as 16:9. */
export function aspectRatio(a: string): number {
  const m = /^\s*(\d+(?:\.\d+)?)\s*[:x×/]\s*(\d+(?:\.\d+)?)\s*$/.exec(a ?? '')
  if (!m) return 16 / 9
  const r = parseFloat(m[1]) / parseFloat(m[2])
  return Number.isFinite(r) && r > 0 ? Math.min(8, Math.max(1 / 8, r)) : 16 / 9
}

/** Tidy a typed shape into "w:h", or null if it isn't one. */
export function parseAspect(text: string): string | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*[:x×/]\s*(\d+(?:\.\d+)?)\s*$/.exec(text)
  if (!m) return null
  const w = parseFloat(m[1]), h = parseFloat(m[2])
  if (!(w > 0 && h > 0) || w / h > 8 || h / w > 8) return null
  return `${+w.toFixed(3)}:${+h.toFixed(3)}`
}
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
  models: Record<string, ModelAsset>
  videos: Record<string, VideoAsset>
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
  /** Scripts (missing in files from before 0.7). */
  scripts?: Script[]
}

/** `color` is set when a script colors the object, `text` when a script changes what a text says. */
export type Resolved = Record<AnimProp, number> & {
  visible: boolean
  color?: string
  text?: string
  /** Set when a script changes the texture: an image id, or '' for none. */
  texture?: string
  textureTiles?: number
}
