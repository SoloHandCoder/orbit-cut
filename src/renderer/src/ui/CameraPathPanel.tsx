import { useStore } from '../store'
import { addPointAt, createCamPath, insertPathPoint, movePathPoint, removePathPoint, setCamPath, useFeatures } from '../features'
import { pathLength, PATH_SHAPES, shapePoints, type PathShape } from '../core/camPath'
import { evaluateObject } from '../core/evaluate'
import { EASE_PRESETS } from '../core/presets'
import type { Ease, PathLook, SceneObject, Vec3 } from '../core/types'
import { freeViewPosition } from '../viewport/Viewport'
import { NumberField } from './NumberField'
import { Icon } from './icons'
import '../features.css'

const SPEEDS = ['Linear', 'Ease in-out', 'Ease in', 'Ease out', 'Smooth', 'Overshoot'] as const
const LOOKS: [PathLook, string, string][] = [
  ['target', 'An object', 'Keeps the chosen object in the middle of the frame'],
  ['ahead', 'Where it goes', 'Looks along the path, like a drone flying forward'],
  ['keys', 'Looks at', 'Uses the Looks at values (and their keyframes)']
]
const sameEase = (a: Ease, b: Ease): boolean => Math.abs(a.x1 - b.x1) + Math.abs(a.y1 - b.y1) + Math.abs(a.x2 - b.x2) + Math.abs(a.y2 - b.y2) < 1e-4

/** Where a ready-made move should go: around the object the camera aims at, or what it looks at now. */
function moveCenter(cam: SceneObject): { center: Vec3; dist: number; height: number } {
  const s = useStore.getState()
  const r = evaluateObject(cam, s.time)
  const target = cam.camPath?.lookAtId ? s.project.objects.find((o) => o.id === cam.camPath!.lookAtId) : undefined
  const c: Vec3 = target ? (() => { const t = evaluateObject(target, s.time); return [t.px, t.py, t.pz] as Vec3 })() : [r.tx, r.ty, r.tz]
  const dist = Math.min(14, Math.max(3, Math.hypot(r.px - c[0], r.pz - c[2])))
  return { center: c, dist, height: Math.max(0.3, r.py - c[1]) }
}

/** Camera paths: draw a curve in the free view and the camera flies along it. */
export function CameraPathPanel({ obj }: { obj: SceneObject }): JSX.Element {
  const path = obj.camPath
  const objects = useStore((s) => s.project.objects)
  const duration = useStore((s) => s.project.duration)
  const view = useStore((s) => s.view)
  const active = useFeatures((s) => s.pathPoint)
  const showPath = useFeatures((s) => s.showPath)
  const beginEdit = useStore((s) => s.beginEdit)
  const targets = objects.filter((o) => o.id !== obj.id)

  const applyShape = (shape: PathShape): void => {
    if (!path) createCamPath()
    const cam = useStore.getState().project.objects.find((o) => o.id === obj.id)!
    const { center, dist, height } = moveCenter(cam)
    const { points, closed } = shapePoints(shape, center, dist, height)
    setCamPath((p) => (p ? { ...p, points, closed, enabled: true } : p), !!path)
    useFeatures.setState({ pathPoint: null })
  }

  if (!path) {
    return (
      <section className="feature-card" aria-label="Camera path">
        <header><span className="fc-icon path"><Icon name="orbit" size={14} /></span><strong>Camera path</strong></header>
        <p className="hint">Fly the camera along a smooth curve. Draw it in the free view, then drag its points around.</p>
        <div className="fc-row">
          <button className="accent" data-testid="add-path" onClick={createCamPath}><Icon name="plus" size={13} /> Draw a camera path</button>
        </div>
        <div className="prop-group">
          <label>Or start from a move</label>
          <div className="fc-chips">
            {(Object.keys(PATH_SHAPES) as PathShape[]).map((k) => <button key={k} className="fc-chip" onClick={() => applyShape(k)}>{PATH_SHAPES[k]}</button>)}
          </div>
        </div>
      </section>
    )
  }

  const set = (patch: Partial<typeof path>, history = true): void => setCamPath((p) => (p ? { ...p, ...patch } : p), history)
  return (
    <section className="feature-card" aria-label="Camera path">
      <header>
        <span className="fc-icon path"><Icon name="orbit" size={14} /></span>
        <strong>Camera path</strong>
        <label className="check" title="Turn the path off to use the camera's keyframes again">
          <input type="checkbox" aria-label="Fly along the path" checked={path.enabled} onChange={(e) => set({ enabled: e.target.checked })} /> On
        </label>
        <button className="icon-btn small ghost danger" title="Remove the path" aria-label="Remove the path" onClick={() => setCamPath(() => undefined)}><Icon name="trash" size={13} /></button>
      </header>
      <div className="fc-grid">
        <label>Flies from</label>
        <div className="fc-row">
          <NumberField value={path.start} step={0.1} digits={2} min={0} max={Math.max(0, path.end - 0.1)} onBegin={beginEdit} onChange={(v, f) => set({ start: v }, f)} />
          <span className="muted">to</span>
          <NumberField value={path.end} step={0.1} digits={2} min={path.start + 0.1} onBegin={beginEdit} onChange={(v, f) => set({ end: v }, f)} />
          <span className="muted">s</span>
          {(path.start !== 0 || Math.abs(path.end - duration) > 1e-3) && <button className="link-btn" onClick={() => set({ start: 0, end: duration })}>Whole video</button>}
        </div>
        <label>Speed</label>
        <div className="fc-chips" role="radiogroup" aria-label="Speed along the path">
          {SPEEDS.map((k) => (
            <button key={k} role="radio" aria-checked={sameEase(path.ease, EASE_PRESETS[k])} className={`fc-chip ${sameEase(path.ease, EASE_PRESETS[k]) ? 'on' : ''}`} onClick={() => set({ ease: { ...EASE_PRESETS[k] } })}>{k === 'Linear' ? 'Even' : k}</button>
          ))}
        </div>
        <label>Looks at</label>
        <div className="seg small" role="radiogroup" aria-label="Where the camera looks">
          {LOOKS.map(([k, label, tip]) => <button key={k} role="radio" aria-checked={path.look === k} title={tip} className={path.look === k ? 'on' : ''} onClick={() => set({ look: k })}>{label}</button>)}
        </div>
        {path.look === 'target' && (
          <>
            <label>Object</label>
            <select aria-label="Object to look at" value={path.lookAtId ?? ''} onChange={(e) => set({ lookAtId: e.target.value || null })}>
              <option value="">Choose…</option>
              {targets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </>
        )}
        <label>Loop</label>
        <label className="check"><input type="checkbox" checked={!!path.closed} onChange={(e) => set({ closed: e.target.checked })} /> Come back to the start</label>
      </div>

      <div className="prop-group">
        <label>Points <span className="muted small">({path.points.length}, {pathLength(path).toFixed(1)} units long)</span></label>
        <ol className="fc-points" aria-label="Path points">
          {path.points.map((p, i) => (
            <li key={i} className={active === i ? 'on' : ''}>
              <span className="fc-n">{i + 1}</span>
              <span className="fc-xyz" role="button" tabIndex={0} title="Select to drag it in the free view" onClick={() => {
                useFeatures.setState({ pathPoint: active === i ? null : i })
                if (view !== 'free') useStore.getState().set({ view: 'free' })
              }}>{p.map((v) => v.toFixed(1)).join(', ')}</span>
              {active === i && (
                <span className="fc-edit" aria-label={`Point ${i + 1} position`}>
                  {[0, 1, 2].map((k) => (
                    <NumberField key={k} value={p[k]} step={0.1} digits={2} onBegin={beginEdit} onChange={(v, f) => movePathPoint(i, p.map((q, j) => (j === k ? v : q)) as Vec3, f)} />
                  ))}
                </span>
              )}
              <button className="icon-btn small ghost" title="Add a point after this one" aria-label={`Add a point after point ${i + 1}`} onClick={() => insertPathPoint(i)}><Icon name="plus" size={11} /></button>
              <button className="icon-btn small ghost" title="Remove this point" aria-label={`Remove point ${i + 1}`} disabled={path.points.length <= 2} onClick={() => removePathPoint(i)}><Icon name="close" size={11} /></button>
            </li>
          ))}
        </ol>
        <div className="fc-row">
          <button onClick={() => insertPathPoint(null)}><Icon name="plus" size={13} /> Add point</button>
          <button title="Fly the free view somewhere (hold the right mouse button and use WASD), then add that spot to the path" onClick={() => addPointAt(freeViewPosition())}><Icon name="camera" size={13} /> Add the free view's spot</button>
        </div>
      </div>
      <div className="prop-group">
        <label>Replace with a move</label>
        <div className="fc-chips">
          {(Object.keys(PATH_SHAPES) as PathShape[]).map((k) => <button key={k} className="fc-chip" onClick={() => applyShape(k)}>{PATH_SHAPES[k]}</button>)}
        </div>
      </div>
      <label className="check"><input type="checkbox" checked={showPath} onChange={(e) => useFeatures.setState({ showPath: e.target.checked })} /> Show the path when the camera isn't selected</label>
      <p className="hint">{view === 'camera' ? 'Switch to the free view to see the path and drag its points.' : 'Click a point on the path in the 3D view to drag it. The yellow dot is where the camera is now.'}</p>
    </section>
  )
}
