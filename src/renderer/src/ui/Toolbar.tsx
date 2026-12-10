import { useStore } from '../store'

export function Toolbar({ onExport }: { onExport: () => void }): JSX.Element {
  const s = useStore()
  const name = s.project.name
  return (
    <header className="toolbar">
      <div className="brand">
        <span className="logo">◉</span> Orbit Cut
      </div>
      <div className="group">
        <button onClick={s.newFile} title="New project (Ctrl+N)">New</button>
        <button onClick={s.open} title="Open project (Ctrl+O)">Open</button>
        <button onClick={() => s.save()} title="Save (Ctrl+S)">Save</button>
      </div>
      <div className="group">
        <button className="accent-soft" onClick={async () => s.addImages(await window.api.importImages())} title="Import images as panels (Ctrl+I)">
          ＋ Images
        </button>
        <button onClick={() => s.addObject('box')}>＋ Box</button>
        <button onClick={() => s.addObject('sphere')}>＋ Sphere</button>
        <button onClick={() => s.addObject('plane')}>＋ Plane</button>
      </div>
      <div className="group seg">
        {(['translate', 'rotate', 'scale'] as const).map((m, i) => (
          <button key={m} className={s.gizmo === m ? 'on' : ''} onClick={() => s.set({ gizmo: m })} title={`${m} (${'WER'[i]})`}>
            {m === 'translate' ? 'Move' : m === 'rotate' ? 'Rotate' : 'Scale'}
          </button>
        ))}
      </div>
      <div className="group seg">
        <button className={s.view === 'free' ? 'on' : ''} onClick={() => s.set({ view: 'free' })} title="Free view (C toggles)">Free view</button>
        <button className={s.view === 'camera' ? 'on' : ''} onClick={() => s.set({ view: 'camera' })} title="Look through camera (C toggles)">🎥 Camera</button>
      </div>
      <div className="group">
        <button onClick={s.undo} disabled={!s.past.length} title="Undo (Ctrl+Z)">↶</button>
        <button onClick={s.redo} disabled={!s.future.length} title="Redo (Ctrl+Shift+Z)">↷</button>
      </div>
      <div className="spacer" />
      <div className="title">{name}{s.dirty ? ' •' : ''}</div>
      <button className="accent" onClick={onExport} title="Export MP4 (Ctrl+E)">Export MP4</button>
    </header>
  )
}
