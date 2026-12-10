import { useEffect, useMemo, useRef } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import { useScript, startScriptSync } from './scriptStore'
import { NodeCanvas, DRAG_TYPE, type NodeCanvasHandle } from './NodeCanvas'
import { addBehavior, BEHAVIORS, evalGraphDetailed, NODE_GROUPS, NODE_SPECS, type BehaviorKind } from '../core/graph'
import { uid } from '../core/ids'
import { Icon } from '../ui/icons'

const KIND_ICON = { image: 'image', box: 'box', sphere: 'sphere', plane: 'plane', camera: 'camera' } as const
const fmtTime = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`

export function ScriptingApp(): JSX.Element {
  const s = useScript()
  const canvas = useRef<NodeCanvasHandle | null>(null)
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
  const values = useMemo(() => (obj ? evalGraphDetailed(obj.graph, s.time).values : {}), [obj, s.time])
  useEffect(() => {
    document.title = obj ? `Scripting — ${obj.name}` : 'Scripting — Orbit Cut'
  }, [obj])

  return (
    <div className="sw">
      <header className="sw-bar">
        <div className="sw-title">
          <strong>Scripting</strong>
          {obj && <span className="muted">{obj.name}</span>}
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
              const blocks = o.graph.nodes.filter((n) => n.type !== 'output').length
              return (
                <li key={o.id}>
                  <button className={o.id === s.selectedId ? 'on' : ''} onClick={() => s.select(o.id)}>
                    <Icon name={KIND_ICON[o.kind]} />
                    <span className="name">{o.name}</span>
                    {blocks > 0 && <span className="count" title={`${blocks} block${blocks > 1 ? 's' : ''}`}>{blocks}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
          {!s.connected && <p className="hint">Connecting to the editor…</p>}
        </aside>

        <section className="sw-canvas">
          {obj ? (
            <ReactFlowProvider>
              <NodeCanvas objId={obj.id} graph={obj.graph} values={values} setGraph={s.setGraph} onReady={(h) => (canvas.current = h)} />
              {obj.graph.nodes.length === 0 && (
                <div className="canvas-empty">
                  <p><strong>{obj.name}</strong> has no blocks yet.</p>
                  <p className="hint">Start from a preset on the right, or drag blocks onto the canvas and connect them. Blocks run on top of keyframes, all the time.</p>
                </div>
              )}
            </ReactFlowProvider>
          ) : (
            <div className="canvas-empty"><p>Pick an object on the left to script it.</p></div>
          )}
        </section>

        <aside className="sw-palette">
          <h4>Presets</h4>
          <div className="palette-list">
            {(Object.keys(BEHAVIORS) as BehaviorKind[]).map((k) => (
              <button key={k} className="palette-item" disabled={!obj} onClick={() => obj && s.setGraph(obj.id, addBehavior(obj.graph, k, uid))}>
                <Icon name={k} />
                <span>{BEHAVIORS[k].label}</span>
              </button>
            ))}
          </div>
          {NODE_GROUPS.map((g) => (
            <div key={g.title}>
              <h4>{g.title}</h4>
              <div className="palette-list">
                {g.types.map((t) => (
                  <button
                    key={t}
                    className="palette-item block"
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
          <p className="hint palette-tip">Connect a block's right dot to another block's left dot. Select a block or wire and press Delete to remove it.</p>
        </aside>
      </div>
    </div>
  )
}
