import type { AnimProp, ObjectKind, Script, Tracks, Variable } from '../core/types'

/** What the scripting window needs to know about each object (no images: they are large). */
export interface ScriptObject {
  id: string
  name: string
  kind: ObjectKind
  visible: boolean
  color: string
  text?: string
  base: Record<AnimProp, number>
  tracks: Tracks
}

export type ToScripting =
  | {
      type: 'state'
      objects: ScriptObject[]
      /** Pictures in Project files, for Set texture. */
      images: { id: string; name: string }[]
      scripts: Script[]
      variables: Variable[]
      fps: number
      /** Beat times of the music on the timeline. */
      beats: number[]
      selectedId: string | null
      selectedScriptId: string | null
      cameraId: string
      canUndo: boolean
      canRedo: boolean
    }
  | { type: 'time'; time: number; playing: boolean; duration: number }

export type ToMain =
  | { type: 'hello' }
  | { type: 'updateScript'; script: Script; history: boolean }
  | { type: 'addScript'; script: Script; addVariables: Variable[] }
  | { type: 'deleteScript'; id: string }
  | { type: 'setVariables'; variables: Variable[]; history: boolean }
  | { type: 'selectScript'; id: string }
  | { type: 'select'; id: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'togglePlay' }
  | { type: 'seek'; time: number }
  /** Put scripting inside the main window and close this one. */
  | { type: 'dock' }
