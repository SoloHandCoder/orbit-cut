import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { create } from 'zustand'
import { selectionOf, useStore } from '../store'
import { useSettings } from '../appSettings'
import { DEFAULT_LAYOUT } from '../../../shared/settings'
import { TEMPLATES } from '../core/templates'
import { Icon, KIND_ICON } from './icons'
import type { MenuItem } from './Menu'
import { addItems, objectMenu, sceneMenu } from './sceneMenus'
import { openScripting, toggleFiles } from './dock/panels'
import { SECTIONS, THEMES } from './settings/SettingsDialog'

export type Command = { id: string; label: string; group: string; icon?: string; shortcut?: string; keywords?: string; checked?: boolean; run: () => void }

/** Whether the command palette is open. Ctrl+P, Ctrl+Shift+P, or the toolbar's search button. */
export const usePalette = create<{ open: boolean }>(() => ({ open: false }))
export const openPalette = (): void => usePalette.setState({ open: true })
const close = (): void => usePalette.setState({ open: false })

const RECENT_KEY = 'orbit.palette.recent'
const recentIds = (): string[] => {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[] } catch { return [] }
}
const remember = (id: string): void => {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, 6))) } catch { /* ignore */ }
}

/** Menus become commands: "Add › Shapes › Box". */
function fromMenu(items: MenuItem[], group: string, prefix: string[], idBase: string, out: Command[]): void {
  for (const m of items) {
    if (m.kind === 'separator' || m.kind === 'heading') continue
    if (m.disabled) continue
    const path = [...prefix, m.label]
    if (m.submenu) fromMenu(m.submenu, group, path, idBase, out)
    else if (m.onSelect) out.push({ id: `${idBase}:${path.join('/')}`, label: path.join(' › '), group, icon: m.icon, shortcut: m.shortcut, checked: m.checked, run: m.onSelect })
  }
}

function buildCommands(onExport: () => void): Command[] {
  const s = useStore.getState()
  const st = useSettings.getState()
  const out: Command[] = []
  const add = (c: Command): void => void out.push(c)

  // Files
  add({ id: 'new', label: 'New project', group: 'File', icon: 'file', shortcut: 'Ctrl+N', run: () => void s.newFile() })
  add({ id: 'open', label: 'Open project…', group: 'File', icon: 'folder', shortcut: 'Ctrl+O', run: () => void s.open() })
  add({ id: 'save', label: 'Save', group: 'File', icon: 'save', shortcut: 'Ctrl+S', run: () => void s.save() })
  add({ id: 'saveas', label: 'Save as…', group: 'File', icon: 'save', shortcut: 'Ctrl+Shift+S', run: () => void s.save(true) })
  add({ id: 'export', label: 'Export video…', group: 'File', icon: 'export', shortcut: 'Ctrl+E', keywords: 'mp4 render', run: onExport })
  add({ id: 'welcome', label: 'Start screen', group: 'File', icon: 'home', keywords: 'templates recent welcome', run: () => s.set({ welcomeOpen: true }) })
  for (const t of TEMPLATES) add({ id: `tpl:${t.id}`, label: `New from template › ${t.name}`, group: 'File', icon: 'file', keywords: t.blurb, run: () => void s.newFromTemplate(t.id) })

  // Adding things
  fromMenu(addItems(), 'Add', ['Add'], 'add', out)

  // The selection
  const sel = selectionOf(s)
  if (sel.length) {
    const o = s.project.objects.find((x) => x.id === (sel.length > 1 ? sel[sel.length - 1] : sel[0]))
    if (o) fromMenu(objectMenu(o.id), sel.length > 1 ? `${sel.length} selected` : o.name, [], `obj`, out)
  }

  // Editing
  add({ id: 'undo', label: 'Undo', group: 'Edit', icon: 'undo', shortcut: 'Ctrl+Z', run: s.undo })
  add({ id: 'redo', label: 'Redo', group: 'Edit', icon: 'redo', shortcut: 'Ctrl+Shift+Z', run: s.redo })
  add({ id: 'selectall', label: 'Select all objects', group: 'Edit', icon: 'select', shortcut: 'Ctrl+A', run: s.selectAll })
  add({ id: 'deselect', label: 'Clear selection', group: 'Edit', shortcut: 'Esc', run: () => s.set({ selectedId: null, selectedIds: [], selectedKey: null, selectedClipId: null }) })
  add({ id: 'paste', label: 'Paste', group: 'Edit', icon: 'paste', shortcut: 'Ctrl+V', run: s.paste })
  add({ id: 'importimg', label: 'Import images…', group: 'Edit', icon: 'image', shortcut: 'Ctrl+I', run: async () => s.addImages(await window.api.importImages()) })

  // Playback and the timeline
  add({ id: 'play', label: s.playing ? 'Pause' : 'Play', group: 'Playback', icon: s.playing ? 'pause' : 'play', shortcut: 'Space', run: () => useStore.getState().set({ playing: !useStore.getState().playing }) })
  add({ id: 'start', label: 'Go to start', group: 'Playback', icon: 'start', shortcut: 'Home', run: () => s.setTime(0) })
  add({ id: 'end', label: 'Go to end', group: 'Playback', shortcut: 'End', run: () => s.setTime(s.project.duration) })
  add({ id: 'nextkey', label: 'Next keyframe', group: 'Playback', icon: 'key', shortcut: '.', run: () => s.jumpToKey(1) })
  add({ id: 'prevkey', label: 'Previous keyframe', group: 'Playback', icon: 'key', shortcut: ',', run: () => s.jumpToKey(-1) })
  add({ id: 'nextbeat', label: 'Next beat', group: 'Playback', icon: 'beat', shortcut: ']', run: () => s.jumpToBeat(1) })
  add({ id: 'prevbeat', label: 'Previous beat', group: 'Playback', icon: 'beat', shortcut: '[', run: () => s.jumpToBeat(-1) })
  add({ id: 'autokey', label: s.autoKey ? 'Turn Auto-key off' : 'Turn Auto-key on', group: 'Playback', icon: 'key', keywords: 'record animate', run: () => s.set({ autoKey: !s.autoKey }) })
  add({ id: 'fitlen', label: 'Fit video length to the last keyframe or clip', group: 'Playback', icon: 'time', keywords: 'duration', run: s.fitDuration })

  // Views, tools and panels
  add({ id: 'view', label: s.view === 'camera' ? 'Free view' : 'Camera view', group: 'View', icon: s.view === 'camera' ? 'free' : 'camera', shortcut: 'C', keywords: 'look through camera', run: () => s.set({ view: s.view === 'camera' ? 'free' : 'camera' }) })
  add({ id: 'g:move', label: 'Move tool', group: 'View', icon: 'move', shortcut: 'W', keywords: 'translate gizmo', run: () => s.set({ gizmo: 'translate' }) })
  add({ id: 'g:rotate', label: 'Rotate tool', group: 'View', icon: 'rotate', shortcut: 'E', keywords: 'gizmo', run: () => s.set({ gizmo: 'rotate' }) })
  add({ id: 'g:scale', label: 'Scale tool', group: 'View', icon: 'scale', shortcut: 'R', keywords: 'size gizmo', run: () => s.set({ gizmo: 'scale' }) })
  if (s.selectedId) add({ id: 'focus', label: 'Focus on the selection', group: 'View', icon: 'target', shortcut: 'F', run: s.focusSelected })
  add({ id: 'files', label: 'Show or hide Project files', group: 'View', icon: 'library', shortcut: 'Ctrl+L', keywords: 'library assets', run: toggleFiles })
  add({ id: 'scripting', label: 'Open scripting', group: 'View', icon: 'nodes', shortcut: 'Ctrl+K', keywords: 'blocks nodes', run: openScripting })
  add({ id: 'dockscript', label: 'Put scripting inside this window', group: 'View', icon: 'dock', run: () => s.dockScripting() })
  add({ id: 'resetlayout', label: 'Reset panel layout', group: 'View', icon: 'panels', run: () => st.update({ layout: DEFAULT_LAYOUT }) })
  fromMenu(sceneMenu().filter((m) => m.kind !== 'separator' && 'label' in m && (m.label === 'Show floor grid' || m.label === 'Framing guides')), 'View', [], 'scene', out)
  add({ id: 'project', label: 'Project settings', group: 'View', icon: 'sliders', keywords: 'length video shape background', run: () => s.set({ selectedId: null, selectedIds: [] }) })

  // Objects in the scene
  for (const o of s.project.objects) add({ id: `pick:${o.id}`, label: `Select ${o.name}`, group: 'Scene', icon: KIND_ICON[o.kind], keywords: 'go to object', run: () => { useStore.getState().pick(o.id); useStore.getState().set({ selectedClipId: null }) } })

  // Settings and looks
  for (const [id, label, icon] of SECTIONS) add({ id: `set:${id}`, label: `Settings › ${label}`, group: 'Settings', icon, shortcut: id === 'general' ? 'Ctrl+,' : id === 'shortcuts' ? '?' : undefined, keywords: id === 'shortcuts' ? 'keyboard keys' : undefined, run: () => s.set({ settingsOpen: id }) })
  for (const [id, label] of THEMES) add({ id: `theme:${id}`, label: `Theme › ${label}`, group: 'Settings', icon: 'color', checked: st.settings.theme === id, keywords: 'appearance colors dark light', run: () => st.update({ theme: id }) })
  for (const z of [0.9, 1, 1.1, 1.25, 1.4]) add({ id: `zoom:${z}`, label: `Interface size › ${Math.round(z * 100)}%`, group: 'Settings', icon: 'zoom', checked: Math.abs(st.settings.uiScale - z) < 0.01, keywords: 'scale bigger smaller zoom', run: () => st.update({ uiScale: z }) })
  add({ id: 'reducemotion', label: st.settings.reduceMotion ? 'Turn reduced motion off' : 'Reduce motion', group: 'Settings', icon: 'gauge', keywords: 'animation', run: () => st.update({ reduceMotion: !st.settings.reduceMotion }) })
  return out
}

/** How well `q` matches `text`: letters in order, with a bonus at word starts and for runs. -1 when it doesn't. */
export function fuzzyScore(q: string, text: string): number {
  if (!q) return 0
  const t = text.toLowerCase()
  const direct = t.indexOf(q)
  if (direct >= 0) return 1000 - direct * 2 - t.length * 0.1 + (direct === 0 || /[\s›]/.test(t[direct - 1]) ? 200 : 0)
  let score = 0, ti = 0, run = 0
  for (const ch of q) {
    if (ch === ' ') continue
    const found = t.indexOf(ch, ti)
    if (found < 0) return -1
    const start = found === 0 || /[\s›(]/.test(t[found - 1])
    run = found === ti ? run + 1 : 0
    score += 10 + (start ? 15 : 0) + run * 5 - Math.min(found - ti, 10)
    ti = found + 1
  }
  return score - t.length * 0.1
}

function Highlight({ text, q }: { text: string; q: string }): JSX.Element {
  if (!q) return <>{text}</>
  const t = text.toLowerCase()
  const i = t.indexOf(q)
  if (i >= 0) return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>
  const marks = new Set<number>()
  let ti = 0
  for (const ch of q) {
    if (ch === ' ') continue
    const f = t.indexOf(ch, ti)
    if (f < 0) break
    marks.add(f)
    ti = f + 1
  }
  return <>{[...text].map((c, k) => (marks.has(k) ? <mark key={k}>{c}</mark> : c))}</>
}

export function CommandPalette({ onExport }: { onExport: () => void }): JSX.Element | null {
  const open = usePalette((s) => s.open)
  if (!open) return null
  return <PaletteBody onExport={onExport} />
}

function PaletteBody({ onExport }: { onExport: () => void }): JSX.Element {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const commands = useMemo(() => buildCommands(onExport), [onExport])
  const query = q.trim().toLowerCase()
  const results = useMemo(() => {
    if (!query) {
      const rec = recentIds().map((id) => commands.find((c) => c.id === id)).filter((c): c is Command => !!c).map((c) => ({ ...c, group: 'Recent' }))
      const seen = new Set(rec.map((c) => c.id))
      return [...rec, ...commands.filter((c) => !seen.has(c.id))]
    }
    return commands
      .map((c) => ({ c, score: Math.max(fuzzyScore(query, c.label), fuzzyScore(query, `${c.group} ${c.label} ${c.keywords ?? ''}`) - 40) }))
      .filter((r) => r.score >= 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 80)
      .map((r) => r.c)
  }, [commands, query])

  useEffect(() => setActive(0), [query])
  useLayoutEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const run = (c: Command | undefined): void => {
    if (!c) return
    close()
    remember(c.id)
    // Let the palette unmount first, so dialogs it opens get focus.
    setTimeout(() => c.run(), 0)
  }

  return (
    <div className="cmdk-bg" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="cmdk" role="dialog" aria-label="Command palette">
        <div className="cmdk-search">
          <Icon name="search" size={16} />
          <input
            autoFocus
            value={q}
            placeholder="Search commands, objects and settings…"
            aria-label="Search commands"
            role="combobox"
            aria-expanded
            aria-controls="cmdk-list"
            aria-activedescendant={results[active] ? `pal-${active}` : undefined}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation()
              if (e.key === 'Escape') { e.preventDefault(); close() }
              else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
              else if (e.key === 'PageDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 8)) }
              else if (e.key === 'PageUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 8)) }
              else if (e.key === 'Enter') { e.preventDefault(); run(results[active]) }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        <ul className="cmdk-list" id="cmdk-list" role="listbox" ref={list}>
          {results.length === 0 && <li className="cmdk-empty">Nothing matches "{q}".</li>}
          {results.map((c, i) => {
            const head = !query && (i === 0 || results[i - 1].group !== c.group)
            return (
              <li key={c.id + i} role="presentation">
                {head && <div className="cmdk-group">{c.group}</div>}
                <button
                  id={`pal-${i}`}
                  role="option"
                  aria-selected={i === active}
                  data-i={i}
                  className={`cmdk-item ${i === active ? 'active' : ''}`}
                  onPointerMove={() => i !== active && setActive(i)}
                  onClick={() => run(c)}
                  tabIndex={-1}
                >
                  <span className="cmdk-icon">{c.checked ? <Icon name="check" size={14} /> : c.icon ? <Icon name={c.icon} size={14} /> : null}</span>
                  <span className="cmdk-label"><Highlight text={c.label} q={query} /></span>
                  {query && <span className="cmdk-where">{c.group}</span>}
                  {c.shortcut && <kbd>{c.shortcut}</kbd>}
                </button>
              </li>
            )
          })}
        </ul>
        <div className="cmdk-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> to move</span>
          <span><kbd>Enter</kbd> to run</span>
          <span className="spacer" />
          <span>{results.length} command{results.length === 1 ? '' : 's'}</span>
        </div>
      </div>
    </div>
  )
}
