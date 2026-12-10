import { create } from 'zustand'
import type { NodeGraph } from '../core/types'
import type { ScriptObject, ToMain, ToScripting } from './protocol'

interface ScriptState {
  connected: boolean
  objects: ScriptObject[]
  selectedId: string | null
  cameraId: string
  time: number
  playing: boolean
  duration: number
  canUndo: boolean
  canRedo: boolean
  setGraph: (id: string, g: NodeGraph, history?: boolean) => void
  select: (id: string) => void
  send: (m: ToMain) => void
}

export const useScript = create<ScriptState>()((set, get) => ({
  connected: false, objects: [], selectedId: null, cameraId: '', time: 0, playing: false, duration: 6, canUndo: false, canRedo: false,
  send: (m) => window.api.toMain(m),
  setGraph: (id, graph, history = true) => {
    // Optimistic: show it now, the main window confirms with a state message.
    set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, graph } : o)) }))
    get().send({ type: 'setGraph', id, graph, history })
  },
  select: (id) => {
    set({ selectedId: id })
    get().send({ type: 'select', id })
  }
}))

export function startScriptSync(): () => void {
  const off = window.api.onRelay((raw) => {
    const m = raw as ToScripting
    if (m.type === 'state') useScript.setState({ connected: true, objects: m.objects, selectedId: m.selectedId, cameraId: m.cameraId, canUndo: m.canUndo, canRedo: m.canRedo })
    else if (m.type === 'time') useScript.setState({ time: m.time, playing: m.playing, duration: m.duration })
  })
  window.api.toMain({ type: 'hello' })
  return off
}
