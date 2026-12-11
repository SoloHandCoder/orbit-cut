import type { DockArea, Layout, PanelId } from '../../../../shared/settings'

export const AREAS: DockArea[] = ['left', 'center', 'right', 'bottom']
export const PANEL_LABEL: Record<PanelId | 'viewport', string> = {
  viewport: '3D view', outliner: 'Scene', files: 'Project files', inspector: 'Properties', timeline: 'Timeline', scripting: 'Scripting'
}
export const AREA_LABEL: Record<DockArea, string> = { left: 'Left side', right: 'Right side', bottom: 'Bottom', center: 'Middle, next to the 3D view' }

/** The area a panel is in, or null when it's closed. */
export function areaOf(layout: Layout, panel: PanelId): DockArea | null {
  for (const a of AREAS) if (layout[a].includes(panel)) return a
  return null
}

/** Tabs an area shows. The middle always has the 3D view first. */
export function tabsOf(layout: Layout, area: DockArea): (PanelId | 'viewport')[] {
  return area === 'center' ? ['viewport', ...layout.center] : layout[area]
}

/** Move a panel to an area (at `index`, or the end). Moving it where it already is just reorders. */
export function movePanel(layout: Layout, panel: PanelId, to: DockArea, index?: number): Layout {
  const next: Layout = { ...layout, left: [...layout.left], right: [...layout.right], bottom: [...layout.bottom], center: [...layout.center] }
  for (const a of AREAS) next[a] = next[a].filter((p) => p !== panel)
  const list = next[to]
  const at = index === undefined ? list.length : Math.max(0, Math.min(list.length, index))
  list.splice(at, 0, panel)
  return next
}

/** Take a panel out of the layout. The timeline and properties can't be closed. */
export function closePanel(layout: Layout, panel: PanelId): Layout {
  if (panel === 'timeline' || panel === 'inspector') return layout
  const next: Layout = { ...layout }
  for (const a of AREAS) next[a] = layout[a].filter((p) => p !== panel)
  return next
}

/** Where a closed panel goes when it's opened again. */
export function defaultAreaFor(layout: Layout, panel: PanelId): DockArea {
  if (panel === 'scripting') return 'center'
  if (panel === 'files' || panel === 'outliner') return areaOf(layout, panel === 'files' ? 'outliner' : 'files') ?? 'left'
  return panel === 'timeline' ? 'bottom' : 'right'
}
