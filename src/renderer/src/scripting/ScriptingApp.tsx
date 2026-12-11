import { useEffect, useMemo, useRef, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import { useScript, startScriptSync } from './scriptStore'
import { NodeCanvas, DRAG_TYPE, type NodeCanvasHandle } from './NodeCanvas'
import { VariablesPanel, newVariableFor } from './VariablesPanel'
import {
  addBehavior, addRecipe, BEHAVIORS, evalGraphDetailed, NODE_GROUPS, NODE_SPECS, RECIPES,
  type BehaviorKind, type RecipeKind, type Val
} from '../core/graph'
import { simAt } from '../core/sim'
import { uid } from '../core/ids'
import type { VarType } from '../core/types'
import { Icon, KIND_ICON } from '../ui/icons'

const fmtTime = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`

export function ScriptingApp(): JSX.Element {
  const s = useScript()
  const canvas = useRef<NodeCanvasHandle | null>(null)
  const [query, setQuery] = useState('')
  useEffect(() => startScriptSync(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'SELECT') return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); s.send({ type: e.shiftKey ? 'redo' : 'undo' }) }
      else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); s.send({ type: 'redo' }) }
      else if (e.key === ' ') { e.preventDefault(); s.send({ type: 'togglePlay' }) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [s])

  const obj = s.objects.find((o) => o.id === s.selectedId)
  // Live values for every block, plus each variable's value right now (`var:<id>`).
  const state = useMemo(() => simAt(s.time), [s.time, s.objects, s.variables, s.fps])
  const values = useMemo(() => {
    const out: Record<string, Val> = obj ? { ...evalGraphDetailed(obj.graph, s.time, { state, fps: s.fps }).values } : {}
    for (const v of s.variables) out[`var:${v.id}`] = state.vars[v.id] ?? v.initial
    return out
  }, [obj, s.time, state, s.fps, s.variables])
  useEffect(() => {
    document.title = obj ? `Scripting — ${obj.name}` : 'Scripting — Orbit Cut'
  }, [obj])

  const newVariable = (type: VarType): string => {
    const v = newVariableFor(type, s.variables, obj?.color)
    s.setVariables([...s.variables, v])
    return v.id
  }

  const q = query.trim().toLowerCase()
  const match = (label: string, help: string): boolean => !q || label.toLowerCase().includes(q) || help.toLowerCase().includes(q)
  const recipes = (Object.keys(RECIPES) as RecipeKind[]).filter((k) => match(RECIPES[k].label, RECIPES[k].help))
  const behaviors = (Object.keys(BEHAVIORS) as BehaviorKind[]).filter((k) => match(BEHAVIORS[k].label, NODE_SPECS[k].help))
  const groups = NODE_GROUPS.map((g) => ({ ...g, types: g.types.filter((t) => match(NODE_SPECS[t].label, NODE_SPECS[t].help)) })).filter((g) => g.types.length > 0)

  return (
    <div className="sw">
      <header className="sw-bar">
        <div className="sw-title">
          <strong>Scripting</strong>
          {obj && <span className="muted">{obj.name}</span>}
          {obj && obj.graph.nodes.length > 0 && (
            <label className="sw-switch" title="Switch this object's script off to see it without it. The blocks stay.">
              <input
                type="checkbox"
                checked={!obj.graph.disabled}
                onChange={(e) => s.setGraph(obj.id, { ...obj.graph, disabled: !e.target.checked })}
              />
              <span>{obj.graph.disabled ? 'Script off' : 'Script on'}</span>
            </label>
          )}
        </div>
        <div className="sw-transport">
          <button className="icon-btn" title="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => s.send({ type: 'undo' })}><Icon name="undo" /></button>
          <button className="icon-btn" title="Redo (Ctrl+Shift+Z)" disabled={!s.canRedo} onClick={() => s.send({ type: 'redo' })}><Icon name="redo" /></button>
          <span className="sep" />
          <button className="icon-btn" title="Back to start" onClick={() => s.send({ type: 'seek', time: 0 })}><Icon name="start" /></button>
          <button className="icon-btn play" title="Play or pause (Space)" onClick={() => s.send({ type: 'togglePlay' })}><Icon name={s.playing ? 'pause' : 'play'} /></button>
          <input className="sw-scrub" type="range" min={0} max={s.duration} step={0.01} value={s.time} onChange={(e) => s.send({ type: 'seek', time: +e.target.value })} />
          <span className="timecode">{fmtTime(s.time)}</span>
        </div>
      </header>

      <div className="sw-main">
        <aside className="sw-objects">
          <h4>Objects</h4>
          <ul>
            {s.objects.map((o) => {
              const blocks = o.graph.nodes.filter((n) => NODE_SPECS[n.type]?.kind !== 'result').length
              return (
                <li key={o.id}>
                  <button className={`${o.id === s.selectedId ? 'on' : ''} ${o.graph.disabled ? 'script-off' : ''}`} onClick={() => s.select(o.id)}>
                    <Icon name={KIND_ICON[o.kind]} />
                    <span className="name">{o.name}</span>
                    {blocks > 0 && (
                      <span className="count" title={o.graph.disabled ? 'Script switched off' : `${blocks} block${blocks > 1 ? 's' : ''}`}>
                        {o.graph.disabled ? 'off' : blocks}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
          <VariablesPanel values={values} defaultColor={obj?.color} />
          {!s.connected && <p className="hint">Connecting to the editor…</p>}
        </aside>

        <section className="sw-canvas">
          {obj ? (
            <ReactFlowProvider>
              <NodeCanvas
                objId={obj.id}
                graph={obj.graph}
                values={values}
                setGraph={s.setGraph}
                onReady={(h) => (canvas.current = h)}
                variables={s.variables}
                objects={s.objects.filter((o) => o.id !== obj.id && o.id !== s.cameraId)}
                selfName={obj.name}
                newVariable={newVariable}
              />
              {obj.graph.nodes.length === 0 && (
                <div className="canvas-empty">
                  <p><strong>{obj.name}</strong> has no blocks yet.</p>
                  <p className="hint">
                    <strong>Right-click</strong> to search for a block, or pick a recipe on the right. Start with an
                    <strong> Event</strong> (On start, Every few seconds…) and wire its <em>Then</em> arrow to an action.
                  </p>
                </div>
              )}
            </ReactFlowProvider>
          ) : (
            <div className="canvas-empty"><p>Pick an object on the left to script it.</p></div>
          )}
        </section>

        <aside className="sw-palette">
          <input className="palette-search" type="search" placeholder="Find a block" value={query} onChange={(e) => setQuery(e.target.value)} />
          {recipes.length > 0 && (
            <>
              <h4>Recipes</h4>
              <div className="palette-list">
                {recipes.map((k) => (
                  <button
                    key={k}
                    className="palette-item"
                    disabled={!obj}
                    title={RECIPES[k].help}
                    onClick={() => {
                      if (!obj) return
                      const r = addRecipe(obj.graph, k, { objName: obj.name, color: obj.color, mkId: uid })
                      s.setScript(obj.id, r.graph, r.variables)
                    }}
                  >
                    <Icon name={`recipe-${k}`} />
                    <span>
                      {RECIPES[k].label}
                      <small>{RECIPES[k].help}</small>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
          {behaviors.length > 0 && (
            <>
              <h4>Motion presets</h4>
              <div className="palette-list compact">
                {behaviors.map((k) => (
                  <button key={k} className="palette-item" disabled={!obj} onClick={() => obj && s.setGraph(obj.id, addBehavior(obj.graph, k, uid))}>
                    <Icon name={k} />
                    <span>{BEHAVIORS[k].label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          {groups.map((g) => (
            <div key={g.title}>
              <h4>{g.title}</h4>
              <div className="palette-list">
                {g.types.map((t) => (
                  <button
                    key={t}
                    className={`palette-item block kind-${NODE_SPECS[t].kind}`}
                    disabled={!obj}
                    draggable={!!obj}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_TYPE, t)
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => canvas.current?.addAtCenter(t)}
                    title="Click to add, or drag onto the canvas"
                  >
                    <Icon name={t} />
                    <span>
                      {NODE_SPECS[t].label}
                      <small>{NODE_SPECS[t].help}</small>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          {q && recipes.length + behaviors.length + groups.length === 0 && <p className="hint">No blocks match “{query}”.</p>}
          <p className="hint palette-tip">
            Right-click the canvas (or press Shift+A) to search for a block. Drop a wire on empty space to add a
            block already connected to it. Thick wires decide what happens next; thin wires carry values.
          </p>
        </aside>
      </div>
    </div>
  )
}
