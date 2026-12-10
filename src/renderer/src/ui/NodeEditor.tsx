import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  ReactFlow, Background, Handle, Position,
  type Node, type Edge, type NodeChangeset, type EdgeChangeset, type Connection, type NodeProps
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { useStore } from '../store'
import { addBehavior, BEHAVIORS, NODE_SPECS, type BehaviorKind } from '../core/graph'
import { uid } from '../core/ids'
import { ANIM_PROPS, PROP_LABELS, type GNode, type GNodeType, type NodeGraph } from '../core/types'

const Ctx = createContext<{ objId: string; graph: NodeGraph } | null>(null)

const FIELD_LABEL: Record<string, string> = {
  value: 'value', amp: 'size', freq: 'speed (per sec)', speed: 'speed', amount: 'amount', radius: 'radius', prop: 'adds to'
}

function GraphNode({ id, data }: NodeProps): JSX.Element {
  const ctx = useContext(Ctx)!
  const setGraph = useStore((s) => s.setGraph)
  const gnode = data.g as GNode
  const spec = NODE_SPECS[gnode.type]
  const update = (k: string, v: number | string): void =>
    setGraph(ctx.objId, { ...ctx.graph, nodes: ctx.graph.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, [k]: v } } : n)) })
  return (
    <div className={`gnode t-${gnode.type}`} title={spec.help}>
      <div className="gnode-title">{spec.label}</div>
      <div className="gnode-body">
        {spec.inputs.map((h, i) => (
          <div className="gport in" key={h}>
            <Handle type="target" position={Position.Left} id={h} style={{ top: 38 + i * 22 }} />
            <span>{h === 't' ? 'time (optional)' : h}</span>
          </div>
        ))}
        {Object.keys(spec.fields).map((k) =>
          k === 'prop' ? (
            <label key={k} className="gfield nodrag">
              {FIELD_LABEL[k]}
              <select value={String(gnode.data.prop)} onChange={(e) => update('prop', e.target.value)}>
                <option value="scale">Size (all scale)</option>
                {ANIM_PROPS.map((p) => <option key={p} value={p}>{PROP_LABELS[p]}</option>)}
              </select>
            </label>
          ) : (
            <label key={k} className="gfield nodrag">
              {FIELD_LABEL[k] ?? k}
              <input type="number" step="0.1" value={Number(gnode.data[k] ?? spec.fields[k])} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => Number.isFinite(+e.target.value) && update(k, +e.target.value)} />
            </label>
          )
        )}
        {spec.outputs.map((h, i) => (
          <div className="gport out" key={h}>
            <span>{h === 'out' || h === 't' ? '' : h}</span>
            <Handle type="source" position={Position.Right} id={h} style={{ top: 38 + i * 22 }} />
          </div>
        ))}
      </div>
    </div>
  )
}

const nodeTypes = { g: GraphNode }
const ADDABLE: GNodeType[] = ['time', 'number', 'add', 'multiply', 'sin', 'spin', 'bob', 'pulse', 'wobble', 'orbit', 'output']

export function NodeEditor(): JSX.Element {
  const obj = useStore((s) => s.project.objects.find((o) => o.id === s.selectedId))
  const setGraph = useStore((s) => s.setGraph)
  const graph = obj?.graph

  // React Flow needs to keep its own measurements/selection, so mirror the graph locally.
  const [nodes, setNodes] = useState<Node[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  useEffect(() => {
    setNodes((prev) => {
      const old = new Map(prev.map((n) => [n.id, n]))
      return (graph?.nodes ?? []).map((n) => ({ ...old.get(n.id), id: n.id, type: 'g', position: n.position, data: { g: n } }))
    })
    setEdges((prev) => {
      const old = new Map(prev.map((e) => [e.id, e]))
      return (graph?.edges ?? []).map((e) => ({ ...old.get(e.id), id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle, animated: true }))
    })
  }, [graph])

  const onNodesChange = useCallback((changes: NodeChangeset<Node>) => {
    const list = changes.toArray()
    const next = changes.applyTo(nodes)
    setNodes(next)
    if (!obj) return
    const removed = list.some((c) => c.type === 'remove')
    const dropped = list.some((c) => c.type === 'position' && !c.dragging)
    if (!removed && !dropped) return
    const ids = new Set(next.map((n) => n.id))
    setGraph(obj.id, {
      nodes: next.map((n) => ({ ...(n.data.g as GNode), position: n.position })),
      edges: obj.graph.edges.filter((e) => ids.has(e.source) && ids.has(e.target))
    }, removed)
  }, [obj, nodes, setGraph])

  const onEdgesChange = useCallback((changes: EdgeChangeset<Edge>) => {
    const next = changes.applyTo(edges)
    setEdges(next)
    if (!obj || !changes.toArray().some((c) => c.type === 'remove')) return
    setGraph(obj.id, { ...obj.graph, edges: obj.graph.edges.filter((e) => next.some((n) => n.id === e.id)) })
  }, [obj, edges, setGraph])

  const onConnect = useCallback((c: Connection) => {
    if (!obj || c.source === c.target) return
    const kept = obj.graph.edges.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle))
    setGraph(obj.id, { ...obj.graph, edges: [...kept, { id: uid('e'), source: c.source, sourceHandle: c.sourceHandle, target: c.target, targetHandle: c.targetHandle }] })
  }, [obj, setGraph])

  if (!obj || !graph) return <div className="node-empty">Select an object to give it repeating motion with blocks.</div>

  const addNode = (type: GNodeType): void => {
    const spec = NODE_SPECS[type]
    const n: GNode = { id: uid('n'), type, position: { x: 60 + Math.random() * 160, y: 40 + Math.random() * 120 }, data: { ...spec.fields } }
    setGraph(obj.id, { ...graph, nodes: [...graph.nodes, n] })
  }

  return (
    <div className="node-editor dark">
      <div className="node-toolbar">
        <strong>{obj.name}</strong>
        <span className="muted">Add block:</span>
        <select value="" onChange={(e) => e.target.value && addNode(e.target.value as GNodeType)}>
          <option value="">Choose…</option>
          {ADDABLE.map((t) => <option key={t} value={t}>{NODE_SPECS[t].label}</option>)}
        </select>
        <span className="muted">Quick:</span>
        {(Object.keys(BEHAVIORS) as BehaviorKind[]).map((k) => (
          <button key={k} className="chip behave" onClick={() => setGraph(obj.id, addBehavior(graph, k, uid))}>{BEHAVIORS[k].label}</button>
        ))}
        <div className="spacer" />
        {graph.nodes.length > 0 && <button className="danger" onClick={() => setGraph(obj.id, { nodes: [], edges: [] })}>Clear</button>}
      </div>
      <Ctx.Provider value={{ objId: obj.id, graph }}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
          fitViewOptions={{ maxZoom: 1 }}
          deleteKeyCode={['Delete', 'Backspace']}
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={20} color="#23263a" />
        </ReactFlow>
      </Ctx.Provider>
      {graph.nodes.length === 0 && <div className="node-hint">Blocks run all the time on top of your keyframes. Try a Quick button above, then tweak the numbers.</div>}
    </div>
  )
}
