import { app, BrowserWindow, clipboard, dialog, ipcMain, net, screen, shell } from 'electron'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'fs/promises'
import { cpus, freemem, tmpdir, totalmem } from 'os'
import { existsSync, readFileSync } from 'fs'
import { basename, extname, join } from 'path'
import { audibleClips, buildAudioFilter, type MixInput } from '../renderer/src/core/audioMix'
import type { AudioClip } from '../renderer/src/core/types'
import { Encoder, HW_CODECS, probeCodec, type Codec } from './ffmpeg'
import { FORMATS, type ExportFormat } from '../renderer/src/core/exportFormats'
import { setupUpdater } from './updater'
import { addRecent, flushSettings, getSettings, setupSettingsIpc, updateSettings } from './settings'
import { clearRecovery, setupRecoveryIpc } from './recovery'

let win: BrowserWindow | null = null
let scriptWin: BrowserWindow | null = null
let encoder: Encoder | null = null
let exportTmp: string | null = null
let mainDirty = false
let forceClose = false

// Tests run with their own settings folder so they never touch a real install's.
if (process.env.ORBIT_USER_DATA) app.setPath('userData', process.env.ORBIT_USER_DATA)

setupSettingsIpc()
setupRecoveryIpc()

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

/** Saved window position, if it still lands on a connected screen. */
function savedBounds(): { x?: number; y?: number; width: number; height: number; maximized: boolean } {
  const w = getSettings().window
  const fallback = { width: 1500, height: 920, maximized: false }
  if (!w) return fallback
  if (w.x === undefined || w.y === undefined) return { width: w.width, height: w.height, maximized: w.maximized }
  const visible = screen.getAllDisplays().some(({ workArea: a }) =>
    w.x! < a.x + a.width - 80 && w.x! + w.width > a.x + 80 && w.y! >= a.y - 10 && w.y! < a.y + a.height - 80)
  return visible ? w : { width: w.width, height: w.height, maximized: w.maximized }
}

function rememberBounds(w: BrowserWindow): void {
  const maximized = w.isMaximized()
  const b = maximized ? w.getNormalBounds() : w.getBounds()
  updateSettings({ window: { ...b, maximized } })
}

function createWindow(): void {
  const b = savedBounds()
  win = new BrowserWindow({
    x: b.x, y: b.y, width: b.width, height: b.height, minWidth: 1000, minHeight: 640, show: false,
    backgroundColor: '#0b0c14', title: 'Orbit Cut', autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false }
  })
  win.on('ready-to-show', () => {
    if (b.maximized) win?.maximize()
    win?.show()
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
  loadRenderer(win)
  win.on('close', (e) => {
    if (!win) return
    rememberBounds(win)
    if (forceClose || !mainDirty) return
    e.preventDefault()
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Save', "Don't save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      title: 'Orbit Cut',
      message: 'Save changes before closing?',
      detail: 'Your changes will be lost if you don\'t save them.'
    })
    if (choice === 0) win.webContents.send('app:saveThenClose')
    else if (choice === 1) {
      forceClose = true
      clearRecovery().finally(() => win?.close())
    }
  })
  win.on('closed', () => {
    win = null
    scriptWin?.close()
  })
  setupUpdater(win)
}

/** Asked before replacing unsaved work with another project. */
ipcMain.handle('app:confirmDiscard', async (_e, name: string): Promise<'save' | 'discard' | 'cancel'> => {
  if (!win) return 'cancel'
  const { response } = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['Save', "Don't save", 'Cancel'], defaultId: 0, cancelId: 2, noLink: true,
    title: 'Orbit Cut', message: `Save changes to "${name}"?`, detail: 'Your changes will be lost if you don\'t save them.'
  })
  return (['save', 'discard', 'cancel'] as const)[response] ?? 'cancel'
})

ipcMain.on('app:dirty', (_e, dirty: boolean) => {
  mainDirty = dirty
})
ipcMain.handle('app:closeNow', () => {
  forceClose = true
  win?.close()
})

/** In development Electron reports its own version, so read ours from package.json. */
const appVersion = (): string => {
  if (app.isPackaged) return app.getVersion()
  try {
    return JSON.parse(readFileSync(join(__dirname, '../../package.json'), 'utf8')).version
  } catch {
    return app.getVersion()
  }
}
ipcMain.handle('app:version', () => appVersion())
ipcMain.handle('app:initialFile', async () => {
  const f = initialFile()
  if (!f) return null
  try {
    const json = await readFile(f, 'utf8')
    addRecent(f, basename(f, extname(f)))
    return { path: f, json }
  } catch {
    return null
  }
})

ipcMain.handle('project:openPath', async (_e, path: string) => {
  try {
    const json = await readFile(path, 'utf8')
    addRecent(path, basename(path, extname(path)))
    return { path, json }
  } catch {
    return null
  }
})

ipcMain.handle('project:open', async () => {
  const r = await dialog.showOpenDialog(win!, { filters: [{ name: 'Orbit Cut project', extensions: ['orbit'] }], properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return null
  const path = r.filePaths[0]
  const json = await readFile(path, 'utf8')
  addRecent(path, basename(path, extname(path)))
  return { path, json }
})

ipcMain.handle('project:save', async (_e, a: { path?: string | null; json: string; name: string }) => {
  let path = a.path
  if (!path) {
    const r = await dialog.showSaveDialog(win!, { defaultPath: `${a.name || 'Untitled'}.orbit`, filters: [{ name: 'Orbit Cut project', extensions: ['orbit'] }] })
    if (r.canceled || !r.filePath) return null
    path = r.filePath
  }
  await writeFile(path + '.tmp', a.json, 'utf8')
  await rename(path + '.tmp', path)
  addRecent(path, basename(path, extname(path)))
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

/** Hardware encoders that work here, found once (a test encode for each takes a moment). */
let encodersFound: Promise<{ nvidia: boolean; intel: boolean; amd: boolean }> | null = null
function findEncoders(): Promise<{ nvidia: boolean; intel: boolean; amd: boolean }> {
  encodersFound ??= (async () => {
    // Apple and Linux builds of ffmpeg-static don't ship these, so skip the test there.
    if (process.platform !== 'win32' && !process.env.ORBIT_PROBE_HW) return { nvidia: false, intel: false, amd: false }
    const [nvidia, intel, amd] = await Promise.all([probeCodec('h264_nvenc'), probeCodec('h264_qsv'), probeCodec('h264_amf')])
    return { nvidia, intel, amd }
  })()
  return encodersFound
}
ipcMain.handle('export:encoders', () => findEncoders())

/** The encoder to use for the setting: a chosen one if it works, else the first that works for Automatic, else the CPU. */
async function pickCodec(): Promise<{ codec: Codec; fellBack: boolean }> {
  const want = getSettings().videoEncoder
  if (want === 'cpu') return { codec: 'libx264', fellBack: false }
  const have = await findEncoders()
  if (want === 'auto') {
    for (const k of ['nvidia', 'amd', 'intel'] as const) if (have[k]) return { codec: HW_CODECS[k], fellBack: false }
    return { codec: 'libx264', fellBack: false }
  }
  return have[want] ? { codec: HW_CODECS[want], fellBack: false } : { codec: 'libx264', fellBack: true }
}

ipcMain.handle('app:gpuState', () => ({ hardware: app.isHardwareAccelerationEnabled?.() ?? getSettings().hardwareAcceleration, status: app.getGPUFeatureStatus() as unknown as Record<string, string> }))
ipcMain.on('app:relaunch', () => {
  app.relaunch()
  win?.close()
})
ipcMain.handle('dialog:chooseFolder', async () => {
  const r = await dialog.showOpenDialog(win!, { properties: ['openDirectory', 'createDirectory'] })
  return r.canceled ? null : r.filePaths[0] ?? null
})

ipcMain.handle('export:choosePath', async (_e, name: string, format: ExportFormat = 'mp4') => {
  const folder = getSettings().exportFolder
  const info = FORMATS[format] ?? FORMATS.mp4
  // `name` already carries its extension when a format is given (see suggestedName).
  const file = format === 'mp4' && !/\.mp4$/i.test(name) ? `${name || 'orbit-cut'}.mp4` : name || 'orbit-cut'
  const filters = info.ext ? [{ name: info.filterName, extensions: [info.ext] }] : []
  const r = await dialog.showSaveDialog(win!, {
    title: format === 'png' ? 'Name the folder for the pictures' : undefined,
    defaultPath: folder ? join(folder, file) : file, filters
  })
  if (r.canceled || !r.filePath) return null
  let p = r.filePath
  if (info.ext && extname(p).toLowerCase() !== `.${info.ext}`) p += `.${info.ext}`
  return p
})

/** A PNG export writes into a new folder of its own, so stopping it can safely delete everything in it. */
async function freshFolder(p: string): Promise<string> {
  let dir = p, n = 2
  while (existsSync(dir)) dir = `${p} (${n++})`
  await mkdir(dir, { recursive: true })
  return dir
}
interface ExportAudio { duration: number; clips: AudioClip[]; sounds: { id: string; dataUrl: string }[] }
ipcMain.handle('export:start', async (_e, o: { path: string; width: number; height: number; fps: number; quality: 'high' | 'standard'; audio?: ExportAudio; format?: ExportFormat; transparent?: boolean }): Promise<string> => {
  encoder?.cancel()
  await cleanupExportTmp()
  const format: ExportFormat = o.format && FORMATS[o.format] ? o.format : 'mp4'
  if (format === 'png') o = { ...o, path: await freshFolder(o.path) }
  if (!FORMATS[format].audio) o = { ...o, audio: undefined }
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
  const { codec, fellBack } = format === 'mp4' ? await pickCodec() : { codec: 'libx264' as Codec, fellBack: false }
  encoder = new Encoder({ ...o, audio, codec, format, transparent: !!o.transparent })
  exportPath = o.path
  exportIsFolder = format === 'png'
  exportCodec = { codec: format === 'mp4' ? codec : FORMAT_CODEC[format], fellBack }
  systemCpu()
  return o.path
})
let exportIsFolder = false
const FORMAT_CODEC: Record<ExportFormat, string> = { mp4: 'libx264', draft: 'libx264-fast', gif: 'gif', png: 'png', webm: 'libvpx-vp9', mov: 'prores_ks' }
/** Bytes of a file, or of every file in a folder (PNG exports). */
async function sizeOf(p: string, folder: boolean): Promise<number> {
  if (!folder) return stat(p).then((x) => x.size, () => 0)
  const names = await readdir(p).catch(() => [] as string[])
  const sizes = await Promise.all(names.map((n) => stat(join(p, n)).then((x) => x.size, () => 0)))
  return sizes.reduce((a, b) => a + b, 0)
}
/** Whole-computer CPU use since the last call, 0..1. */
let lastCpu = cpus().map((c) => c.times)
function systemCpu(): number {
  const now = cpus().map((c) => c.times)
  let busy = 0, all = 0
  now.forEach((t, i) => {
    const p = lastCpu[i] ?? t
    const total = t.user + t.nice + t.sys + t.idle + t.irq - (p.user + p.nice + p.sys + p.idle + p.irq)
    all += total
    busy += total - (t.idle - p.idle)
  })
  lastCpu = now
  return all > 0 ? Math.min(1, Math.max(0, busy / all)) : 0
}
let exportPath: string | null = null
let exportCodec: { codec: string; fellBack: boolean } | null = null
ipcMain.handle('export:stats', async () => {
  const metrics = app.getAppMetrics()
  // Chromium reports CPU per process with 100 = one core fully busy.
  const appCpu = metrics.reduce((n, m) => n + (m.cpu?.percentCPUUsage ?? 0), 0) / 100 / Math.max(1, cpus().length)
  const appMemory = metrics.reduce((n, m) => n + (m.memory?.workingSetSize ?? 0), 0) * 1024
  let fileBytes = 0
  if (exportPath) fileBytes = await sizeOf(exportPath, exportIsFolder)
  return {
    cpu: systemCpu(),
    cores: cpus().length,
    appCpu: Math.min(1, appCpu),
    appMemory,
    memUsed: totalmem() - freemem(),
    memTotal: totalmem(),
    encoder: encoder?.progress ?? null,
    codec: exportCodec,
    fileBytes
  }
})

ipcMain.handle('export:frame', async (_e, frame: Uint8Array) => {
  if (!encoder) throw new Error('Export not started')
  await encoder.write(frame)
})
ipcMain.handle('export:finish', async (): Promise<number> => {
  const e = encoder
  encoder = null
  try {
    await e?.finish()
  } finally {
    await cleanupExportTmp()
  }
  // The finished file's real size: the MP4 index is only written when ffmpeg closes it.
  return exportPath ? sizeOf(exportPath, exportIsFolder) : 0
})
ipcMain.handle('export:cancel', async () => {
  encoder?.cancel()
  encoder = null
  setTimeout(() => cleanupExportTmp(), 800)
})

/** Downloads a picture from a link someone copied, so it can be pasted without saving it first. */
ipcMain.handle('net:fetchImage', async (_e, url: string): Promise<{ name: string; dataUrl: string } | null> => {
  if (!/^https?:\/\/\S+$/i.test(url)) return null
  try {
    const res = await net.fetch(url)
    const type = (res.headers.get('content-type') ?? '').split(';')[0].trim()
    if (!res.ok || !type.startsWith('image/')) return null
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > 60 * 1024 * 1024) return null
    const file = decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '').replace(/\.[a-z0-9]+$/i, '')
    return { name: file.slice(0, 60) || 'Pasted picture', dataUrl: `data:${type};base64,${buf.toString('base64')}` }
  } catch {
    return null
  }
})
/** Copying an object in Orbit Cut replaces what's on the system clipboard, so Ctrl+V pastes the object, not an old picture. */
ipcMain.handle('clipboard:writeText', (_e, text: string) => clipboard.writeText(text))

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

const MODEL_MIME: Record<string, string> = { '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.obj': 'model/obj' }
const VIDEO_MIME: Record<string, string> = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska' }
/** Opens files of one kind and returns them as data URLs (they are saved inside the project). */
const importAs = (name: string, mime: Record<string, string>) => async (): Promise<{ name: string; dataUrl: string }[]> => {
  const r = await dialog.showOpenDialog(win!, { filters: [{ name, extensions: Object.keys(mime).map((e) => e.slice(1)) }], properties: ['openFile', 'multiSelections'] })
  if (r.canceled) return []
  return Promise.all(r.filePaths.map(async (p) => {
    const ext = extname(p).toLowerCase()
    return { name: basename(p, ext), dataUrl: `data:${mime[ext] ?? 'application/octet-stream'};base64,${(await readFile(p)).toString('base64')}` }
  }))
}
ipcMain.handle('models:import', importAs('3D models', MODEL_MIME))
ipcMain.handle('videos:import', importAs('Videos', VIDEO_MIME))

const FONT_MIME: Record<string, string> = { '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2' }
ipcMain.handle('font:import', async () => {
  const r = await dialog.showOpenDialog(win!, { filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }], properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return null
  const p = r.filePaths[0]
  const ext = extname(p).toLowerCase()
  return { name: basename(p, ext), dataUrl: `data:${FONT_MIME[ext]};base64,${(await readFile(p)).toString('base64')}` }
})
ipcMain.handle('shell:showItem', (_e, p: string) => shell.showItemInFolder(p))

// Software drawing, for graphics drivers that misbehave. Has to be set before the app is ready.
if (!getSettings().hardwareAcceleration) app.disableHardwareAcceleration()

// Preview audio should start the moment you press play.
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()
else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
    // Double-clicking a .orbit file while the app is open opens it here.
    const f = argv.slice(1).find((a) => a.toLowerCase().endsWith('.orbit'))
    if (f) win.webContents.send('app:openFile', f)
  })
  app.whenReady().then(createWindow)
  app.on('window-all-closed', () => {
    encoder?.cancel()
    flushSettings().finally(() => app.quit())
  })
}
