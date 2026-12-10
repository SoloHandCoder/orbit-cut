import { useRef } from 'react'
import { useStore, type KeySel } from '../store'
import { cubicBezierEase } from '../core/bezier'
import { EASE_PRESETS } from '../core/presets'
import { PROP_LABELS, type Ease } from '../core/types'
import { Icon } from './icons'

const W = 240, H = 200, PAD = 14
const YMIN = -0.6, YMAX = 1.6
const sx = (x: number): number => PAD + x * (W - 2 * PAD)
const sy = (y: number): number => PAD + (1 - (y - YMIN) / (YMAX - YMIN)) * (H - 2 * PAD)
const ix = (px: number): number => (px - PAD) / (W - 2 * PAD)
const iy = (py: number): number => YMIN + (1 - (py - PAD) / (H - 2 * PAD)) * (YMAX - YMIN)

function curvePath(e: Ease, n = 80, w = W, h = H): string {
  const f = cubicBezierEase(e.x1, e.y1, e.x2, e.y2)
  const pts: string[] = []
  for (let i = 0; i <= n; i++) {
    const x = i / n
    const X = w === W ? sx(x) : x * w
    const Y = h === H ? sy(f(x)) : h - ((f(x) - YMIN) / (YMAX - YMIN)) * h
    pts.push(`${i ? 'L' : 'M'}${X.toFixed(1)},${Y.toFixed(1)}`)
  }
  return pts.join(' ')
}

/** Speed (slope) of the curve over time, like CapCut's speed graph. */
function speedPath(e: Ease, w: number, h: number): string {
  const f = cubicBezierEase(e.x1, e.y1, e.x2, e.y2)
  const n = 60, d = 1 / n
  const vals: number[] = []
  for (let i = 0; i <= n; i++) {
    const x = Math.min(1 - 1e-3, Math.max(1e-3, i / n))
    vals.push(Math.abs(f(Math.min(1, x + d / 2)) - f(Math.max(0, x - d / 2))) / d)
  }
  const max = Math.max(2.5, ...vals)
  return `M0,${h} ` + vals.map((v, i) => `L${((i / n) * w).toFixed(1)},${(h - (v / max) * (h - 4)).toFixed(1)}`).join(' ') + ` L${w},${h} Z`
}

export function CurveEditor({ sel }: { sel: KeySel }): JSX.Element | null {
  const obj = useStore((s) => s.project.objects.find((o) => o.id === sel.objId))
  const { setKeyEase, beginEdit, deleteKey, setAllEases, set } = useStore.getState()
  const svg = useRef<SVGSVGElement>(null)
  const keys = obj?.tracks[sel.prop] ?? []
  const idx = keys.findIndex((k) => k.id === sel.keyId)
  if (!obj || idx < 0) return null
  const key = keys[idx]
  const next = keys[idx + 1]
  const e = key.ease

  const dragHandle = (which: 1 | 2) => (ev: React.PointerEvent) => {
    ev.preventDefault()
    beginEdit()
    const el = svg.current!
    const move = (m: PointerEvent): void => {
      const r = el.getBoundingClientRect()
      const x = Math.min(1, Math.max(0, ix(((m.clientX - r.left) / r.width) * W)))
      const y = Math.min(YMAX, Math.max(YMIN, iy(((m.clientY - r.top) / r.height) * H)))
      const cur = useStore.getState().project.objects.find((o) => o.id === sel.objId)?.tracks[sel.prop]?.find((k) => k.id === sel.keyId)?.ease ?? e
      const r2 = (n: number): number => Math.round(n * 100) / 100
      setKeyEase(sel, which === 1 ? { ...cur, x1: r2(x), y1: r2(y) } : { ...cur, x2: r2(x), y2: r2(y) })
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div className="curve-editor">
      <div className="curve-head">
        <strong>Speed curve</strong>
        <span className="muted">
          {obj.name}, {PROP_LABELS[sel.prop].toLowerCase()}, {key.t.toFixed(2)}s to {next ? `${next.t.toFixed(2)}s` : 'end'}
        </span>
        <button className="icon-btn ghost" title="Close" onClick={() => set({ selectedKey: null })}><Icon name="close" size={14} /></button>
      </div>
      {!next && <p className="hint">This is the last keyframe, so the curve does nothing yet. Add a later keyframe.</p>}
      <div className="curve-body">
        <div>
          <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="curve-svg">
            <rect x={sx(0)} y={sy(1)} width={sx(1) - sx(0)} height={sy(0) - sy(1)} className="curve-box" />
            <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} className="curve-diag" />
            <line x1={sx(0)} y1={sy(0)} x2={sx(e.x1)} y2={sy(e.y1)} className="curve-arm" />
            <line x1={sx(1)} y1={sy(1)} x2={sx(e.x2)} y2={sy(e.y2)} className="curve-arm" />
            <path d={curvePath(e)} className="curve-line" />
            <circle cx={sx(e.x1)} cy={sy(e.y1)} r={7} className="curve-handle" onPointerDown={dragHandle(1)} />
            <circle cx={sx(e.x2)} cy={sy(e.y2)} r={7} className="curve-handle h2" onPointerDown={dragHandle(2)} />
            <text x={sx(0) + 3} y={sy(1) - 4} className="curve-label">end value</text>
            <text x={sx(1) - 3} y={sy(0) + 12} className="curve-label" textAnchor="end">time →</text>
          </svg>
          <div className="speed-graph" title="Speed over time">
            <svg viewBox="0 0 240 40" preserveAspectRatio="none"><path d={speedPath(e, 240, 40)} /></svg>
            <span>speed</span>
          </div>
        </div>
        <div className="presets">
          {Object.entries(EASE_PRESETS).map(([name, p]) => {
            const on = p.x1 === e.x1 && p.y1 === e.y1 && p.x2 === e.x2 && p.y2 === e.y2
            return (
              <button key={name} className={`preset ${on ? 'on' : ''}`} onClick={() => { beginEdit(); setKeyEase(sel, p) }} title={name}>
                <svg viewBox="0 0 40 30"><path d={curvePath(p, 24, 40, 30)} /></svg>
                <span>{name}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="row buttons">
        <button onClick={() => setAllEases(sel.objId, e)}>Use this curve for all of {obj.name}</button>
        <button className="danger" onClick={() => deleteKey(sel)}>Delete keyframe</button>
      </div>
    </div>
  )
}
