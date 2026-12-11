import { timelineBeats } from '../core/beats'
import { useStore } from '../store'
import type { ToMain, ToScripting } from './protocol'

/** Scripting docked in this window listens here instead of over IPC. */
const local = new Set<(m: ToScripting) => void>()
let handler: ((m: ToMain) => void) | null = null

const send = (m: ToScripting): void => {
  // The scripting window, if open (main drops it otherwise), and any docked copy.
  window.api.toScripting(m)
  for (const l of local) l(m)
}

/** For scripting docked in the main window: talk to the editor directly. */
export function connectLocal(listen: (m: ToScripting) => void): { send: (m: ToMain) => void; close: () => void } {
  local.add(listen)
  return {
    send: (m) => handler?.(m),
    close: () => void local.delete(listen)
  }
}

function sendState(): void {
  const s = useStore.getState()
  send({
    type: 'state',
    objects: s.project.objects.map((o) => ({ id: o.id, name: o.name, kind: o.kind, visible: o.visible, color: o.color, text: o.text?.content, base: o.base, tracks: o.tracks })),
    images: Object.values(s.project.images).map((i) => ({ id: i.id, name: i.name })),
    scripts: s.project.scripts ?? [],
    variables: s.project.variables ?? [],
    fps: s.project.fps,
    beats: timelineBeats(s.project.clips, s.project.sounds),
    selectedId: s.selectedId,
    selectedScriptId: s.selectedScriptId,
    cameraId: s.project.cameraId,
    canUndo: s.past.length > 0,
    canRedo: s.future.length > 0
  })
}

/** Runs in the main window: answers the scripting window and keeps it up to date. */
export function startMainSync(): () => void {
  const handle = (m: ToMain | { type: 'scripting-opened' | 'scripting-closed' }): void => {
    const s = useStore.getState()
    switch (m.type) {
      case 'scripting-opened': s.set({ scriptingOpen: true }); break
      case 'scripting-closed': s.set({ scriptingOpen: false }); break
      case 'hello': sendState(); sendTime(); break
      case 'updateScript': s.updateScript(m.script.id, () => m.script, m.history); break
      case 'addScript': s.addScript(m.script, m.addVariables); break
      case 'deleteScript': s.deleteScript(m.id); break
      case 'setVariables': s.setVariables(m.variables, m.history); break
      case 'selectScript': s.set({ selectedScriptId: m.id }); break
      case 'select': s.set({ selectedId: m.id }); break
      case 'undo': s.undo(); break
      case 'redo': s.redo(); break
      case 'togglePlay': s.set({ playing: !s.playing }); break
      case 'seek': s.set({ playing: false }); s.setTime(m.time); break
      case 'dock': s.dockScripting(); break
    }
  }
  handler = handle
  const offRelay = window.api.onRelay((raw) => handle(raw as ToMain))

  let lastTimeSent = 0
  const sendTime = (): void => {
    const s = useStore.getState()
    send({ type: 'time', time: s.time, playing: s.playing, duration: s.project.duration })
    lastTimeSent = performance.now()
  }

  let pending = false
  const offStore = useStore.subscribe((s, prev) => {
    if (!s.scriptingOpen && !local.size) return
    if (s.project.objects !== prev.project.objects || s.project.images !== prev.project.images || s.project.scripts !== prev.project.scripts || s.selectedScriptId !== prev.selectedScriptId || s.project.variables !== prev.project.variables || s.project.fps !== prev.project.fps || s.selectedId !== prev.selectedId || s.past !== prev.past || s.future !== prev.future || s.project.cameraId !== prev.project.cameraId || s.project.clips !== prev.project.clips || s.project.sounds !== prev.project.sounds) {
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
    handler = null
    offRelay()
    offStore()
  }
}
