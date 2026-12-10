import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { basename, extname, join } from 'path'
import { audibleClips, buildAudioFilter, type MixInput } from '../renderer/src/core/audioMix'
import type { AudioClip } from '../renderer/src/core/types'
import { Encoder } from './ffmpeg'
import { setupUpdater } from './updater'

let win: BrowserWindow | null = null
let scriptWin: BrowserWindow | null = null
let encoder: Encoder | null = null
let exportTmp: string | null = null

const AUDIO_MIME: Record<string, string> = {
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.flac': 'audio/flac', '.opus': 'audio/ogg'
}
const extForMime = (dataUrl: string): string => {
  const mime = /^data:([^;,]+)/.exec(dataUrl)?.[1] ?? ''
  return Object.entries(AUDIO_MIME).find(([, m]) => m === mime)?.[0] ?? '.bin'
}
async function cleanupExportTmp(): Promise<void> {
  const dir = exportTmp
  exportTmp = null
  if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {})
}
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
interface ExportAudio { duration: number; clips: AudioClip[]; sounds: { id: string; dataUrl: string }[] }
ipcMain.handle('export:start', async (_e, o: { path: string; width: number; height: number; fps: number; quality: 'high' | 'standard'; audio?: ExportAudio }) => {
  encoder?.cancel()
  await cleanupExportTmp()
  let audio: { files: string[]; filter: string } | undefined
  if (o.audio) {
    const clips = audibleClips(o.audio.clips, o.audio.duration)
    const used = [...new Set(clips.map((c) => c.soundId))]
    if (used.length) {
      exportTmp = await mkdtemp(join(tmpdir(), 'orbit-cut-'))
      const files: string[] = []
      const index = new Map<string, number>()
      for (const id of used) {
        const snd = o.audio.sounds.find((x) => x.id === id)
        if (!snd) continue
        const file = join(exportTmp, `${files.length}${extForMime(snd.dataUrl)}`)
        await writeFile(file, Buffer.from(snd.dataUrl.slice(snd.dataUrl.indexOf(',') + 1), 'base64'))
        files.push(file)
        index.set(id, files.length)
      }
      const inputs: MixInput[] = clips.filter((c) => index.has(c.soundId)).map((clip) => ({ clip, inputIndex: index.get(clip.soundId)! }))
      const filter = buildAudioFilter(inputs, o.audio.duration)
      if (filter) audio = { files, filter }
    }
  }
  encoder = new Encoder({ ...o, audio })
})
ipcMain.handle('export:frame', async (_e, frame: Uint8Array) => {
  if (!encoder) throw new Error('Export not started')
  await encoder.write(frame)
})
ipcMain.handle('export:finish', async () => {
  const e = encoder
  encoder = null
  try {
    await e?.finish()
  } finally {
    await cleanupExportTmp()
  }
})
ipcMain.handle('export:cancel', async () => {
  encoder?.cancel()
  encoder = null
  setTimeout(() => cleanupExportTmp(), 800)
})

ipcMain.handle('audio:import', async () => {
  const r = await dialog.showOpenDialog(win!, {
    filters: [{ name: 'Audio', extensions: Object.keys(AUDIO_MIME).map((e) => e.slice(1)) }],
    properties: ['openFile', 'multiSelections']
  })
  if (r.canceled) return []
  return Promise.all(r.filePaths.map(async (p) => {
    const ext = extname(p).toLowerCase()
    const buf = await readFile(p)
    return { name: basename(p, ext), dataUrl: `data:${AUDIO_MIME[ext] ?? 'application/octet-stream'};base64,${buf.toString('base64')}` }
  }))
})

const FONT_MIME: Record<string, string> = { '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2' }
ipcMain.handle('font:import', async () => {
  const r = await dialog.showOpenDialog(win!, { filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }], properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return null
  const p = r.filePaths[0]
  const ext = extname(p).toLowerCase()
  return { name: basename(p, ext), dataUrl: `data:${FONT_MIME[ext]};base64,${(await readFile(p)).toString('base64')}` }
})
ipcMain.handle('shell:showItem', (_e, p: string) => shell.showItemInFolder(p))

// Preview audio should start the moment you press play.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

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
