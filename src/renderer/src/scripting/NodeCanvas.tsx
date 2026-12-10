import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  ReactFlow, Background, Handle, Position, useReactFlow, MiniMap,
  type Node, type Edge, type NodeChangeset, type EdgeChangeset, type Connection, type NodeProps
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { NODE_SPECS, freeSpot } from '../core/graph'
import { uid } from '../core/ids'
import { ANIM_PROPS, PROP_LABELS, type GNode, type GNodeType, type NodeGraph } from '../core/types'
import { Icon } from '../ui/icons'

export const DRAG_TYPE = 'application/x-orbit-node'

interface Ctx { graph: NodeGraph; values: Record<string, number>; update: (id: string, k: string, v: number | string) => void }
const GraphCtx = createContext<Ctx | null>(null)

const FIELD_LABEL: Record<string, string> = {
  value: 'Value', amp: 'Size', freq: 'Speed', speed: 'Speed', amount: 'Amount', radius: 'Radius', prop: 'Adds to'
}
const FIELD_UNIT: Partial<Record<GNodeType, Record<string, string>>> = {
  spin: { speed: '°/s' }, orbit: { speed: '°/s' }, bob: { freq: '/s' }, pulse: { freq: '/s' }, wobble: { freq: '/s', amp: '°' }, sin: { freq: '/s' }
}
const fmt = (v: number | undefined): string => (v === undefined ? '–' : Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2))

function GraphNode({ id, data, selected }: NodeProps): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const g = data.g as GNode
  const spec = NODE_SPECS[g.type]
  const live = g.type === 'output' ? ctx.values[`${id}:value`] : ctx.values[`${id}:${spec.outputs[0]}`]
  return (
    <div className={`gnode kind-${g.type === 'output' ? 'result' : ['time', 'number', 'add', 'multiply', 'sin'].includes(g.type) ? 'math' : 'motion'} ${selected ? 'selected' : ''}`}>
      <div className="gnode-head">
        <Icon name={g.type} size={14} />
        <span>{spec.label}</span>
      </div>
      <div className="gnode-body">
        {spec.inputs.map((h) => (
          <div className="gport in" key={h}>
            <Handle type="target" position={Position.Left} id={h} />
            <span>{h === 't' ? 'Time (optional)' : h === 'value' ? 'Value' : h.toUpperCase()}</span>
          </div>
        ))}
        {Object.keys(spec.fields).map((k) =>
          k === 'prop' ? (
            <label key={k} className="gfield nodrag">
              <span>{FIELD_LABEL[k]}</span>
              <select value={String(g.data.prop)} onChange={(e) => ctx.update(id, 'prop', e.target.value)}>
                <option value="scale">Size (all axes)</option>
                {ANIM_PROPS.map((p) => <option key={p} value={p}>{PROP_LABELS[p]}</option>)}
              </select>
            </label>
          ) : (
            <label key={k} className="gfield nodrag">
              <span>{FIELD_LABEL[k] ?? k}</span>
              <span className="gfield-input">
                <input type="number" step="0.1" value={Number(g.data[k] ?? spec.fields[k])}
                  onKeyDown={(e) => e.stopPropagation()}
                  onChange={(e) => e.target.value !== '' && Number.isFinite(+e.target.value) && ctx.update(id, k, +e.target.value)} />
                {FIELD_UNIT[g.type]?.[k] && <em>{FIELD_UNIT[g.type]![k]}</em>}
              </span>
            </label>
          )
        )}
        {spec.outputs.map((h) => (
          <div className="gport out" key={h}>
            <span>{h === 'x' || h === 'z' ? `${h.toUpperCase()} ${fmt(ctx.values[`${id}:${h}`])}` : ''}</span>
            <Handle type="source" position={Position.Right} id={h} />
          </div>
        ))}
      </div>
      {g.type !== 'orbit' && (
        <div className="gnode-live" title="Value right now, at the playhead">
          {g.type === 'output' ? (live === undefined ? 'Not connected' : `Adding ${fmt(live)}`) : fmt(live)}
        </div>
      )}
    </div>
  )
}

const nodeTypes = { g: GraphNode }

export interface NodeCanvasHandle { addAtCenter: (t: GNodeType) => void }

export function NodeCanvas({ objId, graph, values, setGraph, onReady }: {
  objId: string
  graph: NodeGraph
  values: Record<string, number>
  setGraph: (id: string, g: NodeGraph, history?: boolean) => void
  onReady?: (h: NodeCanvasHandle) => void
}): JSX.Element {
  const rf = useReactFlow()
  const [nodes, setNodes] = useState<Node[]>([])
  const [edges, setEdges] = useState<Edge[]>([])

  useEffect(() => {
    setNodes((prev) => {
      const old = new Map(prev.map((n) => [n.id, n]))
      return graph.nodes.map((n) => ({ ...old.get(n.id), id: n.id, type: 'g', position: n.position, data: { g: n } }))
    })
    setEdges((prev) => {
      const old = new Map(prev.map((e) => [e.id, e]))
      return graph.edges.map((e) => ({ ...old.get(e.id), id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle }))
    })
  }, [graph])

  // Fit the view when switching objects.
  useEffect(() => {
    const t = setTimeout(() => rf.fitView({ maxZoom: 1, padding: 0.3, duration: 200 }), 60)
    return () => clearTimeout(t)
  }, [objId, rf])

  const add = useCallback((type: GNodeType, position: { x: number; y: number }) => {
    const n: GNode = { id: uid('n'), type, position, data: { ...NODE_SPECS[type].fields } }
    setGraph(objId, { ...graph, nodes: [...graph.nodes, n] })
  }, [graph, objId, setGraph])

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

  const onConnect = useCallback((c: Connection) => {
    if (c.source === c.target) return
    const kept = graph.edges.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle))
    setGraph(objId, { ...graph, edges: [...kept, { id: uid('e'), source: c.source, sourceHandle: c.sourceHandle, target: c.target, targetHandle: c.targetHandle }] })
  }, [graph, objId, setGraph])

  const update = useCallback((id: string, k: string, v: number | string) =>
    setGraph(objId, { ...graph, nodes: graph.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, [k]: v } } : n)) }), [graph, objId, setGraph])

  return (
    <GraphCtx.Provider value={{ graph, values, update }}>
      <div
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
          defaultEdgeOptions={{ type: 'default' }}
          deleteKeyCode={['Delete', 'Backspace']}
          minZoom={0.3}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={24} size={1.2} color="#2c2d35" />
          {graph.nodes.length > 6 && <MiniMap pannable zoomable maskColor="#16171bcc" nodeColor="#3a3b45" style={{ width: 150, height: 96 }} />}
        </ReactFlow>
      </div>
    </GraphCtx.Provider>
  )
}
