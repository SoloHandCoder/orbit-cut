/** App settings, stored as JSON in the user's app-data folder. Shared by main and renderer. */
export type PreviewQuality = 'full' | 'balanced' | 'fast'
export type ExportRes = '720p' | '1080p' | '4K'

export type ThemeId = 'graphite' | 'midnight' | 'studio' | 'black' | 'dusk' | 'light' | 'paper'
export type VideoEncoder = 'auto' | 'cpu' | 'nvidia' | 'intel' | 'amd'
export type PanelId = 'files' | 'outliner' | 'inspector' | 'timeline' | 'scripting'
export type DockArea = 'left' | 'right' | 'bottom' | 'center'
/** Which panels sit in which area, in tab order. A panel not listed is closed. */
export interface Layout { left: PanelId[]; right: PanelId[]; bottom: PanelId[]; center: PanelId[]; leftWidth: number; rightWidth: number; bottomHeight: number }
export const DEFAULT_LAYOUT: Layout = { left: ['outliner', 'files'], right: ['inspector'], bottom: ['timeline'], center: [], leftWidth: 232, rightWidth: 312, bottomHeight: 340 }
export const PANEL_IDS: PanelId[] = ['files', 'outliner', 'inspector', 'timeline', 'scripting']

export interface ExportLearned { msPerMpx: number | null; bytesPerMpx: { high: number | null; standard: number | null } }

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
  /** Draw with the graphics card. Off means software drawing (slower, for broken drivers). Needs a restart. */
  hardwareAcceleration: boolean
  /** Which encoder makes the MP4. */
  videoEncoder: VideoEncoder
  showFps: boolean
  // Appearance
  theme: ThemeId
  accent: string
  uiScale: number
  reduceMotion: boolean
  // Editor, more
  flySpeed: number
  confirmDelete: boolean
  timelineFollow: boolean
  // Export, more
  exportFolder: string | null
  /** Speeds and sizes measured from past exports, for the estimates. */
  exportLearned: ExportLearned
  layout: Layout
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
  previewQuality: 'full',
  hardwareAcceleration: true,
  videoEncoder: 'auto',
  showFps: false,
  theme: 'graphite',
  accent: '#9d7bff',
  uiScale: 1,
  reduceMotion: false,
  flySpeed: 4,
  confirmDelete: false,
  timelineFollow: true,
  exportFolder: null,
  exportLearned: { msPerMpx: null, bytesPerMpx: { high: null, standard: null } },
  layout: DEFAULT_LAYOUT
}

const isHex = (x: unknown): boolean => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)

/** Keep a stored layout only if it is well formed; every panel at most once, the 3D view never covered. */
export function normalizeLayout(raw: unknown): Layout {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const seen = new Set<PanelId>()
  const list = (v: unknown): PanelId[] =>
    Array.isArray(v) ? (v as unknown[]).filter((x): x is PanelId => PANEL_IDS.includes(x as PanelId) && !seen.has(x as PanelId) && (seen.add(x as PanelId), true)) : []
  const left = list(r.left), right = list(r.right), bottom = list(r.bottom), center = list(r.center)
  if (!left.length && !right.length && !bottom.length && !center.length) return { ...DEFAULT_LAYOUT }
  // The timeline and properties are needed to work; put them back if they went missing.
  if (!seen.has('timeline')) bottom.push('timeline')
  if (!seen.has('inspector')) right.push('inspector')
  const size = (v: unknown, lo: number, hi: number, d: number): number => (isNum(v) ? Math.min(hi, Math.max(lo, v as number)) : d)
  return {
    left, right, bottom, center,
    leftWidth: size(r.leftWidth, 160, 520, DEFAULT_LAYOUT.leftWidth),
    rightWidth: size(r.rightWidth, 240, 620, DEFAULT_LAYOUT.rightWidth),
    bottomHeight: size(r.bottomHeight, 140, 720, DEFAULT_LAYOUT.bottomHeight)
  }
}

function normalizeLearned(raw: unknown): ExportLearned {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const pos = (x: unknown): number | null => (isNum(x) && (x as number) > 0 ? (x as number) : null)
  const b = (r.bytesPerMpx && typeof r.bytesPerMpx === 'object' ? r.bytesPerMpx : {}) as Record<string, unknown>
  return { msPerMpx: pos(r.msPerMpx), bytesPerMpx: { high: pos(b.high), standard: pos(b.standard) } }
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
    hardwareAcceleration: pick(r.hardwareAcceleration, isBool, d.hardwareAcceleration),
    videoEncoder: pick(r.videoEncoder, oneOf('auto', 'cpu', 'nvidia', 'intel', 'amd'), d.videoEncoder),
    showFps: pick(r.showFps, isBool, d.showFps),
    theme: pick(r.theme, oneOf('graphite', 'midnight', 'studio', 'black', 'dusk', 'light', 'paper'), d.theme),
    accent: pick(r.accent, isHex, d.accent),
    uiScale: pick(r.uiScale, (x) => isNum(x) && (x as number) >= 0.8 && (x as number) <= 1.5, d.uiScale),
    reduceMotion: pick(r.reduceMotion, isBool, d.reduceMotion),
    flySpeed: pick(r.flySpeed, (x) => isNum(x) && (x as number) > 0 && (x as number) <= 100, d.flySpeed),
    confirmDelete: pick(r.confirmDelete, isBool, d.confirmDelete),
    timelineFollow: pick(r.timelineFollow, isBool, d.timelineFollow),
    exportFolder: pick(r.exportFolder, (x) => typeof x === 'string' && (x as string).length > 0, null),
    exportLearned: normalizeLearned(r.exportLearned),
    layout: normalizeLayout(r.layout),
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
