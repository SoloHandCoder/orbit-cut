import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { NODE_GROUPS, NODE_SPECS, typesFit, type PortType } from '../core/graph'
import type { GNodeType } from '../core/types'
import { BlockIcon } from './blockIcons'

/** What a new block must be able to plug into, when the search was opened by dropping a wire. */
export interface WireEnd { nodeId: string; handleId: string; side: 'source' | 'target'; flow: boolean; type?: PortType }

/** Things the search offers besides blocks: paste, a note, a frame, tidy up. */
export interface SearchExtra { key: string; label: string; help: string; icon: string; run: () => void }

/** Blocks that can take the dropped wire (an arrow, or a value of the wire's kind). */
export function fitsWire(t: GNodeType, from: WireEnd | null): boolean {
  const s = NODE_SPECS[t]
  if (s.hidden) return false
  if (!from) return true
  const type = from.type ?? 'any'
  if (from.side === 'source') return from.flow ? !!s.flowIn : s.rows.some((r) => r.type && r.id !== 't' && typesFit(type, r.type))
  return from.flow ? (s.flowOuts?.length ?? 0) > 0 : s.outputs.some((o) => typesFit(o.type, type))
}

/** Scores how well a block matches the typed text: label start > word start > anywhere > help text. */
function score(t: GNodeType, q: string): number {
  const label = NODE_SPECS[t].label.toLowerCase()
  if (label.startsWith(q)) return 4
  if (label.split(/[\s/]+/).some((w) => w.startsWith(q))) return 3
  if (label.includes(q)) return 2
  if (NODE_SPECS[t].help.toLowerCase().includes(q) || t.toLowerCase().includes(q)) return 1
  return 0
}

/** Right-click / wire-drop search box: type to filter, arrows to move, Enter to add. */
export function BlockSearch({ x, y, from, onPick, onClose, extras = [], onExtra }: {
  x: number
  y: number
  from: WireEnd | null
  onPick: (t: GNodeType) => void
  onClose: () => void
  extras?: SearchExtra[]
  onExtra?: (x: SearchExtra) => void
}): JSX.Element {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ left: x, top: y })

  const query = q.trim().toLowerCase()
  const sections = useMemo(() => {
    if (query) {
      const all = NODE_GROUPS.flatMap((g) => g.types)
        .filter((t) => fitsWire(t, from))
        .map((t) => [t, score(t, query)] as const)
        .filter(([, s]) => s > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([t]) => t)
      return [{ title: '', types: all }]
    }
    return NODE_GROUPS.map((g) => ({ title: g.title, types: g.types.filter((t) => fitsWire(t, from)) })).filter((g) => g.types.length > 0)
  }, [query, from])
  const shownExtras = extras.filter((x) => !query || x.label.toLowerCase().includes(query) || x.help.toLowerCase().includes(query))
  /** Extras first, then blocks; `active` counts through both. */
  const flat: (GNodeType | SearchExtra)[] = [...shownExtras, ...sections.flatMap((s) => s.types)]
  const choose = (it: GNodeType | SearchExtra): void => (typeof it === 'string' ? onPick(it) : onExtra?.(it))

  useEffect(() => setActive(0), [query])
  // Keep the box on screen.
  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect()
    if (!r) return
    setPos({
      left: Math.max(6, Math.min(x, window.innerWidth - r.width - 6)),
      top: Math.max(6, Math.min(y, window.innerHeight - r.height - 6))
    })
  }, [x, y])
  useEffect(() => {
    list.current?.querySelector('.bs-item.active')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  return (
    <div className="bs-layer" onPointerDown={onClose} onContextMenu={(e) => { e.preventDefault(); onClose() }}>
      <div
        ref={box}
        className="bs-box"
        style={pos}
        role="dialog"
        aria-label="Add a block"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="bs-search">
          <BlockIcon name="search" size={14} />
          <input
            autoFocus
            placeholder={from ? 'Add a block to this wire' : 'Search blocks'}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') onClose()
              else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
              else if (e.key === 'Enter' && flat[active]) choose(flat[active])
            }}
          />
        </div>
        <div className="bs-list" ref={list} role="listbox">
          {flat.length === 0 && <p className="hint bs-empty">No blocks match “{q}”.</p>}
          {shownExtras.length > 0 && (
            <div>
              {!query && <div className="bs-group">On the canvas</div>}
              {shownExtras.map((x) => {
                const i = flat.indexOf(x)
                return (
                  <button key={x.key} role="option" aria-selected={i === active} className={`bs-item extra ${i === active ? 'active' : ''}`}
                    onMouseMove={() => i !== active && setActive(i)} onClick={() => choose(x)} title={x.help}>
                    <span className="bs-icon"><BlockIcon name={x.icon} size={13} /></span>
                    <span>{x.label}</span>
                    <small>{x.help}</small>
                  </button>
                )
              })}
            </div>
          )}
          {sections.map((s) => (
            <div key={s.title || 'results'}>
              {s.title && <div className="bs-group">{s.title}</div>}
              {s.types.map((t) => {
                const i = flat.indexOf(t)
                return (
                  <button
                    key={t}
                    role="option"
                    aria-selected={i === active}
                    className={`bs-item kind-${NODE_SPECS[t].kind} ${i === active ? 'active' : ''}`}
                    onMouseMove={() => i !== active && setActive(i)}
                    onClick={() => onPick(t)}
                    title={NODE_SPECS[t].help}
                  >
                    <span className="bs-icon"><BlockIcon name={t} size={13} /></span>
                    <span>{NODE_SPECS[t].label}</span>
                    <small>{NODE_SPECS[t].help}</small>
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
