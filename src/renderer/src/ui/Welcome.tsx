import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { useSettings } from '../appSettings'
import { TEMPLATES, type TemplateId } from '../core/templates'
import type { RecoveryMeta } from '../../../shared/ipc'
import { Icon } from './icons'
import { ago } from './settings/SettingsDialog'

const TEMPLATE_ICON: Partial<Record<TemplateId, string>> = { blank: 'file', title: 'typeOn', kinetic: 'zoom', spin: 'spin' }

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
          <img src="./icon.png" alt="" width={44} height={44} />
          <div>
            <h1>Orbit Cut</h1>
            <p className="muted">Start something new or pick up where you left off.</p>
          </div>
          <button className="icon-btn" onClick={() => set({ welcomeOpen: false })} title="Close (Esc)"><Icon name="close" /></button>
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
            <h2>New</h2>
            <div className="templates">
              {TEMPLATES.map((t) => (
                <button key={t.id} className="template" onClick={() => s.newFromTemplate(t.id)}>
                  <span className={`template-art t-${t.id}`}><Icon name={TEMPLATE_ICON[t.id] ?? t.icon ?? 'file'} size={22} /></span>
                  <strong>{t.name}{t.aspect && <span className="t-aspect">{t.aspect}</span>}</strong>
                  <span className="muted">{t.blurb}</span>
                </button>
              ))}
            </div>
            <button className="open-btn" onClick={() => s.open()}><Icon name="folder" /> Open a project…</button>
          </section>
          <section>
            <h2>Recent</h2>
            {settings.recent.length === 0 ? (
              <p className="muted empty">Projects you open or save show up here.</p>
            ) : (
              <ul className="recent">
                {settings.recent.map((r) => (
                  <li key={r.path}>
                    <button className="recent-open" onClick={() => s.openPath(r.path)} title={r.path}>
                      <strong>{r.name}</strong>
                      <span className="muted">{shortFolder(r.path)}</span>
                      <span className="faint">{ago(r.openedAt)}</span>
                    </button>
                    <button className="icon-btn recent-x" onClick={() => window.api.removeRecent(r.path)} title="Remove from list" aria-label={`Remove ${r.name} from recent`}>
                      <Icon name="close" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <footer className="welcome-foot">
          <label className="check">
            <input type="checkbox" checked={settings.showWelcome} onChange={(e) => update({ showWelcome: e.target.checked })} />
            Show this when Orbit Cut starts
          </label>
          <button onClick={() => set({ welcomeOpen: false })}>Start with a blank project</button>
        </footer>
      </div>
    </div>
  )
}
