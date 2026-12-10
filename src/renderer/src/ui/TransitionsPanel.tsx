import { useState } from 'react'
import { useStore } from '../store'
import { TRANSITIONS, type TransitionKind } from '../core/transitions'

export function TransitionsPanel(): JSX.Element {
  const [dur, setDur] = useState(0.8)
  const apply = useStore((s) => s.applyTransition)
  const entries = Object.entries(TRANSITIONS) as [TransitionKind, (typeof TRANSITIONS)[TransitionKind]][]
  return (
    <div className="section">
      <h3>Transitions</h3>
      <div className="row small">
        <span>Starts at playhead · length</span>
        <select value={dur} onChange={(e) => setDur(+e.target.value)}>
          {[0.3, 0.5, 0.8, 1, 1.5, 2, 3].map((d) => <option key={d} value={d}>{d}s</option>)}
        </select>
      </div>
      <div className="chip-grid">
        {entries.map(([k, t]) => (
          <button key={k} className={`chip ${t.dir}`} onClick={() => apply(k, dur)} title={t.dir === 'in' ? 'Ends where the object is now' : 'Starts where the object is now'}>
            {t.label}
          </button>
        ))}
      </div>
    </div>
  )
}
