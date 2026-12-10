import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { readFile, writeFile } from 'fs/promises'
import { basename, extname, join } from 'path'
import { Encoder } from './ffmpeg'
import { setupUpdater } from './updater'

let win: BrowserWindow | null = null
let scriptWin: BrowserWindow | null = null
let encoder: Encoder | null = null

const MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml'
}

function initialFile(): string | null {
  const f = process.argv.slice(1).find((a) => a.toLowerCase().endsWith('.orbit'))
  return f ?? null
}

function loadRenderer(w: BrowserWindow, hash = ''): void {
  if (process.env.ELECTRON_RENDERER_URL) w.loadURL(process.env.ELECTRON_RENDERER_URL + (hash ? `#${hash}` : ''))
  else w.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
}

/** The scripting window: a second view of the same project. The main window owns the data. */
function openScriptingWindow(): void {
  if (scriptWin && !scriptWin.isDestroyed()) {
    if (scriptWin.isMinimized()) scriptWin.restore()
    scriptWin.focus()
    return
  }
  const b = win?.getBounds()
  scriptWin = new BrowserWindow({
    width: 1200, height: 760, minWidth: 720, minHeight: 480, show: false,
    x: b ? b.x + 60 : undefined, y: b ? b.y + 60 : undefined,
    backgroundColor: '#16171b', title: 'Orbit Cut — Scripting', autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false }
  })
  scriptWin.on('ready-to-show', () => scriptWin?.show())
  scriptWin.on('closed', () => {
    scriptWin = null
    win?.webContents.send('relay', { type: 'scripting-closed' })
  })
  loadRenderer(scriptWin, 'scripting')
  win?.webContents.send('relay', { type: 'scripting-opened' })
}

ipcMain.handle('scripting:open', () => openScriptingWindow())
ipcMain.handle('scripting:close', () => scriptWin?.close())
ipcMain.on('relay:toScripting', (_e, msg) => {
  if (scriptWin && !scriptWin.isDestroyed()) scriptWin.webContents.send('relay', msg)
})
ipcMain.on('relay:toMain', (_e, msg) => {
  if (win && !win.isDestroyed()) win.webContents.send('relay', msg)
})

function createWindow(): void {
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1000, minHeight: 640, show: false,
    backgroundColor: '#0b0c14', title: 'Orbit Cut', autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false }
  })
  win.on('ready-to-show', () => win?.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
  loadRenderer(win)
  win.on('closed', () => {
    win = null
    scriptWin?.close()
  })
  setupUpdater(win)
}

ipcMain.handle('app:version', () => app.getVersion())
ipcMain.handle('app:initialFile', async () => {
  const f = initialFile()
  if (!f) return null
  try {
    return { path: f, json: await readFile(f, 'utf8') }
  } catch {
    return null
  }
})

ipcMain.handle('project:open', async () => {
  const r = await dialog.showOpenDialog(win!, { filters: [{ name: 'Orbit Cut project', extensions: ['orbit'] }], properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return null
  return { path: r.filePaths[0], json: await readFile(r.filePaths[0], 'utf8') }
})

ipcMain.handle('project:save', async (_e, a: { path?: string | null; json: string; name: string }) => {
  let path = a.path
  if (!path) {
    const r = await dialog.showSaveDialog(win!, { defaultPath: `${a.name || 'Untitled'}.orbit`, filters: [{ name: 'Orbit Cut project', extensions: ['orbit'] }] })
    if (r.canceled || !r.filePath) return null
    path = r.filePath
  }
  await writeFile(path, a.json, 'utf8')
  return path
})

ipcMain.handle('images:import', async () => {
  const r = await dialog.showOpenDialog(win!, {
    filters: [{ name: 'Images', extensions: Object.keys(MIME).map((e) => e.slice(1)) }],
    properties: ['openFile', 'multiSelections']
  })
  if (r.canceled) return []
  return Promise.all(r.filePaths.map(async (p) => {
    const ext = extname(p).toLowerCase()
    const buf = await readFile(p)
    return { name: basename(p, ext), dataUrl: `data:${MIME[ext] ?? 'application/octet-stream'};base64,${buf.toString('base64')}` }
  }))
})

ipcMain.handle('export:choosePath', async (_e, name: string) => {
  const r = await dialog.showSaveDialog(win!, { defaultPath: `${name || 'orbit-cut'}.mp4`, filters: [{ name: 'MP4 video', extensions: ['mp4'] }] })
  return r.canceled ? null : r.filePath
})
ipcMain.handle('export:start', (_e, o: { path: string; width: number; height: number; fps: number; quality: 'high' | 'standard' }) => {
  encoder?.cancel()
  encoder = new Encoder(o)
})
ipcMain.handle('export:frame', async (_e, frame: Uint8Array) => {
  if (!encoder) throw new Error('Export not started')
  await encoder.write(frame)
})
ipcMain.handle('export:finish', async () => {
  const e = encoder
  encoder = null
  await e?.finish()
})
ipcMain.handle('export:cancel', () => {
  encoder?.cancel()
  encoder = null
})
ipcMain.handle('shell:showItem', (_e, p: string) => shell.showItemInFolder(p))

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })
  app.whenReady().then(createWindow)
  app.on('window-all-closed', () => {
    encoder?.cancel()
    app.quit()
  })
}
