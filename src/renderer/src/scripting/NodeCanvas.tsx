import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import {
  ReactFlow, Background, Handle, Position, useReactFlow, MiniMap, Panel,
  type Node, type Edge, type NodeChangeset, type EdgeChangeset, type Connection, type NodeProps
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { NODE_SPECS, freeSpot, isFlowHandle, type Val } from '../core/graph'
import { uid } from '../core/ids'
import { ANIM_PROPS, PROP_LABELS, type GNode, type GNodeType, type NodeGraph, type Variable, type VarType } from '../core/types'
import { Icon } from '../ui/icons'
import { Menu, type MenuItem } from '../ui/Menu'
import { BlockSearch, type WireEnd } from './BlockSearch'

export const DRAG_TYPE = 'application/x-orbit-node'

export interface CanvasObject { id: string; name: string }
interface Ctx {
  graph: NodeGraph
  values: Record<string, Val>
  variables: Variable[]
  objects: CanvasObject[]
  selfName: string
  update: (id: string, k: string, v: number | string) => void
  newVariable: (type: VarType) => string
}
const GraphCtx = createContext<Ctx | null>(null)

const FIELD_LABEL: Record<string, string> = {
  value: 'Value', amp: 'Size', freq: 'Speed', speed: 'Speed', amount: 'Amount', radius: 'Radius', prop: 'Adds to',
  seconds: 'Every', time: 'At', var: 'Variable', by: 'By', color: 'Color', hue: 'Hue turn', light: 'Lighter',
  obj: 'Object', mode: 'Do', times: 'Times', min: 'From', max: 'To', on: 'Value', a: 'A', b: 'B', op: 'Is', height: 'Height', bpm: 'Beats/min'
}
const FIELD_UNIT: Partial<Record<GNodeType, Record<string, string>>> = {
  spin: { speed: '°/s' }, orbit: { speed: '°/s' }, bob: { freq: '/s' }, pulse: { freq: '/s' }, wobble: { freq: '/s', amp: '°' }, sin: { freq: '/s' },
  everySeconds: { seconds: 's' }, atTime: { time: 's' }, shiftColor: { hue: '°', light: '%' }, sway: { amp: '°' }
}
const PORT_LABEL: Record<string, string> = {
  t: 'Time (optional)', value: 'Value', cond: 'Check', in: 'In', a: 'A', b: 'B', by: 'By', color: 'Color', amount: 'Amount'
}
const FLOW_LABEL: Record<string, string> = { then: 'Then', true: 'If true', false: 'If false', loop: 'Each time', }
const VAR_TYPE_LABEL: Record<VarType, string> = { number: 'number', bool: 'true/false', color: 'color' }

const fmtNum = (v: number): string => (Math.abs(v) >= 100 ? v.toFixed(0) : Number.isInteger(v) ? String(v) : v.toFixed(2))

/** How a live value reads: colors as a swatch, checks as true/false, numbers short. */
function LiveValue({ v, bool }: { v: Val | undefined; bool?: boolean }): JSX.Element {
  if (v === undefined) return <>–</>
  if (typeof v === 'string') return <span className="live-color"><i style={{ background: v }} />{v}</span>
  if (bool) return <>{v ? 'true' : 'false'}</>
  return <>{fmtNum(v)}</>
}

function Field({ id, g, k }: { id: string; g: GNode; k: string }): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const spec = NODE_SPECS[g.type]
  const v = g.data[k] ?? spec.fields[k]
  const stop = (e: React.KeyboardEvent): void => e.stopPropagation()
  if (k === 'prop') {
    return (
      <select value={String(v)} onChange={(e) => ctx.update(id, k, e.target.value)}>
        <option value="scale">Size (all axes)</option>
        {ANIM_PROPS.map((p) => <option key={p} value={p}>{PROP_LABELS[p]}</option>)}
      </select>
    )
  }
  if (k === 'var') {
    const types = spec.varTypes ?? ['number', 'bool', 'color']
    const list = ctx.variables.filter((x) => types.includes(x.type))
    return (
      <select
        value={list.some((x) => x.id === v) ? String(v) : ''}
        className={list.some((x) => x.id === v) ? '' : 'empty'}
        onChange={(e) => {
          if (e.target.value === '+new') ctx.update(id, k, ctx.newVariable(types[0]))
          else ctx.update(id, k, e.target.value)
        }}
      >
        <option value="" disabled>Pick one</option>
        {list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        <option value="+new">New {VAR_TYPE_LABEL[types[0]]} variable…</option>
      </select>
    )
  }
  if (k === 'obj') {
    return (
      <select value={String(v)} onChange={(e) => ctx.update(id, k, e.target.value)}>
        <option value="self">This object ({ctx.selfName})</option>
        {ctx.objects.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    )
  }
  if (k === 'mode') {
    return (
      <select value={String(v)} onChange={(e) => ctx.update(id, k, e.target.value)}>
        <option value="hide">Hide</option>
        <option value="show">Show</option>
        <option value="toggle">Switch</option>
      </select>
    )
  }
  if (k === 'op') {
    return (
      <select className="op" value={String(v)} onChange={(e) => ctx.update(id, k, e.target.value)}>
        {['>', '<', '=', '≥', '≤', '≠'].map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    )
  }
  const boolTarget = k === 'on' || (g.type === 'setVar' && k === 'value' && ctx.variables.find((x) => x.id === g.data.var)?.type === 'bool')
  if (boolTarget) {
    return (
      <select value={Number(v) ? '1' : '0'} onChange={(e) => ctx.update(id, k, +e.target.value)}>
        <option value="1">true</option>
        <option value="0">false</option>
      </select>
    )
  }
  if (typeof spec.fields[k] === 'string') {
    return <input type="color" value={String(v)} onChange={(e) => ctx.update(id, k, e.target.value)} />
  }
  return (
    <span className="gfield-input">
      <input type="number" step="0.1" value={Number(v)} onKeyDown={stop}
        onChange={(e) => e.target.value !== '' && Number.isFinite(+e.target.value) && ctx.update(id, k, +e.target.value)} />
      {FIELD_UNIT[g.type]?.[k] && <em>{FIELD_UNIT[g.type]![k]}</em>}
    </span>
  )
}

function GraphNode({ id, data, selected }: NodeProps): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const g = data.g as GNode
  const spec = NODE_SPECS[g.type]
  const plugged = (h: string): boolean => ctx.graph.edges.some((e) => e.target === id && e.targetHandle === h)
  const flowOuts = spec.flowOuts ?? []
  const single = flowOuts.length === 1
  // Inputs without a field first, then fields in their own order (so Compare reads A > B).
  const rows = [...spec.inputs.filter((h) => !(h in spec.fields)), ...Object.keys(spec.fields)]
  const hasBody = rows.length > 0 || spec.outputs.length > 1 || (!single && flowOuts.length > 0)
  const variable = ctx.variables.find((x) => x.id === g.data.var)
  const isBool = spec.kind === 'logic' || variable?.type === 'bool'

  let live: JSX.Element | null = null
  if (g.type === 'output') {
    const v = ctx.values[`${id}:value`]
    live = <>{v === undefined ? 'Not connected' : <>Adding <LiveValue v={v} /></>}</>
  } else if (g.type === 'colorOut') {
    const v = ctx.values[`${id}:color`]
    live = v === undefined ? <>Not connected</> : <LiveValue v={v} />
  } else if (g.type === 'visibleOut') {
    const v = ctx.values[`${id}:cond`]
    live = <>{v === undefined ? 'Not connected' : v ? 'Showing' : 'Hidden'}</>
  } else if (spec.flowIn && variable) {
    live = <>{variable.name} is <LiveValue v={ctx.values[`var:${variable.id}`]} bool={variable.type === 'bool'} /></>
  } else if (spec.outputs.length === 1) {
    live = <LiveValue v={ctx.values[`${id}:${spec.outputs[0]}`]} bool={isBool} />
  }

  return (
    <div className={`gnode kind-${spec.kind} ${selected ? 'selected' : ''} ${ctx.graph.disabled ? 'off' : ''}`}>
      <div className="gnode-head">
        {spec.flowIn && <Handle type="target" position={Position.Left} id="run" className="flow" title="Run: connect a Then wire here" />}
        <Icon name={g.type} size={14} />
        <span className="gnode-title">{spec.label}</span>
        {single && <Handle type="source" position={Position.Right} id={flowOuts[0]} className="flow" title="Then: what to do next" />}
      </div>
      {hasBody && (
      <div className="gnode-body">
        {rows.map((k) => {
          if (!spec.inputs.includes(k)) {
            return (
              <label key={k} className="gfield nodrag">
                <span>{FIELD_LABEL[k] ?? k}</span>
                <Field id={id} g={g} k={k} />
              </label>
            )
          }
          const inline = k in spec.fields && !plugged(k)
          return (
            <div className={`gport in ${inline ? 'with-field' : ''}`} key={k}>
              <Handle type="target" position={Position.Left} id={k} />
              <span>{FIELD_LABEL[k] && inline ? FIELD_LABEL[k] : PORT_LABEL[k] ?? k.toUpperCase()}</span>
              {inline && <span className="gfield nodrag"><Field id={id} g={g} k={k} /></span>}
            </div>
          )
        })}
        {spec.outputs.length > 1 && spec.outputs.map((h) => (
          <div className="gport out" key={h}>
            <span>{h.toUpperCase()} <LiveValue v={ctx.values[`${id}:${h}`]} /></span>
            <Handle type="source" position={Position.Right} id={h} />
          </div>
        ))}
        {!single && flowOuts.map((h) => (
          <div className="gport out flow-row" key={h}>
            <span>{FLOW_LABEL[h] ?? h}</span>
            <Handle type="source" position={Position.Right} id={h} className="flow" />
          </div>
        ))}
      </div>
      )}
      {live && (
        <div className="gnode-live" title="Value right now, at the playhead">
          <span>{live}</span>
          {spec.outputs.length === 1 && <Handle type="source" position={Position.Right} id={spec.outputs[0]} />}
        </div>
      )}
    </div>
  )
}

const nodeTypes = { g: GraphNode }

export interface NodeCanvasHandle { addAtCenter: (t: GNodeType) => void }

export function NodeCanvas({ objId, graph, values, setGraph, onReady, variables, objects, selfName, newVariable }: {
  objId: string
  graph: NodeGraph
  values: Record<string, Val>
  setGraph: (id: string, g: NodeGraph, history?: boolean) => void
  onReady?: (h: NodeCanvasHandle) => void
  variables: Variable[]
  objects: CanvasObject[]
  selfName: string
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
        return { ...old.get(e.id), id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle, className: flow ? 'flow' : 'data', animated: false }
      })
    })
  }, [graph])

  // Fit the view when switching objects.
  useEffect(() => {
    const t = setTimeout(() => rf.fitView({ maxZoom: 1, padding: '15%', duration: 200 }), 60)
    return () => clearTimeout(t)
  }, [objId, rf])

  const add = useCallback((type: GNodeType, position: { x: number; y: number }) => {
    const n: GNode = { id: uid('n'), type, position, data: { ...NODE_SPECS[type].fields } }
    setGraph(objId, { ...graph, nodes: [...graph.nodes, n] })
    // If it landed outside the visible area, glide over to it.
    const el = document.querySelector('.react-flow')?.getBoundingClientRect()
    if (el) {
      const a = rf.flowToScreenPosition(position)
      const b = rf.flowToScreenPosition({ x: position.x + 230, y: position.y + 170 })
      if (a.x < el.left || a.y < el.top || b.x > el.right || b.y > el.bottom) {
        rf.setCenter(position.x + 115, position.y + 80, { zoom: rf.getZoom(), duration: 200 })
      }
    }
  }, [graph, objId, setGraph, rf])

  useEffect(() => {
    onReady?.({
      addAtCenter: (type) => {
        const el = document.querySelector('.react-flow')?.getBoundingClientRect()
        const p = el ? rf.screenToFlowPosition({ x: el.left + el.width / 2 - 90, y: el.top + el.height / 2 - 50 }) : { x: 0, y: 0 }
        add(type, freeSpot(graph, p))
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
    setGraph(objId, {
      nodes: next.map((n) => ({ ...(n.data.g as GNode), position: n.position })),
      edges: graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target))
    }, removed)
  }, [nodes, graph, objId, setGraph])

  const onEdgesChange = useCallback((changes: EdgeChangeset<Edge>) => {
    const next = changes.applyTo(edges)
    setEdges(next)
    if (!changes.toArray().some((c) => c.type === 'remove')) return
    setGraph(objId, { ...graph, edges: graph.edges.filter((e) => next.some((n) => n.id === e.id)) })
  }, [edges, graph, objId, setGraph])

  const openSearch = useCallback((x: number, y: number, from: WireEnd | null = null) => {
    setMenu(null)
    setSearch({ x, y, at: rf.screenToFlowPosition({ x, y }), from })
  }, [rf])

  /** Adds a block where the search was opened, wired to the dropped wire if there was one. */
  const pick = useCallback((type: GNodeType) => {
    if (!search) return
    const spec = NODE_SPECS[type]
    const n: GNode = { id: uid('n'), type, position: { x: search.at.x - 20, y: search.at.y - 20 }, data: { ...spec.fields } }
    let edges = graph.edges
    const f = search.from
    if (f) {
      if (f.side === 'source') {
        const targetHandle = f.flow ? 'run' : (spec.inputs.find((h) => h !== 't') ?? spec.inputs[0])
        if (targetHandle) edges = [...edges, { id: uid('e'), source: f.nodeId, sourceHandle: f.handleId, target: n.id, targetHandle }]
      } else {
        const sourceHandle = f.flow ? spec.flowOuts?.[0] : spec.outputs[0]
        // A value input takes one wire.
        if (!f.flow) edges = edges.filter((e) => !(e.target === f.nodeId && e.targetHandle === f.handleId))
        // A block dropped to the left of its wire's end should sit left of it.
        n.position.x -= 230
        if (sourceHandle) edges = [...edges, { id: uid('e'), source: n.id, sourceHandle, target: f.nodeId, targetHandle: f.handleId }]
      }
    }
    setGraph(objId, { ...graph, nodes: [...graph.nodes, n], edges })
    setSearch(null)
  }, [search, graph, objId, setGraph])

  const nodeMenu = useCallback((id: string): MenuItem[] => [
    { label: 'Duplicate', icon: 'copy', shortcut: 'Ctrl+D', onSelect: () => duplicate([id]) },
    { label: 'Delete', icon: 'trash', shortcut: 'Del', danger: true, onSelect: () => setGraph(objId, { ...graph, nodes: graph.nodes.filter((n) => n.id !== id), edges: graph.edges.filter((e) => e.source !== id && e.target !== id) }) },
    { kind: 'separator' },
    { label: 'Add a block here…', icon: 'search', shortcut: 'Shift+A', onSelect: () => openSearch(mouse.current.x, mouse.current.y) }
  ], [graph, objId, setGraph, openSearch])

  /** Copies blocks (and the wires between them) a little down and to the right. */
  const duplicate = (ids: string[]): void => {
    const map = new Map(ids.map((id) => [id, uid('n')]))
    const copies = graph.nodes.filter((n) => map.has(n.id)).map((n) => ({ ...n, id: map.get(n.id)!, position: { x: n.position.x + 40, y: n.position.y + 40 }, data: { ...n.data } }))
    const wires = graph.edges.filter((e) => map.has(e.source) && map.has(e.target)).map((e) => ({ ...e, id: uid('e'), source: map.get(e.source)!, target: map.get(e.target)! }))
    setGraph(objId, { ...graph, nodes: [...graph.nodes, ...copies], edges: [...graph.edges, ...wires] })
    setNodes((ns) => ns.map((n) => ({ ...n, selected: false })))
  }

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
  /** Do-next wires only go into Run; value wires only into value inputs. */
  const isValidConnection = useCallback((c: Connection | Edge) => {
    if (c.source === c.target) return false
    const st = typeOf(c.source), tt = typeOf(c.target)
    if (!st || !tt) return false
    return isFlowHandle(st, c.sourceHandle, 'source') === isFlowHandle(tt, c.targetHandle, 'target')
  }, [typeOf])

  const onConnect = useCallback((c: Connection) => {
    if (!isValidConnection(c)) return
    // A value input takes one wire; Run can be reached from many places.
    const kept = c.targetHandle === 'run'
      ? graph.edges.filter((e) => !(e.source === c.source && e.sourceHandle === c.sourceHandle && e.target === c.target))
      : graph.edges.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle))
    setGraph(objId, { ...graph, edges: [...kept, { id: uid('e'), source: c.source, sourceHandle: c.sourceHandle, target: c.target, targetHandle: c.targetHandle }] })
  }, [graph, objId, setGraph, isValidConnection])

  const update = useCallback((id: string, k: string, v: number | string) =>
    setGraph(objId, { ...graph, nodes: graph.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, [k]: v } } : n)) }), [graph, objId, setGraph])

  return (
    <GraphCtx.Provider value={{ graph, values, update, variables, objects, selfName, newVariable }}>
      <div
        onPointerMove={(e) => (mouse.current = { x: e.clientX, y: e.clientY })}
        className="canvas"
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(DRAG_TYPE)) {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }
        }}
        onDrop={(e) => {
          const t = e.dataTransfer.getData(DRAG_TYPE) as GNodeType
          if (!t) return
          e.preventDefault()
          const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
          add(t, { x: p.x - 90, y: p.y - 20 })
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
            const handleId = st.fromHandle.id ?? (side === 'source' ? NODE_SPECS[type].outputs[0] : NODE_SPECS[type].inputs[0])
            openSearch(ev.clientX, ev.clientY, { nodeId: st.fromHandle.nodeId, handleId, side, flow: isFlowHandle(type, handleId, side) })
          }}
          defaultEdgeOptions={{ type: 'default' }}
          deleteKeyCode={['Delete', 'Backspace']}
          minZoom={0.3}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={24} size={1.2} color="#2c2d35" />
          {graph.nodes.length > 0 && (
            <Panel position="top-left" className="canvas-tools">
              <button className="icon-btn" title="Fit all blocks in view" onClick={() => rf.fitView({ maxZoom: 1, padding: '12%', duration: 200 })}>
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
