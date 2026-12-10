import { app, type BrowserWindow, ipcMain } from 'electron'
import electronUpdater from 'electron-updater'

const { autoUpdater } = electronUpdater

export function setupUpdater(win: BrowserWindow): void {
  const send = (status: string, info?: unknown): void => {
    if (!win.isDestroyed()) win.webContents.send('update:status', { status, info })
  }
  ipcMain.handle('update:install', () => autoUpdater.quitAndInstall())
  ipcMain.handle('update:check', async () => {
    if (!app.isPackaged) return 'dev'
    await autoUpdater.checkForUpdates()
    return 'ok'
  })
  if (!app.isPackaged) return
  autoUpdater.autoDownload = true
  autoUpdater.on('checking-for-update', () => send('checking'))
  autoUpdater.on('update-available', (i) => send('available', { version: i.version }))
  autoUpdater.on('update-not-available', () => send('none'))
  autoUpdater.on('download-progress', (p) => send('downloading', { percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i) => send('ready', { version: i.version }))
  autoUpdater.on('error', (e) => send('error', { message: String(e?.message ?? e) }))
  setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 3000)
}
