import { flyWantsKey } from '../viewport/fly'
import { useCallback, useEffect, useRef, useState } from 'react'
import { selectionOf, useStore } from '../store'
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
import { startSettingsSync, useSettings } from '../appSettings'
import { startLifecycle } from '../lifecycle'
import { Viewport } from '../viewport/Viewport'
import { Workspace } from './dock/Workspace'
import { DockedScripting, openScripting, scriptingFocused, toggleFiles } from './dock/panels'
import { ViewportBoundary } from '../viewport/ViewportBoundary'

import { ASSET_DRAG, AUDIO_EXT, FONT_EXT, IMG_EXT, MODEL_EXT, VIDEO_EXT, pasteFromClipboard, readAsDataUrl } from './files'
import type { AssetKind } from '../core/types'
import { FilesPanel } from './FilesPanel'
import { CommandPalette, openPalette, usePalette } from './CommandPalette'
import { Tooltips } from './Tooltip'
import { startThumbs } from './thumbs'
import { ViewportHints } from './ViewportHints'
import { Toast } from './Toast'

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
  useEffect(() => startThumbs(), [])
  const openExport = useCallback(() => setExportOpen(true), [])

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

  const pasteHandled = useRef(true)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent): void => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable) return
      const s = useStore.getState()
      if (s.settingsOpen || s.welcomeOpen || s.exporting) return
      pasteHandled.current = true
      e.preventDefault()
      pasteFromClipboard(e.clipboardData)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      if (flyWantsKey(e.key)) return
      // Typing in docked scripting (Delete removes blocks there) mustn't reach the editor's shortcuts.
      if (scriptingFocused() && !(e.ctrlKey || e.metaKey) && e.key !== ' ') return
      const s = useStore.getState()
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === ',') { e.preventDefault(); s.set({ settingsOpen: s.settingsOpen ? null : 'general' }); return }
      if (mod && (k === '=' || k === '+' || k === '-' || k === '0')) {
        // Interface size, in the same steps as Settings > Appearance.
        e.preventDefault()
        const steps = [0.9, 1, 1.1, 1.25, 1.4]
        const cur = useSettings.getState().settings.uiScale
        const i = steps.reduce((b, v, j) => (Math.abs(v - cur) < Math.abs(steps[b] - cur) ? j : b), 0)
        const next = k === '0' ? 1 : steps[Math.max(0, Math.min(steps.length - 1, i + (k === '-' ? -1 : 1)))]
        useSettings.getState().update({ uiScale: next })
        return
      }
      if (s.settingsOpen || s.welcomeOpen || s.exporting) return
      if (mod && k === 'p') { e.preventDefault(); openPalette(); return }
      if (e.key === 'F1') { e.preventDefault(); openPalette(); return }
      if (usePalette.getState().open) return
      if (!mod && e.key === '?') { s.set({ settingsOpen: 'shortcuts' }); return }
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo() }
      else if (mod && k === 'y') { e.preventDefault(); s.redo() }
      else if (mod && k === 's') { e.preventDefault(); s.save(e.shiftKey) }
      else if (mod && k === 'o') { e.preventDefault(); s.open() }
      else if (mod && k === 'n') { e.preventDefault(); s.newFile() }
      else if (mod && k === 'd') { e.preventDefault(); s.duplicateSelected() }
      else if (mod && k === 'c') { e.preventDefault(); s.copySelected() }
      else if (mod && k === 'v') {
        // The paste event (below) sees pictures on the clipboard. If none comes, paste a copied object.
        pasteHandled.current = false
        setTimeout(() => {
          if (!pasteHandled.current) useStore.getState().paste()
        }, 60)
      }
      else if (mod && k === 'e') { e.preventDefault(); setExportOpen(true) }
      else if (mod && k === 'k') { e.preventDefault(); openScripting() }
      else if (mod && k === 'a') { e.preventDefault(); s.selectAll() }
      else if (mod && k === 'l') { e.preventDefault(); toggleFiles() }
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
      else if (k === '[') s.jumpToBeat(-1)
      else if (k === ']') s.jumpToBeat(1)
      else if (k === 'f' && s.selectedId) s.focusSelected()
      else if (k === 'f2' && s.selectedId) s.set({ renamingId: s.selectedId })
      else if (k === 'w') s.set({ gizmo: 'translate' })
      else if (k === 'e') s.set({ gizmo: 'rotate' })
      else if (k === 'r') s.set({ gizmo: 'scale' })
      else if (k === 'c') s.set({ view: s.view === 'free' ? 'camera' : 'free' })
      else if (k === 'escape') s.set({ selectedId: null, selectedIds: [], selectedKey: null, selectedClipId: null })
      else if (k === 'delete' || k === 'backspace') {
        if (s.selectedClipId) s.removeClip(s.selectedClipId)
        else if (s.selectedKey) s.deleteKey(s.selectedKey)
        else {
          const n = selectionOf(s).length
          if (n && useSettings.getState().settings.confirmDelete && !window.confirm(n === 1 ? 'Delete the selected object?' : `Delete ${n} objects?`)) return
          s.removeSelected()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const onDrop = async (e: React.DragEvent): Promise<void> => {
    e.preventDefault()
    setDragOver(false)
    const asset = e.dataTransfer.getData(ASSET_DRAG)
    if (asset) {
      const a = JSON.parse(asset) as { kind: AssetKind; id: string }
      useStore.getState().placeAsset(a.kind, a.id)
      return
    }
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
    for (const [kind, re] of [['video', VIDEO_EXT], ['model', MODEL_EXT]] as const) {
      const picked = await Promise.all(files.filter((f) => re.test(f.name)).map(readAsDataUrl))
      if (!picked.length) continue
      for (const id of await s.addToLibrary(kind, picked)) useStore.getState().placeAsset(kind, id)
    }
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
        if (e.dataTransfer.types.includes(ASSET_DRAG)) {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
          return
        }
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={onDrop}
    >
      <Toolbar onExport={openExport} />
      <UpdateBanner />
      <Workspace
        panels={{
          viewport: <div className="viewport-shell"><ViewportBoundary><Viewport /></ViewportBoundary><ViewportHints /></div>,
          outliner: <Outliner />,
          files: <FilesPanel />,
          inspector: <Inspector />,
          timeline: <div className="bottom-timeline"><Timeline /></div>,
          scripting: <DockedScripting />
        }}
      />
      {exportOpen && <ExportDialog onClose={() => setExportOpen(false)} />}
      <SettingsDialog />
      <Welcome />
      <CommandPalette onExport={openExport} />
      <Toast text={toast} />
      <Tooltips />
      {dragOver && (
        <div className="drop-hint">
          <svg width="28" height="28" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M2.5 11v2.5h11V11" /></svg>
          <strong>Drop to add</strong>
          <span>Pictures, videos, 3D models, sounds, fonts or an .orbit project</span>
        </div>
      )}
    </div>
  )
}
