import { app, type BrowserWindow, ipcMain, shell } from 'electron'
import electronUpdater from 'electron-updater'
import { getSettings, updateSettings } from './settings'
import type { UpdateState } from '../shared/ipc'

const { autoUpdater } = electronUpdater
export const RELEASES_URL = 'https://github.com/SoloHandCoder/orbit-cut/releases'


let state: UpdateState = { status: 'idle' }
let win: BrowserWindow | null = null

function send(next: UpdateState): void {
  state = next
  if (win && !win.isDestroyed()) win.webContents.send('update:status', state)
}

async function check(): Promise<UpdateState> {
  if (!app.isPackaged) {
    send({ status: 'dev' })
    return state
  }
  if (state.status === 'checking' || state.status === 'downloading') return state
  autoUpdater.autoDownload = getSettings().autoDownloadUpdates
  try {
    await autoUpdater.checkForUpdates()
  } catch (e) {
    send({ status: 'error', message: String((e as Error)?.message ?? e) })
  }
  return state
}

export function setupUpdater(w: BrowserWindow): void {
  win = w
  ipcMain.removeHandler('update:check')
  ipcMain.removeHandler('update:state')
  ipcMain.removeHandler('update:download')
  ipcMain.removeHandler('update:install')
  ipcMain.removeHandler('update:releases')
  ipcMain.handle('update:check', () => check())
  ipcMain.handle('update:state', () => state)
  ipcMain.handle('update:download', async () => {
    if (!app.isPackaged) return
    send({ status: 'downloading', version: state.version, percent: 0 })
    await autoUpdater.downloadUpdate().catch((e) => send({ status: 'error', message: String(e?.message ?? e) }))
  })
  ipcMain.handle('update:install', () => autoUpdater.quitAndInstall())
  ipcMain.handle('update:releases', () => shell.openExternal(RELEASES_URL))
  if (!app.isPackaged) {
    state = { status: 'dev' }
    return
  }
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.removeAllListeners()
  autoUpdater.on('checking-for-update', () => send({ status: 'checking' }))
  autoUpdater.on('update-available', (i) => {
    updateSettings({ lastUpdateCheck: Date.now() })
    send({ status: getSettings().autoDownloadUpdates ? 'downloading' : 'available', version: i.version, percent: 0 })
  })
  autoUpdater.on('update-not-available', () => {
    updateSettings({ lastUpdateCheck: Date.now() })
    send({ status: 'none' })
  })
  autoUpdater.on('download-progress', (p) => send({ status: 'downloading', version: state.version, percent: Math.round(p.percent) }))
  autoUpdater.on('update-downloaded', (i) => send({ status: 'ready', version: i.version }))
  autoUpdater.on('error', (e) => send({ status: 'error', message: String(e?.message ?? e) }))
  if (getSettings().checkUpdatesOnStart) setTimeout(() => check(), 3000)
}
