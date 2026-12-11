import { create } from 'zustand'
import { DEFAULT_SETTINGS, type Settings, type SettingsPatch } from '../../shared/settings'
import { EASE_PRESETS } from './core/presets'
import { setNewKeyEase } from './core/tracks'

interface SettingsState {
  settings: Settings
  loaded: boolean
  update: (patch: SettingsPatch) => void
}

export const useSettings = create<SettingsState>()((set) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  update: (patch) => {
    // Optimistic: the UI changes at once, main confirms with the saved copy.
    set((s) => ({ settings: { ...s.settings, ...patch } }))
    window.api.setSettings(patch)
  }
}))

let lastZoom = 0
function apply(s: Settings): void {
  setNewKeyEase(EASE_PRESETS[s.defaultEase] ?? EASE_PRESETS['Ease in-out'])
  const root = document.documentElement
  root.dataset.theme = s.theme
  root.style.setProperty('--select', s.accent)
  root.classList.toggle('reduce-motion', s.reduceMotion)
  if (s.uiScale !== lastZoom) {
    lastZoom = s.uiScale
    window.api.setZoom?.(s.uiScale)
  }
}

/** Load settings from main and keep them in sync. Resolves once loaded. */
export async function startSettingsSync(): Promise<Settings> {
  window.api.onSettings((s) => {
    apply(s)
    useSettings.setState({ settings: s })
  })
  const s = await window.api.getSettings()
  apply(s)
  useSettings.setState({ settings: s, loaded: true })
  return s
}

useSettings.subscribe((st) => apply(st.settings))
