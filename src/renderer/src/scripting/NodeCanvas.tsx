import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ReactFlow, Background, BackgroundVariant, useReactFlow, MiniMap, Panel, SelectionMode,
  type Node, type Edge, type NodeChangeset, type EdgeChangeset, type Connection,
  useNodesInitialized
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './scripting.css'
import {
  defaultData, estimateSize, freeSpot, isFlowHandle, NODE_SPECS, NODE_W, portType, tidyLayout, typesFit, type Issue, type Val
} from '../core/graph'
import { uid } from '../core/ids'
import type { GNode, GNodeType, NodeGraph, Variable, VarType } from '../core/types'
import { Icon } from '../ui/icons'
import { Menu, type MenuItem } from '../ui/Menu'
import { BlockSearch, type SearchExtra, type WireEnd } from './BlockSearch'
import { BlockIcon } from './blockIcons'
import { clipOf, pasteClip, readClip, writeClip } from './clipboard'
import { DRAG_TYPE, GraphCtx, OBJ_DRAG, VAR_DRAG, type CanvasObject, type Ctx } from './ctx'
import { FrameNode, NoteNode } from './DecorNodes'
import { GraphNode } from './GraphNode'
import { WireEdge } from './WireEdge'

export { DRAG_TYPE, VAR_DRAG, OBJ_DRAG, VAR_ICON, VAR_TYPE_LABEL, type CanvasObject } from './ctx'
export { LiveValue } from './fields'

const nodeTypes = { g: GraphNode, note: NoteNode, frame: FrameNode }
const edgeTypes = { wire: WireEdge }
const GRID = 20
const isDecor = (t: GNodeType): boolean => !!NODE_SPECS[t]?.decor

const pref = (k: string, d: boolean): boolean => {
  try {
    const v = localStorage.getItem(`orbit-cut:scripting-${k}`)
    return v === null ? d : v === '1'
  } catch {
    return d
  }
}
const setPref = (k: string, v: boolean): void => {
  try {
    localStorage.setItem(`orbit-cut:scripting-${k}`, v ? '1' : '0')
  } catch {
    // Not saved; the setting still applies for now.
  }
}

/** A React Flow node for a block, note or frame. */
function toRF(n: GNode, old?: Node): Node {
  if (isDecor(n.type)) {
    const frame = n.type === 'frame'
    return {
      ...old,
      id: n.id,
      type: n.type,
      position: n.position,
      data: { g: n },
      width: Number(n.data.w) || (frame ? 420 : 220),
      height: Number(n.data.h) || (frame ? 260 : 130),
      zIndex: frame ? -1 : 1,
      dragHandle: frame ? '.gframe-head' : undefined
    }
  }
  return { ...old, id: n.id, type: 'g', position: n.position, data: { g: n } }
}

const SHORTCUTS: [string, string][] = [
  ['Right-click / Shift+A', 'Find a block'],
  ['Drag from a dot', 'Wire it, or let go on empty space to add a block'],
  ['Drag empty space', 'Select blocks in a box'],
  ['Right or middle drag', 'Move around · wheel zooms'],
  ['Ctrl+C / X / V', 'Copy, cut, paste (also into another script)'],
  ['Ctrl+D', 'Duplicate'],
  ['Ctrl+A', 'Select everything'],
  ['Ctrl+G', 'Put the selection in a frame'],
  ['Arrows', 'Nudge selected blocks (Shift: further)'],
  ['Tab / Shift+Tab', 'Go to the next / previous block'],
  ['F', 'Zoom to the selection (or everything)'],
  ['Alt+click a wire', 'Remove it'],
  ['Delete', 'Remove what is selected']
]

export interface NodeCanvasHandle {
  addAtCenter: (t: GNodeType, data?: Record<string, number | string>) => void
}

export function NodeCanvas({
  graphKey, graph, values, onChange, onReady, variables, objects, images = [], newVariable, cameraId = '', issues = {}, ran = new Set(), playing = false, docked = false
}: {
  /** Changes when another script is shown (to fit the view). */
  graphKey: string
  graph: NodeGraph
  values: Record<string, Val>
  onChange: (g: NodeGraph, history?: boolean) => void
  onReady?: (h: NodeCanvasHandle) => void
  variables: Variable[]
  objects: CanvasObject[]
  images?: CanvasObject[]
  newVariable: (type: VarType) => string
  /** The project's camera, picked in camera blocks when they're added. */
  cameraId?: string
  issues?: Record<string, Issue>
  ran?: Set<string>
  playing?: boolean
  docked?: boolean
}): JSX.Element {
  const rf = useReactFlow()
  const [nodes, setNodes] = useState<Node[]>([])
  const nodesRef = useRef<Node[]>([])
  const setN = useCallback((next: Node[]) => {
    nodesRef.current = next
    setNodes(next)
  }, [])
  const [edges, setEdgesState] = useState<Edge[]>([])
  const edgesRef = useRef<Edge[]>([])
  const setEdges = useCallback((next: Edge[]) => {
    edgesRef.current = next
    setEdgesState(next)
  }, [])
  /** Block search, opened by right-click, Shift+A, double-click, or dropping a wire on empty space. */
  const [search, setSearch] = useState<{ x: number; y: number; at: { x: number; y: number }; from: WireEnd | null } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const [snap, setSnap] = useState(() => pref('snap', true))
  const [showMap, setShowMap] = useState(() => pref('map', true))
  const [help, setHelp] = useState(false)
  const [issueAt, setIssueAt] = useState(0)
  const mouse = useRef({ x: 0, y: 0 })
  const wrap = useRef<HTMLDivElement>(null)
  /** Blocks to select once the next graph arrives (after paste or duplicate). */
  const pendingSelect = useRef<Set<string> | null>(null)
  /** Docked: keys only count after a click inside scripting. */
  const active = useRef(!docked)

  useEffect(() => {
    const sel = pendingSelect.current
    pendingSelect.current = null
    const old = new Map(nodesRef.current.map((n) => [n.id, n]))
    setN(graph.nodes.map((n) => {
      const o = toRF(n, old.get(n.id))
      return sel ? { ...o, selected: sel.has(n.id) } : o
    }))
    {
      const oldE = new Map(edgesRef.current.map((e) => [e.id, e]))
      const typeOf = new Map(graph.nodes.map((n) => [n.id, n.type]))
      setEdges(graph.edges.map((e) => {
        const st = typeOf.get(e.source)
        const flow = !!st && isFlowHandle(st, e.sourceHandle, 'source')
        const t = st && !flow ? portType(st, e.sourceHandle, 'source') : null
        return {
          ...oldE.get(e.id), id: e.id, type: 'wire', source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle,
          className: flow ? 'flow' : `data t-${t ?? 'any'}`, data: { flow }, ...(sel ? { selected: false } : {})
        }
      }))
    }
  }, [graph, setN, setEdges])

  // Fit the view when switching scripts, once React Flow has measured the blocks.
  const nodesReady = useNodesInitialized()
  const fitPending = useRef(true)
  useEffect(() => { fitPending.current = true }, [graphKey])
  useEffect(() => {
    if (!fitPending.current || (!nodesReady && graph.nodes.length > 0)) return
    fitPending.current = false
    const t = setTimeout(() => rf.fitView({ maxZoom: 1, minZoom: 0.4, padding: '12%', duration: 200 }), 30)
    return () => clearTimeout(t)
  }, [graphKey, nodesReady, graph.nodes.length, rf])

  const canvasRect = (): DOMRect | undefined => wrap.current?.querySelector('.react-flow')?.getBoundingClientRect()
  const snapPos = useCallback((p: { x: number; y: number }) => (snap ? { x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID } : { x: Math.round(p.x), y: Math.round(p.y) }), [snap])

  /** A new block, with the camera already picked in camera blocks. */
  const makeNode = useCallback((type: GNodeType, position: { x: number; y: number }, data: Record<string, number | string> = {}): GNode => {
    const base = defaultData(type)
    if (NODE_SPECS[type].camera && cameraId) base.obj = cameraId
    if (type === 'note') Object.assign(base, { text: '', color: 'yellow', w: 220, h: 130 })
    if (type === 'frame') Object.assign(base, { title: 'Frame', color: 'gray', w: 420, h: 260 })
    return { id: uid('n'), type, position: snapPos(position), data: { ...base, ...data } }
  }, [cameraId, snapPos])

  /** Glides to a spot if it's outside the visible area. */
  const reveal = useCallback((position: { x: number; y: number }, w = NODE_W, h = 170) => {
    const el = canvasRect()
    if (!el) return
    const a = rf.flowToScreenPosition(position)
    const b = rf.flowToScreenPosition({ x: position.x + w, y: position.y + h })
    if (a.x < el.left || a.y < el.top || b.x > el.right || b.y > el.bottom) {
      rf.setCenter(position.x + w / 2, position.y + h / 2, { zoom: rf.getZoom(), duration: 200 })
    }
  }, [rf])

  const add = useCallback((type: GNodeType, position: { x: number; y: number }, data: Record<string, number | string> = {}) => {
    const n = makeNode(type, position, data)
    pendingSelect.current = new Set([n.id])
    onChange({ ...graph, nodes: [...graph.nodes, n] })
    reveal(n.position)
  }, [graph, onChange, makeNode, reveal])

  /** Where new things go: under the mouse if it's over the canvas, else the middle. */
  const dropPoint = useCallback((): { x: number; y: number } => {
    const el = canvasRect()
    const m = mouse.current
    const inside = el && m.x > el.left && m.x < el.right && m.y > el.top && m.y < el.bottom
    if (inside) return rf.screenToFlowPosition(m)
    return el ? rf.screenToFlowPosition({ x: el.left + el.width / 2 - 110, y: el.top + el.height / 2 - 60 }) : { x: 0, y: 0 }
  }, [rf])

  const selectedIds = (): string[] => nodesRef.current.filter((n) => n.selected).map((n) => n.id)
  const sizeOf = useCallback((n: GNode): { w: number; h: number } => {
    const m = nodesRef.current.find((x) => x.id === n.id)?.measured
    return m?.width && m.height ? { w: m.width, h: m.height } : estimateSize(n)
  }, [])

  /** A frame around some blocks (or an empty one at the drop point). */
  const addFrame = useCallback((ids: string[]) => {
    const inside = graph.nodes.filter((n) => ids.includes(n.id) && n.type !== 'frame')
    if (!inside.length) return add('frame', dropPoint())
    const pad = 30
    const x0 = Math.min(...inside.map((n) => n.position.x)) - pad
    const y0 = Math.min(...inside.map((n) => n.position.y)) - pad - 34
    const x1 = Math.max(...inside.map((n) => n.position.x + sizeOf(n).w)) + pad
    const y1 = Math.max(...inside.map((n) => n.position.y + sizeOf(n).h)) + pad
    const f = makeNode('frame', { x: x0, y: y0 }, { w: Math.round(x1 - x0), h: Math.round(y1 - y0) })
    f.position = { x: Math.round(x0), y: Math.round(y0) }
    onChange({ ...graph, nodes: [f, ...graph.nodes] })
  }, [graph, onChange, makeNode, add, dropPoint, sizeOf])

  /** Lays out the selected blocks (two or more), or the whole script. */
  const tidy = useCallback(() => {
    const sel = new Set(selectedIds().filter((id) => !isDecor(graph.nodes.find((n) => n.id === id)?.type ?? 'note')))
    const part = sel.size >= 2
    const g = part ? { nodes: graph.nodes.filter((n) => sel.has(n.id)), edges: graph.edges.filter((e) => sel.has(e.source) && sel.has(e.target)) } : graph
    const pos = tidyLayout(g, sizeOf, { gapX: 60, gapY: 24 })
    if (!Object.keys(pos).length) return
    onChange({ ...graph, nodes: graph.nodes.map((n) => (pos[n.id] ? { ...n, position: snapPos(pos[n.id]) } : n)) })
    setTimeout(() => {
      const ids = part ? [...sel] : graph.nodes.map((n) => n.id)
      rf.fitView({ nodes: ids.map((id) => ({ id })), maxZoom: 1, minZoom: 0.3, padding: '12%', duration: 300 })
    }, 60)
  }, [graph, onChange, rf, sizeOf, snapPos])

  useEffect(() => {
    onReady?.({
      addAtCenter: (type, data) => {
        const el = canvasRect()
        const p = el ? rf.screenToFlowPosition({ x: el.left + el.width / 2 - 110, y: el.top + el.height / 2 - 60 }) : { x: 0, y: 0 }
        add(type, freeSpot(graph, p), data)
      }
    })
  }, [add, graph, onReady, rf])

  /** Saves where blocks were dragged (and any blocks a frame carried along). */
  const commitPositions = useCallback(() => {
    const pos = new Map(nodesRef.current.map((n) => [n.id, n.position]))
    let changed = false
    const next = graph.nodes.map((n) => {
      const p = pos.get(n.id)
      if (!p || (Math.round(p.x) === n.position.x && Math.round(p.y) === n.position.y)) return n
      changed = true
      return { ...n, position: { x: Math.round(p.x), y: Math.round(p.y) } }
    })
    if (changed) onChange({ ...graph, nodes: next })
  }, [graph, onChange])

  const onNodesChange = useCallback((changes: NodeChangeset<Node>) => {
    const next = changes.applyTo(nodesRef.current)
    setN(next)
    if (!changes.toArray().some((c) => c.type === 'remove')) return
    const ids = new Set(next.map((n) => n.id))
    onChange({
      ...graph,
      nodes: graph.nodes.filter((n) => ids.has(n.id)),
      edges: graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target))
    })
  }, [graph, onChange, setN])

  const onEdgesChange = useCallback((changes: EdgeChangeset<Edge>) => {
    const next = changes.applyTo(edgesRef.current)
    setEdges(next)
    if (!changes.toArray().some((c) => c.type === 'remove')) return
    const keep = new Set(next.map((e) => e.id))
    onChange({ ...graph, edges: graph.edges.filter((e) => keep.has(e.id)) })
  }, [graph, onChange, setEdges])

  // Dragging a frame by its title carries the blocks inside it along.
  const frameDrag = useRef<{ id: string; x: number; y: number; kids: { id: string; x: number; y: number }[] } | null>(null)
  const onNodeDragStart = useCallback((_: unknown, node: Node) => {
    frameDrag.current = null
    if (node.type !== 'frame') return
    const w = node.width ?? node.measured?.width ?? 0, h = node.height ?? node.measured?.height ?? 0
    const kids = nodesRef.current.filter((n) => {
      if (n.id === node.id || n.selected) return false
      const nw = n.measured?.width ?? 200, nh = n.measured?.height ?? 100
      return n.position.x >= node.position.x - 4 && n.position.y >= node.position.y - 4 && n.position.x + nw <= node.position.x + w + 4 && n.position.y + nh <= node.position.y + h + 4
    }).map((n) => ({ id: n.id, x: n.position.x, y: n.position.y }))
    frameDrag.current = { id: node.id, x: node.position.x, y: node.position.y, kids }
  }, [])
  const onNodeDrag = useCallback((_: unknown, node: Node) => {
    const f = frameDrag.current
    if (!f || f.id !== node.id || !f.kids.length) return
    const dx = node.position.x - f.x, dy = node.position.y - f.y
    const at = new Map(f.kids.map((k) => [k.id, k]))
    setN(nodesRef.current.map((n) => {
      const k = at.get(n.id)
      return k ? { ...n, position: { x: k.x + dx, y: k.y + dy } } : n
    }))
  }, [setN])
  const onNodeDragStop = useCallback(() => {
    frameDrag.current = null
    commitPositions()
  }, [commitPositions])

  const openSearch = useCallback((x: number, y: number, from: WireEnd | null = null) => {
    setMenu(null)
    setHelp(false)
    setSearch({ x, y, at: rf.screenToFlowPosition({ x, y }), from })
  }, [rf])

  /** Adds a block where the search was opened, wired to the dropped wire if there was one. */
  const pick = useCallback((type: GNodeType) => {
    if (!search) return
    const spec = NODE_SPECS[type]
    const n = makeNode(type, { x: search.at.x - 20, y: search.at.y - 20 })
    let edges = graph.edges
    const f = search.from
    if (f) {
      if (f.side === 'source') {
        const fits = spec.rows.filter((r) => r.type && r.id !== 't' && typesFit(f.type ?? 'any', r.type))
        // Prefer an input of exactly the wire's kind (a color into Color, not into A).
        const row = fits.find((r) => r.type === f.type) ?? fits[0]
        const targetHandle = f.flow ? 'run' : row?.id
        if (targetHandle) edges = [...edges, { id: uid('e'), source: f.nodeId, sourceHandle: f.handleId, target: n.id, targetHandle }]
        n.position.y -= 6
      } else {
        const outs = spec.outputs.filter((o) => typesFit(o.type, f.type ?? 'any'))
        const sourceHandle = f.flow ? spec.flowOuts?.[0]?.id : (outs.find((o) => o.type === f.type) ?? outs[0])?.id
        // A value input takes one wire.
        if (!f.flow) edges = edges.filter((e) => !(e.target === f.nodeId && e.targetHandle === f.handleId))
        // A block dropped to the left of its wire's end should sit left of it.
        n.position = snapPos({ x: n.position.x - estimateSize(n).w + 20, y: n.position.y })
        if (sourceHandle) edges = [...edges, { id: uid('e'), source: n.id, sourceHandle, target: f.nodeId, targetHandle: f.handleId }]
      }
    }
    pendingSelect.current = new Set([n.id])
    onChange({ ...graph, nodes: [...graph.nodes, n], edges })
    setSearch(null)
  }, [search, graph, onChange, makeNode, snapPos])

  /** Copies of blocks (and the wires between them), offset a little or put at a point. */
  const insertClip = useCallback((clip = readClip(), at?: { x: number; y: number }) => {
    if (!clip) return false
    const p = at ?? dropPoint()
    const { nodes: ns, edges: es } = pasteClip(clip, snapPos(p), uid)
    if (!ns.length) return false
    pendingSelect.current = new Set(ns.map((n) => n.id))
    onChange({ ...graph, nodes: [...graph.nodes, ...ns], edges: [...graph.edges, ...es] })
    return true
  }, [graph, onChange, dropPoint, snapPos])

  const duplicate = useCallback((ids: string[]): void => {
    const clip = clipOf(graph, ids)
    if (!clip.nodes.length) return
    const x = Math.min(...clip.nodes.map((n) => n.position.x)), y = Math.min(...clip.nodes.map((n) => n.position.y))
    insertClip(clip, { x: x + 40, y: y + 40 })
  }, [graph, insertClip])

  const copy = useCallback((ids: string[]): boolean => {
    if (!ids.length) return false
    writeClip(clipOf(graph, ids))
    return true
  }, [graph])

  const remove = useCallback((ids: string[]) => {
    const set = new Set(ids)
    onChange({ ...graph, nodes: graph.nodes.filter((n) => !set.has(n.id)), edges: graph.edges.filter((e) => !set.has(e.source) && !set.has(e.target)) })
  }, [graph, onChange])

  const disconnect = useCallback((ids: string[]) => {
    const set = new Set(ids)
    onChange({ ...graph, edges: graph.edges.filter((e) => !set.has(e.source) && !set.has(e.target)) })
  }, [graph, onChange])

  /** Right-click on a block: acts on the whole selection if the block is part of it. */
  const nodeMenu = useCallback((id: string): MenuItem[] => {
    const sel = selectedIds()
    const ids = sel.includes(id) && sel.length > 1 ? sel : [id]
    const many = ids.length > 1
    const decor = !many && isDecor(graph.nodes.find((n) => n.id === id)?.type ?? 'note')
    return [
      ...(many ? [{ kind: 'heading', label: `${ids.length} selected` } as MenuItem] : []),
      { label: 'Duplicate', icon: 'copy', shortcut: 'Ctrl+D', onSelect: () => duplicate(ids) },
      { label: 'Copy', icon: 'copy', shortcut: 'Ctrl+C', onSelect: () => copy(ids) },
      { label: 'Cut', icon: 'trash', shortcut: 'Ctrl+X', onSelect: () => { copy(ids); remove(ids) } },
      ...(readClip() ? [{ label: 'Paste', icon: 'paste', shortcut: 'Ctrl+V', onSelect: () => insertClip() } as MenuItem] : []),
      { kind: 'separator' },
      ...(!decor ? [
        { label: 'Remove its wires', icon: 'link', onSelect: () => disconnect(ids) } as MenuItem,
        { label: many ? 'Put them in a frame' : 'Put it in a frame', icon: 'select', shortcut: 'Ctrl+G', onSelect: () => addFrame(ids) } as MenuItem
      ] : []),
      ...(many ? [{ label: 'Tidy up these', icon: 'grid', onSelect: () => tidy() } as MenuItem] : []),
      { kind: 'separator' },
      { label: 'Delete', icon: 'trash', shortcut: 'Del', danger: true, onSelect: () => remove(ids) }
    ]
  }, [graph, duplicate, copy, remove, insertClip, disconnect, addFrame, tidy])

  // Keyboard: the canvas's own shortcuts. Docked, they only count after a click inside scripting, and
  // they win over the editor's (Ctrl+C here copies blocks, not the selected object).
  const latest = useRef({ search, menu, docked, copy, insertClip, duplicate, remove, addFrame, rf, graph, onChange, snap, openSearch, dropPoint })
  latest.current = { search, menu, docked, copy, insertClip, duplicate, remove, addFrame, rf, graph, onChange, snap, openSearch, dropPoint }
  useEffect(() => {
    const onDown = (e: PointerEvent): void => {
      const root = wrap.current?.closest('.sw')
      active.current = !!root && root.contains(e.target as globalThis.Node)
    }
    const onKey = (e: KeyboardEvent): void => {
      const L = latest.current
      if (L.search || L.menu) return
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return
      if (L.docked && !active.current) return
      if (L.docked && !wrap.current?.offsetParent) return // tab hidden
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      const take = (): void => {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
      const sel = nodesRef.current.filter((n) => n.selected)
      const ids = sel.map((n) => n.id)
      if (mod && !e.shiftKey && !e.altKey) {
        if (k === 'c' && ids.length) { take(); L.copy(ids) }
        else if (k === 'x' && ids.length) { take(); L.copy(ids); L.remove(ids) }
        else if (k === 'v') { if (readClip()) { take(); L.insertClip() } }
        else if (k === 'd' && ids.length) { take(); L.duplicate(ids) }
        else if (k === 'g' && ids.length) { take(); L.addFrame(ids) }
        else if (k === 'a') { take(); setN(nodesRef.current.map((n) => ({ ...n, selected: true }))) }
        return
      }
      if (mod || e.altKey) return
      if (e.shiftKey && k === 'a') {
        take()
        const el = canvasRect()
        const m = mouse.current
        const inside = el && m.x > el.left && m.x < el.right && m.y > el.top && m.y < el.bottom
        L.openSearch(inside ? m.x : (el ? el.left + el.width / 2 : 200), inside ? m.y : (el ? el.top + el.height / 3 : 200))
      } else if (k.startsWith('arrow') && ids.length) {
        take()
        const step = (L.snap ? GRID : 10) * (e.shiftKey ? 5 : 1)
        const dx = k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0
        const dy = k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0
        const set = new Set(ids)
        L.onChange({ ...L.graph, nodes: L.graph.nodes.map((n) => (set.has(n.id) ? { ...n, position: { x: n.position.x + dx, y: n.position.y + dy } } : n)) })
      } else if (k === 'tab') {
        const blocks = [...nodesRef.current].filter((n) => n.type === 'g').sort((a, b) => a.position.x - b.position.x || a.position.y - b.position.y)
        if (!blocks.length) return
        take()
        const i = blocks.findIndex((n) => n.selected)
        const next = blocks[(i < 0 ? 0 : i + (e.shiftKey ? blocks.length - 1 : 1)) % blocks.length]
        setN(nodesRef.current.map((n) => ({ ...n, selected: n.id === next.id })))
        const w = next.measured?.width ?? NODE_W, h = next.measured?.height ?? 120
        L.rf.setCenter(next.position.x + w / 2, next.position.y + h / 2, { zoom: Math.max(0.8, L.rf.getZoom()), duration: 200 })
      } else if (k === 'f') {
        take()
        L.rf.fitView({ nodes: ids.length ? ids.map((id) => ({ id })) : undefined, maxZoom: 1.25, minZoom: 0.3, padding: '14%', duration: 250 })
      } else if (k === 'escape' && ids.length) {
        setN(nodesRef.current.map((n) => ({ ...n, selected: false })))
      }
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [setN])

  const typeOf = useCallback((id: string) => graph.nodes.find((n) => n.id === id)?.type, [graph])
  /** Arrows only go into Run; value wires only into inputs that can take their kind of value. */
  const isValidConnection = useCallback((c: Connection | Edge) => {
    if (c.source === c.target) return false
    const st = typeOf(c.source), tt = typeOf(c.target)
    if (!st || !tt) return false
    const sf = isFlowHandle(st, c.sourceHandle, 'source'), tf = isFlowHandle(tt, c.targetHandle, 'target')
    if (sf || tf) return sf && tf
    const a = portType(st, c.sourceHandle, 'source'), b = portType(tt, c.targetHandle, 'target')
    return !!a && !!b && typesFit(a, b)
  }, [typeOf])

  const onConnect = useCallback((c: Connection) => {
    if (!isValidConnection(c)) return
    // A value input takes one wire; Run can be reached from many places.
    const kept = c.targetHandle === 'run'
      ? graph.edges.filter((e) => !(e.source === c.source && e.sourceHandle === c.sourceHandle && e.target === c.target))
      : graph.edges.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle))
    onChange({ ...graph, edges: [...kept, { id: uid('e'), source: c.source, sourceHandle: c.sourceHandle, target: c.target, targetHandle: c.targetHandle }] })
  }, [graph, onChange, isValidConnection])

  const update = useCallback((id: string, patch: Record<string, number | string | null>) =>
    onChange({
      ...graph,
      nodes: graph.nodes.map((n) => {
        if (n.id !== id) return n
        const data = { ...n.data }
        for (const [k, v] of Object.entries(patch)) {
          if (v === null) delete data[k]
          else data[k] = v
        }
        return { ...n, data }
      })
    }), [graph, onChange])

  const resize = useCallback((id: string, r: { x: number; y: number; width: number; height: number }) =>
    onChange({
      ...graph,
      nodes: graph.nodes.map((n) => (n.id === id ? { ...n, position: { x: Math.round(r.x), y: Math.round(r.y) }, data: { ...n.data, w: Math.round(r.width), h: Math.round(r.height) } } : n))
    }), [graph, onChange])

  const openMenu = useCallback((x: number, y: number, items: MenuItem[]) => {
    setSearch(null)
    setMenu({ x, y, items })
  }, [])

  const wired = useMemo(() => {
    const s = new Set<string>()
    for (const e of graph.edges) {
      s.add(`${e.target}:${e.targetHandle ?? ''}`)
      s.add(`${e.source}:${e.sourceHandle ?? ''}`)
    }
    return s
  }, [graph.edges])

  // Arrows followed on this frame light up (and dots run along them while playing).
  const shownEdges = useMemo(() => edges.map((e) => {
    const flow = !!(e.data as { flow?: boolean } | undefined)?.flow
    const firing = flow && ran.has(e.source) && ran.has(e.target)
    return { ...e, className: `${e.className?.replace(/ ?firing/g, '') ?? ''}${firing ? ' firing' : ''}`, data: { flow, firing, playing } }
  }), [edges, ran, playing])

  const issueList = useMemo(() => graph.nodes.filter((n) => issues[n.id]).sort((a, b) => (issues[a.id].level === 'error' ? 0 : 1) - (issues[b.id].level === 'error' ? 0 : 1) || a.position.x - b.position.x), [graph.nodes, issues])
  const errors = issueList.filter((n) => issues[n.id].level === 'error').length
  const nextIssue = issueList.length ? issueList[issueAt % issueList.length] : null
  const showIssue = (): void => {
    const n = nextIssue
    if (!n) return
    setIssueAt((i) => i + 1)
    setN(nodesRef.current.map((x) => ({ ...x, selected: x.id === n.id })))
    const m = nodesRef.current.find((x) => x.id === n.id)?.measured
    rf.setCenter(n.position.x + (m?.width ?? NODE_W) / 2, n.position.y + (m?.height ?? 120) / 2, { zoom: Math.max(0.9, rf.getZoom()), duration: 250 })
  }

  const clip = search ? readClip() : null
  const searchExtras: SearchExtra[] = search && !search.from ? [
    ...(clip ? [{ key: 'paste', label: `Paste ${clip.nodes.length === 1 ? 'the copied block' : `${clip.nodes.length} copied blocks`}`, help: 'What you copied with Ctrl+C, from any script', icon: 'paste', run: () => insertClip(clip, search.at) }] : []),
    { key: 'note', label: 'Note', help: 'A sticky note for explaining what a script does', icon: 'note', run: () => add('note', search.at) },
    { key: 'frame', label: 'Frame', help: 'A titled box to group blocks; moving it moves them too', icon: 'frame', run: () => addFrame(selectedIds()) },
    ...(graph.nodes.length > 1 ? [{ key: 'tidy', label: 'Tidy up', help: 'Lay the blocks out neatly along their arrows', icon: 'tidy', run: () => tidy() }] : [])
  ] : []

  const ctx: Ctx = { graph, values, update, resize, variables, objects, images, newVariable, openMenu, issues, ran, wired }

  return (
    <GraphCtx.Provider value={ctx}>
      <div
        ref={wrap}
        onPointerMove={(e) => (mouse.current = { x: e.clientX, y: e.clientY })}
        className={`canvas ${playing ? 'is-playing' : ''}`}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).classList.contains('react-flow__pane')) openSearch(e.clientX, e.clientY)
        }}
        onDragOver={(e) => {
          const types = e.dataTransfer.types
          if (types.includes(DRAG_TYPE) || types.includes(VAR_DRAG) || types.includes(OBJ_DRAG)) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }
        }}
        onDrop={(e) => {
          const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
          const at = { x: p.x - 110, y: p.y - 20 }
          const t = e.dataTransfer.getData(DRAG_TYPE) as GNodeType
          const v = e.dataTransfer.getData(VAR_DRAG)
          const o = e.dataTransfer.getData(OBJ_DRAG)
          if (!t && !v && !o) return
          e.preventDefault()
          if (t) add(t, at)
          else if (v) add('getVar', at, { var: v })
          else add('objectRef', at, { obj: o })
        }}
      >
        <ReactFlow
          nodes={nodes}
          edges={shownEdges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStart={onNodeDragStart}
          onNodeDrag={onNodeDrag}
          onNodeDragStop={onNodeDragStop}
          onConnect={onConnect}
          isValidConnection={isValidConnection}
          onPaneContextMenu={(e) => {
            e.preventDefault()
            openSearch(e.clientX, e.clientY)
          }}
          onNodeContextMenu={(e, n) => {
            e.preventDefault()
            setSearch(null)
            setMenu({ x: e.clientX, y: e.clientY, items: nodeMenu(n.id) })
          }}
          onSelectionContextMenu={(e, ns) => {
            e.preventDefault()
            setSearch(null)
            if (ns[0]) setMenu({ x: e.clientX, y: e.clientY, items: nodeMenu(ns[0].id) })
          }}
          onEdgeClick={(e, edge) => {
            if (e.altKey) rf.deleteElements({ edges: [{ id: edge.id }] })
          }}
          onConnectEnd={(e, st) => {
            // Dropping a wire on empty space offers the blocks that can take it.
            if (st.isValid || !st.fromHandle || st.toHandle || st.toNode) return
            if ((e.target as Element | null)?.closest?.('.react-flow__node')) return
            const ev = 'changedTouches' in e ? e.changedTouches[0] : e
            const type = typeOf(st.fromHandle.nodeId)
            if (!type) return
            const side = st.fromHandle.type
            const spec = NODE_SPECS[type]
            const handleId = st.fromHandle.id ?? (side === 'source' ? spec.outputs[0]?.id : spec.rows.find((r) => r.type)?.id) ?? ''
            const flow = isFlowHandle(type, handleId, side)
            openSearch(ev.clientX, ev.clientY, { nodeId: st.fromHandle.nodeId, handleId, side, flow, type: flow ? undefined : portType(type, handleId, side) ?? 'any' })
          }}
          defaultEdgeOptions={{ type: 'wire' }}
          deleteKeyCode={['Delete', 'Backspace']}
          selectionOnDrag
          // Dragging empty space already draws a selection box. A Shift selection key would also start one
          // from on top of a dot (stealing the wire drag), and React Flow can think Shift is still held
          // after typing a capital letter into a field.
          selectionKeyCode={null}
          multiSelectionKeyCode={['Shift', 'Control', 'Meta']}
          selectionMode={SelectionMode.Partial}
          panOnDrag={[1, 2]}
          paneDragThreshold={4}
          zoomOnDoubleClick={false}
          connectionRadius={34}
          snapToGrid={snap}
          snapGrid={[GRID, GRID]}
          elevateNodesOnSelect={false}
          elevateEdgesOnSelect
          disableKeyboardA11y
          minZoom={0.2}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={GRID} size={1.3} className="sw-grid" />
          {graph.nodes.length > 0 && (
            <Panel position="top-left" className="canvas-tools">
              <div className="ct-group">
                <button className="ct-btn" title="Fit all blocks in view (F)" onClick={() => rf.fitView({ maxZoom: 1.25, minZoom: 0.3, padding: '12%', duration: 200 })}>
                  <Icon name="target" size={14} />
                  <span>Fit all</span>
                </button>
                <button className="ct-btn" title="Lay the blocks out neatly along their arrows (only the selected ones if you picked two or more)" onClick={tidy}>
                  <BlockIcon name="tidy" />
                  <span>Tidy up</span>
                </button>
              </div>
              <div className="ct-group">
                <button className="ct-btn icon" title="Add a sticky note" aria-label="Add a note" onClick={() => add('note', dropPoint())}><BlockIcon name="note" /></button>
                <button className="ct-btn icon" title="Add a frame around the selected blocks (Ctrl+G)" aria-label="Add a frame" onClick={() => addFrame(selectedIds())}><BlockIcon name="frame" /></button>
              </div>
              <div className="ct-group">
                <button className={`ct-btn icon ${snap ? 'on' : ''}`} aria-pressed={snap} title={snap ? 'Snapping to the grid: on' : 'Snapping to the grid: off'} aria-label="Snap to grid"
                  onClick={() => { setSnap(!snap); setPref('snap', !snap) }}><BlockIcon name="magnet" /></button>
                <button className={`ct-btn icon ${showMap ? 'on' : ''}`} aria-pressed={showMap} title={showMap ? 'Hide the mini map' : 'Show the mini map'} aria-label="Mini map"
                  onClick={() => { setShowMap(!showMap); setPref('map', !showMap) }}><BlockIcon name="map" /></button>
                <button className={`ct-btn icon ${help ? 'on' : ''}`} aria-pressed={help} title="Mouse and keyboard" aria-label="Shortcuts" onClick={() => setHelp(!help)}><BlockIcon name="help" /></button>
              </div>
            </Panel>
          )}
          {help && (
            <Panel position="top-left" className="canvas-help">
              <div className="ch-head">
                <strong>Mouse and keyboard</strong>
                <button className="icon-btn small" aria-label="Close" onClick={() => setHelp(false)}><Icon name="close" size={12} /></button>
              </div>
              <dl>
                {SHORTCUTS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
              </dl>
            </Panel>
          )}
          {nextIssue && (
            <Panel position="bottom-left" className={`canvas-issues ${errors ? 'error' : 'warn'}`}>
              <BlockIcon name="warn" />
              <span className="ci-text">
                <strong>{issueList.length === 1 ? '1 block needs a look' : `${issueList.length} blocks need a look`}</strong>
                <span>{NODE_SPECS[nextIssue.type].label}: {issues[nextIssue.id]?.msg}</span>
              </span>
              <button className="ct-btn" onClick={showIssue}>{issueAt === 0 || issueList.length === 1 ? 'Show me' : 'Next'}</button>
            </Panel>
          )}
          {showMap && graph.nodes.length > 3 && (
            <MiniMap
              pannable
              zoomable
              className="sw-minimap"
              nodeClassName={(n) => (n.type === 'g' ? `mm kind-${NODE_SPECS[(n.data.g as GNode).type]?.kind ?? 'math'}` : `mm ${n.type}`)}
              nodeBorderRadius={4}
              style={{ width: 168, height: 108 }}
            />
          )}
        </ReactFlow>
      </div>
      {search && (
        <BlockSearch x={search.x} y={search.y} from={search.from} onPick={pick} onClose={() => setSearch(null)} extras={searchExtras}
          onExtra={(x) => { setSearch(null); x.run() }} />
      )}
      {menu && <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
    </GraphCtx.Provider>
  )
}
