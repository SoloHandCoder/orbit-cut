import type { NodeGraph, ObjectKind, Variable } from '../core/types'

/** What the scripting window needs to know about each object (no images: they are large). */
export interface ScriptObject { id: string; name: string; kind: ObjectKind; graph: NodeGraph; animated: boolean; visible: boolean; color: string }

export type ToScripting =
  | { type: 'state'; objects: ScriptObject[]; variables: Variable[]; fps: number; selectedId: string | null; cameraId: string; canUndo: boolean; canRedo: boolean }
  | { type: 'time'; time: number; playing: boolean; duration: number }

export type ToMain =
  | { type: 'hello' }
  | { type: 'setGraph'; id: string; graph: NodeGraph; history: boolean }
  | { type: 'setVariables'; variables: Variable[]; history: boolean }
  | { type: 'setScript'; id: string; graph: NodeGraph; addVariables: Variable[] }
  | { type: 'select'; id: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'togglePlay' }
  | { type: 'seek'; time: number }
