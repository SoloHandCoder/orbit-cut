import { memo, useContext } from 'react'
import { Handle, Position, type NodeProps } from '@xyflow/react'
import { NODE_SPECS } from '../core/graph'
import type { GNode } from '../core/types'
import { BlockIcon } from './blockIcons'
import { GraphCtx } from './ctx'
import { ChoiceField, InputRow, LiveValue } from './fields'

/** A block on the canvas: a tinted header with its icon and name, its inputs, and its value right now. */
function GraphNodeImpl({ id, data, selected }: NodeProps): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const g = data.g as GNode
  const spec = NODE_SPECS[g.type]
  const plugged = (h: string): boolean => ctx.wired.has(`${id}:${h}`)
  const flowOuts = spec.flowOuts ?? []
  const single = flowOuts.length === 1
  const variable = ctx.variables.find((x) => x.id === g.data.var)
  const issue = ctx.issues[id]
  const ran = ctx.ran.has(id)

  let live: JSX.Element | null = null
  if (spec.flowIn && variable) {
    live = <><span className="live-k">{variable.name}</span> <LiveValue v={ctx.values[`var:${variable.id}`]} type={variable.type} objects={ctx.objects} /></>
  } else if (g.type === 'clone') {
    const v = ctx.values[`${id}:clone`]
    live = v ? <><span className="live-k">made</span> <LiveValue v={v} type="object" objects={ctx.objects} /></> : <span className="live-k">no copy yet</span>
  } else if (!spec.flowIn && spec.outputs.length === 1) {
    live = <LiveValue v={ctx.values[`${id}:${spec.outputs[0].id}`]} type={g.type === 'getVar' ? variable?.type : spec.outputs[0].type} objects={ctx.objects} />
  }
  const liveHandle = spec.outputs.length === 1 && (!spec.flowIn || g.type === 'clone') ? spec.outputs[0] : null
  const outRows = spec.outputs.length > 1 ? spec.outputs : []
  const event = spec.kind === 'event'

  return (
    <div
      className={`gnode kind-${spec.kind} ${event ? 'is-event' : ''} ${spec.flowIn ? 'is-action' : ''} ${selected ? 'selected' : ''} ${ctx.graph.disabled ? 'off' : ''} ${ran ? 'ran' : ''} ${issue ? `has-${issue.level}` : ''}`}
    >
      <div className="gnode-head">
        {spec.flowIn && <Handle type="target" position={Position.Left} id="run" className={`flow ${plugged('run') ? 'on' : ''}`} title="Run: an arrow from an event or another block starts this" />}
        <span className="gnode-icon"><BlockIcon name={g.type} size={13} /></span>
        <span className="gnode-title" title={spec.help}>{spec.label}</span>
        {issue && (
          <span className={`gnode-issue ${issue.level}`} title={issue.msg} aria-label={issue.msg} role="img">!</span>
        )}
        {single && <Handle type="source" position={Position.Right} id={flowOuts[0].id} className={`flow ${plugged(flowOuts[0].id) ? 'on' : ''}`} title="Then: what to do next" />}
      </div>
      {(spec.rows.length > 0 || outRows.length > 0 || (!single && flowOuts.length > 0)) && (
        <div className="gnode-body">
          {spec.rows.map((row) =>
            row.type ? (
              <InputRow key={row.id} g={g} row={row} plugged={plugged(row.id)} />
            ) : (
              <label key={row.id} className="gfield gchoice nodrag">
                <span>{row.label}</span>
                <ChoiceField g={g} row={row} />
              </label>
            )
          )}
          {outRows.map((o) => (
            <div className="gport out" key={o.id}>
              <span className="gport-label">{o.label}</span>
              <span className="gport-value"><LiveValue v={ctx.values[`${id}:${o.id}`]} type={o.type} objects={ctx.objects} /></span>
              <Handle type="source" position={Position.Right} id={o.id} className={`port t-${o.type} ${plugged(o.id) ? 'on' : ''}`} />
            </div>
          ))}
          {!single && flowOuts.map((h) => (
            <div className="gport out flow-row" key={h.id}>
              <span className="gport-label">{h.label}</span>
              <Handle type="source" position={Position.Right} id={h.id} className={`flow ${plugged(h.id) ? 'on' : ''}`} />
            </div>
          ))}
        </div>
      )}
      {live && (
        <div className="gnode-live" title="Value right now, at the playhead">
          <span className="live-v">{live}</span>
          {liveHandle && <Handle type="source" position={Position.Right} id={liveHandle.id} className={`port t-${liveHandle.type} ${plugged(liveHandle.id) ? 'on' : ''}`} />}
        </div>
      )}
    </div>
  )
}

export const GraphNode = memo(GraphNodeImpl)
