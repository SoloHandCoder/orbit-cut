import { useEffect, useRef, useState } from 'react'

/** Number input you can also drag horizontally to scrub (like Blender). */
export function NumberField({ value, onChange, onBegin, step = 0.1, digits = 2, min, max, title }: {
  title?: string
  value: number
  onChange: (v: number, final: boolean) => void
  onBegin?: () => void
  step?: number
  digits?: number
  min?: number
  max?: number
}): JSX.Element {
  const [text, setText] = useState(value.toFixed(digits))
  const [editing, setEditing] = useState(false)
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null)
  useEffect(() => {
    if (!editing) setText(value.toFixed(digits))
  }, [value, digits, editing])
  const clamp = (v: number): number => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v))
  return (
    <input
      className="num"
      title={title}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onFocus={() => setEditing(true)}
      onBlur={() => {
        setEditing(false)
        const v = parseFloat(text)
        if (Number.isFinite(v) && Math.abs(v - value) > 1e-9) onChange(clamp(v), true)
        else setText(value.toFixed(digits))
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          // Nudge by one step (Shift: ten, Alt: a tenth), like other 3D apps.
          e.preventDefault()
          const base = parseFloat(text)
          const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1
          const v = clamp(+((Number.isFinite(base) ? base : value) + (e.key === 'ArrowUp' ? 1 : -1) * step * mult).toFixed(digits))
          setText(v.toFixed(digits))
          onChange(v, true)
        }
        if (e.key === 'Escape') {
          setText(value.toFixed(digits))
          setEditing(false)
          ;(e.target as HTMLInputElement).blur()
        }
        e.stopPropagation()
      }}
      onPointerDown={(e) => {
        if (document.activeElement === e.target) return
        drag.current = { x: e.clientX, v: value, moved: false }
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const dx = e.clientX - d.x
        if (!d.moved && Math.abs(dx) < 3) return
        if (!d.moved) {
          d.moved = true
          onBegin?.()
        }
        e.preventDefault()
        const mult = e.shiftKey ? 0.1 : e.ctrlKey ? 10 : 1
        onChange(clamp(+(d.v + dx * step * 0.25 * mult).toFixed(digits)), false)
      }}
      onPointerUp={(e) => {
        const d = drag.current
        drag.current = null
        if (d?.moved) {
          e.preventDefault()
          ;(e.target as HTMLInputElement).blur()
        }
      }}
    />
  )
}
