import { useStore } from './store'
import { useSettings } from './appSettings'

/**
 * Wires the main window to the outside world:
 * - tells main when there are unsaved changes (for the close prompt)
 * - autosaves unsaved work to a recovery file every few minutes
 * - handles "Save" from the close prompt and files opened from Explorer
 */
export function startLifecycle(): () => void {
  const offs: (() => void)[] = []
  let lastDirty = useStore.getState().dirty
  offs.push(useStore.subscribe((s) => {
    if (s.dirty === lastDirty) return
    const wasDirty = lastDirty
    lastDirty = s.dirty
    window.api.setDirty(s.dirty)
    // Saved (or replaced by a clean project): the recovery copy is no longer needed.
    // Only on that change, so a recovery copy from a crash survives until the user decides.
    if (wasDirty && !s.dirty) window.api.clearRecovery()
  }))
  window.api.setDirty(useStore.getState().dirty)

  let changedSinceAutosave = false
  offs.push(useStore.subscribe((s, prev) => {
    if (s.project !== prev.project) changedSinceAutosave = true
  }))
  const tick = (): void => {
    const s = useStore.getState()
    if (!s.dirty || !changedSinceAutosave || s.exporting) return
    changedSinceAutosave = false
    window.api.writeRecovery({ json: JSON.stringify(s.project), name: s.project.name, path: s.filePath })
      .then(() => useStore.setState({ lastAutosave: Date.now() }))
      .catch(() => {})
  }
  let timer: ReturnType<typeof setInterval> | null = null
  const arm = (minutes: number): void => {
    if (timer) clearInterval(timer)
    timer = minutes > 0 ? setInterval(tick, minutes * 60_000) : null
  }
  arm(useSettings.getState().settings.autosaveMinutes)
  offs.push(useSettings.subscribe((st, prev) => {
    if (st.settings.autosaveMinutes !== prev.settings.autosaveMinutes) arm(st.settings.autosaveMinutes)
  }))
  offs.push(() => timer && clearInterval(timer))

  offs.push(window.api.onSaveThenClose(async () => {
    await useStore.getState().save()
    if (!useStore.getState().dirty) window.api.closeNow()
  }))
  offs.push(window.api.onOpenFile((path) => useStore.getState().openPath(path)))

  return () => offs.forEach((f) => f())
}
