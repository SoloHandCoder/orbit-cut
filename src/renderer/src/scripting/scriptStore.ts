import { create } from 'zustand'
import { setSimInput } from '../core/sim'
import type { Script, Variable } from '../core/types'
import type { ScriptObject, ToMain, ToScripting } from './protocol'
import { connectLocal } from './mainSync'

/** How this copy of scripting reaches the editor: over IPC from its own window, or directly when docked. */
let transport: { send: (m: ToMain) => void } = { send: (m) => window.api.toMain(m) }
/** Docked scripting shares the editor's script runtime input, which the editor already keeps up to date. */
let docked = false

interface ScriptState {
  connected: boolean
  objects: ScriptObject[]
  images: { id: string; name: string }[]
  scripts: Script[]
  variables: Variable[]
  fps: number
  beats: number[]
  selectedId: string | null
  selectedScriptId: string | null
  cameraId: string
  time: number
  playing: boolean
  duration: number
  canUndo: boolean
  canRedo: boolean
  updateScript: (s: Script, history?: boolean) => void
  addScript: (s: Script, addVariables?: Variable[]) => void
  deleteScript: (id: string) => void
  setVariables: (vars: Variable[], history?: boolean) => void
  selectScript: (id: string) => void
  select: (id: string) => void
  send: (m: ToMain) => void
}

/** The scripting window runs the same script runtime, so it can show live values. */
const syncSim = (s: Pick<ScriptState, 'objects' | 'scripts' | 'variables' | 'fps' | 'beats'>): void => {
  if (!docked) setSimInput({ objects: s.objects, scripts: s.scripts, variables: s.variables, fps: s.fps, beats: s.beats })
}

export const useScript = create<ScriptState>()((set, get) => ({
  connected: false, objects: [], images: [], scripts: [], variables: [], fps: 30, beats: [], selectedId: null, selectedScriptId: null, cameraId: '',
  time: 0, playing: false, duration: 6, canUndo: false, canRedo: false,
  send: (m) => transport.send(m),
  // Optimistic: show changes now, the main window confirms with a state message.
  updateScript: (script, history = true) => {
    set((s) => ({ scripts: s.scripts.map((x) => (x.id === script.id ? script : x)) }))
    syncSim(get())
    get().send({ type: 'updateScript', script, history })
  },
  addScript: (script, addVariables = []) => {
    set((s) => ({ scripts: [...s.scripts, script], variables: [...s.variables, ...addVariables], selectedScriptId: script.id }))
    syncSim(get())
    get().send({ type: 'addScript', script, addVariables })
  },
  deleteScript: (id) => {
    set((s) => {
      const scripts = s.scripts.filter((x) => x.id !== id)
      return { scripts, selectedScriptId: s.selectedScriptId === id ? scripts[0]?.id ?? null : s.selectedScriptId }
    })
    syncSim(get())
    get().send({ type: 'deleteScript', id })
  },
  setVariables: (variables, history = true) => {
    set({ variables })
    syncSim(get())
    get().send({ type: 'setVariables', variables, history })
  },
  selectScript: (id) => {
    set({ selectedScriptId: id })
    get().send({ type: 'selectScript', id })
  },
  select: (id) => {
    set({ selectedId: id })
    get().send({ type: 'select', id })
  }
}))

export function startScriptSync(mode: 'window' | 'docked' = 'window'): () => void {
  const onMsg = (raw: unknown): void => {
    const m = raw as ToScripting
    if (m.type === 'state') {
      useScript.setState({
        connected: true, objects: m.objects, images: m.images, scripts: m.scripts, variables: m.variables, fps: m.fps, beats: m.beats, selectedId: m.selectedId,
        selectedScriptId: m.selectedScriptId, cameraId: m.cameraId, canUndo: m.canUndo, canRedo: m.canRedo
      })
      syncSim(m)
    } else if (m.type === 'time') useScript.setState({ time: m.time, playing: m.playing, duration: m.duration })
  }
  if (mode === 'docked') {
    docked = true
    const link = connectLocal(onMsg)
    transport = { send: link.send }
    transport.send({ type: 'hello' })
    return () => {
      link.close()
      docked = false
      transport = { send: (m) => window.api.toMain(m) }
    }
  }
  const off = window.api.onRelay(onMsg)
  window.api.toMain({ type: 'hello' })
  return off
}
