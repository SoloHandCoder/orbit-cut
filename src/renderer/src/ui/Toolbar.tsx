import { panelShowing, useStore } from '../store'
import { useState } from 'react'
import { useSettings } from '../appSettings'
import { areaOf } from './dock/layout'
import { openScripting, toggleFiles } from './dock/panels'
import { Icon } from './icons'
import { Menu } from './Menu'
import { importAndPlace, shapeItems } from './sceneMenus'
import { openPalette } from './CommandPalette'

export function Toolbar({ onExport }: { onExport: () => void }): JSX.Element {
  const s = useStore()
  const [menu, setMenu] = useState<'import' | 'shapes' | 'scripting' | null>(null)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const setMenuAt = setAt
  const layout = useSettings((st) => st.settings.layout)
  const filesShowing = useStore((st) => panelShowing(st, 'files'))
  const scriptingDocked = areaOf(layout, 'scripting') !== null
  const open = (which: 'import' | 'shapes', e: React.MouseEvent): void => {
    const r = e.currentTarget.getBoundingClientRect()
    setAt({ x: r.left, y: r.bottom + 4 })
    setMenu(menu === which ? null : which)
  }
  return (
    <header className="toolbar">
      <div className="brand" title="Orbit Cut">
        <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden>
          <defs>
            <linearGradient id="brand-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b1f78" /><stop offset=".6" stopColor="#b04b9a" /><stop offset="1" stopColor="#ffb070" /></linearGradient>
          </defs>
          <path d="M4 18A12 5 -18 0 1 28 13" fill="none" stroke="#9d7bff" strokeWidth="2.2" strokeLinecap="round" opacity=".55" />
          <path d="M12.3 8.6 L21.6 9.6 L20.9 22 L11.6 21 Z" fill="url(#brand-sky)" stroke="#fff" strokeWidth="1" strokeLinejoin="round" />
          <circle cx="16.6" cy="17.4" r="2.3" fill="#ffe0a3" />
          <path d="M28 13A12 5 -18 0 1 4 18" fill="none" stroke="#b9a4ff" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="6.6" y="18.6" width="4" height="4" rx=".8" transform="rotate(45 8.6 20.6)" fill="#f5b83d" stroke="#1b1c21" strokeWidth="1" />
        </svg>
        <span>Orbit Cut</span>
      </div>

      <nav className="tb-group" aria-label="File">
        <button className="icon-btn" onClick={() => s.set({ welcomeOpen: true })} title="Start screen: templates and recent projects" aria-label="Start screen"><Icon name="home" /></button>
        <button className="icon-btn" onClick={s.newFile} title="New project (Ctrl+N)" aria-label="New project"><Icon name="file" /></button>
        <button className="icon-btn" onClick={s.open} title="Open project (Ctrl+O)" aria-label="Open project"><Icon name="folder" /></button>
        <button className="icon-btn" onClick={() => s.save()} title="Save (Ctrl+S)" aria-label="Save"><Icon name="save" /></button>
      </nav>

      <nav className="tb-group" aria-label="Add">
        <button
          className={`tb-btn ${menu === 'import' ? 'on' : ''}`}
          aria-haspopup="menu"
          aria-expanded={menu === 'import'}
          onClick={(e) => open('import', e)}
          title="Bring in pictures, videos, 3D models or sound"
        >
          <Icon name="image" /> Import
        </button>
        <button className="tb-btn" onClick={s.addText} title="Add text (T)"><Icon name="text" /> Text</button>
        <button
          className={`tb-btn ${menu === 'shapes' ? 'on' : ''}`}
          aria-haspopup="menu"
          aria-expanded={menu === 'shapes'}
          onClick={(e) => open('shapes', e)}
          title="Add a shape or a star field (or right-click the 3D view)"
        >
          <Icon name="shapes" /> Shapes
        </button>
        {menu && at && (
          <Menu
            x={at.x}
            y={at.y}
            items={menu === 'shapes' ? shapeItems() : menu === 'scripting' ? [
              scriptingDocked
                ? { label: 'Open in its own window', icon: 'external', onSelect: () => s.undockScripting() }
                : { label: 'Put it inside this window', icon: 'dock', onSelect: () => s.dockScripting() }
            ] : [
              { label: 'Images…', icon: 'image', shortcut: 'Ctrl+I', onSelect: async () => s.addImages(await window.api.importImages()) },
              { label: 'Video…', icon: 'video', onSelect: () => void importAndPlace('video') },
              { label: '3D model…', icon: 'model', onSelect: () => void importAndPlace('model') },
              { label: 'Audio…', icon: 'music', onSelect: async () => s.addSounds(await window.api.importAudio()) }
            ]}
            onClose={() => setMenu(null)}
          />
        )}
      </nav>

      <nav className="tb-group seg" aria-label="Gizmo">
        {([['translate', 'move', 'Move (W)'], ['rotate', 'rotate', 'Rotate (E)'], ['scale', 'scale', 'Scale (R)']] as const).map(([m, icon, tip]) => (
          <button key={m} className={`icon-btn ${s.gizmo === m ? 'on' : ''}`} onClick={() => s.set({ gizmo: m })} title={tip} aria-label={tip}><Icon name={icon} /></button>
        ))}
      </nav>

      <nav className="tb-group seg" aria-label="View">
        <button className={`tb-btn ${s.view === 'free' ? 'on' : ''}`} onClick={() => s.set({ view: 'free' })} title="Free view (C)"><Icon name="free" /> Free</button>
        <button className={`tb-btn ${s.view === 'camera' ? 'on' : ''}`} onClick={() => s.set({ view: 'camera' })} title="Look through the camera (C)"><Icon name="camera" /> Camera</button>
      </nav>

      <nav className="tb-group" aria-label="History">
        <button className="icon-btn" onClick={s.undo} disabled={!s.past.length} title="Undo (Ctrl+Z)" aria-label="Undo"><Icon name="undo" /></button>
        <button className="icon-btn" onClick={s.redo} disabled={!s.future.length} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Icon name="redo" /></button>
      </nav>

      <div className="spacer" />
      <div className="doc-title" title={`${s.filePath ?? 'Not saved yet'}${s.dirty && s.lastAutosave ? `\nRecovery copy autosaved ${new Date(s.lastAutosave).toLocaleTimeString()}` : ''}`}>
        {s.project.name}
        {s.dirty && <span className="dirty" title="Unsaved changes" />}
      </div>
      <button className="tb-search" onClick={openPalette} title="Find any command, object or setting (Ctrl+P)" aria-label="Search commands">
        <Icon name="search" size={14} />
        <span className="tb-search-text">Search</span>
        <kbd>Ctrl P</kbd>
      </button>
      <button
        className={`tb-btn ${filesShowing ? 'on' : ''}`}
        onClick={toggleFiles}
        title="Project files: every picture, sound and font in this project (Ctrl+L)"
        aria-pressed={filesShowing}
      >
        <Icon name="library" /> Project files
      </button>
      <button
        className={`tb-btn ${s.scriptingOpen || scriptingDocked ? 'on' : ''}`}
        onClick={openScripting}
        onContextMenu={(e) => {
          e.preventDefault()
          setMenuAt({ x: e.clientX, y: e.clientY })
          setMenu('scripting')
        }}
        title={scriptingDocked ? 'Show scripting (Ctrl+K). Right-click to open it in its own window' : 'Open the scripting window (Ctrl+K). Right-click to put it inside this window instead'}
      >
        <Icon name="nodes" /> Scripting
      </button>
      <button className="icon-btn" onClick={() => s.set({ settingsOpen: 'general' })} title="Settings (Ctrl+,)" aria-label="Settings"><Icon name="settings" /></button>
      <button className="tb-btn primary" onClick={onExport} title="Export MP4 (Ctrl+E)"><Icon name="export" /> Export</button>
    </header>
  )
}
