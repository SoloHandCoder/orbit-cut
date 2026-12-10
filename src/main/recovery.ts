import { app, ipcMain } from 'electron'
import { readFile, rm, stat, writeFile, rename } from 'fs/promises'
import { join } from 'path'
import type { RecoveryMeta } from '../shared/ipc'

/** Autosaved copy of unsaved work, so a crash or power cut doesn't lose it. */
const dataFile = (): string => join(app.getPath('userData'), 'recovery.orbit')
const metaFile = (): string => join(app.getPath('userData'), 'recovery.json')


export function setupRecoveryIpc(): void {
  ipcMain.handle('recovery:write', async (_e, a: { json: string; name: string; path: string | null }) => {
    await writeFile(dataFile() + '.tmp', a.json, 'utf8')
    await rename(dataFile() + '.tmp', dataFile())
    const meta: RecoveryMeta = { name: a.name, path: a.path, savedAt: Date.now() }
    await writeFile(metaFile(), JSON.stringify(meta), 'utf8')
  })
  ipcMain.handle('recovery:peek', async (): Promise<RecoveryMeta | null> => {
    try {
      await stat(dataFile())
      return JSON.parse(await readFile(metaFile(), 'utf8')) as RecoveryMeta
    } catch {
      return null
    }
  })
  ipcMain.handle('recovery:read', async () => {
    try {
      return await readFile(dataFile(), 'utf8')
    } catch {
      return null
    }
  })
  ipcMain.handle('recovery:clear', () => clearRecovery())
}

export async function clearRecovery(): Promise<void> {
  await rm(dataFile(), { force: true }).catch(() => {})
  await rm(metaFile(), { force: true }).catch(() => {})
}
