import { app, BrowserWindow, ipcMain } from 'electron'
import { readFileSync } from 'fs'
import { mkdir, rename, writeFile } from 'fs/promises'
import { dirname, join } from 'path'
import { normalizeSettings, pushRecent, type RecentProject, type Settings, type SettingsPatch } from '../shared/settings'

const file = (): string => join(app.getPath('userData'), 'settings.json')
let current: Settings | null = null
let writing: Promise<void> = Promise.resolve()

export function getSettings(): Settings {
  if (!current) {
    try {
      current = normalizeSettings(JSON.parse(readFileSync(file(), 'utf8')))
    } catch {
      current = normalizeSettings({})
    }
  }
  return current
}

/** Save atomically (write a temp file, then rename) and serialized, so a crash never leaves half a file. */
function persist(): Promise<void> {
  const snapshot = JSON.stringify(getSettings(), null, 2)
  writing = writing.then(async () => {
    const f = file()
    await mkdir(dirname(f), { recursive: true })
    await writeFile(f + '.tmp', snapshot, 'utf8')
    await rename(f + '.tmp', f)
  }).catch(() => {})
  return writing
}

function broadcast(): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send('settings:changed', getSettings())
}

export function updateSettings(patch: Partial<Settings>): Settings {
  current = normalizeSettings({ ...getSettings(), ...patch })
  persist()
  broadcast()
  return current
}

export function addRecent(path: string, name: string): void {
  updateSettings({ recent: pushRecent(getSettings().recent, { path, name, openedAt: Date.now() }) })
}

export function setupSettingsIpc(): void {
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', (_e, patch: SettingsPatch) => updateSettings(patch))
  ipcMain.handle('recent:remove', (_e, path: string) =>
    updateSettings({ recent: getSettings().recent.filter((r: RecentProject) => r.path !== path) }))
  ipcMain.handle('recent:clear', () => updateSettings({ recent: [] }))
}

export const flushSettings = (): Promise<void> => writing
