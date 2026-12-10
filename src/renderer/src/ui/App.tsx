import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { Toolbar } from './Toolbar'
import { Outliner } from './Outliner'
import { Inspector } from './Inspector'
import { Timeline } from './Timeline'
import { NodeEditor } from './NodeEditor'
import { ExportDialog } from './ExportDialog'
import { UpdateBanner } from './UpdateBanner'
import { Viewport } from '../viewport/Viewport'
import { ViewportBoundary } from '../viewport/ViewportBoundary'

const IMG_EXT = /\.(png|jpe?g|webp|gif|bmp|svg)$/i

export function App(): JSX.Element {
  const bottomTab = useStore((s) => s.bottomTab)
  const toast = useStore((s) => s.toast)
  const name = useStore((s) => s.project.name)
  const dirty = useStore((s) => s.dirty)
  const set = useStore((s) => s.set)
  const [exportOpen, setExportOpen] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  useEffect(() => {
    document.title = `${dirty ? '• ' : ''}${name} — Orbit Cut`
  }, [name, dirty])

  useEffect(() => {
    window.api.initialFile().then((f) => f && useStore.getState().openJson(f.json, f.path))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const s = useStore.getState()
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo() }
      else if (mod && k === 'y') { e.preventDefault(); s.redo() }
      else if (mod && k === 's') { e.preventDefault(); s.save(e.shiftKey) }
      else if (mod && k === 'o') { e.preventDefault(); s.open() }
      else if (mod && k === 'n') { e.preventDefault(); s.newFile() }
      else if (mod && k === 'd') { e.preventDefault(); s.duplicateSelected() }
      else if (mod && k === 'e') { e.preventDefault(); setExportOpen(true) }
      else if (mod && k === 'i') { e.preventDefault(); window.api.importImages().then(s.addImages) }
      else if (mod) return
      else if (k === ' ') { e.preventDefault(); s.set({ playing: !s.playing }) }
      else if (k === 'home') s.setTime(0)
      else if (k === 'end') s.setTime(s.project.duration)
      else if (k === 'arrowleft') s.setTime(s.time - 1 / s.project.fps)
      else if (k === 'arrowright') s.setTime(s.time + 1 / s.project.fps)
      else if (k === 'w') s.set({ gizmo: 'translate' })
      else if (k === 'e') s.set({ gizmo: 'rotate' })
      else if (k === 'r') s.set({ gizmo: 'scale' })
      else if (k === 'c') s.set({ view: s.view === 'free' ? 'camera' : 'free' })
      else if (k === 'escape') s.set({ selectedId: null, selectedKey: null })
      else if (k === 'delete' || k === 'backspace') {
        if (s.bottomTab === 'nodes') return
        if (s.selectedKey) s.deleteKey(s.selectedKey)
        else s.removeSelected()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const onDrop = async (e: React.DragEvent): Promise<void> => {
    e.preventDefault()
    setDragOver(false)
    const files = [...e.dataTransfer.files]
    const orbit = files.find((f) => f.name.toLowerCase().endsWith('.orbit'))
    if (orbit) return useStore.getState().openJson(await orbit.text(), null)
    const imgs = await Promise.all(
      files.filter((f) => IMG_EXT.test(f.name)).map(
        (f) => new Promise<{ name: string; dataUrl: string }>((resolve) => {
          const r = new FileReader()
          r.onload = () => resolve({ name: f.name.replace(/\.[^.]+$/, ''), dataUrl: String(r.result) })
          r.readAsDataURL(f)
        })
      )
    )
    useStore.getState().addImages(imgs)
  }

  return (
    <div
      className={`app ${dragOver ? 'drag' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={onDrop}
    >
      <Toolbar onExport={() => setExportOpen(true)} />
      <UpdateBanner />
      <div className="main">
        <Outliner />
        <ViewportBoundary>
          <Viewport />
        </ViewportBoundary>
        <Inspector />
      </div>
      <div className="bottom">
        <div className="tabs">
          <button className={bottomTab === 'timeline' ? 'on' : ''} onClick={() => set({ bottomTab: 'timeline' })}>Timeline</button>
          <button className={bottomTab === 'nodes' ? 'on' : ''} onClick={() => set({ bottomTab: 'nodes' })}>Node editor</button>
        </div>
        {bottomTab === 'timeline' ? <Timeline /> : <NodeEditor />}
      </div>
      {exportOpen && <ExportDialog onClose={() => setExportOpen(false)} />}
      {toast && <div className="toast">{toast}</div>}
      {dragOver && <div className="drop-hint">Drop images to add them as panels</div>}
    </div>
  )
}
