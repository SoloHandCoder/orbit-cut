/** Types passed between the main process and the windows. */
export interface UpdateState {
  status: 'idle' | 'dev' | 'checking' | 'available' | 'none' | 'downloading' | 'ready' | 'error'
  version?: string
  percent?: number
  message?: string
}

export interface RecoveryMeta { name: string; path: string | null; savedAt: number }
