/** App settings, stored as JSON in the user's app-data folder. Shared by main and renderer. */
export type PreviewQuality = 'full' | 'balanced' | 'fast'
export type ExportRes = '720p' | '1080p' | '4K'

export interface RecentProject { path: string; name: string; openedAt: number }

export interface Settings {
  // Updates
  checkUpdatesOnStart: boolean
  autoDownloadUpdates: boolean
  lastUpdateCheck: number | null
  // General
  autosaveMinutes: number // 0 = off
  showWelcome: boolean
  recent: RecentProject[]
  // Editor
  showGrid: boolean
  moveSnap: number // world units, 0 = off
  rotateSnap: number // degrees, 0 = off
  keySnap: boolean // snap keyframe drags to whole frames
  defaultEase: string // preset name from core/presets
  autoKeyOnStart: boolean
  framingGuides: boolean // rule-of-thirds and safe area in camera view
  // Export
  exportRes: ExportRes
  exportFps: number
  exportQuality: 'high' | 'standard'
  revealAfterExport: boolean
  // Performance
  previewQuality: PreviewQuality
  // Window
  window?: { x?: number; y?: number; width: number; height: number; maximized: boolean }
}

export const DEFAULT_SETTINGS: Settings = {
  checkUpdatesOnStart: true,
  autoDownloadUpdates: true,
  lastUpdateCheck: null,
  autosaveMinutes: 2,
  showWelcome: true,
  recent: [],
  showGrid: true,
  moveSnap: 0,
  rotateSnap: 0,
  keySnap: true,
  defaultEase: 'Ease in-out',
  autoKeyOnStart: true,
  framingGuides: false,
  exportRes: '1080p',
  exportFps: 30,
  exportQuality: 'high',
  revealAfterExport: false,
  previewQuality: 'full'
}

export const MAX_RECENT = 8

const pick = <T>(v: unknown, ok: (x: unknown) => boolean, d: T): T => (ok(v) ? (v as T) : d)
const isBool = (x: unknown): boolean => typeof x === 'boolean'
const isNum = (x: unknown): boolean => typeof x === 'number' && Number.isFinite(x)
const oneOf = (...xs: unknown[]) => (x: unknown): boolean => xs.includes(x)

/** Merge stored JSON over the defaults, dropping anything malformed. */
export function normalizeSettings(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS
  const recent = Array.isArray(r.recent)
    ? (r.recent as RecentProject[]).filter((x) => x && typeof x.path === 'string' && typeof x.name === 'string').slice(0, MAX_RECENT)
    : []
  const w = r.window as Settings['window']
  return {
    checkUpdatesOnStart: pick(r.checkUpdatesOnStart, isBool, d.checkUpdatesOnStart),
    autoDownloadUpdates: pick(r.autoDownloadUpdates, isBool, d.autoDownloadUpdates),
    lastUpdateCheck: pick(r.lastUpdateCheck, isNum, null),
    autosaveMinutes: pick(r.autosaveMinutes, (x) => isNum(x) && (x as number) >= 0 && (x as number) <= 60, d.autosaveMinutes),
    showWelcome: pick(r.showWelcome, isBool, d.showWelcome),
    recent,
    showGrid: pick(r.showGrid, isBool, d.showGrid),
    moveSnap: pick(r.moveSnap, (x) => isNum(x) && (x as number) >= 0, d.moveSnap),
    rotateSnap: pick(r.rotateSnap, (x) => isNum(x) && (x as number) >= 0, d.rotateSnap),
    keySnap: pick(r.keySnap, isBool, d.keySnap),
    defaultEase: pick(r.defaultEase, (x) => typeof x === 'string', d.defaultEase),
    autoKeyOnStart: pick(r.autoKeyOnStart, isBool, d.autoKeyOnStart),
    framingGuides: pick(r.framingGuides, isBool, d.framingGuides),
    exportRes: pick(r.exportRes, oneOf('720p', '1080p', '4K'), d.exportRes),
    exportFps: pick(r.exportFps, oneOf(24, 30, 60), d.exportFps),
    exportQuality: pick(r.exportQuality, oneOf('high', 'standard'), d.exportQuality),
    revealAfterExport: pick(r.revealAfterExport, isBool, d.revealAfterExport),
    previewQuality: pick(r.previewQuality, oneOf('full', 'balanced', 'fast'), d.previewQuality),
    ...(w && isNum(w.width) && isNum(w.height) ? { window: { x: w.x, y: w.y, width: w.width, height: w.height, maximized: !!w.maximized } } : {})
  }
}

/** Put a project at the top of the recent list (deduped by path, case-insensitive on Windows-style paths). */
export function pushRecent(list: RecentProject[], entry: RecentProject): RecentProject[] {
  const key = (p: string): string => p.replace(/\\/g, '/').toLowerCase()
  return [entry, ...list.filter((x) => key(x.path) !== key(entry.path))].slice(0, MAX_RECENT)
}

/** Settings the user may change from the renderer (everything except bookkeeping fields). */
export type SettingsPatch = Partial<Omit<Settings, 'recent' | 'window' | 'lastUpdateCheck'>>
