import { useStore } from '../store'
import { objectsUsed } from '../core/graph'
import { behaviorScript, BEHAVIORS, recipeScript, RECIPES, type BehaviorKind, type RecipeKind } from '../core/scripts'
import { uid } from '../core/ids'
import type { SceneObject } from '../core/types'
import { Icon } from './icons'

/** Opens a script in the scripting window. */
export function openScript(id: string): void {
  useStore.getState().set({ selectedScriptId: id })
  window.api.openScripting()
}

export function BehaviorsPanel({ obj }: { obj: SceneObject }): JSX.Element {
  const scripts = useStore((s) => s.project.scripts ?? [])
  const addScript = useStore((s) => s.addScript)
  const updateScript = useStore((s) => s.updateScript)
  const flash = useStore((s) => s.flash)
  const using = scripts.filter((s) => objectsUsed(s).has(obj.id))
  const recipes = (Object.keys(RECIPES) as RecipeKind[]).filter((k) => !RECIPES[k].text || obj.kind === 'text')

  return (
    <div className="tab-body">
      <p className="hint">Motion that keeps going on top of your keyframes. Each one adds a small script you can change later.</p>
      <div className="tile-grid">
        {(Object.keys(BEHAVIORS) as BehaviorKind[]).map((k) => (
          <button
            key={k}
            className="tile"
            onClick={() => {
              const s = behaviorScript(k, obj, uid)
              addScript(s)
              flash(`Added script “${s.name}”`)
            }}
          >
            <Icon name={k} size={18} />
            <span>{BEHAVIORS[k].label}</span>
          </button>
        ))}
      </div>
      <h3>Recipes</h3>
      <p className="hint">Ready-made scripts with events and variables. Open them in the scripting window to see how they work.</p>
      <div className="tile-grid">
        {recipes.map((k) => (
          <button
            key={k}
            className="tile"
            title={RECIPES[k].help}
            onClick={() => {
              const r = recipeScript(k, { ...obj, cameraId: useStore.getState().project.cameraId }, uid)
              addScript(r.script, r.variables)
              flash(`Added script “${r.script.name}”`)
            }}
          >
            <Icon name={`recipe-${k}`} size={18} />
            <span>{RECIPES[k].label}</span>
          </button>
        ))}
      </div>
      <h3>Scripts that use {obj.name}</h3>
      {using.length === 0 ? (
        <p className="hint">None yet.</p>
      ) : (
        <ul className="script-list">
          {using.map((s) => (
            <li key={s.id} className={s.disabled ? 'off' : ''}>
              <label className="check-row" title={s.disabled ? 'Switched off' : 'Switched on'}>
                <input
                  type="checkbox"
                  aria-label={`${s.name} on`}
                  checked={!s.disabled}
                  onChange={(e) => updateScript(s.id, (x) => ({ ...x, disabled: !e.target.checked }))}
                />
                <span>{s.name}</span>
              </label>
              <button className="tb-btn small" onClick={() => openScript(s.id)}>Open</button>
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
