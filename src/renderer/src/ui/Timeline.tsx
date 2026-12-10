import { useEffect, useRef, useState } from 'react'
import { useSettings } from '../appSettings'
import { useStore, type KeySel } from '../store'
import { PROP_LABELS, type AnimProp, type SceneObject } from '../core/types'
import { CurveEditor } from './CurveEditor'
import { Icon } from './icons'
import { AudioLanes } from './AudioLanes'
import { ClipPanel } from './ClipPanel'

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
  const lane = useRef<HTMLDivElement>(null)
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
    return () => el.removeEventListener('wheel', onWheel)
  }, [])
  const dur = project.duration
  const width = Math.max(dur * pps + 40, 300)

  const timeAt = (clientX: number): number => {
    const r = lane.current!.getBoundingClientRect()
    return Math.max(0, Math.min(dur, (clientX - r.left) / pps))
  }
  const snap = (t: number): number => Math.round(t * project.fps) / project.fps

  const scrub = (e: React.PointerEvent): void => {
    set({ playing: false })
    setTime(snap(timeAt(e.clientX)))
    const move = (m: PointerEvent): void => setTime(snap(timeAt(m.clientX)))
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
      let t = Math.max(0, Math.min(dur, t0 + (m.clientX - x0) / pps))
      // Snap to whole frames (setting; hold Alt to drag freely), and pull toward the playhead.
      if (useSettings.getState().settings.keySnap && !m.altKey) t = snap(t)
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

  const ticks: number[] = []
  const stepT = pps > 160 ? 0.25 : pps > 70 ? 0.5 : pps > 35 ? 1 : 2
  for (let t = 0; t <= dur + 1e-6; t += stepT) ticks.push(+t.toFixed(3))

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
          <span className="timecode">{fmt(time)} <span className="muted">/ {fmt(dur)}</span></span>
          <label className={`toggle ${autoKey ? 'on' : ''}`} title="When on, changing a value at a new time adds a keyframe automatically">
            <input type="checkbox" checked={autoKey} onChange={(e) => set({ autoKey: e.target.checked })} />
            <span className="rec" /> Auto-key
          </label>
          <div className="spacer" />
          <span className="muted">Zoom</span>
          <input type="range" min={20} max={400} value={pps} onChange={(e) => setPps(+e.target.value)} />
        </div>
        <div className="tl-scroll" ref={scroller}>
          <div className="tl-grid" style={{ width: LABEL_W + width }}>
            <div className="tl-ruler" style={{ paddingLeft: LABEL_W }}>
              <div className="tl-lane" ref={lane} style={{ width }} onPointerDown={scrub}>
                {ticks.map((t) => (
                  <div key={t} className={`tick ${Number.isInteger(t) ? 'major' : ''}`} style={{ left: t * pps }}>
                    {Number.isInteger(t) && <span>{t}s</span>}
                  </div>
                ))}
              </div>
            </div>
            {rows.map(({ obj, prop }) => {
              const isSel = obj.id === selectedId
              if (!prop) {
                const times = [...new Set(Object.values(obj.tracks).flatMap((ks) => ks!.map((k) => k.t)))].sort((a, b) => a - b)
                return (
                  <div key={obj.id} className={`tl-row obj ${isSel ? 'sel' : ''}`}>
                    <div className="tl-label" style={{ width: LABEL_W }} onClick={() => set({ selectedId: obj.id })}>
                      {obj.name}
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
            <AudioLanes pps={pps} labelW={LABEL_W} width={width} snap={snap} />
            <div className="playhead" style={{ left: LABEL_W + time * pps }} />
          </div>
        </div>
      </div>
      {selectedClipId ? <ClipPanel id={selectedClipId} /> : selectedKey ? <CurveEditor sel={selectedKey} /> : (
        <div className="curve-editor empty">
          <strong>Speed curve</strong>
          <p className="hint">Click the bar between two keyframes to shape how fast the move goes, like CapCut's curve. Select an object to see its keyframes.</p>
        </div>
      )}
    </div>
  )
}
