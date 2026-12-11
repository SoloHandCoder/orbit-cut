/** Types passed between the main process and the windows. */
export interface UpdateState {
  status: 'idle' | 'dev' | 'checking' | 'available' | 'none' | 'downloading' | 'ready' | 'error'
  version?: string
  percent?: number
  message?: string
}

export interface RecoveryMeta { name: string; path: string | null; savedAt: number }

/** Live numbers shown while exporting. Fractions are 0..1, sizes in bytes. */
export interface ExportStats {
  cpu: number
  cores: number
  appCpu: number
  appMemory: number
  memUsed: number
  memTotal: number
  encoder: { frames: number; fps: number; bytes: number; kbps: number; speed: number } | null
  /** The encoder in use, and whether the chosen one didn't work so the CPU took over. */
  codec: { codec: string; fellBack: boolean } | null
  fileBytes: number
}
