import { useState } from 'react'
import { selectionOf, useStore } from '../store'
import { TRANSITIONS, transitionAllowed, type TransitionKind } from '../core/transitions'
import { Icon } from './icons'

export const TRANSITION_ICONS: Record<TransitionKind, string> = {
  flyInLeft: 'inLeft', flyInRight: 'inRight', dropIn: 'drop', riseIn: 'rise', spinIn: 'spinIn', zoomPunch: 'zoom', popIn: 'pop',
  flipIn: 'flip', swingIn: 'swing', fadeIn: 'fade', typeOn: 'typeOn', typeOff: 'typeOff', fadeOut: 'fade', flyOutRight: 'outRight', flyOutUp: 'outUp', spinOut: 'spinOut', zoomOut: 'shrink',
  slideUp: 'slideUp', slideDown: 'slideDown', stretchIn: 'stretchIn', rollIn: 'roll', unfold: 'unfold', fromFar: 'fromFar',
  elasticPop: 'elastic', tiltIn: 'tilt', flyOutLeft: 'outLeft', sinkOut: 'sink', toCamera: 'toCamera', flipOut: 'flip',
  rollOut: 'roll', stretchOut: 'stretchOut', fallAway: 'fall',
  glitchIn: 'zoom', flickerOn: 'fade', spiralIn: 'spinIn', flyFromCamera: 'toCamera', bounceIn: 'drop', typePop: 'typeOn',
  glitchOut: 'zoom', flickerOff: 'fade', spiralOut: 'spinOut', zoomThrough: 'toCamera', popOut: 'shrink'
}

export function TransitionsPanel(): JSX.Element {
  const [dur, setDur] = useState(0.8)
  const [stagger, setStagger] = useState(0.2)
  const many = useStore((s) => selectionOf(s).length > 1)
  const apply = useStore((s) => s.applyTransition)
  const time = useStore((s) => s.time)
  const kind = useStore((s) => s.project.objects.find((o) => o.id === s.selectedId)?.kind ?? 'box')
  const entries = Object.entries(TRANSITIONS) as [TransitionKind, (typeof TRANSITIONS)[TransitionKind]][]
  const group = (dir: 'in' | 'out'): JSX.Element => (
    <div className="tile-grid">
      {entries.filter(([, t]) => t.dir === dir && transitionAllowed(t, kind)).map(([k, t]) => (
        <button key={k} className="tile" onClick={() => apply(k, dur, many ? stagger : 0)}>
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
      {many && (
        <div className="prop-group">
          <label>One after another</label>
          <div className="seg small">
            {[0, 0.1, 0.2, 0.3, 0.5].map((d) => (
              <button key={d} className={stagger === d ? 'on' : ''} title={d ? `Each one starts ${d}s after the one before` : 'All at once'} onClick={() => setStagger(d)}>{d ? `${d}s` : 'Together'}</button>
            ))}
          </div>
        </div>
      )}
      <p className="hint">Starts at the playhead ({time.toFixed(2)}s){many ? ', in the order you picked them' : ''}.</p>
      <h3>Bring in</h3>
      <p className="hint tight">Ends where the object is now.</p>
      {group('in')}
      <h3>Take out</h3>
      <p className="hint tight">Starts where the object is now.</p>
      {group('out')}
    </div>
  )
}
