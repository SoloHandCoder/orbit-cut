import { memo, useContext, useEffect, useState } from 'react'
import { NodeResizer, type NodeProps } from '@xyflow/react'
import type { GNode } from '../core/types'
import { GraphCtx } from './ctx'

/** Colors for notes and frames: soft enough to sit behind blocks on any theme. */
export const DECOR_COLORS: [string, string][] = [
  ['yellow', '#f5d76e'], ['pink', '#ff8fc8'], ['blue', '#6fb7ff'], ['green', '#7fd88a'], ['violet', '#b39bff'], ['gray', '#9a9bab']
]
const colorOf = (g: GNode, def: string): string => DECOR_COLORS.find(([k]) => k === g.data.color)?.[1] ?? def

function Swatches({ g }: { g: GNode }): JSX.Element {
  const ctx = useContext(GraphCtx)!
  return (
    <span className="decor-swatches nodrag">
      {DECOR_COLORS.map(([k, c]) => (
        <button key={k} className={g.data.color === k ? 'on' : ''} style={{ background: c }} title={k} aria-label={`${k} color`} onClick={() => ctx.update(g.id, { color: k })} />
      ))}
    </span>
  )
}

/** Text that's kept as a draft while typing and saved (one undo step) when you click away. */
function useDraft(value: string, commit: (v: string) => void): [string, (v: string) => void, () => void] {
  const [draft, setDraft] = useState<string | null>(null)
  useEffect(() => setDraft(null), [value])
  return [draft ?? value, setDraft, () => {
    if (draft !== null && draft !== value) commit(draft)
    setDraft(null)
  }]
}

function NoteNodeImpl({ id, data, selected }: NodeProps): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const g = data.g as GNode
  const [text, setText, save] = useDraft(String(g.data.text ?? ''), (v) => ctx.update(id, { text: v }))
  return (
    <div className={`gnote ${selected ? 'selected' : ''}`} style={{ ['--note' as string]: colorOf(g, '#f5d76e') }}>
      <NodeResizer isVisible={selected} minWidth={140} minHeight={70} lineClassName="decor-line" handleClassName="decor-handle"
        onResizeEnd={(_, p) => ctx.resize(id, p)} />
      <div className="gnote-head">
        <span>Note</span>
        {selected && <Swatches g={g} />}
      </div>
      <textarea
        className="nodrag nowheel"
        aria-label="Note text"
        placeholder="Write a note…"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur()
        }}
      />
    </div>
  )
}

function FrameNodeImpl({ id, data, selected }: NodeProps): JSX.Element {
  const ctx = useContext(GraphCtx)!
  const g = data.g as GNode
  const [title, setTitle, save] = useDraft(String(g.data.title ?? 'Frame'), (v) => ctx.update(id, { title: v.trim() || 'Frame' }))
  return (
    <div className={`gframe ${selected ? 'selected' : ''}`} style={{ ['--frame' as string]: colorOf(g, '#9a9bab') }}>
      <NodeResizer isVisible={selected} minWidth={200} minHeight={120} lineClassName="decor-line" handleClassName="decor-handle"
        onResizeEnd={(_, p) => ctx.resize(id, p)} />
      <div className="gframe-head">
        <input
          className="nodrag"
          aria-label="Frame title"
          value={title}
          size={Math.max(6, title.length + 1)}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur()
          }}
        />
        {selected && <Swatches g={g} />}
      </div>
    </div>
  )
}

export const NoteNode = memo(NoteNodeImpl)
export const FrameNode = memo(FrameNodeImpl)
