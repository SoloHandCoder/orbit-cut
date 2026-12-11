import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'

export type MenuItem =
  | { kind?: 'item'; label: string; icon?: string; shortcut?: string; onSelect?: () => void; disabled?: boolean; danger?: boolean; checked?: boolean; submenu?: MenuItem[] }
  | { kind: 'separator' }
  | { kind: 'heading'; label: string }

const isAction = (m: MenuItem): m is Extract<MenuItem, { label: string; kind?: 'item' }> => m.kind === undefined || m.kind === 'item'

/** A popup menu with nested submenus, keyboard navigation, and edge-aware placement. */
function MenuList({ items, x, y, onClose, closeAll, depth, parentLeft }: {
  items: MenuItem[]; x: number; y: number; onClose: () => void; closeAll: () => void; depth: number; parentLeft?: number
}): JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x, top: y })
  const [active, setActive] = useState(-1)
  const [open, setOpen] = useState<{ index: number; x: number; y: number; left: number } | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    let left = x, top = y
    if (left + r.width > window.innerWidth - 6) left = depth > 0 && parentLeft !== undefined ? parentLeft - r.width + 4 : window.innerWidth - r.width - 6
    if (top + r.height > window.innerHeight - 6) top = Math.max(6, window.innerHeight - r.height - 6)
    setPos({ left: Math.max(6, left), top })
  }, [x, y, depth, parentLeft])

  useEffect(() => {
    ref.current?.focus()
  }, [])

  const openSub = (i: number, el: HTMLElement): void => {
    const r = el.getBoundingClientRect()
    setOpen({ index: i, x: r.right - 4, y: r.top - 5, left: r.left })
  }
  const choose = (m: MenuItem, i: number, el: HTMLElement): void => {
    if (!isAction(m) || m.disabled) return
    if (m.submenu) return openSub(i, el)
    closeAll()
    m.onSelect?.()
  }
  const step = (dir: 1 | -1): void => {
    for (let n = 1; n <= items.length; n++) {
      const i = (active + dir * n + items.length * 2) % items.length
      const m = items[i]
      if (isAction(m) && !m.disabled) return setActive(i)
    }
  }
  const rowEl = (i: number): HTMLElement | null => ref.current?.querySelector(`[data-i="${i}"]`) ?? null

  return (
    <>
      <div
        ref={ref}
        className="menu"
        role="menu"
        tabIndex={-1}
        style={pos}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (open) return
          if (e.key === 'ArrowDown') { e.preventDefault(); step(1) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1) }
          else if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            const el = rowEl(active)
            const m = items[active]
            if (el && m && isAction(m) && (m.submenu || e.key !== 'ArrowRight')) choose(m, active, el)
          } else if (e.key === 'Escape' || (e.key === 'ArrowLeft' && depth > 0)) { e.preventDefault(); onClose() }
        }}
      >
        {items.map((m, i) => {
          if (m.kind === 'separator') return <div key={i} className="menu-sep" role="separator" />
          if (m.kind === 'heading') return <div key={i} className="menu-heading">{m.label}</div>
          return (
            <button
              key={i}
              data-i={i}
              role="menuitem"
              aria-haspopup={m.submenu ? 'menu' : undefined}
              aria-expanded={m.submenu ? open?.index === i : undefined}
              className={`menu-item ${active === i ? 'active' : ''} ${m.danger ? 'danger' : ''}`}
              disabled={m.disabled}
              tabIndex={-1}
              onPointerEnter={(e) => {
                setActive(i)
                if (m.submenu && !m.disabled) openSub(i, e.currentTarget)
                else setOpen(null)
              }}
              onClick={(e) => choose(m, i, e.currentTarget)}
            >
              <span className="menu-icon">{m.checked ? <Icon name="check" size={14} /> : m.icon ? <Icon name={m.icon} size={14} /> : null}</span>
              <span className="menu-label">{m.label}</span>
              {m.shortcut && <kbd className="menu-kbd">{m.shortcut}</kbd>}
              {m.submenu && <Icon name="chevron" size={12} className="menu-chev" />}
            </button>
          )
        })}
      </div>
      {open && isAction(items[open.index]) && (items[open.index] as { submenu?: MenuItem[] }).submenu && (
        <MenuList
          items={(items[open.index] as { submenu: MenuItem[] }).submenu}
          x={open.x}
          y={open.y}
          parentLeft={open.left}
          depth={depth + 1}
          closeAll={closeAll}
          onClose={() => {
            setOpen(null)
            ref.current?.focus()
          }}
        />
      )}
    </>
  )
}

/** Full-screen catcher: any click outside closes the menu. */
export function Menu({ items, x, y, onClose }: { items: MenuItem[]; x: number; y: number; onClose: () => void }): JSX.Element {
  useEffect(() => {
    const close = (): void => onClose()
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
    }
  }, [onClose])
  // On the page itself, so no panel can clip it or paint over it.
  return createPortal(
    <div className="menu-layer" onPointerDown={(e) => e.target === e.currentTarget && onClose()} onContextMenu={(e) => { e.preventDefault(); onClose() }}>
      <MenuList items={items} x={x} y={y} depth={0} onClose={onClose} closeAll={onClose} />
    </div>,
    document.body
  )
}
