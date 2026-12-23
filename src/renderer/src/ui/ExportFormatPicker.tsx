import { FORMAT_ORDER, FORMATS, GIF_FPS, GIF_SIZES, type ExportFormat } from '../core/exportFormats'
import '../features.css'

/** The kind of file to export: MP4, a fast draft, GIF, see-through WebM or MOV, or PNG pictures. */
export function ExportFormatPicker({ value, onChange }: { value: ExportFormat; onChange: (f: ExportFormat) => void }): JSX.Element {
  return (
    <div className="fmt-grid" role="radiogroup" aria-label="Format">
      {FORMAT_ORDER.map((f) => (
        <button key={f} role="radio" aria-checked={value === f} data-format={f} className={value === f ? 'on' : ''} onClick={() => onChange(f)}>
          <strong>{FORMATS[f].label}</strong>
          <span>{FORMATS[f].blurb}</span>
        </button>
      ))}
    </div>
  )
}

/** GIFs stay small: a few sizes and frame rates to pick from. */
export function GifPickers({ size, fps, onSize, onFps }: { size: number; fps: number; onSize: (n: number) => void; onFps: (n: number) => void }): JSX.Element {
  return (
    <>
      <div className="prop-group">
        <label>GIF size</label>
        <div className="seg small" role="radiogroup" aria-label="GIF size">
          {GIF_SIZES.map((s) => <button key={s} role="radio" aria-checked={size === s} className={size === s ? 'on' : ''} onClick={() => onSize(s)}>{s}p</button>)}
        </div>
      </div>
      <div className="prop-group">
        <label>GIF frame rate</label>
        <div className="seg small" role="radiogroup" aria-label="GIF frame rate">
          {GIF_FPS.map((s) => <button key={s} role="radio" aria-checked={fps === s} className={fps === s ? 'on' : ''} onClick={() => onFps(s)}>{s} fps</button>)}
        </div>
      </div>
    </>
  )
}
