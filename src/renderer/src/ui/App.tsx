import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { startMainSync } from '../scripting/mainSync'
import { startPlaybackSync } from '../audio/playback'
import { Toolbar } from './Toolbar'
import { Outliner } from './Outliner'
import { Inspector } from './Inspector'
import { Timeline } from './Timeline'
import { ExportDialog } from './ExportDialog'
import { UpdateBanner } from './UpdateBanner'
import { SettingsDialog } from './settings/SettingsDialog'
import { Welcome } from './Welcome'
import { startSettingsSync } from '../appSettings'
import { startLifecycle } from '../lifecycle'
import { Viewport } from '../viewport/Viewport'
import { ViewportBoundary } from '../viewport/ViewportBoundary'

const IMG_EXT = /\.(png|jpe?g|webp|gif|bmp|svg)$/i
const AUDIO_EXT = /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i
const FONT_EXT = /\.(ttf|otf|woff2?)$/i

const readAsDataUrl = (f: File): Promise<{ name: string; dataUrl: string }> =>
  new Promise((resolve) => {
    const r = new FileReader()
    r.onload = () => resolve({ name: f.name.replace(/\.[^.]+$/, ''), dataUrl: String(r.result) })
    r.readAsDataURL(f)
  })

export function App(): JSX.Element {
  const toast = useStore((s) => s.toast)
  const name = useStore((s) => s.project.name)
  const dirty = useStore((s) => s.dirty)
  const [exportOpen, setExportOpen] = useState(false)
  const [dragOver, setDragOver] = useState(false)

  useEffect(() => {
    document.title = `${dirty ? '• ' : ''}${name} — Orbit Cut`
  }, [name, dirty])

  useEffect(() => startMainSync(), [])
  useEffect(() => startPlaybackSync(), [])

  useEffect(() => startLifecycle(), [])

  useEffect(() => {
    let live = true
    ;(async () => {
      const settings = await startSettingsSync()
      if (!live) return
      useStore.setState({ autoKey: settings.autoKeyOnStart })
      const f = await window.api.initialFile()
      if (f) useStore.getState().openJson(f.json, f.path)
      else if (settings.showWelcome || (await window.api.peekRecovery())) useStore.setState({ welcomeOpen: true })
    })()
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      const s = useStore.getState()
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === ',') { e.preventDefault(); s.set({ settingsOpen: s.settingsOpen ? null : 'general' }); return }
      if (s.settingsOpen || s.welcomeOpen || s.exporting) return
      if (!mod && e.key === '?') { s.set({ settingsOpen: 'shortcuts' }); return }
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo() }
      else if (mod && k === 'y') { e.preventDefault(); s.redo() }
      else if (mod && k === 's') { e.preventDefault(); s.save(e.shiftKey) }
      else if (mod && k === 'o') { e.preventDefault(); s.open() }
      else if (mod && k === 'n') { e.preventDefault(); s.newFile() }
      else if (mod && k === 'd') { e.preventDefault(); s.duplicateSelected() }
      else if (mod && k === 'c') { e.preventDefault(); s.copySelected() }
      else if (mod && k === 'v') { e.preventDefault(); s.paste() }
      else if (mod && k === 'e') { e.preventDefault(); setExportOpen(true) }
      else if (mod && k === 'k') { e.preventDefault(); window.api.openScripting() }
      else if (mod && k === 'i') { e.preventDefault(); window.api.importImages().then(s.addImages) }
      else if (mod) return
      else if (k === ' ') { e.preventDefault(); s.set({ playing: !s.playing }) }
      else if (k === 'home') s.setTime(0)
      else if (k === 'end') s.setTime(s.project.duration)
      else if (k === 'arrowleft') s.setTime(s.time - 1 / s.project.fps)
      else if (k === 'arrowright') s.setTime(s.time + 1 / s.project.fps)
      else if (k === 't') s.addText()
      else if (k === ',') s.jumpToKey(-1)
      else if (k === '.') s.jumpToKey(1)
      else if (k === 'f' && s.selectedId) s.focusSelected()
      else if (k === 'f2' && s.selectedId) s.set({ renamingId: s.selectedId })
      else if (k === 'w') s.set({ gizmo: 'translate' })
      else if (k === 'e') s.set({ gizmo: 'rotate' })
      else if (k === 'r') s.set({ gizmo: 'scale' })
      else if (k === 'c') s.set({ view: s.view === 'free' ? 'camera' : 'free' })
      else if (k === 'escape') s.set({ selectedId: null, selectedKey: null, selectedClipId: null })
      else if (k === 'delete' || k === 'backspace') {
        if (s.selectedClipId) s.removeClip(s.selectedClipId)
        else if (s.selectedKey) s.deleteKey(s.selectedKey)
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
    if (orbit) {
      if (await useStore.getState().confirmLeave()) useStore.getState().openJson(await orbit.text(), null)
      return
    }
    const s = useStore.getState()
    const imgs = await Promise.all(files.filter((f) => IMG_EXT.test(f.name)).map(readAsDataUrl))
    if (imgs.length) await s.addImages(imgs)
    const sounds = await Promise.all(files.filter((f) => AUDIO_EXT.test(f.name)).map(readAsDataUrl))
    if (sounds.length) await s.addSounds(sounds)
    for (const f of files.filter((x) => FONT_EXT.test(x.name))) {
      const id = s.addFont(await readAsDataUrl(f))
      const sel = useStore.getState().project.objects.find((o) => o.id === useStore.getState().selectedId)
      if (sel?.kind === 'text') s.updateText(sel.id, { font: id })
      s.flash('Font added')
    }
  }

  return (
    <div
      className={`app ${dragOver ? 'drag' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragOver(true)
      }}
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
        <Timeline />
      </div>
      {exportOpen && <ExportDialog onClose={() => setExportOpen(false)} />}
      <SettingsDialog />
      <Welcome />
      {toast && <div className="toast" role="status">{toast}</div>}
      {dragOver && <div className="drop-hint">Drop images, audio or fonts</div>}
    </div>
  )
}
