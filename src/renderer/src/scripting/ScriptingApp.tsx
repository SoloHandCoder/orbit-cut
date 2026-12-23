import { useEffect, useMemo, useRef, useState } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import { useScript, startScriptSync } from './scriptStore'
import { NodeCanvas, DRAG_TYPE, OBJ_DRAG, type NodeCanvasHandle } from './NodeCanvas'
import { VariablesPanel, newVariableFor } from './VariablesPanel'
import { checkScript, liveValues, messagesOf, NODE_GROUPS, NODE_SPECS, objectsUsed, type Val } from '../core/graph'
import { behaviorScript, BEHAVIORS, freeScriptName, newScript, recipeScript, RECIPES, type BehaviorKind, type RecipeKind } from '../core/scripts'
import { simAt, simInput, worldAt } from '../core/sim'
import { uid } from '../core/ids'
import type { NodeGraph, Script, VarType } from '../core/types'
import { Icon, KIND_ICON } from '../ui/icons'
import { BlockIcon } from './blockIcons'
import './scripting.css'
import { useStore } from '../store'

/** Recipes without an icon of their own borrow a block's. */
const RECIPE_ICON: Partial<Record<RecipeKind, string>> = {
  counterText: 'text', wanderAround: 'random', beatPulse: 'beat', beatColor: 'beat', beatFlash: 'effects', fadeIn: 'glideProp', popIn: 'glideSize',
  glideLoop: 'glideTo', colorFade: 'glideColor', faceCamera: 'lookAt', cameraFollow: 'cameraLookAt', cameraPush: 'cameraZoom', stopwatchText: 'stopwatch',
  beatHop: 'beatPhase', cloneWave: 'forEachClone'
}

const fmtTime = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`

function ScriptName({ script, onDone }: { script: Script; onDone: (name: string | null) => void }): JSX.Element {
  const [draft, setDraft] = useState(script.name)
  return (
    <input
      className="script-rename"
      aria-label="Script name"
      autoFocus
      value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => onDone(draft.trim() || null)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') onDone(null)
      }}
    />
  )
}

export function ScriptingApp({ docked = false }: { docked?: boolean }): JSX.Element {
  const s = useScript()
  const canvas = useRef<NodeCanvasHandle | null>(null)
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [forObj, setForObj] = useState<string>('')
  useEffect(() => startScriptSync(docked ? 'docked' : 'window'), [docked])
  useEffect(() => {
    // Docked, the editor's own shortcuts already do this.
    if (docked) return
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
  }, [s, docked])

  const script = s.scripts.find((x) => x.id === s.selectedScriptId) ?? s.scripts[0]
  const objects = useMemo(() => s.objects.map((o) => ({ id: o.id, name: o.name })), [s.objects])
  // The object recipes and motions are made for: picked here, else the one selected in the editor.
  const target = s.objects.find((o) => o.id === forObj) ?? s.objects.find((o) => o.id === s.selectedId && o.id !== s.cameraId) ?? s.objects.find((o) => o.id !== s.cameraId)

  // Live values for every block, plus each variable's value right now (`var:<id>`).
  const state = useMemo(() => simAt(s.time), [s.time, s.objects, s.scripts, s.variables, s.fps])
  // Blocks that ran on this frame. While playing, also the frames skipped since the last update, so
  // a one-frame event still flashes.
  const prevTime = useRef(s.time)
  const ran = useMemo(() => {
    const out = new Set(state.ran)
    const fps = s.fps || 30
    const from = Math.floor(prevTime.current * fps + 1e-6), to = Math.floor(s.time * fps + 1e-6)
    if (s.playing && to > from + 1 && to - from <= 12) {
      for (let k = from + 1; k < to; k++) for (const id of simAt(k / fps).ran) out.add(id)
      simAt(s.time)
    }
    prevTime.current = s.time
    return out
  }, [state, s.time, s.playing, s.fps])
  const issues = useMemo(() => {
    if (!script) return {}
    return checkScript(script, { variables: s.variables, objects: s.objects.map((o) => o.id), ...messagesOf(s.scripts) })
  }, [script, s.variables, s.objects, s.scripts])
  const values = useMemo(() => {
    const out: Record<string, Val> = script ? { ...liveValues(script, s.time, worldAt(simInput(), state, s.time), s.fps) } : {}
    for (const v of s.variables) out[`var:${v.id}`] = state.vars[v.id] ?? (v.initial as Val)
    return out
  }, [script, s.time, state, s.fps, s.variables])
  useEffect(() => {
    if (!docked) document.title = script ? `Scripting — ${script.name}` : 'Scripting — Orbit Cut'
  }, [script, docked])

  const newVariable = (type: VarType): string => {
    const v = newVariableFor(type, s.variables, target?.color)
    s.setVariables([...s.variables, v])
    return v.id
  }
  const createScript = (): void => {
    const sc = newScript(freeScriptName(s.scripts), uid)
    s.addScript(sc)
    setRenaming(sc.id)
  }
  const setGraph = (g: NodeGraph, history = true): void => {
    if (script) s.updateScript({ ...script, nodes: g.nodes, edges: g.edges, disabled: g.disabled }, history)
  }

  const q = query.trim().toLowerCase()
  const match = (label: string, help: string): boolean => !q || label.toLowerCase().includes(q) || help.toLowerCase().includes(q)
  const recipes = (Object.keys(RECIPES) as RecipeKind[]).filter((k) => (!RECIPES[k].text || target?.kind === 'text') && match(RECIPES[k].label, RECIPES[k].help))
  const behaviors = (Object.keys(BEHAVIORS) as BehaviorKind[]).filter((k) => match(BEHAVIORS[k].label, ''))
  const groups = NODE_GROUPS.map((g) => ({ ...g, types: g.types.filter((t) => !NODE_SPECS[t].hidden && match(NODE_SPECS[t].label, NODE_SPECS[t].help)) })).filter((g) => g.types.length > 0)

  return (
    <div className={`sw ${docked ? 'docked' : ''}`}>
      <header className="sw-bar">
        <div className="sw-title">
          <strong>Scripting</strong>
          {script && <span className="muted sw-name" title={script.name}>{script.name}</span>}
          {script && (
            <label className="sw-switch" title="Switch this script off to see the video without it. The blocks stay.">
              <input type="checkbox" checked={!script.disabled} onChange={(e) => s.updateScript({ ...script, disabled: !e.target.checked })} />
              <span>{script.disabled ? 'Script off' : 'Script on'}</span>
            </label>
          )}
        </div>
        <div className="sw-transport">
          <button className="icon-btn" title="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => s.send({ type: 'undo' })}><Icon name="undo" /></button>
          <button className="icon-btn" title="Redo (Ctrl+Shift+Z)" disabled={!s.canRedo} onClick={() => s.send({ type: 'redo' })}><Icon name="redo" /></button>
          <span className="sep" />
          <button className="icon-btn" title="Back to start" onClick={() => s.send({ type: 'seek', time: 0 })}><Icon name="start" /></button>
          <button className="icon-btn play" title="Play or pause (Space)" onClick={() => s.send({ type: 'togglePlay' })}><Icon name={s.playing ? 'pause' : 'play'} /></button>
          <input className="sw-scrub" type="range" aria-label="Time" min={0} max={s.duration} step={0.01} value={s.time} onChange={(e) => s.send({ type: 'seek', time: +e.target.value })} />
          <span className="timecode">{fmtTime(s.time)}</span>
          <span className="sep" />
          {docked ? (
            <button className="icon-btn" title="Open scripting in its own window" aria-label="Open in its own window" onClick={() => useStore.getState().undockScripting()}><Icon name="external" /></button>
          ) : (
            <button className="icon-btn" title="Put scripting inside the main window, next to the 3D view" aria-label="Dock in the main window" onClick={() => s.send({ type: 'dock' })}><Icon name="dock" /></button>
          )}
        </div>
      </header>

      <div className="sw-main">
        <aside className="sw-side">
          <section className="sw-scripts">
            <div className="sw-head">
              <h4>Scripts</h4>
              <button className="tb-btn small" onClick={createScript} title="Make a new, empty script"><Icon name="plus" size={13} /> New script</button>
            </div>
            {s.scripts.length === 0 && <p className="hint">No scripts yet. Make one, then add blocks to it.</p>}
            <ul>
              {s.scripts.map((x) => (
                <li key={x.id} className={`script-row ${x.id === script?.id ? 'on' : ''} ${x.disabled ? 'script-off' : ''}`}>
                  {renaming === x.id ? (
                    <ScriptName script={x} onDone={(name) => {
                      setRenaming(null)
                      if (name && name !== x.name) s.updateScript({ ...x, name })
                    }} />
                  ) : (
                    <button className="script-pick" onClick={() => s.selectScript(x.id)} onDoubleClick={() => setRenaming(x.id)} title="Double-click to rename">
                      <Icon name="nodes" />
                      <span className="name">{x.name}</span>
                      <span className="count">{x.disabled ? 'off' : x.nodes.length}</span>
                    </button>
                  )}
                  <span className="script-actions">
                    <input type="checkbox" aria-label={`${x.name} on`} title={x.disabled ? 'Switched off' : 'Switched on'} checked={!x.disabled}
                      onChange={(e) => s.updateScript({ ...x, disabled: !e.target.checked })} />
                    <button className="icon-btn small" title="Rename" aria-label={`Rename ${x.name}`} onClick={() => setRenaming(x.id)}><Icon name="text" size={12} /></button>
                    <button className="icon-btn small" title="Delete script" aria-label={`Delete ${x.name}`} onClick={() => s.deleteScript(x.id)}><Icon name="trash" size={12} /></button>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="sw-objects">
            <h4>Objects</h4>
            <p className="hint">Drag one onto an object input, or onto the canvas.</p>
            <ul>
              {s.objects.map((o) => {
                const used = script ? objectsUsed(script).has(o.id) : false
                return (
                  <li key={o.id}>
                    <button
                      className={`${o.id === s.selectedId ? 'on' : ''}`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(OBJ_DRAG, o.id)
                        e.dataTransfer.effectAllowed = 'copyLink'
                      }}
                      onClick={() => s.select(o.id)}
                      title="Click to select it in the editor. Drag it into the script."
                    >
                      <Icon name={KIND_ICON[o.kind]} />
                      <span className="name">{o.name}</span>
                      {used && <span className="count" title="Used by this script">in script</span>}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          <VariablesPanel values={values} defaultColor={target?.color} objects={objects} />
          {!s.connected && <p className="hint">Connecting to the editor…</p>}
        </aside>

        <section className="sw-canvas">
          {script ? (
            <ReactFlowProvider>
              <NodeCanvas
                graphKey={script.id}
                graph={script}
                values={values}
                onChange={setGraph}
                onReady={(h) => (canvas.current = h)}
                variables={s.variables}
                objects={objects}
                images={s.images}
                newVariable={newVariable}
                cameraId={s.cameraId}
                issues={issues}
                ran={ran}
                playing={s.playing}
                docked={docked}
              />
              {script.nodes.length === 0 && (
                <div className="canvas-empty">
                  <p><strong>{script.name}</strong> is empty.</p>
                  <p className="hint">
                    <strong>Right-click</strong> (or double-click) to find a block. Start with an <strong>event</strong> like On start or
                    Every few seconds, then drag its arrow to an action like Glide to or Set text.
                  </p>
                  <p className="hint">Or pick a <strong>recipe</strong> on the right to start from a working script.</p>
                </div>
              )}
            </ReactFlowProvider>
          ) : (
            <div className="canvas-empty">
              <p><strong>No scripts yet</strong></p>
              <p className="hint">A script is a set of blocks that can move and change any of your objects. Make an empty one, or start from a recipe on the right.</p>
              <button className="accent" onClick={createScript}><Icon name="plus" /> New script</button>
            </div>
          )}
        </section>

        <aside className="sw-palette">
          <input className="palette-search" type="search" placeholder="Find a block" value={query} onChange={(e) => setQuery(e.target.value)} />
          {(recipes.length > 0 || behaviors.length > 0) && target && (
            <label className="palette-for">
              <span>Recipes for</span>
              <select aria-label="Recipes for" value={target.id} onChange={(e) => setForObj(e.target.value)}>
                {s.objects.filter((o) => o.id !== s.cameraId).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </label>
          )}
          {recipes.length > 0 && (
            <>
              <h4>Recipes</h4>
              <div className="palette-list">
                {recipes.map((k) => (
                  <button
                    key={k}
                    className="palette-item"
                    disabled={!target}
                    title={RECIPES[k].help}
                    onClick={() => {
                      if (!target) return
                      const r = recipeScript(k, { ...target, cameraId: useScript.getState().cameraId }, uid)
                      s.addScript(r.script, r.variables)
                    }}
                  >
                    <span className="pi-icon"><BlockIcon name={RECIPE_ICON[k] ?? `recipe-${k}`} /></span>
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
                  <button key={k} className="palette-item" disabled={!target} onClick={() => target && s.addScript(behaviorScript(k, target, uid))}>
                    <span className="pi-icon"><BlockIcon name={k} /></span>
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
                    disabled={!script}
                    draggable={!!script}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_TYPE, t)
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    onClick={() => canvas.current?.addAtCenter(t)}
                    title={script ? 'Click to add, or drag onto the canvas' : 'Make a script first'}
                  >
                    <span className="pi-icon"><BlockIcon name={t} /></span>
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
            Right-click the canvas (or press Shift+A) to search for a block. Thick arrows decide what happens next; thin
            colored wires carry values. Drag a variable onto any input to use it there. Blocks glow when they run.
          </p>
        </aside>
      </div>
    </div>
  )
}
