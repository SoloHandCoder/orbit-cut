import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { ScriptingApp } from './scripting/ScriptingApp'
import { useStore } from './store'
import { evaluateObject } from './core/evaluate'
import './styles.css'

const isScripting = location.hash === '#scripting'
document.body.classList.toggle('scripting-window', isScripting)

// Handy for debugging and automated smoke tests.
;(window as unknown as { __orbit: typeof useStore }).__orbit = useStore
;(window as unknown as { __orbitEval: (id: string, t: number) => unknown }).__orbitEval = (id, t) => {
  const o = useStore.getState().project.objects.find((x) => x.id === id)
  return o ? evaluateObject(o, t) : null
}

createRoot(document.getElementById('root')!).render(isScripting ? <ScriptingApp /> : <App />)
