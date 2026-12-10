import { useStore } from '../store'
import { addBehavior, BEHAVIORS, type BehaviorKind } from '../core/graph'
import { uid } from '../core/ids'
import type { SceneObject } from '../core/types'

export function BehaviorsPanel({ obj }: { obj: SceneObject }): JSX.Element {
  const setGraph = useStore((s) => s.setGraph)
  const set = useStore((s) => s.set)
  const count = obj.graph.nodes.filter((n) => n.type !== 'output').length
  return (
    <div className="section">
      <h3>Repeating motion</h3>
      <div className="chip-grid">
        {(Object.keys(BEHAVIORS) as BehaviorKind[]).map((k) => (
          <button key={k} className="chip behave" onClick={() => setGraph(obj.id, addBehavior(obj.graph, k, uid))}>
            {BEHAVIORS[k].label}
          </button>
        ))}
      </div>
      <button className="link" onClick={() => set({ bottomTab: 'nodes' })}>
        {count ? `Edit ${count} block${count > 1 ? 's' : ''} in node editor →` : 'Open node editor →'}
      </button>
    </div>
  )
}
