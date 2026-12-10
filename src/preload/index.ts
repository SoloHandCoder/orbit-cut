import { contextBridge, ipcRenderer } from 'electron'

export type RelayMsg = { type: string; [k: string]: unknown }

const api = {
  version: (): Promise<string> => ipcRenderer.invoke('app:version'),
  initialFile: (): Promise<{ path: string; json: string } | null> => ipcRenderer.invoke('app:initialFile'),
  openProject: (): Promise<{ path: string; json: string } | null> => ipcRenderer.invoke('project:open'),
  saveProject: (a: { path?: string | null; json: string; name: string }): Promise<string | null> => ipcRenderer.invoke('project:save', a),
  importImages: (): Promise<{ name: string; dataUrl: string }[]> => ipcRenderer.invoke('images:import'),
  exportChoosePath: (name: string): Promise<string | null> => ipcRenderer.invoke('export:choosePath', name),
  exportStart: (o: {
    path: string; width: number; height: number; fps: number; quality: 'high' | 'standard'
    audio?: { duration: number; clips: unknown[]; sounds: { id: string; dataUrl: string }[] }
  }): Promise<void> => ipcRenderer.invoke('export:start', o),
  importAudio: (): Promise<{ name: string; dataUrl: string }[]> => ipcRenderer.invoke('audio:import'),
  importFont: (): Promise<{ name: string; dataUrl: string } | null> => ipcRenderer.invoke('font:import'),
  exportFrame: (frame: Uint8Array): Promise<void> => ipcRenderer.invoke('export:frame', frame),
  exportFinish: (): Promise<void> => ipcRenderer.invoke('export:finish'),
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
  checkUpdate: (): Promise<string> => ipcRenderer.invoke('update:check'),
  installUpdate: (): Promise<void> => ipcRenderer.invoke('update:install'),
  onUpdate: (cb: (s: { status: string; info?: Record<string, unknown> }) => void): (() => void) => {
    const h = (_: unknown, s: { status: string; info?: Record<string, unknown> }): void => cb(s)
    ipcRenderer.on('update:status', h)
    return () => ipcRenderer.removeListener('update:status', h)
  }
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
