import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { hexToHsv, hsvToHex, normalizeHex } from '../core/color'
import { Icon } from './icons'

/** Colors that look good on a dark stage. */
const PALETTE = [
  '#ffffff', '#d6d3df', '#8a8797', '#3a3846', '#15141b', '#000000',
  '#ff5d5d', '#ff8a3d', '#ffc83d', '#c8f04b', '#4be08a', '#2fd3c9',
  '#47b5ff', '#5a7bff', '#8b5cff', '#c35cff', '#ff5fa2', '#ffb3c8'
]
const RECENT_KEY = 'orbit.recentColors'
const recent = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => normalizeHex(String(x))).slice(0, 9) : []
  } catch {
    return []
  }
}
const remember = (c: string): void => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([c, ...recent().filter((x) => x !== c)].slice(0, 9)))
  } catch {
    /* storage full or off */
  }
}

interface Props {
  value: string
  /** Called while dragging (final=false) and once a choice is made (final=true). */
  onChange: (color: string, final: boolean) => void
  /** Called once before the first change of each visit, so it all undoes in one step. */
  onBegin?: () => void
  label: string
  /** Show the hex code next to the swatch. */
  showHex?: boolean
  className?: string
}

/** A color swatch that opens Orbit Cut's own color picker. */
export function ColorField({ value, onChange, onBegin, label, showHex, className }: Props): JSX.Element {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const color = normalizeHex(value) ?? '#ffffff'
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`color-field ${showHex ? 'with-hex' : ''} ${open ? 'open' : ''} ${className ?? ''}`}
        aria-label={label}
        title={`${label}: ${color}`}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((o) => !o)
        }}
      >
        <span className="swatch" style={{ background: color }} />
        {showHex && <span className="hex">{color}</span>}
      </button>
      {open && btn.current && <ColorPopover anchor={btn.current} value={color} label={label} onChange={onChange} onBegin={onBegin} onClose={() => setOpen(false)} />}
    </>
  )
}

function ColorPopover({ anchor, value, label, onChange, onBegin, onClose }: {
  anchor: HTMLElement
  value: string
  label: string
  onChange: Props['onChange']
  onBegin?: () => void
  onClose: () => void
}): JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: -9999, y: -9999 })
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(value))
  const [hex, setHex] = useState(value)
  const begun = useRef(false)
  const last = useRef(value)
  const [recents] = useState(recent)

  // Follow changes made elsewhere (undo, a script window) unless they came from here.
  useEffect(() => {
    if (value !== last.current) {
      last.current = value
      setHsv(hexToHsv(value))
      setHex(value)
    }
  }, [value])

  useLayoutEffect(() => {
    const a = anchor.getBoundingClientRect()
    const b = box.current!.getBoundingClientRect()
    let x = a.left
    let y = a.bottom + 6
    if (x + b.width > window.innerWidth - 8) x = window.innerWidth - b.width - 8
    if (y + b.height > window.innerHeight - 8) y = Math.max(8, a.top - b.height - 6)
    setPos({ x: Math.max(8, x), y })
  }, [anchor])

  const emit = (c: string, final: boolean): void => {
    if (!begun.current) {
      begun.current = true
      onBegin?.()
    }
    last.current = c
    setHex(c)
    onChange(c, final)
    if (final) remember(c)
  }
  const setFromHsv = (next: [number, number, number], final: boolean): void => {
    setHsv(next)
    emit(hsvToHex(...next), final)
  }
  const pick = (c: string): void => {
    setHsv(hexToHsv(c))
    emit(c, true)
  }

  useEffect(() => {
    const down = (e: PointerEvent): void => {
      if (box.current?.contains(e.target as Node) || anchor.contains(e.target as Node)) return
      onClose()
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || (e.key === 'Enter' && !(e.target instanceof HTMLInputElement))) {
        e.stopPropagation()
        e.preventDefault()
        onClose()
        anchor.focus()
      }
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('keydown', key, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('keydown', key, true)
    }
  }, [anchor, onClose])

  /** Drag inside an area; reports 0..1 positions. */
  const drag = (el: HTMLElement, e: React.PointerEvent, fn: (x: number, y: number, final: boolean) => void): void => {
    const r = el.getBoundingClientRect()
    const at = (ev: { clientX: number; clientY: number }, final: boolean): void =>
      fn(Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)), final)
    el.setPointerCapture(e.pointerId)
    at(e, false)
    const move = (ev: PointerEvent): void => at(ev, false)
    const up = (ev: PointerEvent): void => {
      at(ev, true)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
  }
  const nudge = (e: React.KeyboardEvent, which: 'sv' | 'hue'): void => {
    const step = e.shiftKey ? 0.1 : 0.02
    const [h, s, v] = hsv
    const k = e.key
    if (which === 'hue' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      e.preventDefault()
      setFromHsv([(h + (k === 'ArrowRight' ? 1 : -1) * step * 360 + 360) % 360, s, v], true)
    } else if (which === 'sv' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(k)) {
      e.preventDefault()
      const ds = k === 'ArrowRight' ? step : k === 'ArrowLeft' ? -step : 0
      const dv = k === 'ArrowUp' ? step : k === 'ArrowDown' ? -step : 0
      setFromHsv([h, Math.min(1, Math.max(0, s + ds)), Math.min(1, Math.max(0, v + dv))], true)
    }
  }
  const eyeDropper = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
  const [h, s, v] = hsv
  const hueColor = hsvToHex(h, 1, 1)

  return createPortal(
    <div
      ref={box}
      className="color-pop"
      role="dialog"
      aria-label={`${label} picker`}
      style={{ left: pos.x, top: pos.y }}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
    >
      <div
        className="cp-sv"
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuetext={hsvToHex(h, s, v)}
        style={{ background: hueColor }}
        onPointerDown={(e) => drag(e.currentTarget, e, (x, y, final) => setFromHsv([h, x, 1 - y], final))}
        onKeyDown={(e) => nudge(e, 'sv')}
      >
        <div className="cp-sv-white" />
        <div className="cp-sv-black" />
        <span className="cp-knob" style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: hsvToHex(h, s, v) }} />
      </div>
      <div
        className="cp-hue"
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(h)}
        onPointerDown={(e) => drag(e.currentTarget, e, (x, _y, final) => setFromHsv([x * 359.9, s, v], final))}
        onKeyDown={(e) => nudge(e, 'hue')}
      >
        <span className="cp-knob" style={{ left: `${(h / 360) * 100}%`, background: hueColor }} />
      </div>
      <div className="cp-row">
        <span className="cp-preview" style={{ background: hsvToHex(h, s, v) }} />
        <input
          className="cp-hex"
          aria-label={`${label} hex`}
          spellCheck={false}
          value={hex}
          onChange={(e) => {
            setHex(e.target.value)
            const c = normalizeHex(e.target.value)
            if (c) {
              setHsv(hexToHsv(c))
              last.current = c
              if (!begun.current) {
                begun.current = true
                onBegin?.()
              }
              onChange(c, false)
            }
          }}
          onBlur={() => {
            const c = normalizeHex(hex)
            if (c) emit(c, true)
            else setHex(last.current)
          }}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') {
              // Otherwise the same key press "clicks" the swatch once focus moves there, opening it again.
              e.preventDefault()
              const c = normalizeHex(hex)
              if (c) pick(c)
              onClose()
              anchor.focus()
            }
            if (e.key === 'Escape') onClose()
          }}
        />
        {eyeDropper && (
          <button
            type="button"
            className="icon-btn"
            title="Pick a color from the screen"
            aria-label="Pick from screen"
            onClick={async () => {
              try {
                const r = await new eyeDropper().open()
                pick(r.sRGBHex.length === 7 ? r.sRGBHex : normalizeHex(r.sRGBHex) ?? r.sRGBHex)
              } catch {
                /* cancelled */
              }
            }}
          >
            <Icon name="eyedropper" size={14} />
          </button>
        )}
      </div>
      <div className="cp-swatches" role="group" aria-label="Colors">
        {PALETTE.map((c) => (
          <button key={c} type="button" className={c === hex ? 'on' : ''} style={{ background: c }} title={c} aria-label={c} onClick={() => pick(c)} />
        ))}
      </div>
      {recents.length > 0 && (
        <>
          <div className="cp-sub">Recent</div>
          <div className="cp-swatches" role="group" aria-label="Recent colors">
            {recents.map((c) => (
              <button key={c} type="button" className={c === hex ? 'on' : ''} style={{ background: c }} title={c} aria-label={`Recent ${c}`} onClick={() => pick(c)} />
            ))}
          </div>
        </>
      )}
    </div>,
    document.body
  )
}
