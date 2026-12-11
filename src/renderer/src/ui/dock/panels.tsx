import { ScriptingApp } from '../../scripting/ScriptingApp'
import { panelShowing, useStore } from '../../store'
import { useSettings } from '../../appSettings'
import { areaOf } from './layout'

/** Whether the last click was inside docked scripting (focus may sit on the page body, so it's tracked by clicks). */
let lastClickInScripting = false
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (e) => {
    lastClickInScripting = !!(e.target as HTMLElement | null)?.closest?.('[data-scripting-dock]')
  }, true)
}
export const scriptingFocused = (): boolean => {
  const a = document.activeElement as HTMLElement | null
  if (a && a !== document.body) return !!a.closest('[data-scripting-dock]')
  // Only counts while scripting is showing.
  return lastClickInScripting && !!document.querySelector('.dock-panel.on [data-scripting-dock]')
}

/** Scripting inside the main window. */
export function DockedScripting(): JSX.Element {
  return (
    <div className="scripting-dock" data-scripting-dock>
      <ScriptingApp docked />
    </div>
  )
}

/** Toolbar Scripting button and Ctrl+K: the docked tab if scripting is docked, else its own window. */
export function openScripting(): void {
  if (areaOf(useSettings.getState().settings.layout, 'scripting')) useStore.getState().showPanel('scripting')
  else void window.api.openScripting()
}

/** Toolbar Project files button and Ctrl+L: show Project files, or go back to the scene list beside it. */
export function toggleFiles(): void {
  const s = useStore.getState()
  if (panelShowing(s, 'files')) s.showPanel('outliner')
  else s.showPanel('files')
}
