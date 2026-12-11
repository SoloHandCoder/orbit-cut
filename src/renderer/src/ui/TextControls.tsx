import { useStore } from '../store'
import { SYSTEM_FONTS } from '../core/text'
import type { RevealBy, SceneObject, TextStyle } from '../core/types'
import { presetMatches, TEXT_PRESETS } from '../core/textPresets'
import { cssFont } from '../core/text'
import { NumberField } from './NumberField'
import { ColorField } from './ColorField'

const WEIGHTS: [number, string][] = [[300, 'Light'], [400, 'Regular'], [600, 'Semibold'], [700, 'Bold'], [900, 'Black']]

export function TextControls({ obj }: { obj: SceneObject }): JSX.Element {
  const fonts = useStore((s) => s.project.fonts)
  const { updateText, beginEdit, addFont } = useStore.getState()
  const t = obj.text!
  const up = (patch: Partial<TextStyle>, history = true): void => updateText(obj.id, patch, history)

  return (
    <div className="text-controls">
      <textarea
        className="text-input"
        aria-label="Text"
        rows={Math.min(6, Math.max(2, t.content.split('\n').length))}
        value={t.content}
        onFocus={() => beginEdit()}
        onChange={(e) => up({ content: e.target.value }, false)}
        onKeyDown={(e) => e.stopPropagation()}
      />
      <div className="prop-group">
        <label>Style</label>
        <div className="text-presets" role="list">
          {TEXT_PRESETS.map((p) => {
            const look = { ...t, ...p.style }
            return (
              <button
                key={p.id}
                role="listitem"
                className={`text-preset ${presetMatches(t, p) ? 'on' : ''}`}
                title={`${p.label}: keeps your words, changes the look`}
                onClick={() => up(p.style)}
              >
                <span
                  className="sample"
                  style={{
                    font: cssFont(look, look.font, 15),
                    color: look.color,
                    letterSpacing: Math.min(4, look.letterSpacing / 10),
                    WebkitTextStroke: look.outlineWidth ? `${Math.min(2, look.outlineWidth / 6)}px ${look.outlineColor}` : undefined,
                    paintOrder: 'stroke fill',
                    background: look.backgroundOpacity ? look.background : undefined
                  }}
                >
                  Aa
                </span>
                <span className="name">{p.label}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="prop-group">
        <label htmlFor="font-sel">Font</label>
        <div className="inline">
          <select
            id="font-sel"
            value={t.font}
            style={{ fontFamily: fonts[t.font] ? undefined : t.font, flex: 1 }}
            onChange={async (e) => {
              if (e.target.value === '__import') {
                const f = await window.api.importFont()
                if (f) up({ font: addFont(f) })
                return
              }
              up({ font: e.target.value })
            }}
          >
            {Object.values(fonts).length > 0 && (
              <optgroup label="Imported">
                {Object.values(fonts).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </optgroup>
            )}
            <optgroup label="On this computer">
              {SYSTEM_FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
            </optgroup>
            <option value="__import">Import a font file…</option>
          </select>
        </div>
        <div className="inline">
          <select aria-label="Weight" value={t.weight} onChange={(e) => up({ weight: +e.target.value })} style={{ flex: 1 }}>
            {WEIGHTS.map(([w, n]) => <option key={w} value={w}>{n}</option>)}
          </select>
          <button className={`icon-btn ghost ${t.italic ? 'on' : ''}`} title="Italic" onClick={() => up({ italic: !t.italic })}><em className="italic-i">I</em></button>
          <div className="seg small">
            {(['left', 'center', 'right'] as const).map((a) => (
              <button key={a} className={t.align === a ? 'on' : ''} title={`Align ${a}`} onClick={() => up({ align: a })}>
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d={a === 'left' ? 'M2 4h12M2 8h8M2 12h10' : a === 'center' ? 'M2 4h12M4 8h8M3 12h10' : 'M2 4h12M6 8h8M4 12h10'} />
                </svg>
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="prop-group two">
        <div>
          <label>Color</label>
          <ColorField label="Text color" value={t.color} onBegin={beginEdit} onChange={(c) => up({ color: c }, false)} />
        </div>
        <div>
          <label>Line height</label>
          <NumberField value={t.lineHeight} step={0.02} digits={2} min={0.6} max={3} onBegin={beginEdit} onChange={(v, f) => up({ lineHeight: v }, f)} />
        </div>
        <div>
          <label>Spacing</label>
          <NumberField value={t.letterSpacing} step={0.5} digits={0} min={-40} max={200} onBegin={beginEdit} onChange={(v, f) => up({ letterSpacing: v }, f)} />
        </div>
      </div>
      <div className="prop-group two">
        <div>
          <label>Outline</label>
          <div className="inline">
            <ColorField label="Outline color" value={t.outlineColor} onBegin={beginEdit} onChange={(c) => up({ outlineColor: c }, false)} />
            <NumberField value={t.outlineWidth} step={0.5} digits={0} min={0} max={40} onBegin={beginEdit} onChange={(v, f) => up({ outlineWidth: v }, f)} />
          </div>
        </div>
        <div>
          <label>Background</label>
          <div className="inline">
            <ColorField label="Text background color" value={t.background} onBegin={beginEdit} onChange={(c) => up({ background: c }, false)} />
            <NumberField value={t.backgroundOpacity} step={0.02} digits={2} min={0} max={1} onBegin={beginEdit} onChange={(v, f) => up({ backgroundOpacity: v }, f)} />
          </div>
        </div>
      </div>
      <div className="prop-group">
        <label>Reveal</label>
        <div className="seg small" role="radiogroup" aria-label="Reveal the text">
          {([['letters', 'Letter by letter'], ['words', 'Word by word'], ['lines', 'Line by line']] as [RevealBy, string][]).map(([k, label]) => (
            <button key={k} role="radio" aria-checked={(t.revealBy ?? 'letters') === k} className={(t.revealBy ?? 'letters') === k ? 'on' : ''} onClick={() => up({ revealBy: k })}>{label}</button>
          ))}
        </div>
      </div>
      <p className="hint">Resize text with Scale. Type on and Type off (in Transitions), or keying Text reveal, uncover the text the way Reveal says.</p>
    </div>
  )
}
