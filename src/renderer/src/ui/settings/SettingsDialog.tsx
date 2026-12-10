import { useEffect, useState } from 'react'
import { useStore, type SettingsSection } from '../../store'
import { useSettings } from '../../appSettings'
import { EASE_PRESETS } from '../../core/presets'
import type { UpdateState } from '../../../../shared/ipc'
import { Icon } from '../icons'
import { SHORTCUTS } from '../shortcuts'
import { Choice, Row, Toggle } from './controls'

const SECTIONS: [SettingsSection, string, string][] = [
  ['updates', 'Updates', 'refresh'],
  ['general', 'General', 'sliders'],
  ['editor', 'Editor', 'grid'],
  ['export', 'Export', 'export'],
  ['performance', 'Performance', 'gauge'],
  ['shortcuts', 'Shortcuts', 'keyboard'],
  ['about', 'About', 'info']
]

export function ago(ts: number | null, now = Date.now()): string {
  if (!ts) return 'never'
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 45) return 'just now'
  const m = Math.round(s / 60)
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`
  const d = Math.round(h / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}

export function SettingsDialog(): JSX.Element | null {
  const section = useStore((s) => s.settingsOpen)
  const set = useStore((s) => s.set)
  useEffect(() => {
    if (!section) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        set({ settingsOpen: null })
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [section, set])
  if (!section) return null
  return (
    <div className="modal-bg" onPointerDown={(e) => e.target === e.currentTarget && set({ settingsOpen: null })}>
      <div className="modal settings" role="dialog" aria-label="Settings">
        <nav className="set-nav" aria-label="Settings sections">
          <h2>Settings</h2>
          {SECTIONS.map(([id, label, icon]) => (
            <button key={id} className={section === id ? 'on' : ''} aria-current={section === id} onClick={() => set({ settingsOpen: id })}>
              <Icon name={icon} /> {label}
            </button>
          ))}
        </nav>
        <div className="set-body">
          <header>
            <h3>{SECTIONS.find((x) => x[0] === section)?.[1]}</h3>
            <button className="icon-btn" onClick={() => set({ settingsOpen: null })} title="Close (Esc)"><Icon name="close" /></button>
          </header>
          <div className="set-scroll">
            {section === 'updates' && <UpdatesSection />}
            {section === 'general' && <GeneralSection />}
            {section === 'editor' && <EditorSection />}
            {section === 'export' && <ExportSection />}
            {section === 'performance' && <PerformanceSection />}
            {section === 'shortcuts' && <ShortcutsSection />}
            {section === 'about' && <AboutSection />}
          </div>
        </div>
      </div>
    </div>
  )
}

function useUpdateState(): UpdateState {
  const [st, setSt] = useState<UpdateState>({ status: 'idle' })
  useEffect(() => {
    window.api.updateState().then(setSt)
    return window.api.onUpdate(setSt)
  }, [])
  return st
}

function UpdatesSection(): JSX.Element {
  const { settings, update } = useSettings()
  const st = useUpdateState()
  const [version, setVersion] = useState('')
  useEffect(() => void window.api.version().then(setVersion), [])
  const busy = st.status === 'checking' || st.status === 'downloading'

  const line: Record<UpdateState['status'], string> = {
    idle: `Last checked ${ago(settings.lastUpdateCheck)}.`,
    dev: 'This is a development build, so it doesn\'t update itself.',
    checking: 'Checking GitHub for a new version…',
    none: 'You have the latest version.',
    available: `Version ${st.version} is available.`,
    downloading: `Downloading version ${st.version ?? ''}… ${st.percent ?? 0}%`,
    ready: `Version ${st.version} is downloaded. Restart to finish updating.`,
    error: `Couldn't check for updates: ${st.message ?? 'unknown error'}`
  }

  return (
    <>
      <div className={`update-card ${st.status}`}>
        <div className="update-card-text">
          <strong>Orbit Cut {version}</strong>
          <span role="status">{line[st.status]}</span>
          {st.status === 'downloading' && <div className="progress slim"><div style={{ width: `${st.percent ?? 0}%` }} /></div>}
        </div>
        {st.status === 'ready' ? (
          <button className="accent" onClick={() => window.api.installUpdate()}><Icon name="restore" /> Restart and update</button>
        ) : st.status === 'available' ? (
          <button className="accent" onClick={() => window.api.downloadUpdate()}><Icon name="download" /> Download</button>
        ) : (
          <button onClick={() => window.api.checkUpdate()} disabled={busy || st.status === 'dev'}>
            <Icon name="refresh" className={st.status === 'checking' ? 'spinning' : ''} /> Check for updates
          </button>
        )}
      </div>
      <Row label="Check for updates when Orbit Cut starts" hint="Looks for a new release on GitHub a few seconds after opening." htmlFor="s-check">
        <Toggle id="s-check" label="Check on start" checked={settings.checkUpdatesOnStart} onChange={(v) => update({ checkUpdatesOnStart: v })} />
      </Row>
      <Row label="Download updates automatically" hint="Downloads in the background and installs the next time you quit. Turn off to choose when to download." htmlFor="s-dl">
        <Toggle id="s-dl" label="Download automatically" checked={settings.autoDownloadUpdates} onChange={(v) => update({ autoDownloadUpdates: v })} />
      </Row>
      <Row label="What's new" hint="Every version and its notes are on the Releases page.">
        <button onClick={() => window.api.openReleases()}><Icon name="external" /> Release notes</button>
      </Row>
    </>
  )
}

function GeneralSection(): JSX.Element {
  const { settings, update } = useSettings()
  const lastAutosave = useStore((s) => s.lastAutosave)
  return (
    <>
      <Row
        label="Autosave unsaved work"
        hint={<>Keeps a recovery copy so a crash or power cut doesn't lose your work. Your project file is only changed when you save.{lastAutosave ? ` Last autosave ${ago(lastAutosave)}.` : ''}</>}
      >
        <Choice label="Autosave interval" value={settings.autosaveMinutes} onChange={(v) => update({ autosaveMinutes: v })} options={[[0, 'Off'], [1, '1 min'], [2, '2 min'], [5, '5 min']]} />
      </Row>
      <Row label="Show the start screen" hint="Recent projects and templates when Orbit Cut opens." htmlFor="s-welcome">
        <Toggle id="s-welcome" label="Show start screen" checked={settings.showWelcome} onChange={(v) => update({ showWelcome: v })} />
      </Row>
      <Row label="Recent projects" hint={`${settings.recent.length} in the list.`}>
        <button onClick={() => window.api.clearRecent()} disabled={!settings.recent.length}>Clear list</button>
      </Row>
    </>
  )
}

function EditorSection(): JSX.Element {
  const { settings, update } = useSettings()
  return (
    <>
      <Row label="Speed curve for new keyframes" hint="You can still change any curve afterwards." htmlFor="s-ease">
        <select id="s-ease" value={settings.defaultEase} onChange={(e) => update({ defaultEase: e.target.value })}>
          {Object.keys(EASE_PRESETS).map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
      </Row>
      <Row label="Auto-key on when a project opens" hint="Changing a value at a new time adds a keyframe." htmlFor="s-ak">
        <Toggle id="s-ak" label="Auto-key on start" checked={settings.autoKeyOnStart} onChange={(v) => update({ autoKeyOnStart: v })} />
      </Row>
      <Row label="Snap keyframes to frames" hint="Hold Alt while dragging to place one freely." htmlFor="s-ks">
        <Toggle id="s-ks" label="Snap keyframes" checked={settings.keySnap} onChange={(v) => update({ keySnap: v })} />
      </Row>
      <Row label="Snap when moving and scaling" hint="Step size for the move and scale handles.">
        <Choice label="Move snap" value={settings.moveSnap} onChange={(v) => update({ moveSnap: v })} options={[[0, 'Off'], [0.1, '0.1'], [0.25, '0.25'], [0.5, '0.5'], [1, '1']]} />
      </Row>
      <Row label="Snap when rotating">
        <Choice label="Rotate snap" value={settings.rotateSnap} onChange={(v) => update({ rotateSnap: v })} options={[[0, 'Off'], [5, '5°'], [15, '15°'], [45, '45°']]} />
      </Row>
      <Row label="Show the floor grid" htmlFor="s-grid">
        <Toggle id="s-grid" label="Show grid" checked={settings.showGrid} onChange={(v) => update({ showGrid: v })} />
      </Row>
      <Row label="Framing guides in camera view" hint="Rule-of-thirds lines and a safe-area box. Never exported." htmlFor="s-guides">
        <Toggle id="s-guides" label="Framing guides" checked={settings.framingGuides} onChange={(v) => update({ framingGuides: v })} />
      </Row>
    </>
  )
}

function ExportSection(): JSX.Element {
  const { settings, update } = useSettings()
  return (
    <>
      <p className="hint">What the export window starts with. You can still change them per export.</p>
      <Row label="Resolution">
        <Choice label="Resolution" value={settings.exportRes} onChange={(v) => update({ exportRes: v })} options={[['720p', '720p'], ['1080p', '1080p'], ['4K', '4K']]} />
      </Row>
      <Row label="Frame rate">
        <Choice label="Frame rate" value={settings.exportFps} onChange={(v) => update({ exportFps: v })} options={[[24, '24'], [30, '30'], [60, '60']]} />
      </Row>
      <Row label="Quality">
        <Choice label="Quality" value={settings.exportQuality} onChange={(v) => update({ exportQuality: v })} options={[['high', 'High'], ['standard', 'Smaller file']]} />
      </Row>
      <Row label="Open the folder when an export finishes" htmlFor="s-reveal">
        <Toggle id="s-reveal" label="Open folder after export" checked={settings.revealAfterExport} onChange={(v) => update({ revealAfterExport: v })} />
      </Row>
    </>
  )
}

function PerformanceSection(): JSX.Element {
  const { settings, update } = useSettings()
  return (
    <>
      <Row label="Preview quality" hint="Lower it if playback stutters on a slower computer. Exports always render at full quality.">
        <Choice label="Preview quality" value={settings.previewQuality} onChange={(v) => update({ previewQuality: v })} options={[['full', 'Full'], ['balanced', 'Balanced'], ['fast', 'Fast']]} />
      </Row>
    </>
  )
}

function ShortcutsSection(): JSX.Element {
  return (
    <div className="shortcuts">
      {SHORTCUTS.map((g) => (
        <section key={g.group}>
          <h4>{g.group}</h4>
          <dl>
            {g.items.map(([k, what]) => (
              <div key={k}>
                <dt>{g.plain ? k : k.split(' / ').map((part, i) => <span key={i}>{i > 0 && ' / '}<kbd>{part}</kbd></span>)}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

function AboutSection(): JSX.Element {
  const [version, setVersion] = useState('')
  useEffect(() => void window.api.version().then(setVersion), [])
  return (
    <div className="about">
      <img src="./icon.png" alt="" width={72} height={72} onError={(e) => (e.currentTarget.style.display = 'none')} />
      <div>
        <strong>Orbit Cut {version}</strong>
        <p className="hint">A simple 3D animation editor for making clips.</p>
        <p className="hint">Built with Electron, Three.js, React and ffmpeg.</p>
        <div className="row buttons">
          <button onClick={() => window.open('https://github.com/SoloHandCoder/orbit-cut')}><Icon name="external" /> GitHub</button>
          <button onClick={() => window.api.openReleases()}><Icon name="external" /> Release notes</button>
        </div>
      </div>
    </div>
  )
}
