import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import { useStore } from './store'
import './styles.css'

// Handy for debugging and automated smoke tests.
;(window as unknown as { __orbit: typeof useStore }).__orbit = useStore

createRoot(document.getElementById('root')!).render(<App />)
