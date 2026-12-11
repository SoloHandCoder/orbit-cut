import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  ReactFlow, Background, Handle, Position, useReactFlow, MiniMap, Panel,
  type Node, type Edge, type NodeChangeset, type EdgeChangeset, type Connection, type NodeProps,
  useNodesInitialized
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  defaultData, freeSpot, isFlowHandle, isVec, NODE_SPECS, NODE_W, PROP_OPTIONS, portType, toVec, typesFit, varFits,
  vecField, type PortType, type Row, type Val
} from '../core/graph'
import { uid } from '../core/ids'
import type { GNode, GNodeType, NodeGraph, Variable, VarType } from '../core/types'
import { Icon } from '../ui/icons'
import { ColorField } from '../ui/ColorField'
import { Menu, type MenuItem } from '../ui/Menu'
import { BlockSearch, type WireEnd } from './BlockSearch'

export const DRAG_TYPE = 'application/x-orbit-node'
/** A variable dragged from the Variables panel. */
export const VAR_DRAG = 'application/x-orbit-var'
/** An object dragged from the Objects panel. */
export const OBJ_DRAG = 'application/x-orbit-object'

export interface CanvasObject { id: string; name: string }
interface Ctx {
  graph: NodeGraph
  values: Record<string, Val>
  variables: Variable[]
  objects: CanvasObject[]
  images: CanvasObject[]
  update: (id: string, patch: Record<string, number | string | null>) => void
  newVariable: (type: VarType) => string
  openMenu: (x: number, y: number, items: MenuItem[]) => void
}
const GraphCtx = createContext<Ctx | null>(null)

export const VAR_TYPE_LABEL: Record<VarType, string> = {
  number: 'number', bool: 'true/false', color: 'color', text: 'text', vector: 'position', object: 'object'
}
export const VAR_ICON: Record<VarType, string> = {
  number: 'varNumber', bool: 'varBool', color: 'varColor', text: 'text', vector: 'move', object: 'box'
}

const fmtNum = (v: number): string => (Math.abs(v) >= 100 ? v.toFixed(0) : Number.isInteger(v) ? String(v) : v.toFixed(2))

/** How a value reads: colors as a swatch, objects by name, true/false as words, numbers short. */
export function LiveValue({ v, type, objects }: { v: Val | undefined; type?: PortType | VarType; objects: CanvasObject[] }): JSX.Element {
  if (v === undefined) return <>–</>
  if (isVec(v)) return <>{v.map(fmtNum).join(', ')}</>
  if (typeof v === 'string') {
    if (/^#[0-9a-f]{6}$/i.test(v)) return <span className="live-color"><i style={{ background: v }} />{v}</span>
    if (v.startsWith('@')) {
      const id = v.slice(1)
      const o = objects.find((x) => x.id === id)
      return <>{o ? o.name : id.includes('~') ? `copy ${id.split('~')[1]}` : '–'}</>
    }
    if (v === '' && type === 'object') return <>nothing</>
    return <>“{v}”</>
  }
  if (type === 'bool') return <>{v ? 'true' : 'false'}</>
  return <>{fmtNum(v)}</>
}

/** The type an input's field edits: a Set variable's value follows the variable it sets. */
function fieldType(g: GNode, row: Row, variables: Variable[]): PortType {
  if ((g.type === 'setVar' && row.id === 'value') || (g.type === 'changeVar' && row.id === 'by')) {
    const v = variables.find((x) => x.id === g.data.var)
    if (v) return v.type === 'object' && g.type === 'changeVar' ? 'number' : v.type
  }
  return row.type ?? 'any'
}

const stop = (e: React.KeyboardEvent): void => e.stopPropagation()

function NumberInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label?: string }): JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      type="number"
      step="0.1"
      aria-label={label}
      value={draft ?? String(value)}
      onKeyDown={stop}
      onChange={(e) => {
        setDraft(e.target.value)
        if (e.target.value !== '' && Number.isFinite(+e.target.value)) onChange(+e.target.value)
      }}
      onBlur={() => setDraft(null)}
    />
  )
}

/** The inline editor for an input that has no wire and no variable. */
function ValueField({ g, row, type }: { g: GNode; row: Row; type: PortType }): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const raw = g.data[row.id] ?? row.def
  const set = (v: number | string): void => ctx.update(g.id, { [row.id]: v })
  switch (type) {
    case 'number':
      return (
        <span className="gfield-input">
          <NumberInput value={Number(raw) || 0} onChange={set} label={row.label} />
          {row.unit && <em>{row.unit}</em>}
        </span>
      )
    case 'bool':
      return (
        <select aria-label={row.label} value={Number(raw) ? '1' : '0'} onChange={(e) => set(+e.target.value)}>
          <option value="1">true</option>
          <option value="0">false</option>
        </select>
      )
    case 'color':
      return <ColorField label={row.label} value={/^#[0-9a-f]{6}$/i.test(String(raw)) ? String(raw) : '#ffffff'} onChange={(c, final) => final && set(c)} />
    case 'vector': {
      const v = toVec(raw as Val)
      return (
        <span className="gfield-vec">
          {(['x', 'y', 'z'] as const).map((axis, i) => (
            <NumberInput key={axis} label={`${row.label} ${axis.toUpperCase()}`} value={v[i]} onChange={(x) => {
              const next = [...v] as typeof v
              next[i] = x
              set(vecField(next))
            }} />
          ))}
        </span>
      )
    }
    case 'object': {
      const id = String(raw ?? '')
      return (
        <select aria-label={row.label} className={ctx.objects.some((o) => o.id === id) ? '' : 'empty'} value={ctx.objects.some((o) => o.id === id) ? id : ''} onChange={(e) => set(e.target.value)}>
          <option value="" disabled>Pick an object</option>
          {ctx.objects.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      )
    }
    default:
      return (
        <input
          type="text"
          className="text-field"
          aria-label={row.label}
          value={String(raw ?? '')}
          onKeyDown={stop}
          onChange={(e) => {
            const s = e.target.value
            // Plain numbers typed into an "anything" input are kept as numbers.
            set(s.trim() !== '' && Number.isFinite(+s) && !/^0\d/.test(s.trim()) ? +s : s)
          }}
        />
      )
  }
}

/** A choice that can't be wired: a variable, a property, a mode, a message… */
function ChoiceField({ g, row }: { g: GNode; row: Row }): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const spec = NODE_SPECS[g.type]
  const v = g.data[row.id] ?? row.def ?? ''
  const set = (x: number | string): void => ctx.update(g.id, { [row.id]: x })
  if (row.field === 'image') {
    const ok = ctx.images.some((x) => x.id === v)
    return (
      <select aria-label={row.label} value={ok ? String(v) : ''} onChange={(e) => set(e.target.value)} title="Pictures from Project files">
        <option value="">No texture</option>
        {ctx.images.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
    )
  }
  if (row.field === 'var') {
    const types = spec.varTypes ?? (['number', 'bool', 'color', 'text', 'vector', 'object'] as VarType[])
    const list = ctx.variables.filter((x) => types.includes(x.type))
    const ok = list.some((x) => x.id === v)
    return (
      <select
        aria-label={row.label}
        value={ok ? String(v) : ''}
        className={ok ? '' : 'empty'}
        onChange={(e) => {
          const val = e.target.value
          if (val.startsWith('+new:')) set(ctx.newVariable(val.slice(5) as VarType))
          else set(val)
        }}
      >
        <option value="" disabled>Pick one</option>
        {list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        {types.map((t) => <option key={t} value={`+new:${t}`}>New {VAR_TYPE_LABEL[t]} variable…</option>)}
      </select>
    )
  }
  if (row.field === 'prop') {
    return (
      <select aria-label={row.label} value={String(v)} onChange={(e) => set(e.target.value)}>
        {PROP_OPTIONS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
    )
  }
  if (row.field === 'select') {
    return (
      <select aria-label={row.label} className={g.type === 'compare' ? 'op' : ''} value={String(v)} onChange={(e) => set(e.target.value)}>
        {row.options?.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
    )
  }
  if (row.field === 'number') return <span className="gfield-input"><NumberInput value={Number(v) || 0} onChange={set} label={row.label} />{row.unit && <em>{row.unit}</em>}</span>
  return <input type="text" className="text-field" aria-label={row.label} value={String(v)} onKeyDown={stop} onChange={(e) => set(e.target.value)} />
}

/** An input: wire handle, label, and either a variable chip or a field, with a slot to drop a variable on. */
function InputRow({ g, row, plugged }: { g: GNode; row: Row; plugged: boolean }): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const [over, setOver] = useState(false)
  const type = fieldType(g, row, ctx.variables)
  const boundId = String(g.data[`$${row.id}`] ?? '')
  const bound = ctx.variables.find((v) => v.id === boundId)
  const fits = ctx.variables.filter((v) => varFits(v.type, row.type ?? 'any'))
  const bind = (id: string | null): void => ctx.update(g.id, { [`$${row.id}`]: id })
  const slotMenu = (e: React.MouseEvent): void => {
    e.stopPropagation()
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    ctx.openMenu(r.left, r.bottom + 4, [
      { kind: 'heading', label: `Use a variable for ${row.label}` },
      ...(fits.length
        ? fits.map((v): MenuItem => ({ label: v.name, icon: VAR_ICON[v.type], checked: v.id === boundId, onSelect: () => bind(v.id) }))
        : [{ label: 'No variables of this kind yet', disabled: true } as MenuItem]),
      ...(row.type && row.type !== 'any' && row.type !== 'bool'
        ? [{ kind: 'separator' } as MenuItem, { label: `New ${VAR_TYPE_LABEL[row.type as VarType]} variable`, icon: 'plus', onSelect: () => bind(ctx.newVariable(row.type as VarType)) } as MenuItem]
        : []),
      ...(bound ? [{ kind: 'separator' } as MenuItem, { label: 'Stop using a variable', icon: 'close', onSelect: () => bind(null) } as MenuItem] : [])
    ])
  }
  return (
    <div
      className={`gport in with-field ${over ? 'drop-over' : ''}`}
      onDragOver={(e) => {
        const isVar = e.dataTransfer.types.includes(VAR_DRAG)
        const isObj = e.dataTransfer.types.includes(OBJ_DRAG) && row.type === 'object'
        if (plugged || (!isVar && !isObj)) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'link'
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false)
        const varId = e.dataTransfer.getData(VAR_DRAG)
        const objId = e.dataTransfer.getData(OBJ_DRAG)
        if (!varId && !objId) return
        e.preventDefault()
        e.stopPropagation()
        if (varId) {
          const v = ctx.variables.find((x) => x.id === varId)
          if (v && varFits(v.type, row.type ?? 'any')) bind(varId)
        } else if (objId && row.type === 'object') ctx.update(g.id, { [row.id]: objId, [`$${row.id}`]: null })
      }}
    >
      <Handle type="target" position={Position.Left} id={row.id} className={`t-${row.type}`} />
      <span className="gport-label">{row.label}</span>
      {!plugged && (
        <span className="gfield nodrag">
          <button
            className={`var-slot ${bound ? 'on' : ''}`}
            title={bound ? `Using the variable ${bound.name}` : 'Use a variable here (or drag one onto this row)'}
            aria-label={`Variable for ${row.label}`}
            onClick={slotMenu}
          >
            <Icon name={bound ? VAR_ICON[bound.type] : VAR_ICON[(row.type ?? 'number') as VarType] ?? 'varNumber'} size={11} />
          </button>
          {bound ? (
            <span className="var-chip" title={`${bound.name} (variable)`}>
              <span>{bound.name}</span>
              <button aria-label={`Stop using ${bound.name}`} onClick={() => bind(null)}><Icon name="close" size={10} /></button>
            </span>
          ) : (
            <ValueField g={g} row={row} type={type} />
          )}
        </span>
      )}
    </div>
  )
}

function GraphNode({ id, data, selected }: NodeProps): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const g = data.g as GNode
  const spec = NODE_SPECS[g.type]
  const plugged = (h: string): boolean => ctx.graph.edges.some((e) => e.target === id && e.targetHandle === h)
  const flowOuts = spec.flowOuts ?? []
  const single = flowOuts.length === 1
  const variable = ctx.variables.find((x) => x.id === g.data.var)

  let live: JSX.Element | null = null
  if (spec.flowIn && variable) {
    live = <>{variable.name} is <LiveValue v={ctx.values[`var:${variable.id}`]} type={variable.type} objects={ctx.objects} /></>
  } else if (g.type === 'clone') {
    const v = ctx.values[`${id}:clone`]
    live = <>{v ? <>Made <LiveValue v={v} type="object" objects={ctx.objects} /></> : 'No copy yet'}</>
  } else if (!spec.flowIn && spec.outputs.length === 1) {
    live = <LiveValue v={ctx.values[`${id}:${spec.outputs[0].id}`]} type={g.type === 'getVar' ? variable?.type : spec.outputs[0].type} objects={ctx.objects} />
  }
  const liveHandle = spec.outputs.length === 1 && (!spec.flowIn || g.type === 'clone') ? spec.outputs[0] : null
  const outRows = spec.outputs.length > 1 ? spec.outputs : []

  return (
    <div className={`gnode kind-${spec.kind} ${selected ? 'selected' : ''} ${ctx.graph.disabled ? 'off' : ''}`}>
      <div className="gnode-head">
        {spec.flowIn && <Handle type="target" position={Position.Left} id="run" className="flow" title="Run: an arrow from an event or another action starts this" />}
        <Icon name={g.type} size={14} />
        <span className="gnode-title">{spec.label}</span>
        {single && <Handle type="source" position={Position.Right} id={flowOuts[0].id} className="flow" title="Then: what to do next" />}
      </div>
      {(spec.rows.length > 0 || outRows.length > 0 || !single && flowOuts.length > 0) && (
        <div className="gnode-body">
          {spec.rows.map((row) =>
            row.type ? (
              <InputRow key={row.id} g={g} row={row} plugged={plugged(row.id)} />
            ) : (
              <label key={row.id} className="gfield nodrag">
                <span>{row.label}</span>
                <ChoiceField g={g} row={row} />
              </label>
            )
          )}
          {outRows.map((o) => (
            <div className="gport out" key={o.id}>
              <span>{o.label} <LiveValue v={ctx.values[`${id}:${o.id}`]} type={o.type} objects={ctx.objects} /></span>
              <Handle type="source" position={Position.Right} id={o.id} className={`t-${o.type}`} />
            </div>
          ))}
          {!single && flowOuts.map((h) => (
            <div className="gport out flow-row" key={h.id}>
              <span>{h.label}</span>
              <Handle type="source" position={Position.Right} id={h.id} className="flow" />
            </div>
          ))}
        </div>
      )}
      {live && (
        <div className="gnode-live" title="Value right now, at the playhead">
          <span>{live}</span>
          {liveHandle && <Handle type="source" position={Position.Right} id={liveHandle.id} className={`t-${liveHandle.type}`} />}
        </div>
      )}
    </div>
  )
}

const nodeTypes = { g: GraphNode }

export interface NodeCanvasHandle { addAtCenter: (t: GNodeType, data?: Record<string, number | string>) => void }

export function NodeCanvas({ graphKey, graph, values, onChange, onReady, variables, objects, images = [], newVariable }: {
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
}): JSX.Element {
  const rf = useReactFlow()
  const [nodes, setNodes] = useState<Node[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  /** Block search, opened by right-click, Shift+A, or dropping a wire on empty space. */
  const [search, setSearch] = useState<{ x: number; y: number; at: { x: number; y: number }; from: WireEnd | null } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const mouse = useRef({ x: 0, y: 0 })

  useEffect(() => {
    setNodes((prev) => {
      const old = new Map(prev.map((n) => [n.id, n]))
      return graph.nodes.map((n) => ({ ...old.get(n.id), id: n.id, type: 'g', position: n.position, data: { g: n } }))
    })
    setEdges((prev) => {
      const old = new Map(prev.map((e) => [e.id, e]))
      const typeOf = new Map(graph.nodes.map((n) => [n.id, n.type]))
      return graph.edges.map((e) => {
        const st = typeOf.get(e.source)
        const flow = !!st && isFlowHandle(st, e.sourceHandle, 'source')
        const t = st && !flow ? portType(st, e.sourceHandle, 'source') : null
        return { ...old.get(e.id), id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle, className: flow ? 'flow' : `data t-${t ?? 'any'}`, animated: false }
      })
    })
  }, [graph])

  // Fit the view when switching scripts, once React Flow has measured the blocks (a fit before that
  // uses guessed sizes and can leave blocks cut off at the edge).
  const nodesReady = useNodesInitialized()
  const fitPending = useRef(true)
  useEffect(() => { fitPending.current = true }, [graphKey])
  useEffect(() => {
    if (!fitPending.current || (!nodesReady && graph.nodes.length > 0)) return
    fitPending.current = false
    const t = setTimeout(() => rf.fitView({ maxZoom: 1, minZoom: 0.4, padding: '12%', duration: 200 }), 30)
    return () => clearTimeout(t)
  }, [graphKey, nodesReady, graph.nodes.length, rf])

  const add = useCallback((type: GNodeType, position: { x: number; y: number }, data: Record<string, number | string> = {}) => {
    const n: GNode = { id: uid('n'), type, position, data: { ...defaultData(type), ...data } }
    onChange({ ...graph, nodes: [...graph.nodes, n] })
    // If it landed outside the visible area, glide over to it.
    const el = document.querySelector('.react-flow')?.getBoundingClientRect()
    if (el) {
      const a = rf.flowToScreenPosition(position)
      const b = rf.flowToScreenPosition({ x: position.x + NODE_W, y: position.y + 170 })
      if (a.x < el.left || a.y < el.top || b.x > el.right || b.y > el.bottom) {
        rf.setCenter(position.x + NODE_W / 2, position.y + 80, { zoom: rf.getZoom(), duration: 200 })
      }
    }
  }, [graph, onChange, rf])

  useEffect(() => {
    onReady?.({
      addAtCenter: (type, data) => {
        const el = document.querySelector('.react-flow')?.getBoundingClientRect()
        const p = el ? rf.screenToFlowPosition({ x: el.left + el.width / 2 - 110, y: el.top + el.height / 2 - 60 }) : { x: 0, y: 0 }
        add(type, freeSpot(graph, p), data)
      }
    })
  }, [add, graph, onReady, rf])

  const onNodesChange = useCallback((changes: NodeChangeset<Node>) => {
    const list = changes.toArray()
    const next = changes.applyTo(nodes)
    setNodes(next)
    const removed = list.some((c) => c.type === 'remove')
    const dropped = list.some((c) => c.type === 'position' && !c.dragging)
    if (!removed && !dropped) return
    const ids = new Set(next.map((n) => n.id))
    onChange({
      ...graph,
      nodes: next.map((n) => ({ ...(n.data.g as GNode), position: n.position })),
      edges: graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target))
    }, removed)
  }, [nodes, graph, onChange])

  const onEdgesChange = useCallback((changes: EdgeChangeset<Edge>) => {
    const next = changes.applyTo(edges)
    setEdges(next)
    if (!changes.toArray().some((c) => c.type === 'remove')) return
    onChange({ ...graph, edges: graph.edges.filter((e) => next.some((n) => n.id === e.id)) })
  }, [edges, graph, onChange])

  const openSearch = useCallback((x: number, y: number, from: WireEnd | null = null) => {
    setMenu(null)
    setSearch({ x, y, at: rf.screenToFlowPosition({ x, y }), from })
  }, [rf])

  /** Adds a block where the search was opened, wired to the dropped wire if there was one. */
  const pick = useCallback((type: GNodeType) => {
    if (!search) return
    const spec = NODE_SPECS[type]
    const n: GNode = { id: uid('n'), type, position: { x: search.at.x - 20, y: search.at.y - 20 }, data: defaultData(type) }
    let edges = graph.edges
    const f = search.from
    if (f) {
      if (f.side === 'source') {
        const targetHandle = f.flow ? 'run' : spec.rows.find((r) => r.type && r.id !== 't' && typesFit(f.type ?? 'any', r.type))?.id
        if (targetHandle) edges = [...edges, { id: uid('e'), source: f.nodeId, sourceHandle: f.handleId, target: n.id, targetHandle }]
      } else {
        const sourceHandle = f.flow ? spec.flowOuts?.[0]?.id : spec.outputs.find((o) => typesFit(o.type, f.type ?? 'any'))?.id
        // A value input takes one wire.
        if (!f.flow) edges = edges.filter((e) => !(e.target === f.nodeId && e.targetHandle === f.handleId))
        // A block dropped to the left of its wire's end should sit left of it.
        n.position.x -= NODE_W
        if (sourceHandle) edges = [...edges, { id: uid('e'), source: n.id, sourceHandle, target: f.nodeId, targetHandle: f.handleId }]
      }
    }
    onChange({ ...graph, nodes: [...graph.nodes, n], edges })
    setSearch(null)
  }, [search, graph, onChange])

  /** Copies blocks (and the wires between them) a little down and to the right. */
  const duplicate = useCallback((ids: string[]): void => {
    const map = new Map(ids.map((id) => [id, uid('n')]))
    const copies = graph.nodes.filter((n) => map.has(n.id)).map((n) => ({ ...n, id: map.get(n.id)!, position: { x: n.position.x + 40, y: n.position.y + 40 }, data: { ...n.data } }))
    const wires = graph.edges.filter((e) => map.has(e.source) && map.has(e.target)).map((e) => ({ ...e, id: uid('e'), source: map.get(e.source)!, target: map.get(e.target)! }))
    onChange({ ...graph, nodes: [...graph.nodes, ...copies], edges: [...graph.edges, ...wires] })
    setNodes((ns) => ns.map((n) => ({ ...n, selected: false })))
  }, [graph, onChange])

  const nodeMenu = useCallback((id: string): MenuItem[] => [
    { label: 'Duplicate', icon: 'copy', shortcut: 'Ctrl+D', onSelect: () => duplicate([id]) },
    { label: 'Delete', icon: 'trash', shortcut: 'Del', danger: true, onSelect: () => onChange({ ...graph, nodes: graph.nodes.filter((n) => n.id !== id), edges: graph.edges.filter((e) => e.source !== id && e.target !== id) }) },
    { kind: 'separator' },
    { label: 'Add a block here…', icon: 'search', shortcut: 'Shift+A', onSelect: () => openSearch(mouse.current.x, mouse.current.y) }
  ], [graph, onChange, openSearch, duplicate])

  // Shift+A opens the search at the mouse (as in Blender); Ctrl+D duplicates the selected blocks.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || search) return
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'a') {
        e.preventDefault()
        const el = document.querySelector('.react-flow')?.getBoundingClientRect()
        const inside = el && mouse.current.x > el.left && mouse.current.x < el.right && mouse.current.y > el.top && mouse.current.y < el.bottom
        openSearch(inside ? mouse.current.x : (el ? el.left + el.width / 2 : 200), inside ? mouse.current.y : (el ? el.top + el.height / 3 : 200))
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        const sel = nodes.filter((n) => n.selected).map((n) => n.id)
        if (sel.length) {
          e.preventDefault()
          duplicate(sel)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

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

  const openMenu = useCallback((x: number, y: number, items: MenuItem[]) => {
    setSearch(null)
    setMenu({ x, y, items })
  }, [])

  return (
    <GraphCtx.Provider value={{ graph, values, update, variables, objects, images, newVariable, openMenu }}>
      <div
        onPointerMove={(e) => (mouse.current = { x: e.clientX, y: e.clientY })}
        className="canvas"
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
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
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
          onConnectEnd={(e, st) => {
            // Dropping a wire on empty space offers the blocks that can take it.
            if (st.isValid || !st.fromHandle || st.toHandle) return
            const ev = 'changedTouches' in e ? e.changedTouches[0] : e
            const type = typeOf(st.fromHandle.nodeId)
            if (!type) return
            const side = st.fromHandle.type
            const spec = NODE_SPECS[type]
            const handleId = st.fromHandle.id ?? (side === 'source' ? spec.outputs[0]?.id : spec.rows.find((r) => r.type)?.id) ?? ''
            const flow = isFlowHandle(type, handleId, side)
            openSearch(ev.clientX, ev.clientY, { nodeId: st.fromHandle.nodeId, handleId, side, flow, type: flow ? undefined : portType(type, handleId, side) ?? 'any' })
          }}
          defaultEdgeOptions={{ type: 'default' }}
          deleteKeyCode={['Delete', 'Backspace']}
          minZoom={0.25}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={24} size={1.2} color="#2c2d35" />
          {graph.nodes.length > 0 && (
            <Panel position="top-left" className="canvas-tools">
              <button className="icon-btn" title="Fit all blocks in view" onClick={() => rf.fitView({ maxZoom: 1.25, minZoom: 0.4, padding: '12%', duration: 200 })}>
                <Icon name="target" size={14} />
                <span>Fit all</span>
              </button>
            </Panel>
          )}
          {graph.nodes.length > 6 && <MiniMap pannable zoomable maskColor="#16171bcc" nodeColor="#3a3b45" style={{ width: 150, height: 96 }} />}
        </ReactFlow>
      </div>
      {search && <BlockSearch x={search.x} y={search.y} from={search.from} onPick={pick} onClose={() => setSearch(null)} />}
      {menu && <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
    </GraphCtx.Provider>
  )
}
