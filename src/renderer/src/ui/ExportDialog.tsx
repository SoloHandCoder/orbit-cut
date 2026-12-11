import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { useSettings } from '../appSettings'
import { exportSize, gpuName, renderFrames, RESOLUTIONS, type ResolutionKey } from '../viewport/exporter'
import type { ExportStats } from '../../../shared/ipc'
import { fmtBytes } from './files'
import { Icon } from './icons'
import type { Aspect } from '../core/types'

type Phase =
  | { kind: 'setup' }
  | { kind: 'running'; done: number; total: number; started: number }
  | { kind: 'done'; path: string; secs: number; summary: Summary }
  | { kind: 'error'; message: string }

/** Kept up while exporting, shown at the end. */
interface Summary { frames: number; bytes: number; avgCpu: number; peakMemory: number; width: number; height: number; fps: number }

const fmtClock = (secs: number): string => {
  const s = Math.max(0, Math.round(secs))
  return s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
const pct = (f: number): string => `${Math.round(f * 100)}%`

/** A labeled meter: one neutral fill, the number in words beside it. */
function Meter({ label, value, text, icon }: { label: string; value: number; text: string; icon: string }): JSX.Element {
  return (
    <div className="xs-meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-valuetext={text}>
      <span className="xs-label"><Icon name={icon} size={13} /> {label}</span>
      <span className="xs-value">{text}</span>
      <span className="xs-track"><span style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }} /></span>
    </div>
  )
}

/** Live resource use while exporting: speed, time, CPU, memory, the encoder and the file. */
function ExportDetails({ done, total, started, fps, stats, renderFps }: { done: number; total: number; started: number; fps: number; stats: ExportStats | null; renderFps: number }): JSX.Element {
  const elapsed = (performance.now() - started) / 1000
  const left = done > 5 && renderFps > 0 ? (total - done) / renderFps : null
  const enc = stats?.encoder
  const gpu = gpuName()
  return (
    <div className="export-details" aria-live="off">
      <div className="xs-grid">
        <div className="xs-stat"><span className="xs-label"><Icon name="clock" size={13} /> Time</span><span className="xs-big">{fmtClock(elapsed)}</span><span className="xs-sub">{left === null ? 'working out time left…' : `about ${fmtClock(left)} left`}</span></div>
        <div className="xs-stat"><span className="xs-label"><Icon name="gauge" size={13} /> Rendering</span><span className="xs-big">{renderFps ? renderFps.toFixed(1) : '–'}<small> frames/s</small></span><span className="xs-sub">{renderFps ? `${(renderFps / fps).toFixed(2)}× real time` : ' '}</span></div>
        <div className="xs-stat"><span className="xs-label"><Icon name="export" size={13} /> Encoding</span><span className="xs-big">{enc ? enc.fps.toFixed(1) : '–'}<small> frames/s</small></span><span className="xs-sub">{enc ? `${enc.frames} frames written${enc.kbps ? `, ${(enc.kbps / 1000).toFixed(1)} Mb/s` : ''}` : 'starting…'}</span></div>
        <div className="xs-stat"><span className="xs-label"><Icon name="file" size={13} /> File so far</span><span className="xs-big">{fmtBytes(Math.max(stats?.fileBytes ?? 0, enc?.bytes ?? 0))}</span><span className="xs-sub">{(enc?.frames ?? 0) >= 30 ? `about ${fmtBytes((Math.max(stats?.fileBytes ?? 0, enc?.bytes ?? 0) / (enc?.frames ?? 1)) * total)} at the end` : 'Size estimate soon'}</span></div>
      </div>
      {stats && (
        <>
          <Meter label="CPU, whole computer" icon="cpu" value={stats.cpu} text={`${pct(stats.cpu)} of ${stats.cores} cores`} />
          <Meter label="CPU, Orbit Cut" icon="cpu" value={stats.appCpu} text={pct(stats.appCpu)} />
          <Meter label="Memory, Orbit Cut" icon="memory" value={stats.appMemory / stats.memTotal} text={fmtBytes(stats.appMemory)} />
          <Meter label="Memory, whole computer" icon="memory" value={stats.memUsed / stats.memTotal} text={`${fmtBytes(stats.memUsed)} of ${fmtBytes(stats.memTotal)}`} />
        </>
      )}
      {gpu && <p className="xs-gpu"><Icon name="gauge" size={13} /> Rendering on <span title={gpu}>{gpu}</span></p>}
    </div>
  )
}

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
  const [stats, setStats] = useState<ExportStats | null>(null)
  const [renderFps, setRenderFps] = useState(0)
  /** Recent (time, frame) samples for the render speed, and running totals for the summary. */
  const samples = useRef<[number, number][]>([])
  const tally = useRef({ cpu: 0, n: 0, peakMemory: 0, bytes: 0 })
  const running = phase.kind === 'running'
  useEffect(() => {
    if (!running) return
    let alive = true
    const poll = async (): Promise<void> => {
      const st = await window.api.exportStats().catch(() => null)
      if (!alive || !st) return
      setStats(st)
      const t = tally.current
      t.cpu += st.cpu
      t.n++
      t.peakMemory = Math.max(t.peakMemory, st.appMemory)
      t.bytes = Math.max(t.bytes, st.fileBytes, st.encoder?.bytes ?? 0)
      const sm = samples.current
      if (sm.length > 1) {
        const [t0, f0] = sm[0], [t1, f1] = sm[sm.length - 1]
        if (t1 > t0) setRenderFps(((f1 - f0) / (t1 - t0)) * 1000)
      }
    }
    poll()
    const id = setInterval(poll, 700)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [running])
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
    samples.current = [[started, 0]]
    tally.current = { cpu: 0, n: 0, peakMemory: 0, bytes: 0 }
    setStats(null)
    setRenderFps(0)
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
          // Render speed over the last few seconds.
          const now = performance.now()
          const sm = samples.current
          sm.push([now, i + 1])
          while (sm.length > 2 && now - sm[0][0] > 3000) sm.shift()
          if (i % 3 === 0 || i === total - 1) setPhase({ kind: 'running', done: i + 1, total, started })
        }
      })
      if (!ok) {
        await window.api.exportCancel()
        setPhase({ kind: 'setup' })
      } else {
        const finalBytes = await window.api.exportFinish()
        const t = tally.current
        const secs = (performance.now() - started) / 1000
        setPhase({
          kind: 'done', path, secs,
          summary: { frames, bytes: finalBytes || t.bytes, avgCpu: t.n ? t.cpu / t.n : 0, peakMemory: t.peakMemory, width, height, fps }
        })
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
            {gpuName() && <p className="muted small">Renders on {gpuName()}. Each frame is {fmtBytes(width * height * 4)} before encoding.</p>}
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
            <p className="export-count">
              <span>Frame {phase.done} of {phase.total}</span>
              <span className="muted">{Math.floor((phase.done / phase.total) * 100)}%</span>
            </p>
            <ExportDetails done={phase.done} total={phase.total} started={phase.started} fps={fps} stats={stats} renderFps={renderFps} />
            <div className="row buttons end"><button onClick={() => (stop.current = true)}>Stop</button></div>
          </>
        )}
        {phase.kind === 'done' && (
          <>
            <p className="ok">Exported in {fmtClock(phase.secs)}</p>
            <p className="muted path">{phase.path}</p>
            <dl className="export-summary">
              <dt>Video</dt><dd>{phase.summary.width}×{phase.summary.height}, {phase.summary.fps} fps, {phase.summary.frames} frames</dd>
              <dt>File size</dt><dd>{phase.summary.bytes ? fmtBytes(phase.summary.bytes) : '–'}</dd>
              <dt>Average speed</dt><dd>{(phase.summary.frames / Math.max(0.001, phase.secs)).toFixed(1)} frames/s ({(phase.summary.frames / Math.max(0.001, phase.secs) / phase.summary.fps).toFixed(2)}× real time)</dd>
              <dt>Average CPU</dt><dd>{pct(phase.summary.avgCpu)} of the computer</dd>
              <dt>Most memory used</dt><dd>{phase.summary.peakMemory ? fmtBytes(phase.summary.peakMemory) : '–'} by Orbit Cut</dd>
            </dl>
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
