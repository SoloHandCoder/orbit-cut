import { useEffect, useMemo, useRef, useState } from 'react'
import { timelineBeats } from '../core/beats'
import { useSettings } from '../appSettings'
import { useStore, type KeySel } from '../store'
import { PROP_LABELS, type AnimProp, type SceneObject } from '../core/types'
import { CurveEditor } from './CurveEditor'
import { Icon, KIND_ICON } from './icons'
import { AudioLanes } from './AudioLanes'
import { ClipPanel } from './ClipPanel'
import { contentEnd, MAX_DURATION, rulerLabel, rulerSteps } from '../core/timeline'

const LABEL_W = 190

function fmt(t: number): string {
  const m = Math.floor(t / 60), s = t - m * 60
  return `${m}:${s.toFixed(2).padStart(5, '0')}`
}

export function Timeline(): JSX.Element {
  const project = useStore((s) => s.project)
  const time = useStore((s) => s.time)
  const playing = useStore((s) => s.playing)
  const autoKey = useStore((s) => s.autoKey)
  const selectedId = useStore((s) => s.selectedId)
  const selectedKey = useStore((s) => s.selectedKey)
  const selectedClipId = useStore((s) => s.selectedClipId)
  const { set, setTime, beginEdit, moveKey } = useStore.getState()
  const [pps, setPps] = useState(120)
  const [reach, setReach] = useState(0) // extra seconds revealed by scrolling right
  const [viewW, setViewW] = useState(1000)
  const lane = useRef<HTMLDivElement>(null)
  const hover = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Ctrl + scroll zooms the timeline (a native listener so it can stop the page zooming instead).
    const el = scroller.current
    if (!el) return
    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey) return
      e.preventDefault()
      setPps((v) => Math.max(20, Math.min(400, Math.round(v * (e.deltaY < 0 ? 1.15 : 1 / 1.15)))))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    // Scrolling near the right edge reveals more timeline, so it never runs out.
    const onScroll = (): void => {
      if (el.scrollLeft + el.clientWidth > el.scrollWidth - 120) setReach((r) => Math.min(MAX_DURATION, r + 10))
    }
    el.addEventListener('scroll', onScroll)
    const ro = new ResizeObserver(() => setViewW(el.clientWidth - LABEL_W))
    ro.observe(el)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [])

  // While playing, keep the playhead in view.
  useEffect(() => {
    const el = scroller.current
    if (!el || !playing || !useSettings.getState().settings.timelineFollow) return
    const x = time * pps
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - LABEL_W - 40) el.scrollLeft = Math.max(0, x - 40)
  }, [time, playing, pps])
  const dur = project.duration
  // Open-ended: always show past the video end and the last keyframe, plus whatever you've scrolled to.
  const viewEnd = Math.min(MAX_DURATION, Math.max(dur, contentEnd(project), time) + Math.max(10, viewW / pps) + reach)
  const width = viewEnd * pps

  const timeAt = (clientX: number): number => {
    const r = lane.current!.getBoundingClientRect()
    return Math.max(0, Math.min(viewEnd, (clientX - r.left) / pps))
  }
  const snapFrame = (t: number): number => Math.round(t * project.fps) / project.fps
  // Beats from the songs on the timeline: drawn on the ruler, and things snap to them (hold Alt to stop).
  const beats = useMemo(() => timelineBeats(project.clips, project.sounds), [project.clips, project.sounds])
  const nearBeat = (t: number, px = 7): number | null => {
    let lo = 0, hi = beats.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (beats[mid] < t) lo = mid + 1
      else hi = mid
    }
    let best: number | null = null
    for (const i of [lo - 1, lo]) {
      const b = beats[i]
      if (b !== undefined && Math.abs(b - t) * pps < px && (best === null || Math.abs(b - t) < Math.abs(best - t))) best = b
    }
    return best
  }
  const snap = (t: number, free = false): number => (free ? t : nearBeat(t) ?? snapFrame(t))

  const scrub = (e: React.PointerEvent): void => {
    set({ playing: false })
    setTime(e.altKey ? snapFrame(timeAt(e.clientX)) : snap(timeAt(e.clientX)))
    const move = (m: PointerEvent): void => setTime(m.altKey ? snapFrame(timeAt(m.clientX)) : snap(timeAt(m.clientX)))
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const dragKey = (sel: KeySel, t0: number) => (e: React.PointerEvent): void => {
    e.stopPropagation()
    set({ selectedKey: sel, selectedId: sel.objId, selectedClipId: null, playing: false })
    const x0 = e.clientX
    let moved = false
    const move = (m: PointerEvent): void => {
      if (!moved && Math.abs(m.clientX - x0) < 3) return
      if (!moved) {
        moved = true
        beginEdit()
      }
      let t = Math.max(0, Math.min(MAX_DURATION, t0 + (m.clientX - x0) / pps))
      // Snap to whole frames (setting; hold Alt to drag freely), and pull toward the playhead.
      if (!m.altKey) {
        const b = nearBeat(t)
        if (b !== null) t = b
        else if (useSettings.getState().settings.keySnap) t = snapFrame(t)
      }
      const head = useStore.getState().time
      if (!m.altKey && Math.abs(t - head) * pps < 6) t = head
      moveKey(sel, t)
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (!moved) setTime(t0)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const steps = rulerSteps(pps)
  const ticks: number[] = []
  for (let i = 0; i * steps.minor <= viewEnd + 1e-6; i++) ticks.push(+(i * steps.minor).toFixed(3))
  const isMajor = (t: number): boolean => Math.abs(t / steps.label - Math.round(t / steps.label)) < 1e-6

  const dragEnd = (e: React.PointerEvent): void => {
    e.stopPropagation()
    beginEdit()
    const move = (m: PointerEvent): void => {
      let t = timeAt(m.clientX)
      if (!m.altKey) t = snap(t)
      const end = contentEnd(useStore.getState().project)
      if (!m.altKey && end > 0 && Math.abs(t - end) * pps < 8) t = end
      useStore.getState().setDuration(t, false)
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const rows: { obj: SceneObject; prop?: AnimProp }[] = []
  for (const o of project.objects) {
    rows.push({ obj: o })
    if (o.id === selectedId) for (const p of Object.keys(o.tracks) as AnimProp[]) rows.push({ obj: o, prop: p })
  }

  useEffect(() => {
    if (selectedKey && !project.objects.find((o) => o.id === selectedKey.objId)?.tracks[selectedKey.prop]?.some((k) => k.id === selectedKey.keyId)) set({ selectedKey: null })
  }, [project, selectedKey, set])

  return (
    <div className="timeline-wrap">
      <div className="timeline">
        <div className="tl-controls">
          <button className="icon-btn" onClick={() => { set({ playing: false }); setTime(0) }} title="Back to start (Home)"><Icon name="start" /></button>
          <button className="icon-btn play" onClick={() => set({ playing: !playing })} title="Play or pause (Space)"><Icon name={playing ? 'pause' : 'play'} /></button>
          <span className={`timecode ${time > dur + 1e-6 ? 'past' : ''}`} title={time > dur + 1e-6 ? 'The playhead is past the end of the video' : undefined}>
            <span className="tc-now">{fmt(time)}</span> <span className="muted">/ {fmt(dur)}</span>
          </span>
          <label className={`toggle ${autoKey ? 'on' : ''}`} title="When on, changing a value at a new time adds a keyframe automatically">
            <input type="checkbox" checked={autoKey} onChange={(e) => set({ autoKey: e.target.checked })} />
            <span className="rec" /> Auto-key
          </label>
          <div className="spacer" />
          <button className="tb-btn" onClick={() => useStore.getState().fitDuration()} title="Make the video end where the last keyframe or clip ends">Fit length</button>
          <button className="tb-btn" onClick={() => setPps(Math.max(4, Math.min(400, (viewW - 60) / Math.max(1, Math.max(dur, contentEnd(project))))))} title="Zoom to show the whole video">Show all</button>
          <span className="tl-zoom" title="Zoom (or Ctrl + scroll on the timeline)">
            <Icon name="search" size={13} />
            <input type="range" min={4} max={400} value={pps} onChange={(e) => setPps(+e.target.value)} aria-label="Timeline zoom" />
          </span>
        </div>
        <div className="tl-scroll" ref={scroller}>
          <div className="tl-grid" style={{ width: LABEL_W + width }}>
            <div className="tl-ruler" style={{ paddingLeft: LABEL_W }}>
              <div
                className="tl-lane"
                ref={lane}
                style={{ width }}
                onPointerDown={scrub}
                onPointerMove={(e) => {
                  // A faint line and time under the pointer, so you can see where a click will land.
                  const h = hover.current
                  if (!h || (e.target as HTMLElement).closest('.end-marker')) return h && (h.style.opacity = '0')
                  const t = timeAt(e.clientX)
                  h.style.left = `${t * pps}px`
                  h.style.opacity = '1'
                  h.firstElementChild!.textContent = fmt(t)
                }}
                onPointerLeave={() => hover.current && (hover.current.style.opacity = '0')}
              >
                <div className="tl-hover" ref={hover} aria-hidden><span /></div>
                {ticks.map((t) => (
                  <div key={t} className={`tick ${isMajor(t) ? 'major' : ''}`} style={{ left: t * pps }}>
                    {isMajor(t) && <span>{rulerLabel(t)}</span>}
                  </div>
                ))}
                {beats.length > 1 && (beats[1] - beats[0]) * pps >= 5 && beats.map((b, i) => (
                  <div key={'b' + i} className={`beat-tick ${i % 4 === 0 ? 'down' : ''}`} style={{ left: b * pps }} />
                ))}
                <div
                  className="end-marker"
                  style={{ left: dur * pps }}
                  onPointerDown={dragEnd}
                  onDoubleClick={() => useStore.getState().fitDuration()}
                  title={`Video ends at ${rulerLabel(dur)}. Drag to change, double-click to fit to the last keyframe or clip.`}
                >
                  <span>End</span>
                </div>
              </div>
            </div>
            {rows.map(({ obj, prop }) => {
              const isSel = obj.id === selectedId
              if (!prop) {
                const times = [...new Set(Object.values(obj.tracks).flatMap((ks) => ks!.map((k) => k.t)))].sort((a, b) => a - b)
                return (
                  <div key={obj.id} className={`tl-row obj ${isSel ? 'sel' : ''}`}>
                    <div className="tl-label" style={{ width: LABEL_W }} onClick={() => set({ selectedId: obj.id })} title={obj.name}>
                      <Icon name={KIND_ICON[obj.kind]} size={13} className="tl-kind" />
                      <span className="tl-name">{obj.name}</span>
                      {times.length > 0 && <span className="tl-count" title={`${times.length} keyframe${times.length === 1 ? '' : 's'}`}>{times.length}</span>}
                    </div>
                    <div className="tl-lane" style={{ width }} onPointerDown={scrub}>
                      {times.length > 1 && <div className="span" style={{ left: times[0] * pps, width: (times[times.length - 1] - times[0]) * pps }} />}
                      {times.map((t) => <div key={t} className="diamond sum" style={{ left: t * pps }} />)}
                    </div>
                  </div>
                )
              }
              const keys = obj.tracks[prop] ?? []
              return (
                <div key={obj.id + prop} className="tl-row prop">
                  <div className="tl-label" style={{ width: LABEL_W }}>{PROP_LABELS[prop]}</div>
                  <div className="tl-lane" style={{ width }} onPointerDown={scrub}>
                    {keys.slice(0, -1).map((k, i) => {
                      const sel = selectedKey?.keyId === k.id
                      return (
                        <div
                          key={'s' + k.id}
                          className={`segment ${sel ? 'sel' : ''}`}
                          style={{ left: k.t * pps, width: (keys[i + 1].t - k.t) * pps }}
                          title="Click to edit the speed curve"
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            set({ selectedKey: { objId: obj.id, prop, keyId: k.id }, selectedClipId: null })
                          }}
                        >
                          <svg viewBox="0 0 20 10" preserveAspectRatio="none"><path d={`M0,10 C${k.ease.x1 * 20},${10 - k.ease.y1 * 10} ${k.ease.x2 * 20},${10 - k.ease.y2 * 10} 20,0`} /></svg>
                        </div>
                      )
                    })}
                    {keys.map((k) => (
                      <div
                        key={k.id}
                        className={`diamond ${selectedKey?.keyId === k.id ? 'sel' : ''}`}
                        style={{ left: k.t * pps }}
                        title={`${k.t.toFixed(2)}s = ${k.v.toFixed(2)} (drag to move)`}
                        onPointerDown={dragKey({ objId: obj.id, prop, keyId: k.id }, k.t)}
                      />
                    ))}
                  </div>
                </div>
              )
            })}
            {!project.objects.some((o) => Object.keys(o.tracks).length > 0) && (
              <div className="tl-row hint-row">
                <div className="tl-label" style={{ width: LABEL_W }} />
                <div className="tl-lane" style={{ width }}>
                  <span className="lane-hint"><Icon name="key" size={12} /> No keyframes yet. Click the diamond next to a value, or turn on Auto-key and change something.</span>
                </div>
              </div>
            )}
            <AudioLanes pps={pps} labelW={LABEL_W} width={width} snap={snapFrame} />
            <div className="past-end" style={{ left: LABEL_W + dur * pps }} aria-hidden />
            <div className="playhead" style={{ left: LABEL_W + time * pps }} />
          </div>
        </div>
      </div>
      {selectedClipId ? <ClipPanel id={selectedClipId} /> : selectedKey ? <CurveEditor sel={selectedKey} /> : (
        <div className="curve-editor empty">
          <div className="empty-state">
            <svg width="64" height="40" viewBox="0 0 64 40" aria-hidden className="empty-art">
              <path d="M4 34 C 26 34, 38 6, 60 6" fill="none" strokeWidth="2" />
              <rect x="0" y="30" width="8" height="8" rx="1.5" transform="rotate(45 4 34)" />
              <rect x="56" y="2" width="8" height="8" rx="1.5" transform="rotate(45 60 6)" />
            </svg>
            <strong>Speed curve</strong>
            <p className="hint">Click the bar between two keyframes to shape how fast the move goes, like CapCut's curve. Select an object to see its keyframes.</p>
          </div>
        </div>
      )}
    </div>
  )
}
