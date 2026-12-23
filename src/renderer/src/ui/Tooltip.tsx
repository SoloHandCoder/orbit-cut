import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/** "New project (Ctrl+N)" -> text and a key chip. */
const SHORTCUT = /\s\(((?:Ctrl|Shift|Alt|Esc|Del|Space|Home|End|Enter|F\d{1,2}|[A-Z?,.[\]])(?:\s?[+/]\s?[^\s()]+)*)\)\.?$/

export function splitTip(title: string): { text: string; keys?: string } {
  const m = title.match(SHORTCUT)
  if (!m || m.index === undefined) return { text: title }
  return { text: title.slice(0, m.index), keys: m[1] }
}

type Tip = { el: HTMLElement; text: string; keys?: string; r: DOMRect }

/**
 * Styled tooltips for everything that has a `title`. The native one is held back while ours shows,
 * and the title goes back as soon as the pointer leaves or clicks.
 */
export function Tooltips(): JSX.Element | null {
  const [tip, setTip] = useState<Tip | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number; above: boolean } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const cur = useRef<{ el: HTMLElement; title: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const warm = useRef(0)

  useEffect(() => {
    const restore = (): void => {
      clearTimeout(timer.current)
      const c = cur.current
      cur.current = null
      if (c && !c.el.hasAttribute('title')) c.el.setAttribute('title', c.title)
      setTip(null)
    }
    const over = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') return
      const el = (e.target as Element | null)?.closest?.('[title]') as HTMLElement | null
      if (!el || el === cur.current?.el) return
      if (el.closest('.cmdk, .menu')) return
      restore()
      const title = el.getAttribute('title')
      if (!title || !title.trim()) return
      // Right after another tip closed, show the next one at once (scanning a toolbar).
      const delay = Date.now() - warm.current < 600 ? 60 : 480
      timer.current = setTimeout(() => {
        if (!el.isConnected || !el.matches(':hover')) return
        const t = el.getAttribute('title')
        if (!t) return
        el.removeAttribute('title')
        cur.current = { el, title: t }
        setTip({ el, ...splitTip(t), r: el.getBoundingClientRect() })
      }, delay)
    }
    const out = (e: PointerEvent): void => {
      const c = cur.current
      const to = e.relatedTarget as Node | null
      if (c && to && c.el.contains(to)) return
      if (c) warm.current = Date.now()
      if (c || timer.current) restore()
    }
    const hide = (): void => restore()
    window.addEventListener('pointerover', over, true)
    window.addEventListener('pointerout', out, true)
    window.addEventListener('pointerdown', hide, true)
    window.addEventListener('keydown', hide, true)
    window.addEventListener('wheel', hide, { capture: true, passive: true })
    window.addEventListener('blur', hide)
    return () => {
      restore()
      window.removeEventListener('pointerover', over, true)
      window.removeEventListener('pointerout', out, true)
      window.removeEventListener('pointerdown', hide, true)
      window.removeEventListener('keydown', hide, true)
      window.removeEventListener('wheel', hide, true)
      window.removeEventListener('blur', hide)
    }
  }, [])

  useLayoutEffect(() => {
    if (!tip || !box.current) return setPos(null)
    const b = box.current.getBoundingClientRect()
    const { r } = tip
    let top = r.bottom + 7
    let above = false
    if (top + b.height > window.innerHeight - 6) {
      top = r.top - b.height - 7
      above = true
    }
    const left = Math.max(6, Math.min(window.innerWidth - b.width - 6, r.left + r.width / 2 - b.width / 2))
    setPos({ left, top, above })
  }, [tip])

  if (!tip) return null
  return (
    <div
      ref={box}
      className={`tooltip ${pos ? 'shown' : ''} ${pos?.above ? 'above' : ''}`}
      role="tooltip"
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: -9999 }}
    >
      <span>{tip.text}</span>
      {tip.keys && <span className="tooltip-keys">{tip.keys.split(/\s?\/\s?/).map((k, i) => <kbd key={i}>{k}</kbd>)}</span>}
    </div>
  )
}
