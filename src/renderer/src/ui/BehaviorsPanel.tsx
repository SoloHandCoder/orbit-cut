import { useStore } from '../store'
import { addBehavior, addRecipe, BEHAVIORS, NODE_SPECS, RECIPES, type BehaviorKind, type RecipeKind } from '../core/graph'
import { uid } from '../core/ids'
import type { SceneObject } from '../core/types'
import { Icon } from './icons'

export function BehaviorsPanel({ obj }: { obj: SceneObject }): JSX.Element {
  const setGraph = useStore((s) => s.setGraph)
  const setScript = useStore((s) => s.setScript)
  const blocks = obj.graph.nodes.filter((n) => NODE_SPECS[n.type]?.kind !== 'result')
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
      <h3>Scripts</h3>
      <p className="hint">Ready-made scripts with events and variables. Open the scripting window to see and change how they work.</p>
      <div className="tile-grid">
        {(Object.keys(RECIPES) as RecipeKind[]).map((k) => (
          <button
            key={k}
            className="tile"
            title={RECIPES[k].help}
            onClick={() => {
              const r = addRecipe(obj.graph, k, { objName: obj.name, color: obj.color, mkId: uid })
              setScript(obj.id, r.graph, r.variables)
            }}
          >
            <Icon name={`recipe-${k}`} size={18} />
            <span>{RECIPES[k].label}</span>
          </button>
        ))}
      </div>
      <h3>Blocks on {obj.name}</h3>
      {blocks.length === 0 ? (
        <p className="hint">None yet.</p>
      ) : (
        <>
          <label className="check-row">
            <input type="checkbox" checked={!obj.graph.disabled} onChange={(e) => setGraph(obj.id, { ...obj.graph, disabled: !e.target.checked })} />
            <span>Script on</span>
          </label>
          <ul className={`block-list ${obj.graph.disabled ? 'off' : ''}`}>
            {blocks.map((b) => (
              <li key={b.id}>
                <Icon name={b.type} size={14} />
                <span>{NODE_SPECS[b.type].label}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <button className="tb-btn wide" onClick={() => window.api.openScripting()}>
        <Icon name="nodes" /> Open scripting window
      </button>
    </div>
  )
}
