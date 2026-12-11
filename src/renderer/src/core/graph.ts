import { mixColors } from './color'
import { ANIM_PROPS, EFFECT_PROPS, PROP_LABELS, type GNode, type GNodeType, type NodeGraph, type Resolved, type VarType, type Vec3 } from './types'

/** What a block is for. Decides its look and its palette group. */
export type NodeKind = 'event' | 'action' | 'object' | 'logic' | 'variable' | 'motion' | 'math' | 'text'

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
  /** Hidden from the palette and the search (old blocks that are converted on load). */
  hidden?: boolean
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

  // ---- Old blocks, converted when an old project is opened.
  output: { label: 'Output', kind: 'object', help: '', rows: [{ id: 'value', label: 'Value', type: 'number' }], outputs: [], hidden: true },
  colorOut: { label: 'Set color', kind: 'object', help: '', rows: [{ id: 'color', label: 'Color', type: 'color' }], outputs: [], hidden: true },
  visibleOut: { label: 'Show when', kind: 'object', help: '', rows: [{ id: 'cond', label: 'Check', type: 'bool' }], outputs: [], hidden: true },
  setColorVar: { label: 'Set color variable', kind: 'variable', help: '', rows: [{ id: 'color', label: 'Color', type: 'color' }], outputs: [], flowIn: true, flowOuts: THEN, hidden: true }
}

export const NODE_GROUPS: { title: string; types: GNodeType[] }[] = [
  { title: 'Events', types: ['onStart', 'everyFrame', 'everySeconds', 'atTime', 'onBeat', 'whenTrue', 'onMessage'] },
  { title: 'Flow', types: ['wait', 'waitUntil', 'ifGate', 'repeat', 'repeatUntil', 'repeatWhile', 'repeatFor', 'broadcast'] },
  { title: 'Move and change objects', types: ['moveTo', 'moveBy', 'turnTo', 'turnBy', 'setSize', 'changeSize', 'setVisible', 'showIf', 'setColor', 'setTexture', 'setText', 'startMotion', 'stopMotion', 'setProp', 'changeProp', 'offsetProp', 'resetObject'] },
  { title: 'Clones', types: ['clone', 'deleteClone', 'lastClone'] },
  { title: 'Variables', types: ['getVar', 'setVar', 'changeVar', 'toggleVar', 'shiftColor'] },
  { title: 'Objects', types: ['objectRef', 'positionOf', 'rotationOf', 'sizeOf', 'propertyOf', 'colorOf', 'textOf', 'isVisible'] },
  { title: 'Logic', types: ['compare', 'and', 'or', 'not', 'bool'] },
  { title: 'Math', types: ['number', 'add', 'subtract', 'multiply', 'divide', 'round', 'abs', 'min', 'max', 'clamp', 'random', 'time', 'frameTime', 'beatPulse', 'beatCount', 'distance', 'vector', 'splitVector'] },
  { title: 'Text and color', types: ['text', 'join', 'color', 'mixColor'] },
  { title: 'Waves', types: ['sin', 'spin', 'bob', 'pulse', 'wobble', 'orbit', 'shake', 'bounce', 'heartbeat', 'flicker', 'sway'] }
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
  for (const node of graph.nodes) {
    const spec = NODE_SPECS[node.type]
    if (!spec) continue
    if (spec.flowIn || spec.flowOuts) {
      // Actions: show what their inputs read right now.
      for (const r of spec.rows) if (r.type) memo.set(`${node.id}:in:${r.id}`, arg(node, r.id))
      if (node.type === 'clone') value(node, 'clone')
      continue
    }
    for (const o of spec.outputs) value(node, o.id)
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
