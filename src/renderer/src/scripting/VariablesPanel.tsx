import { useState } from 'react'
import { useScript } from './scriptStore'
import { uid } from '../core/ids'
import type { Val } from '../core/graph'
import type { Variable, VarType } from '../core/types'
import { Icon } from '../ui/icons'

const BASE_NAME: Record<VarType, string> = { number: 'Count', bool: 'Switch', color: 'Color' }
export const VAR_ICON: Record<VarType, string> = { number: 'varNumber', bool: 'varBool', color: 'varColor' }

/** A new variable with a name that isn't taken yet. */
export function newVariableFor(type: VarType, existing: Variable[], color = '#ff5fa2'): Variable {
  const names = new Set(existing.map((v) => v.name))
  let i = 1
  let name = BASE_NAME[type]
  while (names.has(name)) name = `${BASE_NAME[type]} ${++i}`
  return { id: uid('v'), name, type, initial: type === 'color' ? color : type === 'bool' ? 1 : 0 }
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

export function VariablesPanel({ values, defaultColor }: { values: Record<string, Val>; defaultColor?: string }): JSX.Element {
  const { variables, setVariables } = useScript()
  const change = (id: string, patch: Partial<Variable>): void =>
    setVariables(variables.map((v) => (v.id === id ? { ...v, ...patch } : v)))
  const add = (type: VarType): void => setVariables([...variables, newVariableFor(type, variables, defaultColor)])

  return (
    <section className="sw-vars">
      <h4>Variables</h4>
      {variables.length === 0 && (
        <p className="hint">Values your scripts can keep and change, like a counter, a switch or a color. Every object's script can use them.</p>
      )}
      <ul>
        {variables.map((v) => {
          const now = values[`var:${v.id}`]
          return (
            <li key={v.id} className="var-row">
              <Icon name={VAR_ICON[v.type]} size={14} />
              <NameInput v={v} onCommit={(name) => change(v.id, { name })} />
              <span className="var-start" title="Value at 0s">
                {v.type === 'number' && (
                  <input
                    type="number"
                    step="1"
                    value={Number(v.initial)}
                    onKeyDown={(e) => e.stopPropagation()}
                    onChange={(e) => e.target.value !== '' && Number.isFinite(+e.target.value) && change(v.id, { initial: +e.target.value })}
                  />
                )}
                {v.type === 'bool' && (
                  <select value={Number(v.initial) ? '1' : '0'} onChange={(e) => change(v.id, { initial: +e.target.value })}>
                    <option value="1">true</option>
                    <option value="0">false</option>
                  </select>
                )}
                {v.type === 'color' && <input type="color" value={String(v.initial)} onChange={(e) => change(v.id, { initial: e.target.value })} />}
              </span>
              <button className="icon-btn small" title={`Delete ${v.name}`} onClick={() => setVariables(variables.filter((x) => x.id !== v.id))}>
                <Icon name="close" size={12} />
              </button>
              <span className="var-now" title="Value right now, at the playhead">
                now{' '}
                {typeof now === 'string' ? (
                  <span className="live-color"><i style={{ background: now }} />{now}</span>
                ) : v.type === 'bool' ? (now ? 'true' : 'false') : Number.isInteger(now) ? now : Number(now).toFixed(2)}
              </span>
            </li>
          )
        })}
      </ul>
      <div className="var-add">
        <button onClick={() => add('number')} title="A number, like a counter or a speed"><Icon name="varNumber" size={13} /> Number</button>
        <button onClick={() => add('bool')} title="True or false, like a switch"><Icon name="varBool" size={13} /> True/false</button>
        <button onClick={() => add('color')} title="A color you can change over time"><Icon name="varColor" size={13} /> Color</button>
      </div>
    </section>
  )
}
