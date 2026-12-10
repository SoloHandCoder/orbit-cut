import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { ScriptingApp } from './scripting/ScriptingApp'
import { useStore } from './store'
import './styles.css'

const isScripting = location.hash === '#scripting'
document.body.classList.toggle('scripting-window', isScripting)

// Handy for debugging and automated smoke tests.
;(window as unknown as { __orbit: typeof useStore }).__orbit = useStore

createRoot(document.getElementById('root')!).render(isScripting ? <ScriptingApp /> : <App />)
