import { contextBridge, ipcRenderer, webFrame } from 'electron'
import type { Settings, SettingsPatch } from '../shared/settings'
import type { ExportStats, RecoveryMeta, UpdateState } from '../shared/ipc'

const listen = <T>(channel: string, cb: (v: T) => void): (() => void) => {
  const h = (_: unknown, v: T): void => cb(v)
  ipcRenderer.on(channel, h)
  return () => ipcRenderer.removeListener(channel, h)
}

export type RelayMsg = { type: string; [k: string]: unknown }

const api = {
  version: (): Promise<string> => ipcRenderer.invoke('app:version'),
  initialFile: (): Promise<{ path: string; json: string } | null> => ipcRenderer.invoke('app:initialFile'),
  openProject: (): Promise<{ path: string; json: string } | null> => ipcRenderer.invoke('project:open'),
  saveProject: (a: { path?: string | null; json: string; name: string }): Promise<string | null> => ipcRenderer.invoke('project:save', a),
  importImages: (): Promise<{ name: string; dataUrl: string }[]> => ipcRenderer.invoke('images:import'),
  /** Where to save an export. With a format, `name` should already end in its extension (a folder name for PNG frames). */
  exportChoosePath: (name: string, format?: 'mp4' | 'draft' | 'gif' | 'png' | 'webm' | 'mov'): Promise<string | null> => ipcRenderer.invoke('export:choosePath', name, format),
  /** Starts an export. Resolves to where it is really written (PNG frames get a new folder). */
  exportStart: (o: {
    path: string; width: number; height: number; fps: number; quality: 'high' | 'standard'
    audio?: { duration: number; clips: unknown[]; sounds: { id: string; dataUrl: string }[] }
    format?: 'mp4' | 'draft' | 'gif' | 'png' | 'webm' | 'mov'; transparent?: boolean
  }): Promise<string> => ipcRenderer.invoke('export:start', o),
  importAudio: (): Promise<{ name: string; dataUrl: string }[]> => ipcRenderer.invoke('audio:import'),
  importFont: (): Promise<{ name: string; dataUrl: string } | null> => ipcRenderer.invoke('font:import'),
  importModels: (): Promise<{ name: string; dataUrl: string }[]> => ipcRenderer.invoke('models:import'),
  importVideos: (): Promise<{ name: string; dataUrl: string }[]> => ipcRenderer.invoke('videos:import'),
  exportStats: (): Promise<ExportStats> => ipcRenderer.invoke('export:stats'),
  fetchImage: (url: string): Promise<{ name: string; dataUrl: string } | null> => ipcRenderer.invoke('net:fetchImage', url),
  clipboardWriteText: (text: string): Promise<void> => ipcRenderer.invoke('clipboard:writeText', text),
  exportFrame: (frame: Uint8Array): Promise<void> => ipcRenderer.invoke('export:frame', frame),
  exportFinish: (): Promise<number> => ipcRenderer.invoke('export:finish'),
  exportCancel: (): Promise<void> => ipcRenderer.invoke('export:cancel'),
  showItem: (p: string): Promise<void> => ipcRenderer.invoke('shell:showItem', p),
  openScripting: (): Promise<void> => ipcRenderer.invoke('scripting:open'),
  closeScripting: (): Promise<void> => ipcRenderer.invoke('scripting:close'),
  /** Main window -> scripting window. */
  toScripting: (msg: RelayMsg): void => ipcRenderer.send('relay:toScripting', msg),
  /** Scripting window -> main window. */
  toMain: (msg: RelayMsg): void => ipcRenderer.send('relay:toMain', msg),
  onRelay: (cb: (msg: RelayMsg) => void): (() => void) => {
    const h = (_: unknown, m: RelayMsg): void => cb(m)
    ipcRenderer.on('relay', h)
    return () => ipcRenderer.removeListener('relay', h)
  },
  checkUpdate: (): Promise<UpdateState> => ipcRenderer.invoke('update:check'),
  updateState: (): Promise<UpdateState> => ipcRenderer.invoke('update:state'),
  downloadUpdate: (): Promise<void> => ipcRenderer.invoke('update:download'),
  installUpdate: (): Promise<void> => ipcRenderer.invoke('update:install'),
  openReleases: (): Promise<void> => ipcRenderer.invoke('update:releases'),
  onUpdate: (cb: (s: UpdateState) => void): (() => void) => listen('update:status', cb),

  getSettings: (): Promise<Settings> => ipcRenderer.invoke('settings:get'),
  /** Interface size (1 = 100%). */
  setZoom: (f: number): void => webFrame.setZoomFactor(f),
  /** Which hardware video encoders work on this computer. */
  videoEncoders: (): Promise<{ nvidia: boolean; intel: boolean; amd: boolean }> => ipcRenderer.invoke('export:encoders'),
  /** Whether drawing uses the graphics card in this run (it changes after a restart). */
  gpuState: (): Promise<{ hardware: boolean; status: Record<string, string> }> => ipcRenderer.invoke('app:gpuState'),
  relaunch: (): void => ipcRenderer.send('app:relaunch'),
  chooseFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:chooseFolder'),
  setSettings: (patch: SettingsPatch): Promise<Settings> => ipcRenderer.invoke('settings:set', patch),
  onSettings: (cb: (s: Settings) => void): (() => void) => listen('settings:changed', cb),
  removeRecent: (path: string): Promise<Settings> => ipcRenderer.invoke('recent:remove', path),
  clearRecent: (): Promise<Settings> => ipcRenderer.invoke('recent:clear'),
  openPath: (path: string): Promise<{ path: string; json: string } | null> => ipcRenderer.invoke('project:openPath', path),
  onOpenFile: (cb: (path: string) => void): (() => void) => listen('app:openFile', cb),

  writeRecovery: (a: { json: string; name: string; path: string | null }): Promise<void> => ipcRenderer.invoke('recovery:write', a),
  peekRecovery: (): Promise<RecoveryMeta | null> => ipcRenderer.invoke('recovery:peek'),
  readRecovery: (): Promise<string | null> => ipcRenderer.invoke('recovery:read'),
  clearRecovery: (): Promise<void> => ipcRenderer.invoke('recovery:clear'),

  setDirty: (dirty: boolean): void => ipcRenderer.send('app:dirty', dirty),
  confirmDiscard: (name: string): Promise<'save' | 'discard' | 'cancel'> => ipcRenderer.invoke('app:confirmDiscard', name),
  onSaveThenClose: (cb: () => void): (() => void) => listen('app:saveThenClose', cb),
  closeNow: (): Promise<void> => ipcRenderer.invoke('app:closeNow')
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
