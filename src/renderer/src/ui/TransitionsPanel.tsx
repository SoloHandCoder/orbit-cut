import { useState } from 'react'
import { useStore } from '../store'
import { TRANSITIONS, transitionAllowed, type TransitionKind } from '../core/transitions'
import { Icon } from './icons'

export const TRANSITION_ICONS: Record<TransitionKind, string> = {
  flyInLeft: 'inLeft', flyInRight: 'inRight', dropIn: 'drop', riseIn: 'rise', spinIn: 'spinIn', zoomPunch: 'zoom', popIn: 'pop',
  flipIn: 'flip', swingIn: 'swing', fadeIn: 'fade', typeOn: 'typeOn', typeOff: 'typeOff', fadeOut: 'fade', flyOutRight: 'outRight', flyOutUp: 'outUp', spinOut: 'spinOut', zoomOut: 'shrink',
  slideUp: 'slideUp', slideDown: 'slideDown', stretchIn: 'stretchIn', rollIn: 'roll', unfold: 'unfold', fromFar: 'fromFar',
  elasticPop: 'elastic', tiltIn: 'tilt', flyOutLeft: 'outLeft', sinkOut: 'sink', toCamera: 'toCamera', flipOut: 'flip',
  rollOut: 'roll', stretchOut: 'stretchOut', fallAway: 'fall'
}

export function TransitionsPanel(): JSX.Element {
  const [dur, setDur] = useState(0.8)
  const apply = useStore((s) => s.applyTransition)
  const time = useStore((s) => s.time)
  const kind = useStore((s) => s.project.objects.find((o) => o.id === s.selectedId)?.kind ?? 'box')
  const entries = Object.entries(TRANSITIONS) as [TransitionKind, (typeof TRANSITIONS)[TransitionKind]][]
  const group = (dir: 'in' | 'out'): JSX.Element => (
    <div className="tile-grid">
      {entries.filter(([, t]) => t.dir === dir && transitionAllowed(t, kind)).map(([k, t]) => (
        <button key={k} className="tile" onClick={() => apply(k, dur)}>
          <Icon name={TRANSITION_ICONS[k]} size={18} />
          <span>{t.label.replace(/ [←→↑]$/, '')}{t.label.match(/[←→↑]$/) ? <em>{t.label.slice(-1)}</em> : null}</span>
        </button>
      ))}
    </div>
  )
  return (
    <div className="tab-body">
      <div className="field-row">
        <label htmlFor="tr-len">Length</label>
        <div className="seg small">
          {[0.3, 0.5, 0.8, 1.2, 2].map((d) => (
            <button key={d} id={d === 0.8 ? 'tr-len' : undefined} className={dur === d ? 'on' : ''} onClick={() => setDur(d)}>{d}s</button>
          ))}
        </div>
      </div>
      <p className="hint">Starts at the playhead ({time.toFixed(2)}s).</p>
      <h3>Bring in</h3>
      <p className="hint tight">Ends where the object is now.</p>
      {group('in')}
      <h3>Take out</h3>
      <p className="hint tight">Starts where the object is now.</p>
      {group('out')}
    </div>
  )
}
