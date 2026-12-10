import { useRef, useState } from 'react'
import { useStore } from '../store'
import { useSettings } from '../appSettings'
import { exportSize, renderFrames, RESOLUTIONS, type ResolutionKey } from '../viewport/exporter'
import type { Aspect } from '../core/types'

type Phase = { kind: 'setup' } | { kind: 'running'; done: number; total: number; started: number } | { kind: 'done'; path: string; secs: number } | { kind: 'error'; message: string }

export function ExportDialog({ onClose }: { onClose: () => void }): JSX.Element {
  const project = useStore((s) => s.project)
  const edit = useStore((s) => s.edit)
  const settings = useSettings((s) => s.settings)
  const updateSettings = useSettings((s) => s.update)
  const [res, setRes] = useState<ResolutionKey>(settings.exportRes)
  const [fps, setFps] = useState(settings.exportFps)
  const [quality, setQuality] = useState<'high' | 'standard'>(settings.exportQuality)
  const [phase, setPhase] = useState<Phase>({ kind: 'setup' })
  const stop = useRef(false)
  const { width, height } = exportSize(project.aspect, res)
  const frames = Math.round(project.duration * fps)

  const run = async (): Promise<void> => {
    const path = await window.api.exportChoosePath(project.name)
    if (!path) return
    stop.current = false
    const prev = useStore.getState()
    const resume = { time: prev.time, playing: prev.playing }
    useStore.setState({ exporting: true, playing: false })
    await new Promise((r) => setTimeout(r, 120))
    const started = performance.now()
    try {
      const used = new Set(project.clips.map((c) => c.soundId))
      const audio = project.clips.length
        ? { duration: project.duration, clips: project.clips, sounds: Object.values(project.sounds).filter((x) => used.has(x.id)).map((x) => ({ id: x.id, dataUrl: x.dataUrl })) }
        : undefined
      await window.api.exportStart({ path, width, height, fps, quality, audio })
      setPhase({ kind: 'running', done: 0, total: frames, started })
      const ok = await renderFrames({
        width, height, fps, duration: project.duration,
        shouldStop: () => stop.current,
        onFrame: async (px, i, total) => {
          await window.api.exportFrame(px)
          if (i % 3 === 0 || i === total - 1) setPhase({ kind: 'running', done: i + 1, total, started })
        }
      })
      if (!ok) {
        await window.api.exportCancel()
        setPhase({ kind: 'setup' })
      } else {
        await window.api.exportFinish()
        setPhase({ kind: 'done', path, secs: (performance.now() - started) / 1000 })
        if (useSettings.getState().settings.revealAfterExport) window.api.showItem(path)
      }
    } catch (e) {
      await window.api.exportCancel().catch(() => {})
      setPhase({ kind: 'error', message: (e as Error).message })
    } finally {
      useStore.setState({ exporting: false, time: resume.time })
    }
  }

  const busy = phase.kind === 'running'
  return (
    <div className="modal-bg" onPointerDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="modal">
        <h2>Export MP4</h2>
        {phase.kind === 'setup' && (
          <>
            <div className="prop-group">
              <label>Shape</label>
              <div className="seg">
                {(['16:9', '9:16', '1:1'] as Aspect[]).map((a) => (
                  <button key={a} className={project.aspect === a ? 'on' : ''} onClick={() => edit((p) => ({ ...p, aspect: a }))}>
                    {a === '16:9' ? 'Wide 16:9' : a === '9:16' ? 'Tall 9:16' : 'Square 1:1'}
                  </button>
                ))}
              </div>
            </div>
            <div className="prop-group">
              <label>Resolution</label>
              <div className="seg">
                {(Object.keys(RESOLUTIONS) as ResolutionKey[]).map((r) => (
                  <button key={r} className={res === r ? 'on' : ''} onClick={() => setRes(r)}>{r}</button>
                ))}
              </div>
            </div>
            <div className="prop-group">
              <label>Frame rate</label>
              <div className="seg">
                {[24, 30, 60].map((f) => (
                  <button key={f} className={fps === f ? 'on' : ''} onClick={() => setFps(f)}>{f} fps</button>
                ))}
              </div>
            </div>
            <div className="prop-group">
              <label>Quality</label>
              <div className="seg">
                <button className={quality === 'high' ? 'on' : ''} onClick={() => setQuality('high')}>High</button>
                <button className={quality === 'standard' ? 'on' : ''} onClick={() => setQuality('standard')}>Smaller file</button>
              </div>
            </div>
            <p className="muted">
              {width}×{height}, {project.duration}s, {frames} frames{project.clips.some((c) => !c.muted) ? ', with audio' : ''}.
              Every frame is rendered in full, so the video never stutters.
            </p>
            <label className="check">
              <input type="checkbox" checked={settings.revealAfterExport} onChange={(e) => updateSettings({ revealAfterExport: e.target.checked })} />
              Open the folder when it's done
            </label>
            <div className="row buttons end">
              <button onClick={onClose}>Cancel</button>
              <button className="accent" onClick={run}>Export…</button>
            </div>
          </>
        )}
        {phase.kind === 'running' && (
          <>
            <div className="progress"><div style={{ width: `${(phase.done / phase.total) * 100}%` }} /></div>
            <p className="muted">
              Frame {phase.done} / {phase.total}
              {phase.done > 5 && ` · about ${Math.ceil(((performance.now() - phase.started) / phase.done) * (phase.total - phase.done) / 1000)}s left`}
            </p>
            <div className="row buttons end"><button onClick={() => (stop.current = true)}>Stop</button></div>
          </>
        )}
        {phase.kind === 'done' && (
          <>
            <p className="ok">Exported in {phase.secs.toFixed(1)}s</p>
            <p className="muted path">{phase.path}</p>
            <div className="row buttons end">
              <button onClick={() => window.api.showItem(phase.path)}>Show in folder</button>
              <button className="accent" onClick={onClose}>Done</button>
            </div>
          </>
        )}
        {phase.kind === 'error' && (
          <>
            <p className="error">Export failed</p>
            <pre className="err-box">{phase.message}</pre>
            <div className="row buttons end">
              <button onClick={() => setPhase({ kind: 'setup' })}>Back</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
