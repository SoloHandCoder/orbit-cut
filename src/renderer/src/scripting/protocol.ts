import type { NodeGraph, ObjectKind } from '../core/types'

/** What the scripting window needs to know about each object (no images: they are large). */
export interface ScriptObject { id: string; name: string; kind: ObjectKind; graph: NodeGraph; animated: boolean }

export type ToScripting =
  | { type: 'state'; objects: ScriptObject[]; selectedId: string | null; cameraId: string; canUndo: boolean; canRedo: boolean }
  | { type: 'time'; time: number; playing: boolean; duration: number }

export type ToMain =
  | { type: 'hello' }
  | { type: 'setGraph'; id: string; graph: NodeGraph; history: boolean }
  | { type: 'select'; id: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'togglePlay' }
  | { type: 'seek'; time: number }
