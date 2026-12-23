import { mixColors } from './color'
import { ANIM_PROPS, EFFECT_PROPS, PROP_LABELS, type GNode, type GNodeType, type NodeGraph, type Resolved, type VarType, type Vec3 } from './types'

/** What a block is for. Decides its look and its palette group. */
export type NodeKind = 'event' | 'action' | 'object' | 'logic' | 'variable' | 'motion' | 'math' | 'text' | 'camera' | 'note'

/** What a wire carries. `any` takes everything. */
export type PortType = 'number' | 'bool' | 'color' | 'text' | 'vector' | 'object' | 'any'

/**
 * One row of a block. With `type` it is a value input: a wire, a variable or the inline field feeds it.
 * With `field` it is a plain choice that can't be wired (a variable picker, a property, a mode…).
 */
export interface Row {
  id: string
  label: string
  type?: PortType
  field?: 'var' | 'prop' | 'select' | 'number' | 'text' | 'image'
  options?: [string, string][]
  def?: number | string
  unit?: string
}

export interface NodeSpec {
  label: string
  kind: NodeKind
  help: string
  rows: Row[]
  outputs: { id: string; label: string; type: PortType }[]
  /** Has a "run" arrow in: wired from an event or from the block before it. */
  flowIn?: boolean
  /** Arrows out: what to do next. */
  flowOuts?: { id: string; label: string }[]
  /** Which variables the `var` field may pick. */
  varTypes?: VarType[]
  /** Hidden from the palette and the search (old blocks that are converted on load, notes and frames). */
  hidden?: boolean
  /** Its object input is for a camera: new blocks start with the project's camera picked. */
  camera?: boolean
  /** Not a block: a sticky note or a frame around blocks. Never runs. */
  decor?: boolean
}

const THEN = [{ id: 'then', label: 'Then' }]
const OBJ: Row = { id: 'obj', label: 'Object', type: 'object', def: '' }
const PER: Row = { id: 'per', label: 'How', field: 'select', options: [['once', 'All at once'], ['second', 'Per second']], def: 'once' }
export const PROP_OPTIONS: [string, string][] = [['scale', 'Size (all axes)'], ...ANIM_PROPS.map((p): [string, string] => [p, (EFFECT_PROPS as readonly string[]).includes(p) ? `${PROP_LABELS[p]} (camera)` : PROP_LABELS[p]])]
export const MOTIONS: [string, string][] = [
  ['spin', 'Spin'], ['bob', 'Float up & down'], ['pulse', 'Pulse size'], ['wobble', 'Wobble'], ['orbit', 'Orbit in a circle'],
  ['shake', 'Shake'], ['bounce', 'Bounce'], ['heartbeat', 'Heartbeat'], ['flicker', 'Flicker'], ['sway', 'Sway']
]
export type MotionKind = 'spin' | 'bob' | 'pulse' | 'wobble' | 'orbit' | 'shake' | 'bounce' | 'heartbeat' | 'flicker' | 'sway'
/** How a smooth change speeds up and slows down. */
export const EASES: [string, string][] = [
  ['smooth', 'Smooth'], ['linear', 'Steady'], ['in', 'Speed up'], ['out', 'Slow down'], ['back', 'Overshoot'], ['bounce', 'Bounce'], ['elastic', 'Springy']
]
const EASE: Row = { id: 'ease', label: 'Feel', field: 'select', options: EASES, def: 'smooth' }
const CAM: Row = { id: 'obj', label: 'Camera', type: 'object', def: '' }
const SECS = (def = 1): Row => ({ id: 'seconds', label: 'Over', type: 'number', def, unit: 's' })
const LOOP_OUTS = [{ id: 'loop', label: 'Each time' }, { id: 'then', label: 'Then' }]

const ev = (label: string, help: string, rows: Row[] = []): NodeSpec => ({ label, kind: 'event', help, rows, outputs: [], flowOuts: THEN })
const act = (kind: NodeKind, label: string, help: string, rows: Row[], extra: Partial<NodeSpec> = {}): NodeSpec =>
  ({ label, kind, help, rows, outputs: [], flowIn: true, flowOuts: THEN, ...extra })
const val = (kind: NodeKind, label: string, help: string, rows: Row[], out: PortType, extra: Partial<NodeSpec> = {}): NodeSpec =>
  ({ label, kind, help, rows, outputs: [{ id: 'out', label: '', type: out }], ...extra })
const wave = (label: string, help: string, rows: Row[], outputs: NodeSpec['outputs'] = [{ id: 'out', label: '', type: 'number' }]): NodeSpec =>
  ({ label, kind: 'motion', help, rows: [{ id: 't', label: 'Time', type: 'number' }, ...rows], outputs })
const n = (id: string, label: string, def = 0, unit?: string): Row => ({ id, label, type: 'number', def, unit })

export const NODE_SPECS: Record<GNodeType, NodeSpec> = {
  // ---- Events: start a chain of actions.
  onStart: ev('On start', 'Runs once, at 0s'),
  everyFrame: ev('Every frame', 'Runs on every frame of the video'),
  onBeat: ev('On beat', 'Runs on the beat of the music on the timeline (beats are found automatically when you add a song)', [n('every', 'Every', 1, 'beats')]),
  everySeconds: ev('Every few seconds', 'Runs again and again, this many seconds apart', [n('seconds', 'Every', 1, 's')]),
  atTime: ev('At time', 'Runs once, when the video reaches this time', [n('time', 'At', 2, 's')]),
  whenTrue: ev('When it becomes true', 'Runs each time the check switches from false to true', [{ id: 'cond', label: 'Check', type: 'bool' }]),
  onMessage: ev('When I get a message', 'Runs when a Send message block sends this message', [{ id: 'message', label: 'Message', field: 'text', def: 'go' }]),

  // ---- Flow
  ifGate: act('logic', 'If', 'Goes one way when the check is true, the other when it is false',
    [{ id: 'cond', label: 'Check', type: 'bool', def: 1 }], { flowOuts: [{ id: 'true', label: 'If true' }, { id: 'false', label: 'If false' }] }),
  repeat: act('logic', 'Repeat', 'Runs the "Each time" arrow this many times, then carries on',
    [n('times', 'Times', 3)], { flowOuts: [{ id: 'loop', label: 'Each time' }, { id: 'then', label: 'Then' }] }),
  wait: act('logic', 'Wait', 'Waits, then carries on with the next block', [n('seconds', 'For', 1, 's')]),
  waitUntil: act('logic', 'Wait until', 'Waits until the check is true, then carries on. Checks again on every frame',
    [{ id: 'cond', label: 'Check', type: 'bool', def: 0 }]),
  repeatUntil: act('logic', 'Repeat until', 'Runs the "Each time" arrow once every frame until the check is true, then carries on',
    [{ id: 'cond', label: 'Until', type: 'bool', def: 0 }], { flowOuts: [{ id: 'loop', label: 'Each time' }, { id: 'then', label: 'Then' }] }),
  repeatWhile: act('logic', 'Repeat while', 'Runs the "Each time" arrow once every frame while the check is true, then carries on',
    [{ id: 'cond', label: 'While', type: 'bool', def: 1 }], { flowOuts: [{ id: 'loop', label: 'Each time' }, { id: 'then', label: 'Then' }] }),
  repeatFor: act('logic', 'Repeat for', 'Runs the "Each time" arrow once every frame for this long, then carries on',
    [n('seconds', 'For', 2, 's')], { flowOuts: [{ id: 'loop', label: 'Each time' }, { id: 'then', label: 'Then' }] }),
  broadcast: act('logic', 'Send message', 'Starts every "When I get a message" block with the same message', [{ id: 'message', label: 'Message', field: 'text', def: 'go' }]),

  // ---- Variables
  setVar: act('variable', 'Set variable', 'Gives a variable a new value', [{ id: 'var', label: 'Variable', field: 'var' }, { id: 'value', label: 'To', type: 'any', def: 0 }]),
  changeVar: act('variable', 'Change variable by', 'Adds to a number or position (a minus number takes away), or adds to the end of a text',
    [{ id: 'var', label: 'Variable', field: 'var' }, { id: 'by', label: 'By', type: 'any', def: 1 }], { varTypes: ['number', 'vector', 'text'] }),
  toggleVar: act('variable', 'Flip true/false', 'Turns true into false and false into true', [{ id: 'var', label: 'Variable', field: 'var' }], { varTypes: ['bool'] }),
  shiftColor: act('variable', 'Shift color', 'Turns a color variable around the color wheel, and lighter or darker',
    [{ id: 'var', label: 'Variable', field: 'var' }, n('hue', 'Hue turn', 30, '°'), n('light', 'Lighter', 0, '%')], { varTypes: ['color'] }),

  // ---- Objects
  setVisible: act('object', 'Show / hide', 'Turns an object on or off in the video',
    [OBJ, { id: 'mode', label: 'Do', field: 'select', options: [['hide', 'Hide'], ['show', 'Show'], ['toggle', 'Switch']], def: 'hide' }]),
  showIf: act('object', 'Show if', 'Shows the object when the check is true, hides it when false', [OBJ, { id: 'show', label: 'Show', type: 'bool', def: 1 }]),
  setColor: act('object', 'Set color', 'Colors an object (tints pictures and text)', [OBJ, { id: 'color', label: 'Color', type: 'color', def: '#ff5fa2' }]),
  setTexture: act('object', 'Set texture', 'Wraps a picture from Project files around a shape, or swaps an image panel\'s picture. "No texture" takes it off',
    [OBJ, { id: 'image', label: 'Picture', field: 'image', def: '' }, n('tiles', 'Tiles', 1, '×')]),
  setText: act('object', 'Set text', 'Changes what a text object says. Numbers and other values are written out', [OBJ, { id: 'text', label: 'Text', type: 'any', def: 'Hello' }]),
  moveTo: act('object', 'Move to', 'Puts an object at a position', [OBJ, { id: 'to', label: 'Position', type: 'vector', def: '0,0,0' }]),
  moveBy: act('object', 'Move by', 'Moves an object by an amount. Per second moves it smoothly when run every frame',
    [OBJ, { id: 'by', label: 'By', type: 'vector', def: '0,0.5,0' }, PER]),
  turnTo: act('object', 'Turn to', 'Sets an object\'s rotation, in degrees', [OBJ, { id: 'to', label: 'Rotation', type: 'vector', def: '0,0,0', unit: '°' }]),
  turnBy: act('object', 'Turn by', 'Turns an object by some degrees. Per second turns it smoothly when run every frame',
    [OBJ, { id: 'by', label: 'By', type: 'vector', def: '0,90,0', unit: '°' }, PER]),
  setSize: act('object', 'Set size', 'Sets an object\'s size (1 = normal)', [OBJ, n('size', 'Size', 1)]),
  changeSize: act('object', 'Change size by', 'Grows an object (a minus number shrinks it)', [OBJ, n('by', 'By', 0.1), PER]),
  setProp: act('object', 'Set property', 'Sets any property, like opacity or field of view', [OBJ, { id: 'prop', label: 'Property', field: 'prop', def: 'opacity' }, n('value', 'To', 1)]),
  changeProp: act('object', 'Change property by', 'Adds to any property', [OBJ, { id: 'prop', label: 'Property', field: 'prop', def: 'ry' }, n('by', 'By', 10), PER]),
  offsetProp: act('object', 'Offset property', 'Adds a value on top of the keyframes, replacing the last offset. Run it every frame to follow a wave',
    [OBJ, { id: 'prop', label: 'Property', field: 'prop', def: 'ry' }, n('value', 'By', 0)]),
  startMotion: act('object', 'Start motion', 'Starts a motion that keeps going on its own: spin, float, pulse…',
    [OBJ, { id: 'motion', label: 'Motion', field: 'select', options: MOTIONS, def: 'spin' }, n('amount', 'Amount', 1, '×'), n('speed', 'Speed', 1, '×')]),
  stopMotion: act('object', 'Stop motions', 'Stops every motion started on an object', [OBJ]),
  clone: act('object', 'Clone', 'Makes a copy of an object, in the same place. Wire Clone out to move or change the copy',
    [OBJ], { outputs: [{ id: 'clone', label: 'Clone', type: 'object' }] }),
  deleteClone: act('object', 'Delete clone', 'Removes a copy made by Clone (the original stays)', [OBJ]),
  resetObject: act('object', 'Reset object', 'Undoes every change scripts made to an object, back to its keyframes', [OBJ]),

  // ---- Values: variables and objects
  getVar: val('variable', 'Variable', 'The value a variable has right now', [{ id: 'var', label: 'Variable', field: 'var' }], 'any'),
  objectRef: val('object', 'Object', 'One of your objects, to wire into object inputs', [OBJ], 'object'),
  lastClone: val('object', 'Last clone', 'The newest copy made by any Clone block', [], 'object'),
  positionOf: { label: 'Position of', kind: 'object', help: 'Where an object is right now', rows: [OBJ],
    outputs: [{ id: 'out', label: 'Position', type: 'vector' }, { id: 'x', label: 'X', type: 'number' }, { id: 'y', label: 'Y', type: 'number' }, { id: 'z', label: 'Z', type: 'number' }] },
  rotationOf: val('object', 'Rotation of', 'An object\'s rotation right now, in degrees', [OBJ], 'vector'),
  sizeOf: val('object', 'Size of', 'An object\'s size right now (1 = normal)', [OBJ], 'number'),
  propertyOf: val('object', 'Property of', 'Any property of an object right now', [OBJ, { id: 'prop', label: 'Property', field: 'prop', def: 'opacity' }], 'number'),
  colorOf: val('object', 'Color of', 'An object\'s color right now', [OBJ], 'color'),
  textOf: val('text', 'Text of', 'What a text object says right now', [OBJ], 'text'),
  isVisible: val('logic', 'Is showing', 'True while an object is shown', [OBJ], 'bool'),
  distance: val('math', 'Distance', 'How far apart two positions are', [{ id: 'a', label: 'A', type: 'vector', def: '0,0,0' }, { id: 'b', label: 'B', type: 'vector', def: '0,0,0' }], 'number'),

  // ---- Math
  beatPulse: val('math', 'Beat pulse', 'Jumps to Amount on each beat of the music, then fades back to 0', [n('amount', 'Amount', 1), n('fade', 'Fade', 0.25, 's')], 'number'),
  beatCount: val('math', 'Beats so far', 'How many beats of the music have passed', [], 'number'),
  time: val('math', 'Time', 'The current time in seconds', [], 'number'),
  frameTime: val('math', 'Frame length', 'Seconds per frame (1 ÷ frame rate)', [], 'number'),
  number: val('math', 'Number', 'A fixed number', [{ id: 'value', label: 'Value', field: 'number', def: 1 }], 'number'),
  add: val('math', 'Add', 'A + B (works on positions too)', [{ id: 'a', label: 'A', type: 'any', def: 0 }, { id: 'b', label: 'B', type: 'any', def: 0 }], 'any'),
  subtract: val('math', 'Subtract', 'A − B', [{ id: 'a', label: 'A', type: 'any', def: 0 }, { id: 'b', label: 'B', type: 'any', def: 0 }], 'any'),
  multiply: val('math', 'Multiply', 'A × B', [{ id: 'a', label: 'A', type: 'any', def: 1 }, { id: 'b', label: 'B', type: 'any', def: 1 }], 'any'),
  divide: val('math', 'Divide', 'A ÷ B (0 when B is 0)', [{ id: 'a', label: 'A', type: 'any', def: 1 }, { id: 'b', label: 'B', type: 'any', def: 1 }], 'any'),
  round: val('math', 'Round', 'To the nearest whole number, or to some decimals', [n('in', 'Value', 0), n('decimals', 'Decimals', 0)], 'number'),
  abs: val('math', 'Without minus', 'The number without its minus sign', [n('in', 'Value', 0)], 'number'),
  min: val('math', 'Smaller of', 'The smaller of two numbers', [n('a', 'A', 0), n('b', 'B', 0)], 'number'),
  max: val('math', 'Bigger of', 'The bigger of two numbers', [n('a', 'A', 0), n('b', 'B', 0)], 'number'),
  clamp: val('math', 'Keep between', 'Keeps a number between a lowest and a highest value', [n('in', 'Value', 0), n('lo', 'Lowest', 0), n('hi', 'Highest', 1)], 'number'),
  random: val('math', 'Random', 'A new random number each frame, the same in every export', [n('min', 'From', 0), n('max', 'To', 1)], 'number'),
  sin: wave('Wave', 'Goes smoothly up and down: size · sin(2π · speed · time)', [n('amp', 'Size', 1), n('freq', 'Speed', 1, '/s')]),
  vector: val('math', 'Position (x, y, z)', 'Puts three numbers together into a position', [n('x', 'X', 0), n('y', 'Y', 0), n('z', 'Z', 0)], 'vector'),
  splitVector: { label: 'Split position', kind: 'math', help: 'Takes a position apart into X, Y and Z', rows: [{ id: 'in', label: 'Position', type: 'vector', def: '0,0,0' }],
    outputs: [{ id: 'x', label: 'X', type: 'number' }, { id: 'y', label: 'Y', type: 'number' }, { id: 'z', label: 'Z', type: 'number' }] },

  // ---- Logic
  bool: val('logic', 'True / false', 'A fixed true or false', [{ id: 'on', label: 'Value', type: 'bool', def: 1 }], 'bool'),
  compare: val('logic', 'Compare', 'True when the comparison holds (texts can be compared with = and ≠)',
    [{ id: 'a', label: 'A', type: 'any', def: 0 }, { id: 'op', label: 'Is', field: 'select', options: ['>', '<', '=', '≥', '≤', '≠'].map((o): [string, string] => [o, o]), def: '>' }, { id: 'b', label: 'B', type: 'any', def: 0 }], 'bool'),
  and: val('logic', 'And', 'True when both are true', [{ id: 'a', label: 'A', type: 'bool', def: 1 }, { id: 'b', label: 'B', type: 'bool', def: 1 }], 'bool'),
  or: val('logic', 'Or', 'True when either is true', [{ id: 'a', label: 'A', type: 'bool', def: 0 }, { id: 'b', label: 'B', type: 'bool', def: 0 }], 'bool'),
  not: val('logic', 'Not', 'Turns true into false and back', [{ id: 'in', label: 'In', type: 'bool', def: 0 }], 'bool'),

  // ---- Text and color
  text: val('text', 'Text', 'A fixed text', [{ id: 'value', label: 'Text', type: 'text', def: 'Hello' }], 'text'),
  join: val('text', 'Join', 'Puts two values together into one text, like "Score: " and a number', [{ id: 'a', label: 'A', type: 'any', def: 'Score: ' }, { id: 'b', label: 'B', type: 'any', def: '' }], 'text'),
  color: val('math', 'Color', 'A fixed color', [{ id: 'color', label: 'Color', type: 'color', def: '#ff5fa2' }], 'color'),
  mixColor: val('math', 'Mix colors', 'Blends two colors (0 = first, 1 = second)',
    [{ id: 'a', label: 'A', type: 'color', def: '#5ad7ff' }, { id: 'b', label: 'B', type: 'color', def: '#ff5fa2' }, n('amount', 'Amount', 0.5)], 'color'),

  // ---- Waves: numbers that move over time. Plug them into Offset property, run every frame.
  spin: wave('Spin wave', 'Counts up steadily: speed degrees per second', [n('speed', 'Speed', 90, '°/s')]),
  bob: wave('Float wave', 'Gentle up-down', [n('amp', 'Size', 0.3), n('freq', 'Speed', 0.5, '/s')]),
  pulse: wave('Pulse wave', 'Breathing in and out', [n('amount', 'Amount', 0.1), n('freq', 'Speed', 1, '/s')]),
  wobble: wave('Wobble wave', 'Irregular back and forth', [n('amp', 'Size', 8, '°'), n('freq', 'Speed', 1.5, '/s')]),
  orbit: wave('Orbit wave', 'Goes round in a circle', [n('radius', 'Radius', 2), n('speed', 'Speed', 30, '°/s')], [{ id: 'x', label: 'X', type: 'number' }, { id: 'z', label: 'Z', type: 'number' }]),
  shake: wave('Shake wave', 'Jittery, like a handheld camera', [n('amount', 'Amount', 0.08), n('speed', 'Speed', 12)], [{ id: 'x', label: 'X', type: 'number' }, { id: 'y', label: 'Y', type: 'number' }]),
  bounce: wave('Bounce wave', 'Hops up and lands, over and over', [n('height', 'Height', 0.6), n('freq', 'Speed', 1.2, '/s')]),
  heartbeat: wave('Heartbeat wave', 'A double thump at a beat', [n('amount', 'Amount', 0.15), n('bpm', 'Beats/min', 70)]),
  flicker: wave('Flicker wave', 'Drops out now and then, like a faulty neon sign', [n('amount', 'Amount', 0.8), n('speed', 'Speed', 6)]),
  sway: wave('Sway wave', 'Slow side-to-side', [n('amp', 'Size', 10, '°'), n('freq', 'Speed', 0.4, '/s')]),

  // ---- Smooth changes: glide over some seconds, then carry on.
  glideTo: act('object', 'Glide to', 'Moves smoothly to a position over some seconds, then carries on',
    [OBJ, { id: 'to', label: 'Position', type: 'vector', def: '0,1,0' }, SECS(), EASE]),
  glideTurn: act('object', 'Glide turn to', 'Turns smoothly to a rotation (degrees) over some seconds, then carries on',
    [OBJ, { id: 'to', label: 'Rotation', type: 'vector', def: '0,180,0', unit: '°' }, SECS(), EASE]),
  glideSize: act('object', 'Glide size to', 'Grows or shrinks smoothly to a size (1 = normal), then carries on',
    [OBJ, n('size', 'Size', 1.5), SECS(0.6), EASE]),
  glideProp: act('object', 'Glide property', 'Changes any property smoothly, like fading opacity to 0, then carries on',
    [OBJ, { id: 'prop', label: 'Property', field: 'prop', def: 'opacity' }, n('value', 'To', 0), SECS(), EASE]),
  glideColor: act('object', 'Fade color to', 'Blends an object\'s color smoothly into another one, then carries on',
    [OBJ, { id: 'color', label: 'Color', type: 'color', def: '#5ad7ff' }, SECS(), EASE]),
  lookAt: act('object', 'Face toward', 'Turns an object so its front faces a position. Run it every frame to keep facing a moving thing',
    [OBJ, { id: 'at', label: 'Position', type: 'vector', def: '0,0,5' }, { id: 'how', label: 'Turn', field: 'select', options: [['all', 'Fully'], ['side', 'Only sideways']], def: 'all' }]),
  cameraLookAt: act('camera', 'Point camera at', 'Aims the camera at a position. Wire in Position of to follow an object',
    [CAM, { id: 'at', label: 'Position', type: 'vector', def: '0,0,0' }], { camera: true }),
  cameraZoom: act('camera', 'Zoom camera', 'Changes the camera\'s field of view smoothly (smaller zooms in), then carries on. 0s is instant',
    [CAM, n('fov', 'Field of view', 30, '°'), SECS(2), EASE], { camera: true }),

  // ---- Timers and clones
  resetTimer: act('logic', 'Reset stopwatch', 'Starts a stopwatch again from 0. Stopwatch blocks with the same name read it',
    [{ id: 'name', label: 'Name', field: 'text', def: 'stopwatch' }]),
  stopwatch: val('math', 'Stopwatch', 'Seconds since Reset stopwatch last ran with this name (since 0s before that)',
    [{ id: 'name', label: 'Name', field: 'text', def: 'stopwatch' }], 'number'),
  forEachClone: act('object', 'For each clone', 'Runs "Each time" once for every copy of the object that exists now. Clone and Number tell you which',
    [{ ...OBJ, label: 'Of' }], { flowOuts: LOOP_OUTS, outputs: [{ id: 'clone', label: 'Clone', type: 'object' }, { id: 'index', label: 'Number', type: 'number' }] }),
  deleteAllClones: act('object', 'Delete all clones', 'Removes every copy of the object (the original stays)', [OBJ]),
  cloneCount: val('object', 'Number of clones', 'How many copies of the object exist right now', [OBJ], 'number'),

  // ---- More values
  lerp: val('math', 'Blend', 'Between A and B: 0 gives A, 1 gives B, 0.5 halfway (works on positions too)',
    [{ id: 'a', label: 'A', type: 'any', def: 0 }, { id: 'b', label: 'B', type: 'any', def: 10 }, n('amount', 'Amount', 0.5)], 'any'),
  mapRange: val('math', 'Map range', 'Turns a number from one range into another, like 0…1 into 0…360',
    [n('in', 'Value', 0.5), n('fromLo', 'From low', 0), n('fromHi', 'From high', 1), n('toLo', 'To low', 0), n('toHi', 'To high', 10),
      { id: 'clamp', label: 'Stay inside', field: 'select', options: [['1', 'Yes'], ['0', 'No']], def: '1' }], 'number'),
  ease: val('math', 'Ease', 'Shapes a 0…1 number so it starts or ends gently, overshoots or bounces', [n('in', 'Value', 0.5), EASE], 'number'),
  progress: val('math', 'Progress', 'Goes from 0 to 1 over some seconds, starting at a time. Plug it into Blend for any smooth change',
    [n('start', 'Start at', 0, 's'), n('length', 'Takes', 2, 's'), EASE], 'number'),
  oscillate: val('motion', 'Back and forth', 'Goes from one number to another and back, again and again', [n('from', 'From', 0), n('to', 'To', 1), n('seconds', 'Each way', 1, 's'),
    { id: 'style', label: 'Style', field: 'select', options: [['smooth', 'Smooth'], ['straight', 'Straight']], def: 'smooth' }], 'number'),
  randomInt: val('math', 'Random whole number', 'A random whole number from one number to another, like a dice roll. New each frame',
    [n('min', 'From', 1), n('max', 'To', 6)], 'number'),
  randomChoice: val('math', 'Pick at random', 'One of A, B or C, picked at random each frame (empty ones are skipped)',
    [{ id: 'a', label: 'A', type: 'any', def: 'Yes' }, { id: 'b', label: 'B', type: 'any', def: 'No' }, { id: 'c', label: 'C', type: 'any', def: '' }], 'any'),
  mod: val('math', 'Remainder', 'What is left after dividing A by B: counting 0, 1, 2, 0, 1, 2… with B = 3', [n('a', 'A', 7), n('b', 'B', 3)], 'number'),
  beatPhase: val('math', 'Beat progress', 'Goes from 0 to 1 between one beat of the music and the next', [], 'number'),
  formatNumber: val('text', 'Format number', 'Writes a number out neatly: with decimals, leading zeros (007), as a time (1:05) or a percent',
    [n('in', 'Number', 7), { id: 'style', label: 'Style', field: 'select', options: [['decimals', 'Decimals'], ['zeros', 'Leading zeros'], ['time', 'Time m:ss'], ['percent', 'Percent']], def: 'decimals' },
      n('digits', 'Digits', 0)], 'text'),
  textFormat: val('text', 'Fill in text', 'A text with gaps: {a} and {b} are replaced by the values wired in',
    [{ id: 'template', label: 'Text', field: 'text', def: 'Score: {a}' }, { id: 'a', label: 'A', type: 'any', def: 0 }, { id: 'b', label: 'B', type: 'any', def: '' }], 'text'),

  // ---- Not blocks: notes and frames on the canvas.
  note: { label: 'Note', kind: 'note', help: 'A sticky note for explaining a script', rows: [], outputs: [], hidden: true, decor: true },
  frame: { label: 'Frame', kind: 'note', help: 'A titled box to group blocks. Moving it moves the blocks inside', rows: [], outputs: [], hidden: true, decor: true },

  // ---- Old blocks, converted when an old project is opened.
  output: { label: 'Output', kind: 'object', help: '', rows: [{ id: 'value', label: 'Value', type: 'number' }], outputs: [], hidden: true },
  colorOut: { label: 'Set color', kind: 'object', help: '', rows: [{ id: 'color', label: 'Color', type: 'color' }], outputs: [], hidden: true },
  visibleOut: { label: 'Show when', kind: 'object', help: '', rows: [{ id: 'cond', label: 'Check', type: 'bool' }], outputs: [], hidden: true },
  setColorVar: { label: 'Set color variable', kind: 'variable', help: '', rows: [{ id: 'color', label: 'Color', type: 'color' }], outputs: [], flowIn: true, flowOuts: THEN, hidden: true }
}

export const NODE_GROUPS: { title: string; types: GNodeType[] }[] = [
  { title: 'Events', types: ['onStart', 'everyFrame', 'everySeconds', 'atTime', 'onBeat', 'whenTrue', 'onMessage'] },
  { title: 'Flow', types: ['wait', 'waitUntil', 'ifGate', 'repeat', 'repeatUntil', 'repeatWhile', 'repeatFor', 'broadcast', 'resetTimer'] },
  { title: 'Move and change objects', types: ['moveTo', 'moveBy', 'turnTo', 'turnBy', 'lookAt', 'setSize', 'changeSize', 'setVisible', 'showIf', 'setColor', 'setTexture', 'setText', 'startMotion', 'stopMotion', 'setProp', 'changeProp', 'offsetProp', 'resetObject'] },
  { title: 'Smooth changes', types: ['glideTo', 'glideTurn', 'glideSize', 'glideProp', 'glideColor', 'progress', 'ease', 'lerp'] },
  { title: 'Camera', types: ['cameraLookAt', 'cameraZoom'] },
  { title: 'Clones', types: ['clone', 'deleteClone', 'deleteAllClones', 'forEachClone', 'lastClone', 'cloneCount'] },
  { title: 'Variables', types: ['getVar', 'setVar', 'changeVar', 'toggleVar', 'shiftColor'] },
  { title: 'Objects', types: ['objectRef', 'positionOf', 'rotationOf', 'sizeOf', 'propertyOf', 'colorOf', 'textOf', 'isVisible'] },
  { title: 'Logic', types: ['compare', 'and', 'or', 'not', 'bool'] },
  { title: 'Math', types: ['number', 'add', 'subtract', 'multiply', 'divide', 'mod', 'round', 'abs', 'min', 'max', 'clamp', 'mapRange', 'random', 'randomInt', 'randomChoice', 'time', 'stopwatch', 'frameTime', 'beatPulse', 'beatPhase', 'beatCount', 'distance', 'vector', 'splitVector'] },
  { title: 'Text and color', types: ['text', 'join', 'textFormat', 'formatNumber', 'color', 'mixColor'] },
  { title: 'Waves', types: ['sin', 'oscillate', 'spin', 'bob', 'pulse', 'wobble', 'orbit', 'shake', 'bounce', 'heartbeat', 'flicker', 'sway'] }
]

export const isFlowHandle = (type: GNodeType, handle: string | null | undefined, side: 'source' | 'target'): boolean => {
  const spec = NODE_SPECS[type]
  if (!spec) return false
  return side === 'source' ? !!spec.flowOuts?.some((f) => f.id === handle) : !!spec.flowIn && handle === 'run'
}

/** The value type of a block's input or output handle. */
export function portType(type: GNodeType, handle: string | null | undefined, side: 'source' | 'target'): PortType | null {
  const spec = NODE_SPECS[type]
  if (!spec) return null
  if (side === 'source') return spec.outputs.find((o) => o.id === handle)?.type ?? null
  return spec.rows.find((r) => r.id === handle && r.type)?.type ?? null
}

/** Whether a wire may carry a value of type `from` into an input of type `to`. */
export function typesFit(from: PortType, to: PortType): boolean {
  if (from === to || from === 'any' || to === 'any') return true
  if ((from === 'number' && to === 'bool') || (from === 'bool' && to === 'number')) return true
  // Anything can be written out as text; a number can be a position (x = y = z).
  if (to === 'text') return true
  if (from === 'number' && to === 'vector') return true
  return false
}

/** Which variable types fit an input of type `to`. */
export const varFits = (v: VarType, to: PortType): boolean => typesFit(v === 'bool' ? 'bool' : v, to)

/** A block's starting data. */
export function defaultData(type: GNodeType): Record<string, number | string> {
  const d: Record<string, number | string> = {}
  for (const r of NODE_SPECS[type].rows) {
    if (r.def !== undefined) d[r.id] = r.def
    else if (r.field === 'var') d[r.id] = ''
    else if (r.field === 'prop') d[r.id] = 'ry'
  }
  return d
}

// ---- Values

/** A block value: a number (true/false are 1/0), a text or #rrggbb color, an [x, y, z] position, or an object ("@id"). */
export type Val = number | string | Vec3

const fmt = (x: number): string => (Number.isInteger(x) ? String(x) : String(Math.round(x * 100) / 100))
export const isVec = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3
export const objVal = (id: string): string => (id ? `@${id}` : '')
export const toObj = (v: Val | undefined): string => (typeof v === 'string' && v.startsWith('@') ? v.slice(1) : '')
export const toNum = (v: Val | undefined, d = 0): number => {
  if (typeof v === 'number') return isFinite(v) ? v : d
  if (isVec(v)) return v[0]
  if (typeof v === 'string' && v.trim() !== '' && !v.startsWith('@') && !v.startsWith('#')) {
    const x = Number(v)
    return isFinite(x) ? x : d
  }
  return d
}
export const truthy = (v: Val | undefined): boolean =>
  typeof v === 'number' ? v !== 0 && isFinite(v) : isVec(v) ? v.some((x) => x !== 0) : !!v
export const toColor = (v: Val | undefined, d = '#ffffff'): string => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d)
export function toVec(v: Val | undefined, d: Vec3 = [0, 0, 0]): Vec3 {
  if (isVec(v)) return [toNum(v[0]), toNum(v[1]), toNum(v[2])]
  if (typeof v === 'number') return isFinite(v) ? [v, v, v] : d
  if (typeof v === 'string') {
    const parts = v.split(',').map((x) => Number(x.trim()))
    if (parts.length === 3 && parts.every((x) => isFinite(x))) return parts as Vec3
  }
  return d
}
export const vecField = (v: Vec3): string => v.map(fmt).join(',')
export function toText(v: Val | undefined, name: (id: string) => string = (id) => id): string {
  if (v === undefined) return ''
  if (typeof v === 'number') return fmt(v)
  if (isVec(v)) return v.map(fmt).join(', ')
  if (v.startsWith('@')) return name(v.slice(1))
  return v
}
/** Turns any value into the kind a variable or input holds. */
export function coerce(v: Val | undefined, type: VarType | PortType): Val {
  switch (type) {
    case 'number': return toNum(v)
    case 'bool': return truthy(v) ? 1 : 0
    case 'color': return toColor(v)
    case 'text': return toText(v)
    case 'vector': return toVec(v)
    case 'object': return toObj(v) ? `@${toObj(v)}` : ''
    default: return v ?? 0
  }
}

/** Element-wise math that also works on positions (a number is used for x, y and z). */
function arith(a: Val, b: Val, f: (x: number, y: number) => number): Val {
  if (isVec(a) || isVec(b)) {
    const A = toVec(a), B = toVec(b)
    return [f(A[0], B[0]), f(A[1], B[1]), f(A[2], B[2])]
  }
  return f(toNum(a), toNum(b))
}

// ---- Waves

/** Smooth pseudo-random value in -1..1 that changes continuously with x (sum of incommensurate sines). */
const smoothNoise = (x: number, seed: number): number =>
  (Math.sin(x * 1.0 + seed) + Math.sin(x * 2.37 + seed * 1.7) * 0.6 + Math.sin(x * 4.71 + seed * 2.9) * 0.35) / 1.95

/** Deterministic hash noise in 0..1 for whole-number steps (same input, same output, so exports match the preview). */
export const hash01 = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
export const strHash = (s: string): number => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}

/** Beat times of the music on the timeline (seconds, sorted), for the beat blocks. */
export let beatTimes: number[] = []
export const setBeatTimes = (b: number[]): void => {
  beatTimes = b
}
/** How many beats fall at or before t. */
export function beatsUpTo(t: number): number {
  let lo = 0, hi = beatTimes.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (beatTimes[mid] <= t + 1e-6) lo = mid + 1
    else hi = mid
  }
  return lo
}

/** A wave block's value at time x, from its settings. */
export function waveValue(type: MotionKind | 'sin', p: (k: string, d: number) => number, x: number, handle = 'out'): number {
  switch (type) {
    case 'sin': return p('amp', 1) * Math.sin(2 * Math.PI * p('freq', 1) * x)
    case 'spin': return p('speed', 90) * x
    case 'bob': return p('amp', 0.3) * Math.sin(2 * Math.PI * p('freq', 0.5) * x)
    case 'pulse': return p('amount', 0.1) * Math.sin(2 * Math.PI * p('freq', 1) * x)
    case 'wobble': {
      const f = p('freq', 1.5)
      return (p('amp', 8) * (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * 2.3 * f * x + 1.3))) / 1.5
    }
    case 'shake': return p('amount', 0.08) * smoothNoise(x * p('speed', 12), handle === 'y' ? 4.2 : 0)
    case 'bounce': return p('height', 0.6) * Math.abs(Math.sin(Math.PI * p('freq', 1.2) * x))
    case 'heartbeat': {
      // Two quick bumps at the start of each beat, then rest.
      const beat = 60 / Math.max(1, p('bpm', 70))
      const ph = (((x % beat) + beat) % beat) / beat
      const bump = (c: number, w: number): number => Math.exp(-(((ph - c) / w) ** 2))
      return p('amount', 0.15) * (bump(0.08, 0.05) + 0.6 * bump(0.28, 0.06))
    }
    case 'flicker': return hash01(Math.floor(x * p('speed', 6))) < 0.22 ? -p('amount', 0.8) : 0
    case 'sway': return p('amp', 10) * Math.sin(2 * Math.PI * p('freq', 0.4) * x)
    case 'orbit': {
      const a = (p('speed', 30) * x * Math.PI) / 180, r = p('radius', 2)
      return handle === 'z' ? r * Math.cos(a) - r : r * Math.sin(a)
    }
  }
}

/** A 0…1 progress shaped by an ease (see EASES). */
export function easeValue(kind: string, x: number): number {
  x = Math.min(1, Math.max(0, isFinite(x) ? x : 0))
  switch (kind) {
    case 'linear': return x
    case 'in': return x * x * x
    case 'out': return 1 - (1 - x) ** 3
    case 'back': {
      const c1 = 1.70158, c3 = c1 + 1
      return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2
    }
    case 'bounce': {
      const n1 = 7.5625, d1 = 2.75
      if (x < 1 / d1) return n1 * x * x
      if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75
      if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375
      return n1 * (x -= 2.625 / d1) * x + 0.984375
    }
    case 'elastic':
      return x === 0 || x === 1 ? x : 2 ** (-10 * x) * Math.sin((x * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1
    default: return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
  }
}

/** Writes a number out for Format number. */
export function formatNumber(x: number, style: string, digits: number): string {
  const d = Math.max(0, Math.min(6, Math.round(digits)))
  if (!isFinite(x)) x = 0
  switch (style) {
    case 'zeros': {
      const s = String(Math.round(Math.abs(x)))
      return (x < 0 ? '-' : '') + s.padStart(Math.max(1, d), '0')
    }
    case 'time': {
      const neg = x < 0, a = Math.abs(x)
      const m = Math.floor(a / 60), sec = a - m * 60
      const ss = d ? sec.toFixed(d).padStart(3 + d, '0') : String(Math.floor(sec)).padStart(2, '0')
      return `${neg ? '-' : ''}${m}:${ss}`
    }
    case 'percent': return `${(x * 100).toFixed(d)}%`
    default: return x.toFixed(d)
  }
}

/** Which properties each motion moves, and through which wave output. */
export const MOTION_TARGETS: Record<MotionKind, [string, 'scale' | (typeof ANIM_PROPS)[number]][]> = {
  spin: [['out', 'ry']], bob: [['out', 'py']], pulse: [['out', 'scale']], wobble: [['out', 'rz']],
  orbit: [['x', 'px'], ['z', 'pz']], shake: [['x', 'px'], ['y', 'py']], bounce: [['out', 'py']],
  heartbeat: [['out', 'scale']], flicker: [['out', 'opacity']], sway: [['out', 'rz']]
}

// ---- Evaluating values

/** What a value block can ask about the scene while scripts run. */
export interface World {
  vars: Record<string, Val>
  /** An object or clone as it is right now (keyframes plus everything scripts did), or null. */
  resolve: (id: string) => Resolved | null
  name: (id: string) => string
  /** Base color and text of an object, for Color of / Text of when no script changed them. */
  lastClone: string
  /** The clone each Clone block made most recently. */
  made: Record<string, string>
  /** Which round each For each clone block is on (1, 2, 3…). */
  loop?: Record<string, number>
  /** When each stopwatch was last reset, by lower-case name. */
  timers?: Record<string, number>
  /** Clones alive right now: clone id → original's id. */
  clones?: Record<string, string>
}

interface Index { into: Map<string, { source: string; sourceHandle?: string | null }>; byId: Map<string, GNode> }
const indexCache = new WeakMap<object, Index>()
/** Looks up which wire feeds each input; built once per graph. */
export function graphIndex(graph: NodeGraph): Index {
  let ix = indexCache.get(graph)
  if (ix) return ix
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const into = new Map<string, { source: string; sourceHandle?: string | null }>()
  for (const e of graph.edges) {
    const tgt = byId.get(e.target)
    if (!tgt || e.targetHandle === 'run') continue
    const h = e.targetHandle ?? NODE_SPECS[tgt.type]?.rows.find((r) => r.type)?.id ?? 'value'
    into.set(`${e.target}:${h}`, e)
  }
  ix = { into, byId }
  indexCache.set(graph, ix)
  return ix
}

export interface Evaluator {
  /** An input's value: its wire, else its variable, else its field. */
  arg: (node: GNode, row: string) => Val
  /** A value block's output. */
  value: (node: GNode, handle: string) => Val
  memo: Map<string, Val>
}

/** Reads block values at time t. Cycles and dangling wires give nothing and never hang. */
export function makeEvaluator(graph: NodeGraph, t: number, world: World | null, fps = 30): Evaluator {
  const { into, byId } = graphIndex(graph)
  const memo = new Map<string, Val>()
  const visiting = new Set<string>()
  const tick = Math.floor(t * fps + 1e-6)

  const arg = (node: GNode, id: string): Val => {
    const row = NODE_SPECS[node.type]?.rows.find((r) => r.id === id)
    const type = row?.type ?? 'any'
    const e = into.get(`${node.id}:${id}`)
    if (e) {
      const src = byId.get(e.source)
      if (src) return value(src, e.sourceHandle ?? NODE_SPECS[src.type]?.outputs[0]?.id ?? 'out')
    }
    const bound = node.data[`$${id}`]
    if (bound && world && String(bound) in world.vars) return world.vars[String(bound)]
    const raw = node.data[id] ?? row?.def
    if (type === 'object') return objVal(String(raw ?? ''))
    if (type === 'vector') return toVec(raw as Val)
    if (type === 'bool') return truthy(raw as Val) ? 1 : 0
    if (type === 'number') return toNum(raw as Val, toNum(row?.def as Val))
    return raw ?? 0
  }
  const num = (node: GNode, id: string): number => toNum(arg(node, id))
  const resolved = (node: GNode): Resolved | null => {
    const id = toObj(arg(node, 'obj'))
    return id && world ? world.resolve(id) : null
  }

  const value = (node: GNode, handle: string): Val => {
    const key = `${node.id}:${handle}`
    const cached = memo.get(key)
    if (cached !== undefined) return cached
    if (visiting.has(node.id)) return 0
    visiting.add(node.id)
    const d = node.data
    let v: Val = 0
    switch (node.type) {
      case 'time': v = t; break
      case 'beatCount': v = beatsUpTo(t); break
      case 'beatPulse': {
        const i = beatsUpTo(t)
        v = i ? toNum(arg(node, 'amount'), 1) * Math.exp(-(t - beatTimes[i - 1]) / Math.max(0.01, toNum(arg(node, 'fade'), 0.25))) : 0
        break
      }
      case 'frameTime': v = 1 / fps; break
      case 'number': v = toNum(d.value as Val, 1); break
      case 'add': v = arith(arg(node, 'a'), arg(node, 'b'), (a, b) => a + b); break
      case 'subtract': v = arith(arg(node, 'a'), arg(node, 'b'), (a, b) => a - b); break
      case 'multiply': v = arith(arg(node, 'a'), arg(node, 'b'), (a, b) => a * b); break
      case 'divide': v = arith(arg(node, 'a'), arg(node, 'b'), (a, b) => (b === 0 ? 0 : a / b)); break
      case 'round': {
        const k = 10 ** Math.max(0, Math.min(6, Math.round(num(node, 'decimals'))))
        v = Math.round(num(node, 'in') * k) / k
        break
      }
      case 'abs': v = Math.abs(num(node, 'in')); break
      case 'min': v = Math.min(num(node, 'a'), num(node, 'b')); break
      case 'max': v = Math.max(num(node, 'a'), num(node, 'b')); break
      case 'clamp': {
        const lo = num(node, 'lo'), hi = num(node, 'hi')
        v = Math.min(Math.max(num(node, 'in'), Math.min(lo, hi)), Math.max(lo, hi))
        break
      }
      case 'random': {
        const lo = num(node, 'min'), hi = num(node, 'max')
        v = lo + (hi - lo) * hash01(tick * 0.618 + (strHash(node.id) % 9973))
        break
      }
      case 'vector': v = [num(node, 'x'), num(node, 'y'), num(node, 'z')]; break
      case 'splitVector': v = toVec(arg(node, 'in'))[handle === 'y' ? 1 : handle === 'z' ? 2 : 0]; break
      case 'distance': {
        const a = toVec(arg(node, 'a')), b = toVec(arg(node, 'b'))
        v = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
        break
      }
      case 'color': v = toColor(arg(node, 'color'), '#ffffff'); break
      case 'mixColor': v = mixColors(toColor(arg(node, 'a')), toColor(arg(node, 'b'), '#000000'), num(node, 'amount')); break
      case 'text': v = toText(arg(node, 'value'), world?.name); break
      case 'join': v = toText(arg(node, 'a'), world?.name) + toText(arg(node, 'b'), world?.name); break
      case 'getVar': v = world?.vars[String(d.var ?? '')] ?? 0; break
      case 'objectRef': v = arg(node, 'obj'); break
      case 'lastClone': v = objVal(world?.lastClone ?? ''); break
      case 'positionOf': {
        const r = resolved(node)
        const p: Vec3 = r ? [r.px, r.py, r.pz] : [0, 0, 0]
        v = handle === 'x' ? p[0] : handle === 'y' ? p[1] : handle === 'z' ? p[2] : p
        break
      }
      case 'rotationOf': { const r = resolved(node); v = r ? [r.rx, r.ry, r.rz] : [0, 0, 0]; break }
      case 'sizeOf': { const r = resolved(node); v = r ? (r.sx + r.sy + r.sz) / 3 : 0; break }
      case 'propertyOf': {
        const r = resolved(node), p = String(d.prop ?? 'opacity')
        v = !r ? 0 : p === 'scale' ? (r.sx + r.sy + r.sz) / 3 : (r as unknown as Record<string, number>)[p] ?? 0
        break
      }
      case 'colorOf': v = resolved(node)?.color ?? '#ffffff'; break
      case 'textOf': v = resolved(node)?.text ?? ''; break
      case 'isVisible': v = resolved(node)?.visible ? 1 : 0; break
      case 'bool': v = truthy(arg(node, 'on')) ? 1 : 0; break
      case 'compare': {
        const A = arg(node, 'a'), B = arg(node, 'b')
        const op = String(d.op ?? '>')
        const numeric = typeof A === 'number' || typeof B === 'number' || isVec(A) || isVec(B)
        let r: boolean
        if (!numeric && (op === '=' || op === '≠')) r = (toText(A) === toText(B)) === (op === '=')
        else {
          const a = toNum(A), b = toNum(B)
          r = op === '<' ? a < b : op === '=' ? Math.abs(a - b) < 1e-9 : op === '≥' ? a >= b : op === '≤' ? a <= b : op === '≠' ? Math.abs(a - b) >= 1e-9 : a > b
        }
        v = r ? 1 : 0
        break
      }
      case 'and': v = truthy(arg(node, 'a')) && truthy(arg(node, 'b')) ? 1 : 0; break
      case 'or': v = truthy(arg(node, 'a')) || truthy(arg(node, 'b')) ? 1 : 0; break
      case 'not': v = truthy(arg(node, 'in')) ? 0 : 1; break
      case 'clone': v = objVal(world?.made[node.id] ?? ''); break
      case 'forEachClone': v = handle === 'index' ? world?.loop?.[node.id] ?? 0 : objVal(world?.made[node.id] ?? ''); break
      case 'cloneCount': {
        const id = toObj(arg(node, 'obj')).split('~')[0]
        v = id && world?.clones ? Object.values(world.clones).filter((x) => x === id).length : 0
        break
      }
      case 'stopwatch': v = t - (world?.timers?.[String(d.name ?? '').trim().toLowerCase()] ?? 0); break
      case 'lerp': {
        const k = num(node, 'amount')
        v = arith(arg(node, 'a'), arg(node, 'b'), (a, b) => a + (b - a) * k)
        break
      }
      case 'mapRange': {
        const a = num(node, 'fromLo'), b = num(node, 'fromHi')
        let k = b === a ? 0 : (num(node, 'in') - a) / (b - a)
        if (String(d.clamp ?? '1') !== '0') k = Math.min(1, Math.max(0, k))
        v = num(node, 'toLo') + (num(node, 'toHi') - num(node, 'toLo')) * k
        break
      }
      case 'ease': v = easeValue(String(d.ease ?? 'smooth'), num(node, 'in')); break
      case 'progress': {
        const len = num(node, 'length')
        const k = len <= 0 ? (t >= num(node, 'start') ? 1 : 0) : (t - num(node, 'start')) / len
        v = easeValue(String(d.ease ?? 'smooth'), k)
        break
      }
      case 'oscillate': {
        const per = Math.max(0.01, num(node, 'seconds'))
        const ph = ((t / per) % 2 + 2) % 2
        const tri = ph <= 1 ? ph : 2 - ph
        const k = d.style === 'straight' ? tri : (1 - Math.cos(Math.PI * tri)) / 2
        v = num(node, 'from') + (num(node, 'to') - num(node, 'from')) * k
        break
      }
      case 'randomInt': {
        const lo = Math.ceil(Math.min(num(node, 'min'), num(node, 'max'))), hi = Math.floor(Math.max(num(node, 'min'), num(node, 'max')))
        v = hi < lo ? lo : lo + Math.min(hi - lo, Math.floor(hash01(tick * 0.618 + (strHash(node.id) % 9973)) * (hi - lo + 1)))
        break
      }
      case 'randomChoice': {
        const opts = (['a', 'b', 'c'] as const).map((k) => arg(node, k)).filter((x) => !(typeof x === 'string' && x === ''))
        v = opts.length ? opts[Math.min(opts.length - 1, Math.floor(hash01(tick * 0.618 + (strHash(node.id) % 9973)) * opts.length))] : ''
        break
      }
      case 'mod': {
        const b = num(node, 'b')
        v = b === 0 ? 0 : ((num(node, 'a') % b) + b) % b
        break
      }
      case 'beatPhase': {
        const i = beatsUpTo(t)
        if (!i || i >= beatTimes.length) v = 0
        else {
          const a = beatTimes[i - 1], b = beatTimes[i]
          v = b > a ? (t - a) / (b - a) : 0
        }
        break
      }
      case 'formatNumber': v = formatNumber(num(node, 'in'), String(d.style ?? 'decimals'), num(node, 'digits')); break
      case 'textFormat': {
        const fill = (k: string): string => toText(arg(node, k), world?.name)
        v = String(d.template ?? '').replace(/\{a\}/gi, () => fill('a')).replace(/\{b\}/gi, () => fill('b'))
        break
      }
      case 'sin': case 'spin': case 'bob': case 'pulse': case 'wobble': case 'orbit':
      case 'shake': case 'bounce': case 'heartbeat': case 'flicker': case 'sway': {
        const x = into.has(`${node.id}:t`) ? num(node, 't') : t
        v = waveValue(node.type, (k, dd) => toNum(arg(node, k), dd), x, handle)
        break
      }
      default: v = 0
    }
    visiting.delete(node.id)
    if (typeof v === 'number' && !isFinite(v)) v = 0
    memo.set(key, v)
    return v
  }
  return { arg, value, memo }
}

/** Every value block's current value, keyed `nodeId:handle`, for live display in the scripting window. */
export function liveValues(graph: NodeGraph, t: number, world: World | null, fps = 30): Record<string, Val> {
  const { value, arg, memo } = makeEvaluator(graph, t, world, fps)
  const { into } = graphIndex(graph)
  for (const node of graph.nodes) {
    const spec = NODE_SPECS[node.type]
    if (!spec) continue
    if (spec.flowIn || spec.flowOuts) {
      // Actions: show what their inputs read right now.
      for (const r of spec.rows) if (r.type) memo.set(`${node.id}:in:${r.id}`, arg(node, r.id))
      if (node.type === 'clone') value(node, 'clone')
      if (node.type === 'forEachClone') { value(node, 'clone'); value(node, 'index') }
      continue
    }
    for (const o of spec.outputs) value(node, o.id)
    // What wired inputs read, so the block can show it next to the input.
    for (const r of spec.rows) if (r.type && into.has(`${node.id}:${r.id}`)) memo.set(`${node.id}:in:${r.id}`, arg(node, r.id))
  }
  return Object.fromEntries(memo)
}

// ---- Placing blocks

export const NODE_W = 270, NODE_H = 190

/** Nearest spot to `p` (searching outward on a grid) where a new block won't cover an existing one. */
export function freeSpot(graph: NodeGraph, p: { x: number; y: number }): { x: number; y: number } {
  const hits = (q: { x: number; y: number }): boolean =>
    graph.nodes.some((n) => Math.abs(n.position.x - q.x) < NODE_W && Math.abs(n.position.y - q.y) < NODE_H)
  if (!hits(p)) return p
  for (let r = 1; r < 12; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        const q = { x: p.x + dx * NODE_W, y: p.y + dy * NODE_H }
        if (!hits(q)) return q
      }
    }
  }
  return { x: p.x, y: p.y + graph.nodes.length * 30 }
}

/** Ids of the objects a script works on (fields set to an object). */
/** The ids of the objects a script's blocks pick in their object fields. */
export function objectsUsed(graph: NodeGraph): Set<string> {
  const out = new Set<string>()
  for (const n of graph.nodes) {
    for (const id of objectRows(n.type)) {
      const v = n.data[id]
      if (typeof v === 'string' && v) out.add(v)
    }
  }
  return out
}

/** Which of a block's fields hold an object. */
export function objectRows(type: GNodeType): string[] {
  const spec = NODE_SPECS[type]
  if (!spec) return []
  return spec.rows.filter((r) => r.type === 'object' || r.id === 'obj').map((r) => r.id)
}

// ---- Checking a script for mistakes

export interface Issue {
  /** error: the block can't do anything as it is. warn: it probably won't do what you want. */
  level: 'error' | 'warn'
  msg: string
}

/**
 * Friendly warnings for blocks that are missing something: an object or variable not picked, an
 * action nothing starts, an event that starts nothing, a message nobody listens for.
 * `messages` are the messages sent and listened for across every script (lower case).
 */
export function checkScript(
  graph: NodeGraph,
  ctx: { variables: { id: string; type: VarType }[]; objects: Iterable<string>; sent?: Set<string>; heard?: Set<string> }
): Record<string, Issue> {
  const out: Record<string, Issue> = {}
  const objs = new Set(ctx.objects)
  const vars = new Map(ctx.variables.map((v) => [v.id, v.type]))
  const wired = new Set(graph.edges.map((e) => `${e.target}:${e.targetHandle ?? ''}`))
  const runIn = new Set(graph.edges.filter((e) => e.targetHandle === 'run').map((e) => e.target))
  const flowOut = new Set(graph.edges.filter((e) => e.targetHandle === 'run').map((e) => e.source))
  const note = (id: string, level: Issue['level'], msg: string): void => {
    if (!out[id] || (out[id].level === 'warn' && level === 'error')) out[id] = { level, msg }
  }
  for (const n of graph.nodes) {
    const spec = NODE_SPECS[n.type]
    if (!spec || spec.decor || spec.hidden) continue
    for (const r of spec.rows) {
      const bound = n.data[`$${r.id}`]
      if (r.type && bound !== undefined && bound !== '' && !vars.has(String(bound))) note(n.id, 'error', `${r.label} uses a variable that was deleted`)
      if (r.type === 'object' && !wired.has(`${n.id}:${r.id}`) && !bound) {
        const v = String(n.data[r.id] ?? '')
        if (!v) note(n.id, 'error', spec.camera ? 'Pick the camera' : `Pick an object for ${r.label}`)
        else if (!objs.has(v)) note(n.id, 'error', 'The object it used was deleted: pick another one')
      }
      if (r.field === 'var') {
        const v = String(n.data[r.id] ?? '')
        const t = vars.get(v)
        if (!t) note(n.id, 'error', v ? 'The variable it used was deleted: pick another one' : 'Pick a variable')
        else if (spec.varTypes && !spec.varTypes.includes(t)) note(n.id, 'error', 'This block can\'t change that kind of variable')
      }
    }
    if (spec.flowIn && !runIn.has(n.id)) note(n.id, 'warn', 'Nothing starts this block: drag an arrow into it from an event or another block')
    if (spec.kind === 'event' && !flowOut.has(n.id)) note(n.id, 'warn', 'This event starts nothing yet: drag its arrow to an action')
    const msg = String(n.data.message ?? '').trim().toLowerCase()
    if (n.type === 'broadcast' && ctx.heard && !ctx.heard.has(msg)) note(n.id, 'warn', `No "When I get a message" block listens for “${msg}”`)
    if (n.type === 'onMessage' && ctx.sent && !ctx.sent.has(msg)) note(n.id, 'warn', `No Send message block sends “${msg}”`)
  }
  return out
}

/** Messages sent and listened for across scripts, for checkScript. */
export function messagesOf(graphs: NodeGraph[]): { sent: Set<string>; heard: Set<string> } {
  const sent = new Set<string>(), heard = new Set<string>()
  for (const g of graphs) {
    if (g.disabled) continue
    for (const n of g.nodes) {
      const m = String(n.data.message ?? '').trim().toLowerCase()
      if (n.type === 'broadcast') sent.add(m)
      if (n.type === 'onMessage') heard.add(m)
    }
  }
  return { sent, heard }
}

// ---- Tidy up: lay blocks out left to right along their arrows and wires

/** A rough size for a block before it has been drawn. */
export function estimateSize(node: GNode): { w: number; h: number } {
  const spec = NODE_SPECS[node.type]
  if (!spec) return { w: NODE_W, h: 80 }
  if (spec.decor) return { w: Number(node.data.w) || 240, h: Number(node.data.h) || 140 }
  const flowRows = (spec.flowOuts?.length ?? 0) > 1 ? spec.flowOuts!.length : 0
  const outRows = spec.outputs.length > 1 ? spec.outputs.length : 0
  const live = spec.outputs.length === 1 || spec.flowIn ? 30 : 0
  return { w: 250, h: 42 + (spec.rows.length + flowRows + outRows) * 27 + live }
}

/**
 * New positions for every block (notes and frames stay put): each chain of arrows reads left to
 * right, value blocks sit just left of the block they feed, and separate chains are stacked.
 */
export function tidyLayout(
  graph: NodeGraph,
  size: (n: GNode) => { w: number; h: number } = estimateSize,
  opts: { gapX?: number; gapY?: number; origin?: { x: number; y: number } } = {}
): Record<string, { x: number; y: number }> {
  const gapX = opts.gapX ?? 70, gapY = opts.gapY ?? 28
  const nodes = graph.nodes.filter((n) => NODE_SPECS[n.type] && !NODE_SPECS[n.type].decor)
  if (!nodes.length) return {}
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const succ = new Map<string, string[]>(), pred = new Map<string, string[]>()
  for (const n of nodes) { succ.set(n.id, []); pred.set(n.id, []) }
  const isFlowEdge = new Set<string>()
  for (const e of graph.edges) {
    if (!byId.has(e.source) || !byId.has(e.target) || e.source === e.target) continue
    succ.get(e.source)!.push(e.target)
    pred.get(e.target)!.push(e.source)
    if (e.targetHandle === 'run') isFlowEdge.add(`${e.source}>${e.target}`)
  }
  // Drop the edges that close a loop (a chain that jumps back to an earlier block).
  const state = new Map<string, 1 | 2>()
  const back = new Set<string>()
  const order: string[] = []
  const start = [...nodes].sort((a, b) => (NODE_SPECS[a.type].kind === 'event' ? 0 : 1) - (NODE_SPECS[b.type].kind === 'event' ? 0 : 1) || a.position.y - b.position.y || a.position.x - b.position.x)
  const visit = (id: string): void => {
    state.set(id, 1)
    for (const t of succ.get(id)!) {
      if (state.get(t) === 1) back.add(`${id}>${t}`)
      else if (!state.has(t)) visit(t)
    }
    state.set(id, 2)
    order.push(id)
  }
  for (const n of start) if (!state.has(n.id)) visit(n.id)
  order.reverse() // topological
  const fwd = (a: string, b: string): boolean => !back.has(`${a}>${b}`)
  const col = new Map<string, number>()
  for (const id of order) col.set(id, Math.max(0, ...pred.get(id)!.filter((p) => fwd(p, id)).map((p) => col.get(p)! + 1)))
  // Value blocks move right, next to what they feed.
  for (const id of [...order].reverse()) {
    const n = byId.get(id)!
    const sp = NODE_SPECS[n.type]
    if (sp.kind === 'event' || sp.flowIn) continue
    const outs = succ.get(id)!.filter((t) => fwd(id, t)).map((t) => col.get(t)!)
    if (outs.length) col.set(id, Math.max(col.get(id)!, Math.min(...outs) - 1))
  }
  // Separate pieces (by any wire), in their old top-to-bottom order.
  const comp = new Map<string, number>()
  let nc = 0
  for (const n of start) {
    if (comp.has(n.id)) continue
    const stack = [n.id]
    comp.set(n.id, nc)
    while (stack.length) {
      const id = stack.pop()!
      for (const o of [...succ.get(id)!, ...pred.get(id)!]) if (!comp.has(o)) { comp.set(o, nc); stack.push(o) }
    }
    nc++
  }
  const origin = opts.origin ?? { x: Math.min(...nodes.map((n) => n.position.x)), y: Math.min(...nodes.map((n) => n.position.y)) }
  const out: Record<string, { x: number; y: number }> = {}
  let top = origin.y
  const sizes = new Map(nodes.map((n) => [n.id, size(n)]))
  for (let c = 0; c < nc; c++) {
    const ids = order.filter((id) => comp.get(id) === c)
    const cols = Math.max(...ids.map((id) => col.get(id)!)) + 1
    const width: number[] = Array(cols).fill(0)
    for (const id of ids) width[col.get(id)!] = Math.max(width[col.get(id)!], sizes.get(id)!.w)
    const xs: number[] = []
    let x = origin.x
    for (let i = 0; i < cols; i++) { xs.push(x); x += width[i] + gapX }
    const placed = new Map<string, number>()
    const taken: { lo: number; hi: number }[][] = Array.from({ length: cols }, () => [])
    const put = (id: string, want: number): void => {
      const h = sizes.get(id)!.h
      const list = taken[col.get(id)!].sort((a, b) => a.lo - b.lo)
      let y = want
      for (const r of list) if (y < r.hi + gapY && y + h + gapY > r.lo) y = r.hi + gapY
      list.push({ lo: y, hi: y + h })
      placed.set(id, y)
    }
    // Arrows first, left to right, each block level with the one before it…
    const flowish = ids.filter((id) => { const sp = NODE_SPECS[byId.get(id)!.type]; return sp.kind === 'event' || !!sp.flowIn })
    flowish.sort((a, b) => col.get(a)! - col.get(b)!)
    for (const id of flowish) {
      const ps = pred.get(id)!.filter((p) => fwd(p, id) && placed.has(p) && isFlowEdge.has(`${p}>${id}`))
      put(id, ps.length ? Math.min(...ps.map((p) => placed.get(p)!)) : top)
    }
    // …then values, right to left, level with the block they feed.
    const values = ids.filter((id) => !placed.has(id)).sort((a, b) => col.get(b)! - col.get(a)!)
    for (const id of values) {
      const ts = succ.get(id)!.filter((t) => placed.has(t))
      put(id, ts.length ? Math.min(...ts.map((t) => placed.get(t)!)) + 30 : top)
    }
    let bottom = top
    for (const id of ids) {
      out[id] = { x: xs[col.get(id)!], y: Math.round(placed.get(id)!) }
      bottom = Math.max(bottom, placed.get(id)! + sizes.get(id)!.h)
    }
    top = bottom + gapY * 3
  }
  return out
}
