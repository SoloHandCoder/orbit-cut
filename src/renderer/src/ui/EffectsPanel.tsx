import { useStore } from '../store'
import { evaluateObject, EFFECT_RANGES } from '../core/evaluate'
import { EFFECT_PROPS, PROP_LABELS, type EffectProp, type SceneObject } from '../core/types'
import { NumberField } from './NumberField'
import { KeyButton } from './Inspector'

const HELP: Record<EffectProp, string> = {
  bloom: 'Bright parts glow and bleed light',
  exposure: 'Brighter or darker, in camera stops',
  contrast: 'Darks darker and lights lighter',
  saturation: 'More or less color; -1 is black and white',
  warmth: 'Warmer (orange) or cooler (blue)',
  vignette: 'Darkens the corners',
  grain: 'Moving film grain',
  fringe: 'Red and blue split toward the edges, like a cheap lens',
  blur: 'Softens the whole picture; animate it for a focus pull',
  glitch: 'Bands of the picture jump sideways with a color split',
  scanlines: 'Thin dark lines like an old TV',
  pixelate: 'Big chunky pixels',
  burn: 'A warm light leak drifting over the frame'
}

/** Ready-made looks. Anything not listed goes back to 0. */
export const LOOKS: { name: string; values: Partial<Record<EffectProp, number>> }[] = [
  { name: 'None', values: {} },
  { name: 'Dreamy glow', values: { bloom: 1.2, exposure: 0.15, saturation: 0.1, vignette: 0.3 } },
  { name: 'Cinematic', values: { contrast: 0.18, saturation: -0.12, warmth: 0.15, vignette: 0.55, grain: 0.15 } },
  { name: 'Neon night', values: { bloom: 1.8, contrast: 0.2, saturation: 0.35, warmth: -0.25, vignette: 0.4 } },
  { name: 'Retro film', values: { contrast: -0.1, saturation: -0.25, warmth: 0.35, vignette: 0.6, grain: 0.55, fringe: 0.35 } },
  { name: 'Black and white', values: { saturation: -1, contrast: 0.25, vignette: 0.35, grain: 0.25 } },
  { name: 'Glitchy', values: { fringe: 1, contrast: 0.3, saturation: 0.2, grain: 0.4 } },
  { name: 'VHS', values: { fringe: 0.45, scanlines: 0.55, grain: 0.35, saturation: -0.15, contrast: 0.08, blur: 0.12, warmth: 0.1, vignette: 0.35 } },
  { name: 'Teal and orange', values: { contrast: 0.22, saturation: 0.18, warmth: 0.25, vignette: 0.4, bloom: 0.3 } },
  { name: 'Vaporwave', values: { bloom: 1.1, saturation: 0.4, warmth: -0.35, fringe: 0.4, scanlines: 0.25, contrast: 0.1 } },
  { name: 'Light leak', values: { burn: 0.6, warmth: 0.2, exposure: 0.1, grain: 0.2, vignette: 0.3 } },
  { name: 'Noir', values: { saturation: -1, contrast: 0.45, vignette: 0.75, grain: 0.35, exposure: -0.15 } },
  { name: 'Arcade', values: { pixelate: 0.45, saturation: 0.35, contrast: 0.15, scanlines: 0.3, bloom: 0.5 } },
  { name: 'Glitch storm', values: { glitch: 0.7, fringe: 0.6, contrast: 0.25, scanlines: 0.2, grain: 0.3 } },
  { name: 'Soft focus', values: { blur: 0.35, bloom: 0.8, exposure: 0.1, vignette: 0.25 } }
]

export function EffectsPanel({ obj }: { obj: SceneObject }): JSX.Element {
  const time = useStore((s) => s.time)
  const view = useStore((s) => s.view)
  const { setProp, beginEdit, set } = useStore.getState()
  const r = evaluateObject(obj, time)
  const applyLook = (values: Partial<Record<EffectProp, number>>): void => {
    beginEdit()
    for (const p of EFFECT_PROPS) setProp(obj.id, p, values[p] ?? 0, false)
  }
  return (
    <div className="tab-body effects">
      {view !== 'camera' && (
        <p className="hint">
          Effects show in Camera view and in the exported video.{' '}
          <button className="link" onClick={() => set({ view: 'camera' })}>Switch to Camera view</button>
        </p>
      )}
      <div className="prop-group">
        <label>Looks</label>
        <div className="looks" role="group" aria-label="Looks">
          {LOOKS.map((l) => (
            <button key={l.name} className={`look ${EFFECT_PROPS.every((p) => Math.abs(((r as Record<string, number>)[p] ?? 0) - (l.values[p] ?? 0)) < 1e-3) ? 'on' : ''}`} aria-pressed={EFFECT_PROPS.every((p) => Math.abs(((r as Record<string, number>)[p] ?? 0) - (l.values[p] ?? 0)) < 1e-3)} onClick={() => applyLook(l.values)}>{l.name}</button>
          ))}
        </div>
      </div>
      {EFFECT_RANGES.map(([p, lo, hi]) => (
        <div className="prop-group" key={p}>
          <label title={HELP[p]}>{PROP_LABELS[p]}</label>
          <div className="prop-fields">
            <div className="prop fx-row" title={HELP[p]}>
              <input
                type="range" min={lo} max={hi} step={0.01} value={r[p]} aria-label={PROP_LABELS[p]}
                onPointerDown={beginEdit}
                onChange={(e) => setProp(obj.id, p, +e.target.value, false)}
              />
              <NumberField value={r[p]} step={0.02} digits={2} min={lo} max={hi} onBegin={beginEdit} onChange={(v, final) => setProp(obj.id, p, v, final)} />
              <KeyButton obj={obj} prop={p} />
            </div>
          </div>
        </div>
      ))}
      <p className="hint">Use the key buttons to animate an effect, like a bloom flash on a beat.</p>
    </div>
  )
}
