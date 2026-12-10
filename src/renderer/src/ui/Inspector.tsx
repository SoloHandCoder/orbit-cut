import { useStore } from '../store'
import { evaluateObject } from '../core/evaluate'
import { TIME_EPS } from '../core/tracks'
import { PROP_LABELS, type AnimProp, type Aspect, type SceneObject } from '../core/types'
import { NumberField } from './NumberField'
import { TransitionsPanel } from './TransitionsPanel'
import { BehaviorsPanel } from './BehaviorsPanel'

const GROUPS: { title: string; props: AnimProp[]; step: number; camera?: boolean; object?: boolean }[] = [
  { title: 'Position', props: ['px', 'py', 'pz'], step: 0.1 },
  { title: 'Rotation', props: ['rx', 'ry', 'rz'], step: 2, object: true },
  { title: 'Scale', props: ['sx', 'sy', 'sz'], step: 0.05, object: true },
  { title: 'Opacity', props: ['opacity'], step: 0.02, object: true },
  { title: 'Looks at', props: ['tx', 'ty', 'tz'], step: 0.1, camera: true },
  { title: 'Roll', props: ['rz'], step: 2, camera: true },
  { title: 'Zoom (field of view)', props: ['fov'], step: 1, camera: true }
]

function KeyButton({ obj, prop }: { obj: SceneObject; prop: AnimProp }): JSX.Element {
  const time = useStore((s) => s.time)
  const toggleKey = useStore((s) => s.toggleKey)
  const keys = obj.tracks[prop]
  const onKey = keys?.some((k) => Math.abs(k.t - Math.round(time * 1000) / 1000) < TIME_EPS)
  return (
    <button className={`key ${onKey ? 'on' : keys?.length ? 'anim' : ''}`} title={onKey ? 'Remove keyframe here' : 'Add keyframe here'} onClick={() => toggleKey(obj.id, prop)}>
      ◆
    </button>
  )
}

function ObjectInspector({ obj }: { obj: SceneObject }): JSX.Element {
  const time = useStore((s) => s.time)
  const cameraId = useStore((s) => s.project.cameraId)
  const objects = useStore((s) => s.project.objects)
  const { setProp, beginEdit, updateObject, removeSelected, duplicateSelected } = useStore.getState()
  const isCam = obj.id === cameraId
  const r = evaluateObject(obj, time)
  const lookAtTargets = objects.filter((o) => o.id !== obj.id)
  return (
    <>
      <div className="row">
        <input className="name-input" value={obj.name} onChange={(e) => updateObject(obj.id, (o) => ({ ...o, name: e.target.value }), false)} onKeyDown={(e) => e.stopPropagation()} />
      </div>
      {GROUPS.filter((g) => (isCam ? !g.object : !g.camera)).map((g) => (
        <div className="prop-group" key={g.title}>
          <label>{g.title}</label>
          <div className="prop-fields">
            {g.props.map((p) => (
              <div className="prop" key={p} title={PROP_LABELS[p]}>
                {g.props.length > 1 && <span className={`axis axis-${p[1]}`}>{p[1].toUpperCase()}</span>}
                <NumberField
                  value={r[p]}
                  step={g.step}
                  digits={p === 'fov' || p[0] === 'r' ? 1 : 2}
                  min={p === 'opacity' ? 0 : p === 'fov' ? 5 : undefined}
                  max={p === 'opacity' ? 1 : p === 'fov' ? 150 : undefined}
                  onBegin={beginEdit}
                  onChange={(v, final) => setProp(obj.id, p, v, final)}
                />
                <KeyButton obj={obj} prop={p} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {isCam && (
        <div className="prop-group">
          <label>Aim at object</label>
          <select
            value=""
            onChange={(e) => {
              const t = objects.find((o) => o.id === e.target.value)
              if (!t) return
              const tr = evaluateObject(t, time)
              beginEdit()
              setProp(obj.id, 'tx', tr.px, false)
              setProp(obj.id, 'ty', tr.py, false)
              setProp(obj.id, 'tz', tr.pz, false)
            }}
          >
            <option value="">Choose…</option>
            {lookAtTargets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </div>
      )}
      {!isCam && obj.kind !== 'image' && (
        <div className="prop-group">
          <label>Color</label>
          <input type="color" value={obj.color} onChange={(e) => updateObject(obj.id, (o) => ({ ...o, color: e.target.value }), false)} />
        </div>
      )}
      {!isCam && (
        <div className="row buttons">
          <button onClick={duplicateSelected}>Duplicate</button>
          <button className="danger" onClick={removeSelected}>Delete</button>
        </div>
      )}
      <TransitionsPanel />
      <BehaviorsPanel obj={obj} />
    </>
  )
}

function ProjectSettings(): JSX.Element {
  const p = useStore((s) => s.project)
  const edit = useStore((s) => s.edit)
  return (
    <>
      <h3>Project</h3>
      <div className="prop-group">
        <label>Name</label>
        <input className="name-input" value={p.name} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => edit((x) => ({ ...x, name: e.target.value }), false)} />
      </div>
      <div className="prop-group">
        <label>Length (seconds)</label>
        <NumberField value={p.duration} step={0.5} digits={1} min={0.5} max={600} onChange={(v) => edit((x) => ({ ...x, duration: v }))} />
      </div>
      <div className="prop-group">
        <label>Video shape</label>
        <div className="seg">
          {(['16:9', '9:16', '1:1'] as Aspect[]).map((a) => (
            <button key={a} className={p.aspect === a ? 'on' : ''} onClick={() => edit((x) => ({ ...x, aspect: a }))}>
              {a === '16:9' ? '16:9 wide' : a === '9:16' ? '9:16 phone' : '1:1 square'}
            </button>
          ))}
        </div>
      </div>
      <div className="prop-group">
        <label>Background</label>
        <input type="color" value={p.background} onChange={(e) => edit((x) => ({ ...x, background: e.target.value }), false)} />
      </div>
      <p className="hint">Select something in the scene to edit and animate it. Turn on 🎥 Camera to see exactly what will be exported.</p>
    </>
  )
}

export function Inspector(): JSX.Element {
  const obj = useStore((s) => s.project.objects.find((o) => o.id === s.selectedId))
  return <aside className="panel inspector">{obj ? <ObjectInspector obj={obj} /> : <ProjectSettings />}</aside>
}
