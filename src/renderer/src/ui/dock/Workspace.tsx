import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../../store'
import { useSettings } from '../../appSettings'
import type { DockArea, Layout, PanelId } from '../../../../shared/settings'
import { AREA_LABEL, AREAS, closePanel, movePanel, PANEL_LABEL, tabsOf } from './layout'
import { Menu, type MenuItem } from '../Menu'
import { ASSET_DRAG } from '../files'
import { Icon } from '../icons'

const PANEL_ICON: Record<PanelId | 'viewport', string> = { viewport: 'free', outliner: 'select', files: 'library', inspector: 'sliders', timeline: 'clock', scripting: 'nodes' }

type Tab = PanelId | 'viewport'

/** Panels the user may close (the rest can only be moved). */
const CLOSABLE: ReadonlySet<PanelId> = new Set(['files', 'scripting'])

interface Drag { panel: PanelId; x: number; y: number; over: DockArea | null }

/**
 * The editor's panels in four areas: left, right, bottom and the middle (always with the 3D view).
 * Each area shows its panels as tabs; drag a tab to another area, or right-click it to move it.
 */
export function Workspace({ panels }: { panels: Record<Tab, ReactNode> }): JSX.Element {
  const layout = useSettings((s) => s.settings.layout)
  const update = useSettings((s) => s.update)
  const [sizes, setSizes] = useState({ leftWidth: layout.leftWidth, rightWidth: layout.rightWidth, bottomHeight: layout.bottomHeight })
  useEffect(() => setSizes({ leftWidth: layout.leftWidth, rightWidth: layout.rightWidth, bottomHeight: layout.bottomHeight }), [layout.leftWidth, layout.rightWidth, layout.bottomHeight])
  const [drag, setDrag] = useState<Drag | null>(null)
  const root = useRef<HTMLDivElement>(null)

  const setLayout = (l: Layout): void => update({ layout: l })
  const move = (panel: PanelId, to: DockArea): void => {
    setLayout(movePanel(useSettings.getState().settings.layout, panel, to))
    useStore.setState((s) => ({ activeTabs: { ...s.activeTabs, [to]: panel } }))
  }

  /** Which area a point over the window would drop into. */
  const zoneAt = (x: number, y: number): DockArea | null => {
    const r = root.current?.getBoundingClientRect()
    if (!r || x < r.left || x > r.right || y < r.top || y > r.bottom) return null
    const fx = (x - r.left) / r.width, fy = (y - r.top) / r.height
    if (fy > 0.72) return 'bottom'
    if (fx < 0.2) return 'left'
    if (fx > 0.8) return 'right'
    return 'center'
  }

  const startTabDrag = (panel: PanelId, e: React.PointerEvent): void => {
    if (e.button !== 0) return
    const x0 = e.clientX, y0 = e.clientY
    let started = false
    const onMove = (ev: PointerEvent): void => {
      if (!started && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return
      started = true
      setDrag({ panel, x: ev.clientX, y: ev.clientY, over: zoneAt(ev.clientX, ev.clientY) })
    }
    const onUp = (ev: PointerEvent): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      setDrag(null)
      if (!started) return
      const to = zoneAt(ev.clientX, ev.clientY)
      if (to) move(panel, to)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const tabMenu = (panel: PanelId, from: DockArea): MenuItem[] => [
    { kind: 'heading', label: `Move ${PANEL_LABEL[panel]} to` },
    ...AREAS.filter((a) => a !== from).map((a): MenuItem => ({ label: AREA_LABEL[a], icon: 'dock', onSelect: () => move(panel, a) })),
    ...(panel === 'scripting' ? [{ kind: 'separator' } as MenuItem, { label: 'Open in its own window', icon: 'external', onSelect: () => useStore.getState().undockScripting() } as MenuItem] : []),
    ...(CLOSABLE.has(panel) && panel !== 'scripting' ? [{ kind: 'separator' } as MenuItem, { label: 'Close', icon: 'close', onSelect: () => setLayout(closePanel(useSettings.getState().settings.layout, panel)) } as MenuItem] : []),
    ...(panel === 'scripting' ? [{ label: 'Close', icon: 'close', onSelect: () => setLayout(closePanel(useSettings.getState().settings.layout, panel)) } as MenuItem] : [])
  ]

  /** Drag a divider to resize; saved when let go. */
  const startResize = (which: 'leftWidth' | 'rightWidth' | 'bottomHeight', e: React.PointerEvent): void => {
    e.preventDefault()
    const start = { x: e.clientX, y: e.clientY, v: sizes[which] }
    const lim: Record<typeof which, [number, number]> = { leftWidth: [160, 520], rightWidth: [240, 620], bottomHeight: [140, 720] }
    let last = start.v
    const onMove = (ev: PointerEvent): void => {
      const d = which === 'leftWidth' ? ev.clientX - start.x : which === 'rightWidth' ? start.x - ev.clientX : start.y - ev.clientY
      last = Math.round(Math.min(lim[which][1], Math.max(lim[which][0], start.v + d)))
      setSizes((s) => ({ ...s, [which]: last }))
    }
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      document.body.classList.remove('resizing')
      setLayout({ ...useSettings.getState().settings.layout, [which]: last })
    }
    document.body.classList.add('resizing')
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const area = (a: DockArea, style?: React.CSSProperties): JSX.Element => (
    <DockAreaView key={a} area={a} layout={layout} panels={panels} style={style} onTabDown={startTabDrag} tabMenu={tabMenu} />
  )
  const has = (a: DockArea): boolean => layout[a].length > 0

  return (
    <div className="workspace" ref={root}>
      <div className="ws-top">
        {has('left') && area('left', { width: sizes.leftWidth, maxWidth: '28%' })}
        {has('left') && <div className="ws-split x" role="separator" aria-orientation="vertical" aria-label="Resize the left side" onPointerDown={(e) => startResize('leftWidth', e)} />}
        {area('center')}
        {has('right') && <div className="ws-split x" role="separator" aria-orientation="vertical" aria-label="Resize the right side" onPointerDown={(e) => startResize('rightWidth', e)} />}
        {has('right') && area('right', { width: sizes.rightWidth, maxWidth: '32%' })}
      </div>
      {has('bottom') && <div className="ws-split y" role="separator" aria-orientation="horizontal" aria-label="Resize the bottom" onPointerDown={(e) => startResize('bottomHeight', e)} />}
      {has('bottom') && area('bottom', { height: sizes.bottomHeight, maxHeight: '42%' })}
      {drag && <DropOverlay drag={drag} root={root.current} layout={layout} sizes={sizes} />}
    </div>
  )
}

function DockAreaView({ area, layout, panels, style, onTabDown, tabMenu }: {
  area: DockArea
  layout: Layout
  panels: Record<Tab, ReactNode>
  style?: React.CSSProperties
  onTabDown: (panel: PanelId, e: React.PointerEvent) => void
  tabMenu: (panel: PanelId, from: DockArea) => MenuItem[]
}): JSX.Element {
  const tabs = tabsOf(layout, area)
  const chosen = useStore((s) => s.activeTabs[area])
  const active = chosen && tabs.includes(chosen) ? chosen : tabs[0]
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const show = (t: Tab): void => useStore.setState((s) => ({ activeTabs: { ...s.activeTabs, [area]: t } }))
  // The middle hides its tab strip while the 3D view is alone there.
  const strip = !(area === 'center' && tabs.length === 1)
  return (
    <section className={`dock-area dock-${area}`} style={style} data-area={area}>
      {strip && (
        <div className="dock-tabs" role="tablist" aria-label={`${AREA_LABEL[area]} panels`}>
          {tabs.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={t === active}
              className={`dock-tab ${t === active ? 'on' : ''}`}
              data-panel={t}
              onClick={() => show(t)}
              onPointerDown={(e) => t !== 'viewport' && onTabDown(t, e)}
              onContextMenu={(e) => {
                e.preventDefault()
                if (t === 'viewport') return
                setMenu({ x: e.clientX, y: e.clientY, items: tabMenu(t, area) })
              }}
              // Dragging a picture over the Scene tab opens the scene list, to drop it on a shape.
              onDragEnter={(e) => t === 'outliner' && e.dataTransfer.types.includes(ASSET_DRAG) && show(t)}
              title={t === 'viewport' ? undefined : 'Drag to another side of the window to move it, or right-click for more'}
            >
              <Icon name={PANEL_ICON[t]} size={13} />
              {PANEL_LABEL[t]}
            </button>
          ))}
        </div>
      )}
      <div className="dock-body">
        {tabs.map((t) => (
          // Every panel stays mounted, so switching tabs keeps scroll and state (and the 3D view keeps running for exports).
          <div key={t} className={`dock-panel ${t === active ? 'on' : ''}`} data-panel={t} {...(t === active ? {} : { inert: '' as unknown as boolean, 'aria-hidden': true })}>
            {panels[t]}
          </div>
        ))}
      </div>
      {menu && <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
    </section>
  )
}

/** While dragging a tab: where it will land. */
function DropOverlay({ drag, root, layout, sizes }: { drag: Drag; root: HTMLDivElement | null; layout: Layout; sizes: { leftWidth: number; rightWidth: number; bottomHeight: number } }): JSX.Element | null {
  if (!root) return null
  const r = root.getBoundingClientRect()
  const box = (a: DockArea): React.CSSProperties => {
    const bottomH = layout.bottom.length ? sizes.bottomHeight : Math.round(r.height * 0.3)
    const top = { top: 0, bottom: bottomH }
    if (a === 'bottom') return { left: 0, right: 0, bottom: 0, height: bottomH }
    if (a === 'left') return { ...top, left: 0, width: layout.left.length ? sizes.leftWidth : Math.round(r.width * 0.2) }
    if (a === 'right') return { ...top, right: 0, width: layout.right.length ? sizes.rightWidth : Math.round(r.width * 0.2) }
    return { ...top, left: layout.left.length ? sizes.leftWidth : 0, right: layout.right.length ? sizes.rightWidth : 0 }
  }
  return (
    <div className="dock-drop" aria-hidden>
      {drag.over && (
        <div className="dock-drop-zone" style={box(drag.over)}>
          <span>{PANEL_LABEL[drag.panel]} → {AREA_LABEL[drag.over]}</span>
        </div>
      )}
      <div className="dock-ghost" style={{ left: drag.x - r.left + 12, top: drag.y - r.top + 10 }}>{PANEL_LABEL[drag.panel]}</div>
    </div>
  )
}
