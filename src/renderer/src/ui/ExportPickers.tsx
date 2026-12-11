import { useEffect, useState } from 'react'
import { ASPECT_PRESETS, parseAspect, type Aspect } from '../core/types'
import { MIN_SHORT, RESOLUTIONS, type Resolution, type ResolutionKey } from '../viewport/exporter'

const ASPECT_LABEL: Record<string, string> = { '16:9': 'Wide 16:9', '9:16': 'Tall 9:16', '1:1': 'Square 1:1' }
export const aspectLabel = (a: Aspect): string => ASPECT_LABEL[a] ?? a

/**
 * Preset buttons plus "Custom". Custom shows a small field; the value is used once it reads right
 * (Enter or leaving the field), and a wrong one is put back.
 */
function WithCustom<T>({ label, presets, value, isPreset, onPick, field }: {
  label: string
  presets: [T, string][]
  value: T
  isPreset: boolean
  onPick: (v: T) => void
  field: (close: () => void) => JSX.Element
}): JSX.Element {
  const [custom, setCustom] = useState(!isPreset)
  useEffect(() => { if (!isPreset) setCustom(true) }, [isPreset])
  return (
    <div className="with-custom">
      <div className="seg" role="radiogroup" aria-label={label}>
        {presets.map(([v, text]) => (
          <button key={String(v)} role="radio" aria-checked={!custom && value === v} className={!custom && value === v ? 'on' : ''} onClick={() => { setCustom(false); onPick(v) }}>{text}</button>
        ))}
        <button role="radio" aria-checked={custom} className={custom ? 'on' : ''} onClick={() => setCustom(true)}>Custom</button>
      </div>
      {custom && field(() => setCustom(false))}
    </div>
  )
}

/** A text field that commits on Enter or blur and reverts when the text can't be used. */
function CommitField({ value, parse, onCommit, label, width, suffix, placeholder, hint }: {
  value: string; parse: (t: string) => string | null; onCommit: (v: string) => void; label: string; width: number; suffix?: string; placeholder?: string; hint?: string
}): JSX.Element {
  const [text, setText] = useState(value)
  const [bad, setBad] = useState(false)
  useEffect(() => setText(value), [value])
  const commit = (): void => {
    const v = parse(text)
    if (v === null) { setBad(true); setText(value); setTimeout(() => setBad(false), 1200); return }
    setText(v)
    // The field may show a suggestion rather than the value in use, so always report it; the picker ignores no-ops.
    onCommit(v)
  }
  return (
    <span className={`custom-field ${bad ? 'bad' : ''}`}>
      <input
        aria-label={label} style={{ width }} value={text} placeholder={placeholder} autoFocus
        onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') { setText(value); (e.target as HTMLInputElement).blur() } }}
      />
      {suffix && <span className="muted">{suffix}</span>}
      {hint && <span className="muted small">{bad ? 'Not a size it can use' : hint}</span>}
    </span>
  )
}

export function AspectPicker({ value, onChange }: { value: Aspect; onChange: (a: Aspect) => void }): JSX.Element {
  const isPreset = (ASPECT_PRESETS as readonly string[]).includes(value)
  return (
    <WithCustom
      label="Video shape" value={value} isPreset={isPreset} onPick={onChange}
      presets={ASPECT_PRESETS.map((a) => [a, ASPECT_LABEL[a]] as [Aspect, string])}
      field={() => <CommitField label="Custom shape, width to height" width={74} value={isPreset ? '4:5' : value} parse={parseAspect} onCommit={(v) => v !== value && onChange(v)} placeholder="4:5" hint="width : height, e.g. 4:5 or 21:9" />}
    />
  )
}

export const parseShort = (t: string): string | null => {
  const n = Math.round(parseFloat(t.replace(/p$/i, '')))
  return Number.isFinite(n) && n >= MIN_SHORT && n <= 4320 ? String(n) : null
}

export function ResolutionPicker({ value, onChange }: { value: Resolution; onChange: (r: Resolution) => void }): JSX.Element {
  const isPreset = typeof value !== 'number'
  return (
    <WithCustom
      label="Resolution" value={value} isPreset={isPreset} onPick={onChange}
      presets={(Object.keys(RESOLUTIONS) as ResolutionKey[]).map((r) => [r, r] as [Resolution, string])}
      field={() => <CommitField label="Custom resolution, pixels on the short side" width={64} value={typeof value === 'number' ? String(value) : '1440'} parse={parseShort} onCommit={(v) => +v !== value && onChange(+v)} suffix="p" hint={`short side, ${MIN_SHORT} to 4320`} />}
    />
  )
}

export const parseFps = (t: string): string | null => {
  const n = parseFloat(t)
  return Number.isFinite(n) && n >= 1 && n <= 120 ? String(+n.toFixed(3)) : null
}

export function FpsPicker({ value, onChange }: { value: number; onChange: (f: number) => void }): JSX.Element {
  const presets = [24, 30, 60]
  return (
    <WithCustom
      label="Frame rate" value={value} isPreset={presets.includes(value)} onPick={onChange}
      presets={presets.map((f) => [f, `${f} fps`] as [number, string])}
      field={() => <CommitField label="Custom frame rate" width={56} value={presets.includes(value) ? '25' : String(value)} parse={parseFps} onCommit={(v) => +v !== value && onChange(+v)} suffix="fps" hint="1 to 120" />}
    />
  )
}
