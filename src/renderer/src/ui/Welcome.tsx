import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { useSettings } from '../appSettings'
import { TEMPLATES, type TemplateId } from '../core/templates'
import type { RecoveryMeta } from '../../../shared/ipc'
import { Icon } from './icons'
import { ago } from './settings/SettingsDialog'
import { forgetThumb, thumbOf } from './thumbs'


/** "C:\Users\me\Videos\clips\x.orbit" -> "…\Videos\clips": enough to tell projects apart. */
export function shortFolder(p: string): string {
  const sep = p.includes('\\') ? '\\' : '/'
  const parts = p.split(/[\\/]/).filter(Boolean).slice(0, -1)
  return parts.length > 2 ? `…${sep}${parts.slice(-2).join(sep)}` : p.replace(/[\\/][^\\/]*$/, '') || sep
}

export function Welcome(): JSX.Element | null {
  const open = useStore((s) => s.welcomeOpen)
  const set = useStore((s) => s.set)
  const { settings, update } = useSettings()
  const [recovery, setRecovery] = useState<RecoveryMeta | null>(null)

  useEffect(() => {
    if (open) window.api.peekRecovery().then(setRecovery)
  }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        set({ welcomeOpen: false })
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, set])
  if (!open) return null

  const s = useStore.getState()
  const restore = async (): Promise<void> => {
    const json = await window.api.readRecovery()
    if (json && s.openJson(json, recovery?.path ?? null, { dirty: true })) s.flash('Restored your unsaved work')
  }
  const discard = async (): Promise<void> => {
    await window.api.clearRecovery()
    setRecovery(null)
  }

  return (
    <div className="welcome-bg">
      <div className="welcome" role="dialog" aria-label="Start">
        <header className="welcome-head">
          <img src="./icon.png" alt="" width={48} height={48} />
          <div>
            <h1>Orbit Cut</h1>
            <p className="muted">Make short 3D clips: pick a starting point, or pick up where you left off.</p>
          </div>
          <button className="icon-btn" onClick={() => set({ welcomeOpen: false })} title="Close (Esc)" aria-label="Close"><Icon name="close" /></button>
        </header>

        {recovery && (
          <div className="recovery" role="alert">
            <Icon name="restore" />
            <div>
              <strong>Unsaved work from "{recovery.name}"</strong>
              <span className="muted">Autosaved {ago(recovery.savedAt)}. Orbit Cut closed before it was saved.</span>
            </div>
            <button className="accent" onClick={restore}>Restore</button>
            <button onClick={discard}>Discard</button>
          </div>
        )}

        <div className="welcome-cols">
          <section>
            <h2>Start new</h2>
            <div className="templates">
              {TEMPLATES.map((t) => (
                <button key={t.id} className="template" onClick={() => s.newFromTemplate(t.id)}>
                  <span className={`template-art t-${t.id}`} aria-hidden>
                    <TemplateArt id={t.id} aspect={t.aspect} icon={t.icon} />
                  </span>
                  <span className="template-text">
                    <strong>{t.name}{t.aspect && <span className="t-aspect">{t.aspect}</span>}</strong>
                    <span className="muted">{t.blurb}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
          <section className="welcome-recent">
            <div className="welcome-sub">
              <h2>Recent</h2>
              <button className="tb-btn small" onClick={() => s.open()} title="Open project (Ctrl+O)"><Icon name="folder" size={14} /> Open…</button>
            </div>
            {settings.recent.length === 0 ? (
              <div className="recent-empty">
                <Icon name="clock" size={22} />
                <p className="muted empty">Projects you open or save show up here.</p>
              </div>
            ) : (
              <ul className="recent">
                {settings.recent.map((r) => {
                  const thumb = thumbOf(r.path)
                  return (
                    <li key={r.path}>
                      <button className="recent-open" onClick={() => s.openPath(r.path)} title={r.path}>
                        <span className="recent-thumb">{thumb ? <img src={thumb} alt="" /> : <Icon name="file" size={16} />}</span>
                        <span className="recent-text">
                          <strong>{r.name}</strong>
                          <span className="muted">{shortFolder(r.path)}</span>
                        </span>
                        <span className="faint">{ago(r.openedAt)}</span>
                      </button>
                      <button className="icon-btn recent-x" onClick={() => { forgetThumb(r.path); window.api.removeRecent(r.path) }} title="Remove from list" aria-label={`Remove ${r.name} from recent`}>
                        <Icon name="close" size={14} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>

        <footer className="welcome-foot">
          <label className="check">
            <input type="checkbox" checked={settings.showWelcome} onChange={(e) => update({ showWelcome: e.target.checked })} />
            Show this when Orbit Cut starts
          </label>
          <span className="welcome-tip muted"><kbd>Ctrl</kbd>+<kbd>P</kbd> finds any command</span>
          <button onClick={() => set({ welcomeOpen: false })}>Start with a blank project</button>
        </footer>
      </div>
    </div>
  )
}

/** Little pictures of what each template makes. */
function TemplateArt({ id, aspect, icon }: { id: TemplateId; aspect?: string; icon?: string }): JSX.Element {
  if (aspect && !['blank', 'title', 'kinetic', 'spin'].includes(id)) {
    // Platform templates: the frame shape, with the template's icon inside.
    const [aw, ah] = aspect.split(':').map(Number)
    const h = 70
    const w = Math.min(140, (h * (aw || 16)) / (ah || 9))
    return (
      <svg viewBox="0 0 160 90" width="100%" height="100%">
        <rect x={80 - w / 2} y={10} width={w} height={h} rx="6" fill="#ffffff14" stroke="#fff" strokeOpacity=".55" strokeWidth="1.4" />
        <g transform="translate(68 33)" color="#fff"><Icon name={icon ?? 'file'} size={24} /></g>
      </svg>
    )
  }
  if (id === 'blank') {
    return (
      <svg viewBox="0 0 160 90" width="100%" height="100%">
        <g stroke="currentColor" strokeWidth="1" opacity=".35">
          {[20, 40, 60, 80, 100, 120, 140].map((x) => <line key={x} x1={x} y1="58" x2={80 + (x - 80) * 2.2} y2="96" />)}
          <line x1="0" y1="66" x2="160" y2="66" /><line x1="0" y1="78" x2="160" y2="78" />
        </g>
        <g transform="translate(80 38)" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" opacity=".8">
          <rect x="-14" y="-9" width="20" height="16" rx="3" /><path d="M6 -4l9 -5v16l-9 -5z" />
        </g>
      </svg>
    )
  }
  if (id === 'title') {
    return (
      <svg viewBox="0 0 160 90" width="100%" height="100%">
        <rect x="38" y="30" width="84" height="12" rx="3" fill="#fff" opacity=".95" />
        <rect x="56" y="48" width="48" height="6" rx="3" fill="#fff" opacity=".55" />
        <rect x="123" y="29" width="2" height="14" fill="#ffd36e" />
      </svg>
    )
  }
  if (id === 'kinetic') {
    return (
      <svg viewBox="0 0 160 90" width="100%" height="100%" fontFamily="Arial Black, sans-serif" fontWeight="900">
        <text x="20" y="40" fontSize="15" fill="#fff" opacity=".45" transform="rotate(-6 20 40)">BIG</text>
        <text x="56" y="56" fontSize="24" fill="#fff">BOLD</text>
        <text x="118" y="38" fontSize="12" fill="#ffd36e" transform="rotate(8 118 38)">NOW</text>
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 160 90" width="100%" height="100%">
      <ellipse cx="80" cy="66" rx="34" ry="6" fill="#000" opacity=".25" />
      <g fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M80 18l20 11v22l-20 11-20-11V29z" fill="#ffffff22" />
        <path d="M60 29l20 11 20-11M80 40v22" />
      </g>
      <path d="M44 44a40 12 0 0 0 72 0" fill="none" stroke="#fff" strokeWidth="1.4" strokeDasharray="3 4" opacity=".6" />
    </svg>
  )
}
