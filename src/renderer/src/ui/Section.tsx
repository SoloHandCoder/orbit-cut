import type { ReactNode } from 'react'
import { create } from 'zustand'
import { Icon } from './icons'

const KEY = 'orbit.sections.closed'
const load = (): Record<string, boolean> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, boolean>
  } catch {
    return {}
  }
}

/** Which Properties sections are folded. Remembered between sessions. */
const useClosed = create<{ closed: Record<string, boolean>; toggle: (id: string) => void }>((set) => ({
  closed: typeof localStorage === 'undefined' ? {} : load(),
  toggle: (id) =>
    set((s) => {
      const closed = { ...s.closed, [id]: !s.closed[id] }
      try { localStorage.setItem(KEY, JSON.stringify(closed)) } catch { /* private mode */ }
      return { closed }
    })
}))

/** A titled group in the Properties panel that folds away when you click its header. */
export function Section({ id, title, icon, aside, children }: { id: string; title: string; icon?: string; aside?: ReactNode; children: ReactNode }): JSX.Element {
  const closed = useClosed((s) => !!s.closed[id])
  const toggle = useClosed((s) => s.toggle)
  return (
    <section className={`sec ${closed ? 'closed' : ''}`} data-section={id}>
      <div className="sec-head">
        <button className="sec-toggle" aria-expanded={!closed} onClick={() => toggle(id)} title={closed ? `Show ${title.toLowerCase()}` : `Fold ${title.toLowerCase()} away`}>
          <Icon name="chevron" size={12} className="sec-chev" />
          {icon && <Icon name={icon} size={14} className="sec-icon" />}
          <span>{title}</span>
        </button>
        {aside && <div className="sec-aside">{aside}</div>}
      </div>
      {!closed && <div className="sec-body">{children}</div>}
    </section>
  )
}
