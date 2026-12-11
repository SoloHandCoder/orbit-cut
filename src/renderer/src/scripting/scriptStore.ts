import { create } from 'zustand'
import { setSimInput } from '../core/sim'
import type { NodeGraph, Variable } from '../core/types'
import type { ScriptObject, ToMain, ToScripting } from './protocol'

interface ScriptState {
  connected: boolean
  objects: ScriptObject[]
  variables: Variable[]
  fps: number
  selectedId: string | null
  cameraId: string
  time: number
  playing: boolean
  duration: number
  canUndo: boolean
  canRedo: boolean
  setGraph: (id: string, g: NodeGraph, history?: boolean) => void
  setVariables: (vars: Variable[], history?: boolean) => void
  setScript: (id: string, g: NodeGraph, addVariables: Variable[]) => void
  select: (id: string) => void
  send: (m: ToMain) => void
}

/** The scripting window runs the same script runtime, so it can show live values. */
const syncSim = (s: Pick<ScriptState, 'objects' | 'variables' | 'fps'>): void =>
  setSimInput({ objects: s.objects, variables: s.variables, fps: s.fps })

export const useScript = create<ScriptState>()((set, get) => ({
  connected: false, objects: [], variables: [], fps: 30, selectedId: null, cameraId: '', time: 0, playing: false, duration: 6, canUndo: false, canRedo: false,
  send: (m) => window.api.toMain(m),
  // Optimistic: show changes now, the main window confirms with a state message.
  setGraph: (id, graph, history = true) => {
    set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, graph } : o)) }))
    syncSim(get())
    get().send({ type: 'setGraph', id, graph, history })
  },
  setVariables: (variables, history = true) => {
    set({ variables })
    syncSim(get())
    get().send({ type: 'setVariables', variables, history })
  },
  setScript: (id, graph, addVariables) => {
    set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, graph } : o)), variables: [...s.variables, ...addVariables] }))
    syncSim(get())
    get().send({ type: 'setScript', id, graph, addVariables })
  },
  select: (id) => {
    set({ selectedId: id })
    get().send({ type: 'select', id })
  }
}))

export function startScriptSync(): () => void {
  const off = window.api.onRelay((raw) => {
    const m = raw as ToScripting
    if (m.type === 'state') {
      useScript.setState({ connected: true, objects: m.objects, variables: m.variables, fps: m.fps, selectedId: m.selectedId, cameraId: m.cameraId, canUndo: m.canUndo, canRedo: m.canRedo })
      syncSim(m)
    } else if (m.type === 'time') useScript.setState({ time: m.time, playing: m.playing, duration: m.duration })
  })
  window.api.toMain({ type: 'hello' })
  return off
}
