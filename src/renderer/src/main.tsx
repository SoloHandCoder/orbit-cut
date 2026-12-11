import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { ScriptingApp } from './scripting/ScriptingApp'
import { useStore } from './store'
import { evaluateObject } from './core/evaluate'
import { cloneOf } from './core/sim'
import './styles.css'
import { startSettingsSync } from './appSettings'

const isScripting = location.hash === '#scripting'
document.body.classList.toggle('scripting-window', isScripting)

// Handy for debugging and automated smoke tests.
;(window as unknown as { __orbit: typeof useStore }).__orbit = useStore
;(window as unknown as { __orbitEval: (id: string, t: number) => unknown }).__orbitEval = (id, t) => {
  // Copies made by Clone blocks have ids like "<object id>~1".
  const o = useStore.getState().project.objects.find((x) => x.id === cloneOf(id))
  return o ? evaluateObject(o, t, id) : null
}

// The scripting window follows the theme and interface size too.
if (isScripting) void startSettingsSync()

createRoot(document.getElementById('root')!).render(isScripting ? <ScriptingApp /> : <App />)
