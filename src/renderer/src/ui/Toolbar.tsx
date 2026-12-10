import { useStore } from '../store'
import { Icon } from './icons'

export function Toolbar({ onExport }: { onExport: () => void }): JSX.Element {
  const s = useStore()
  return (
    <header className="toolbar">
      <div className="brand" title="Orbit Cut">
        <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden>
          <ellipse cx="16" cy="16" rx="13" ry="5.5" fill="none" stroke="#9d7bff" strokeWidth="2.4" transform="rotate(-28 16 16)" />
          <rect x="11.5" y="10.5" width="9" height="11" rx="1.6" fill="#9d7bff" transform="rotate(-8 16 16)" />
          <circle cx="26" cy="9.5" r="2.2" fill="#f5b83d" />
        </svg>
        <span>Orbit Cut</span>
      </div>

      <nav className="tb-group" aria-label="File">
        <button className="icon-btn" onClick={s.newFile} title="New project (Ctrl+N)"><Icon name="file" /></button>
        <button className="icon-btn" onClick={s.open} title="Open project (Ctrl+O)"><Icon name="folder" /></button>
        <button className="icon-btn" onClick={() => s.save()} title="Save (Ctrl+S)"><Icon name="save" /></button>
      </nav>

      <nav className="tb-group" aria-label="Add">
        <button className="tb-btn" onClick={async () => s.addImages(await window.api.importImages())} title="Import images as panels (Ctrl+I)">
          <Icon name="image" /> Images
        </button>
        <button className="icon-btn" onClick={() => s.addObject('box')} title="Add box"><Icon name="box" /></button>
        <button className="icon-btn" onClick={() => s.addObject('sphere')} title="Add sphere"><Icon name="sphere" /></button>
        <button className="icon-btn" onClick={() => s.addObject('plane')} title="Add plane"><Icon name="plane" /></button>
      </nav>

      <nav className="tb-group seg" aria-label="Gizmo">
        {([['translate', 'move', 'Move (W)'], ['rotate', 'rotate', 'Rotate (E)'], ['scale', 'scale', 'Scale (R)']] as const).map(([m, icon, tip]) => (
          <button key={m} className={`icon-btn ${s.gizmo === m ? 'on' : ''}`} onClick={() => s.set({ gizmo: m })} title={tip}><Icon name={icon} /></button>
        ))}
      </nav>

      <nav className="tb-group seg" aria-label="View">
        <button className={`tb-btn ${s.view === 'free' ? 'on' : ''}`} onClick={() => s.set({ view: 'free' })} title="Free view (C)"><Icon name="free" /> Free</button>
        <button className={`tb-btn ${s.view === 'camera' ? 'on' : ''}`} onClick={() => s.set({ view: 'camera' })} title="Look through the camera (C)"><Icon name="camera" /> Camera</button>
      </nav>

      <nav className="tb-group" aria-label="History">
        <button className="icon-btn" onClick={s.undo} disabled={!s.past.length} title="Undo (Ctrl+Z)"><Icon name="undo" /></button>
        <button className="icon-btn" onClick={s.redo} disabled={!s.future.length} title="Redo (Ctrl+Shift+Z)"><Icon name="redo" /></button>
      </nav>

      <div className="spacer" />
      <div className="doc-title" title={s.filePath ?? 'Not saved yet'}>
        {s.project.name}
        {s.dirty && <span className="dirty" title="Unsaved changes" />}
      </div>
      <button className={`tb-btn ${s.scriptingOpen ? 'on' : ''}`} onClick={() => window.api.openScripting()} title="Open the scripting window (Ctrl+K)">
        <Icon name="nodes" /> Scripting
      </button>
      <button className="tb-btn primary" onClick={onExport} title="Export MP4 (Ctrl+E)"><Icon name="export" /> Export</button>
    </header>
  )
}
