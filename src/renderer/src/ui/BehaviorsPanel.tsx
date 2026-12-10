import { useStore } from '../store'
import { addBehavior, BEHAVIORS, NODE_SPECS, type BehaviorKind } from '../core/graph'
import { uid } from '../core/ids'
import type { SceneObject } from '../core/types'
import { Icon } from './icons'

export function BehaviorsPanel({ obj }: { obj: SceneObject }): JSX.Element {
  const setGraph = useStore((s) => s.setGraph)
  const blocks = obj.graph.nodes.filter((n) => n.type !== 'output')
  return (
    <div className="tab-body">
      <p className="hint">Motion that keeps going on top of your keyframes, like a slow spin or a gentle float.</p>
      <div className="tile-grid">
        {(Object.keys(BEHAVIORS) as BehaviorKind[]).map((k) => (
          <button key={k} className="tile" onClick={() => setGraph(obj.id, addBehavior(obj.graph, k, uid))}>
            <Icon name={k} size={18} />
            <span>{BEHAVIORS[k].label}</span>
          </button>
        ))}
      </div>
      <h3>Blocks on {obj.name}</h3>
      {blocks.length === 0 ? (
        <p className="hint">None yet.</p>
      ) : (
        <ul className="block-list">
          {blocks.map((b) => (
            <li key={b.id}>
              <Icon name={b.type} size={14} />
              <span>{NODE_SPECS[b.type].label}</span>
            </li>
          ))}
        </ul>
      )}
      <button className="tb-btn wide" onClick={() => window.api.openScripting()}>
        <Icon name="nodes" /> Open scripting window
      </button>
    </div>
  )
}
