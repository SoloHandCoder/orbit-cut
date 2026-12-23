import { BaseEdge, EdgeLabelRenderer, getBezierPath, useReactFlow, type EdgeProps } from '@xyflow/react'
import { Icon } from '../ui/icons'

/**
 * A wire. Arrows (what happens next) are thick and light; value wires are thinner and colored by what
 * they carry. An arrow that was followed on this frame lights up, with dots running along it while
 * the video plays. A selected wire shows a button to cut it.
 */
export function WireEdge(props: EdgeProps): JSX.Element {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected, data } = props
  const rf = useReactFlow()
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, curvature: 0.32 })
  const d = (data ?? {}) as { flow?: boolean; firing?: boolean; playing?: boolean }
  return (
    <>
      <BaseEdge id={id} path={path} interactionWidth={22} />
      {d.firing && <path d={path} className={`wire-pulse ${d.playing ? 'moving' : ''}`} fill="none" />}
      {selected && (
        <EdgeLabelRenderer>
          <button
            className="wire-cut nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)` }}
            title="Remove this wire (or Alt+click a wire)"
            aria-label="Remove wire"
            onClick={() => rf.deleteElements({ edges: [{ id }] })}
          >
            <Icon name="close" size={11} />
          </button>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
