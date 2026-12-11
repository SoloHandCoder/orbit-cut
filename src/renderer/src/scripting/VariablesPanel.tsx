import { useState } from 'react'
import { useScript } from './scriptStore'
import { uid } from '../core/ids'
import { toVec, type Val } from '../core/graph'
import type { Variable, VarType } from '../core/types'
import { Icon } from '../ui/icons'
import { ColorField } from '../ui/ColorField'
import { LiveValue, VAR_DRAG, VAR_ICON, type CanvasObject } from './NodeCanvas'

const BASE_NAME: Record<VarType, string> = { number: 'Count', bool: 'Switch', color: 'Color', text: 'Label', vector: 'Spot', object: 'Target' }
const ADD: [VarType, string, string][] = [
  ['number', 'Number', 'A number, like a counter or a speed'],
  ['bool', 'True/false', 'True or false, like a switch'],
  ['color', 'Color', 'A color you can change over time'],
  ['text', 'Text', 'Words, like a title or "Score: 3"'],
  ['vector', 'Position', 'An x, y, z position, like where something should go'],
  ['object', 'Object', 'One of your objects, or a clone'],
]

/** A new variable with a name that isn't taken yet. */
export function newVariableFor(type: VarType, existing: Variable[], color = '#ff5fa2'): Variable {
  const names = new Set(existing.map((v) => v.name))
  let i = 1
  let name = BASE_NAME[type]
  while (names.has(name)) name = `${BASE_NAME[type]} ${++i}`
  const initial: Variable['initial'] =
    type === 'color' ? color : type === 'bool' ? 1 : type === 'text' ? '' : type === 'vector' ? [0, 0, 0] : type === 'object' ? '' : 0
  return { id: uid('v'), name, type, initial }
}

function NameInput({ v, onCommit }: { v: Variable; onCommit: (name: string) => void }): JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = (): void => {
    const name = (draft ?? '').trim()
    if (draft !== null && name && name !== v.name) onCommit(name)
    setDraft(null)
  }
  return (
    <input
      className="var-name"
      aria-label="Variable name"
      value={draft ?? v.name}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        if (e.key === 'Escape') {
          setDraft(null)
          ;(e.target as HTMLInputElement).blur()
        }
      }}
    />
  )
}

function StartValue({ v, objects, change }: { v: Variable; objects: CanvasObject[]; change: (initial: Variable['initial']) => void }): JSX.Element {
  const stop = (e: React.KeyboardEvent): void => e.stopPropagation()
  switch (v.type) {
    case 'number':
      return <input type="number" step="1" aria-label={`${v.name} start value`} value={Number(v.initial)} onKeyDown={stop}
        onChange={(e) => e.target.value !== '' && Number.isFinite(+e.target.value) && change(+e.target.value)} />
    case 'bool':
      return (
        <select aria-label={`${v.name} start value`} value={Number(v.initial) ? '1' : '0'} onChange={(e) => change(+e.target.value)}>
          <option value="1">true</option>
          <option value="0">false</option>
        </select>
      )
    case 'color':
      return <ColorField label={`${v.name} start value`} value={String(v.initial)} onChange={(c, final) => final && change(c)} />
    case 'text':
      return <input type="text" aria-label={`${v.name} start value`} placeholder="(empty)" value={String(v.initial)} onKeyDown={stop} onChange={(e) => change(e.target.value)} />
    case 'vector': {
      const p = toVec(v.initial as Val)
      return (
        <span className="gfield-vec">
          {[0, 1, 2].map((i) => (
            <input key={i} type="number" step="0.1" aria-label={`${v.name} start ${'XYZ'[i]}`} value={p[i]} onKeyDown={stop}
              onChange={(e) => {
                if (e.target.value === '' || !Number.isFinite(+e.target.value)) return
                const next = [...p] as typeof p
                next[i] = +e.target.value
                change(next)
              }} />
          ))}
        </span>
      )
    }
    case 'object':
      return (
        <select aria-label={`${v.name} start value`} value={String(v.initial)} onChange={(e) => change(e.target.value)}>
          <option value="">Nothing</option>
          {objects.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      )
  }
}

export function VariablesPanel({ values, defaultColor, objects }: { values: Record<string, Val>; defaultColor?: string; objects: CanvasObject[] }): JSX.Element {
  const { variables, setVariables } = useScript()
  const change = (id: string, patch: Partial<Variable>): void =>
    setVariables(variables.map((v) => (v.id === id ? { ...v, ...patch } : v)))
  const add = (type: VarType): void => setVariables([...variables, newVariableFor(type, variables, defaultColor)])

  return (
    <section className="sw-vars">
      <h4>Variables</h4>
      {variables.length === 0 ? (
        <p className="hint">Values your scripts keep and change, like a counter, a position or a color. Every script can use them.</p>
      ) : (
        <p className="hint">Drag a variable onto a block's input to use it there, or onto the canvas for a Variable block.</p>
      )}
      <ul>
        {variables.map((v) => (
          <li
            key={v.id}
            className={`var-row type-${v.type}`}
            draggable
            onDragStart={(e) => {
              if ((e.target as HTMLElement).tagName === 'INPUT') return e.preventDefault()
              e.dataTransfer.setData(VAR_DRAG, v.id)
              e.dataTransfer.effectAllowed = 'copyLink'
            }}
          >
            <span className="var-grip" title="Drag onto an input or the canvas"><Icon name={VAR_ICON[v.type]} size={14} /></span>
            <NameInput v={v} onCommit={(name) => change(v.id, { name })} />
            <button className="icon-btn small" title={`Delete ${v.name}`} onClick={() => setVariables(variables.filter((x) => x.id !== v.id))}>
              <Icon name="close" size={12} />
            </button>
            <span className="var-start" title="Value at 0s">
              <span className="muted">start</span>
              <StartValue v={v} objects={objects} change={(initial) => change(v.id, { initial })} />
            </span>
            <span className="var-now" title="Value right now, at the playhead">
              now <LiveValue v={values[`var:${v.id}`]} type={v.type} objects={objects} />
            </span>
          </li>
        ))}
      </ul>
      <div className="var-add">
        {ADD.map(([type, label, help]) => (
          <button key={type} onClick={() => add(type)} title={help}><Icon name={VAR_ICON[type]} size={13} /> {label}</button>
        ))}
      </div>
    </section>
  )
}
