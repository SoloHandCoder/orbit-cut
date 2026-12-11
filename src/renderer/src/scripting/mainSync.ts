import { useStore } from '../store'
import type { ToMain, ToScripting } from './protocol'

const send = (m: ToScripting): void => window.api.toScripting(m)

function sendState(): void {
  const s = useStore.getState()
  send({
    type: 'state',
    objects: s.project.objects.map((o) => ({ id: o.id, name: o.name, kind: o.kind, graph: o.graph, animated: Object.keys(o.tracks).length > 0, visible: o.visible, color: o.color })),
    variables: s.project.variables ?? [],
    fps: s.project.fps,
    selectedId: s.selectedId,
    cameraId: s.project.cameraId,
    canUndo: s.past.length > 0,
    canRedo: s.future.length > 0
  })
}

/** Runs in the main window: answers the scripting window and keeps it up to date. */
export function startMainSync(): () => void {
  const offRelay = window.api.onRelay((raw) => {
    const m = raw as ToMain | { type: 'scripting-opened' | 'scripting-closed' }
    const s = useStore.getState()
    switch (m.type) {
      case 'scripting-opened': s.set({ scriptingOpen: true }); break
      case 'scripting-closed': s.set({ scriptingOpen: false }); break
      case 'hello': sendState(); sendTime(); break
      case 'setGraph': s.setGraph(m.id, m.graph, m.history); break
      case 'setVariables': s.setVariables(m.variables, m.history); break
      case 'setScript': s.setScript(m.id, m.graph, m.addVariables); break
      case 'select': s.set({ selectedId: m.id }); break
      case 'undo': s.undo(); break
      case 'redo': s.redo(); break
      case 'togglePlay': s.set({ playing: !s.playing }); break
      case 'seek': s.set({ playing: false }); s.setTime(m.time); break
    }
  })

  let lastTimeSent = 0
  const sendTime = (): void => {
    const s = useStore.getState()
    send({ type: 'time', time: s.time, playing: s.playing, duration: s.project.duration })
    lastTimeSent = performance.now()
  }

  let pending = false
  const offStore = useStore.subscribe((s, prev) => {
    if (!s.scriptingOpen) return
    if (s.project.objects !== prev.project.objects || s.project.variables !== prev.project.variables || s.project.fps !== prev.project.fps || s.selectedId !== prev.selectedId || s.past !== prev.past || s.future !== prev.future || s.project.cameraId !== prev.project.cameraId) {
      if (!pending) {
        pending = true
        queueMicrotask(() => {
          pending = false
          sendState()
        })
      }
    }
    if (s.time !== prev.time || s.playing !== prev.playing || s.project.duration !== prev.project.duration) {
      // ~30 updates a second is plenty for live values.
      if (performance.now() - lastTimeSent > 33 || !s.playing) sendTime()
    }
  })
  return () => {
    offRelay()
    offStore()
  }
}
