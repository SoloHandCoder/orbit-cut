import { useContext, useState } from 'react'
import { Handle, Position } from '@xyflow/react'
import { isVec, NODE_SPECS, PROP_OPTIONS, toVec, varFits, vecField, type PortType, type Row, type Val } from '../core/graph'
import type { GNode, Variable, VarType } from '../core/types'
import { Icon } from '../ui/icons'
import { ColorField } from '../ui/ColorField'
import type { MenuItem } from '../ui/Menu'
import { GraphCtx, OBJ_DRAG, VAR_DRAG, VAR_ICON, VAR_TYPE_LABEL, type CanvasObject } from './ctx'

export const fmtNum = (v: number): string => (Math.abs(v) >= 100 ? v.toFixed(0) : Number.isInteger(v) ? String(v) : v.toFixed(2))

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
export function ValueField({ g, row, type }: { g: GNode; row: Row; type: PortType }): JSX.Element {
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
export function ChoiceField({ g, row }: { g: GNode; row: Row }): JSX.Element {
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
export function InputRow({ g, row, plugged }: { g: GNode; row: Row; plugged: boolean }): JSX.Element {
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
      <Handle type="target" position={Position.Left} id={row.id} className={`port t-${row.type} ${plugged ? 'on' : ''}`} />
      <span className="gport-label">{row.label}</span>
      {plugged && ctx.values[`${g.id}:in:${row.id}`] !== undefined && (
        <span className="gport-wired" title="Value coming in right now">
          <LiveValue v={ctx.values[`${g.id}:in:${row.id}`]} type={type} objects={ctx.objects} />
        </span>
      )}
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

