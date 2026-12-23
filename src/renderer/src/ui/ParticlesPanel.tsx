import { useStore } from '../store'
import { updateEmitter } from '../features'
import { EMITTER_LABELS, emitterPreset } from '../core/particles'
import { EMITTER_PRESETS, type EmitterSettings, type ParticleShape, type SceneObject } from '../core/types'
import { ColorField } from './ColorField'
import { NumberField } from './NumberField'
import { Icon } from './icons'
import '../features.css'

type NumKey = { [K in keyof EmitterSettings]: EmitterSettings[K] extends number ? K : never }[keyof EmitterSettings]
const SLIDERS: [NumKey, string, number, number, number, string][] = [
  ['rate', 'Amount', 0, 400, 1, 'New particles every second'],
  ['burst', 'Burst', 0, 600, 1, 'Particles let out all at once when it starts'],
  ['speed', 'Speed', 0, 15, 0.05, 'How fast they shoot out'],
  ['spread', 'Spread', 0, 1, 0.01, '0 = straight up the arrow, 1 = every direction'],
  ['gravity', 'Gravity', -5, 12, 0.05, 'Pulls down; below 0 they float up'],
  ['wind', 'Wind', -6, 6, 0.05, 'Pushes them sideways'],
  ['drag', 'Air', 0, 4, 0.05, 'Slows them down, like air'],
  ['lifetime', 'Lifetime', 0.2, 12, 0.1, 'Seconds each one lives'],
  ['size', 'Size', 0.01, 1, 0.005, 'How big each one is'],
  ['sizeVariation', 'Size variety', 0, 1, 0.01, 'How much sizes differ'],
  ['area', 'Area', 0, 20, 0.05, 'How wide the spot they start from is'],
  ['spin', 'Spin', 0, 1, 0.01, 'Turning and tumbling'],
  ['wobble', 'Drift', 0, 1, 0.01, 'Side-to-side drift, like snow']
]
const SHAPES: [ParticleShape, string][] = [['paper', 'Paper'], ['dot', 'Dot'], ['ring', 'Bubble'], ['streak', 'Streak'], ['heart', 'Heart']]

/** Settings for a particle emitter: preset, amount, motion, look and timing. */
export function ParticlesPanel({ obj }: { obj: SceneObject }): JSX.Element {
  const e = obj.emitter!
  const duration = useStore((s) => s.project.duration)
  const beginEdit = useStore((s) => s.beginEdit)
  const up = (patch: Partial<EmitterSettings>, history = true): void => updateEmitter(obj.id, patch, history)
  return (
    <section className="feature-card" aria-label="Particles">
      <header>
        <span className="fc-icon particles"><Icon name="particles" size={14} /></span>
        <strong>Particles</strong>
        <button className="icon-btn small ghost" title="Shuffle: the same settings, different particles" aria-label="Shuffle particles" onClick={() => up({ seed: Math.floor(Math.random() * 100000) + 1 })}><Icon name="reset" size={13} /></button>
      </header>
      <div className="fc-presets" role="radiogroup" aria-label="Particle preset">
        {EMITTER_PRESETS.map((p) => {
          const pr = emitterPreset(p)
          return (
            <button key={p} role="radio" aria-checked={e.preset === p} className={e.preset === p ? 'on' : ''} onClick={() => {
              useStore.getState().updateObject(obj.id, (o) => ({ ...o, name: o.name === EMITTER_LABELS[o.emitter!.preset] ? EMITTER_LABELS[p] : o.name, emitter: { ...emitterPreset(p, e.seed), start: e.start, end: e.end } }))
            }}>
              <span className="fc-dots">{pr.colors.slice(0, 4).map((c) => <i key={c} style={{ background: c }} />)}</span>
              {EMITTER_LABELS[p]}
            </button>
          )
        })}
      </div>
      <div className="prop-group">
        <label>Looks like</label>
        <div className="seg small wrap" role="radiogroup" aria-label="Particle shape">
          {SHAPES.map(([k, label]) => <button key={k} role="radio" aria-checked={e.shape === k} className={e.shape === k ? 'on' : ''} onClick={() => up({ shape: k })}>{label}</button>)}
        </div>
      </div>
      <div className="prop-group">
        <label>Colors</label>
        <div className="fc-swatches">
          {e.colors.map((c, i) => (
            <span className="fc-sw" key={i}>
              <ColorField label={`Color ${i + 1}`} value={c} onBegin={beginEdit} onChange={(v, final) => up({ colors: e.colors.map((x, k) => (k === i ? v : x)) }, final)} />
              {e.colors.length > 1 && <button className="fc-x" aria-label={`Remove color ${i + 1}`} onClick={() => up({ colors: e.colors.filter((_, k) => k !== i) })}>×</button>}
            </span>
          ))}
          {e.colors.length < 8 && <button className="icon-btn small ghost" title="Add a color" aria-label="Add a color" onClick={() => up({ colors: [...e.colors, '#ffffff'] })}><Icon name="plus" size={12} /></button>}
        </div>
        <label className="check" title="Particles add light, so they glow over dark backgrounds"><input type="checkbox" checked={e.additive} onChange={(ev) => up({ additive: ev.target.checked })} /> Glow</label>
      </div>
      <div className="fc-grid two">
        {SLIDERS.map(([k, label, lo, hi, step, tip]) => (
          <Slider key={k} label={label} tip={tip} lo={lo} hi={hi} step={step} value={e[k] as number} onBegin={beginEdit} onChange={(v, f) => up({ [k]: v } as Partial<EmitterSettings>, f)} />
        ))}
        <label>Emits</label>
        <div className="fc-row">
          <NumberField value={e.start} step={0.1} digits={1} min={0} onBegin={beginEdit} onChange={(v, f) => up({ start: v }, f)} />
          <span className="muted">to</span>
          <NumberField value={e.end > e.start ? e.end : duration} step={0.1} digits={1} min={0} onBegin={beginEdit} onChange={(v, f) => up({ end: v >= duration ? 0 : v }, f)} />
          <span className="muted">s</span>
        </div>
      </div>
      <p className="hint">Particles shoot out along the yellow arrow: turn the emitter to aim them. They are worked out from the time alone, so the export shows exactly what you see.</p>
    </section>
  )
}

function Slider({ label, tip, lo, hi, step, value, onChange, onBegin }: { label: string; tip: string; lo: number; hi: number; step: number; value: number; onChange: (v: number, final: boolean) => void; onBegin: () => void }): JSX.Element {
  const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : 2
  return (
    <>
      <label title={tip}>{label}</label>
      <div className="fc-slider" title={tip}>
        <input type="range" aria-label={label} min={lo} max={hi} step={step} value={value} onPointerDown={onBegin} onChange={(ev) => onChange(+ev.target.value, false)} />
        <span className="fc-val">{value.toFixed(digits)}</span>
      </div>
    </>
  )
}
