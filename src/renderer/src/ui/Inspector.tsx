import { useStore } from '../store'
import { evaluateObject } from '../core/evaluate'
import { TIME_EPS } from '../core/tracks'
import { isShape, PROP_LABELS, type AnimProp, type Aspect, type BackgroundFit, type Finish, type SceneObject } from '../core/types'
import { MAX_DURATION } from '../core/timeline'

const FINISHES: [Finish, string][] = [['matte', 'Matte'], ['glossy', 'Glossy'], ['metal', 'Metal'], ['glow', 'Glow'], ['wire', 'Wire']]
import { NumberField } from './NumberField'
import { TransitionsPanel } from './TransitionsPanel'
import { BehaviorsPanel } from './BehaviorsPanel'
import { TextControls } from './TextControls'
import { Icon, KIND_ICON } from './icons'

const GROUPS: { title: string; props: AnimProp[]; step: number; camera?: boolean; object?: boolean; text?: boolean }[] = [
  { title: 'Text reveal', props: ['reveal'], step: 0.02, object: true, text: true },
  { title: 'Position', props: ['px', 'py', 'pz'], step: 0.1 },
  { title: 'Rotation', props: ['rx', 'ry', 'rz'], step: 2, object: true },
  { title: 'Scale', props: ['sx', 'sy', 'sz'], step: 0.05, object: true },
  { title: 'Opacity', props: ['opacity'], step: 0.02, object: true },
  { title: 'Looks at', props: ['tx', 'ty', 'tz'], step: 0.1, camera: true },
  { title: 'Roll', props: ['rz'], step: 2, camera: true },
  { title: 'Field of view', props: ['fov'], step: 1, camera: true }
]

function KeyButton({ obj, prop }: { obj: SceneObject; prop: AnimProp }): JSX.Element {
  const time = useStore((s) => s.time)
  const toggleKey = useStore((s) => s.toggleKey)
  const keys = obj.tracks[prop]
  const onKey = keys?.some((k) => Math.abs(k.t - Math.round(time * 1000) / 1000) < TIME_EPS)
  return (
    <button className={`key ${onKey ? 'on' : keys?.length ? 'anim' : ''}`} title={onKey ? 'Remove keyframe here' : 'Add keyframe here'} onClick={() => toggleKey(obj.id, prop)}>
      <Icon name="key" size={11} />
    </button>
  )
}

function ObjectProperties({ obj }: { obj: SceneObject }): JSX.Element {
  const time = useStore((s) => s.time)
  const cameraId = useStore((s) => s.project.cameraId)
  const objects = useStore((s) => s.project.objects)
  const { setProp, beginEdit, updateObject, setFinish } = useStore.getState()
  const isCam = obj.id === cameraId
  const r = evaluateObject(obj, time)
  const lookAtTargets = objects.filter((o) => o.id !== obj.id)
  return (
    <>
      {obj.kind === 'text' && <TextControls obj={obj} />}
      {GROUPS.filter((g) => (isCam ? !g.object : !g.camera && (!g.text || obj.kind === 'text'))).map((g) => (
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
                  min={p === 'opacity' || p === 'reveal' ? 0 : p === 'fov' ? 5 : undefined}
                  max={p === 'opacity' || p === 'reveal' ? 1 : p === 'fov' ? 150 : undefined}
                  onBegin={beginEdit}
                  onChange={(v, final) => setProp(obj.id, p, v, final)}
                />
                <KeyButton obj={obj} prop={p} />
              </div>
            ))}
          </div>
        </div>
      ))}
      {isCam && <BackgroundControls />}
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
      {!isCam && obj.kind !== 'image' && obj.kind !== 'text' && (
        <div className="prop-group">
          <label>Color</label>
          <input type="color" value={obj.color} onChange={(e) => updateObject(obj.id, (o) => ({ ...o, color: e.target.value }), false)} />
        </div>
      )}
      {isShape(obj.kind) && (
        <div className="prop-group">
          <label>Finish</label>
          <div className="seg small wrap" role="radiogroup" aria-label="Finish">
            {FINISHES.map(([f, label]) => (
              <button key={f} role="radio" aria-checked={(obj.finish ?? 'matte') === f} className={(obj.finish ?? 'matte') === f ? 'on' : ''} onClick={() => setFinish(obj.id, f)}>{label}</button>
            ))}
          </div>
        </div>
      )}
      {obj.kind === 'particles' && <p className="hint">A field of stars to fly the camera through. Scale spreads it out, Opacity dims it. Add Flicker in Motion for twinkling.</p>}
    </>
  )
}

const FITS: [BackgroundFit, string, string][] = [
  ['fill', 'Fill', 'Covers the whole frame; the edges may be cropped'],
  ['fit', 'Fit', 'Shows the whole picture; the color fills the rest'],
  ['stretch', 'Stretch', 'Fills the frame exactly, squashing the picture if needed']
]

/** Background color and picture. Shown for the camera and on the Project panel. */
function BackgroundControls(): JSX.Element {
  const bg = useStore((s) => s.project.background)
  const asset = useStore((s) => (s.project.backgroundImageId ? s.project.images[s.project.backgroundImageId] : undefined))
  const fit = useStore((s) => s.project.backgroundFit ?? 'fill')
  const dim = useStore((s) => s.project.backgroundDim ?? 0)
  const { edit, setBackgroundImage, beginEdit } = useStore.getState()
  const pick = async (): Promise<void> => {
    const [img] = await window.api.importImages()
    if (img) await setBackgroundImage(img)
  }
  return (
    <div className="prop-group bg-controls">
      <label>Background</label>
      <div className="bg-row">
        <input type="color" aria-label="Background color" title="Background color" value={bg} onChange={(e) => edit((x) => ({ ...x, background: e.target.value }), false)} />
        <span className="muted">{asset ? 'Color around the picture' : 'Color'}</span>
      </div>
      {asset ? (
        <>
          <div className="bg-picture">
            <img src={asset.dataUrl} alt="" />
            <span className="bg-name" title={asset.name}>{asset.name}</span>
          </div>
          <div className="bg-actions">
            <button className="tb-btn" onClick={pick}><Icon name="image" size={14} /> Replace…</button>
            <button className="tb-btn" onClick={() => setBackgroundImage(null)}><Icon name="trash" size={14} /> Remove</button>
          </div>
          <div className="seg small" role="radiogroup" aria-label="How the picture fits">
            {FITS.map(([f, label, help]) => (
              <button key={f} role="radio" aria-checked={fit === f} className={fit === f ? 'on' : ''} title={help} onClick={() => edit((x) => ({ ...x, backgroundFit: f }))}>{label}</button>
            ))}
          </div>
          <div className="bg-row">
            <span className="muted">Darken</span>
            <input
              type="range" min={0} max={0.9} step={0.05} value={dim} aria-label="Darken the picture"
              onPointerDown={beginEdit}
              onChange={(e) => edit((x) => ({ ...x, backgroundDim: +e.target.value }), false)}
            />
            <span className="muted num">{Math.round(dim * 100)}%</span>
          </div>
        </>
      ) : (
        <button className="tb-btn wide" onClick={pick}><Icon name="image" size={14} /> Import background picture…</button>
      )}
    </div>
  )
}

function ProjectSettings(): JSX.Element {
  const p = useStore((s) => s.project)
  const edit = useStore((s) => s.edit)
  return (
    <>
      <div className="panel-head"><h2>Project</h2></div>
      <div className="prop-group">
        <label>Name</label>
        <input className="name-input" value={p.name} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => edit((x) => ({ ...x, name: e.target.value }), false)} />
      </div>
      <div className="prop-group">
        <label>Length (seconds)</label>
        <NumberField value={p.duration} step={0.5} digits={1} min={0.5} max={MAX_DURATION} onChange={(v) => edit((x) => ({ ...x, duration: v }))} />
      </div>
      <div className="prop-group">
        <label>Video shape</label>
        <div className="seg">
          {(['16:9', '9:16', '1:1'] as Aspect[]).map((a) => (
            <button key={a} className={p.aspect === a ? 'on' : ''} onClick={() => edit((x) => ({ ...x, aspect: a }))}>
              {a === '16:9' ? 'Wide 16:9' : a === '9:16' ? 'Tall 9:16' : 'Square'}
            </button>
          ))}
        </div>
      </div>
      <BackgroundControls />
      <p className="hint">Select something in the scene to edit and animate it. Switch to Camera view to see exactly what will be exported.</p>
    </>
  )
}


function ObjectInspector({ obj }: { obj: SceneObject }): JSX.Element {
  const tab = useStore((s) => s.inspectorTab)
  const isCam = useStore((s) => s.project.cameraId === obj.id)
  const { set, updateObject, removeSelected, duplicateSelected } = useStore.getState()
  const tabs = [['properties', 'Properties'], ['transitions', 'Transitions'], ['motion', 'Motion']] as const
  return (
    <>
      <div className="obj-head">
        <span className="thumb icon"><Icon name={KIND_ICON[obj.kind]} /></span>
        <input className="name-input" aria-label="Name" value={obj.name} onChange={(e) => updateObject(obj.id, (o) => ({ ...o, name: e.target.value }), false)} onKeyDown={(e) => e.stopPropagation()} />
        {!isCam && (
          <>
            <button className="icon-btn ghost" title="Duplicate (Ctrl+D)" onClick={duplicateSelected}><Icon name="copy" /></button>
            <button className="icon-btn ghost danger" title="Delete (Del)" onClick={removeSelected}><Icon name="trash" /></button>
          </>
        )}
      </div>
      <div className="tabs" role="tablist">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => set({ inspectorTab: k })}>{label}</button>
        ))}
      </div>
      {tab === 'properties' && <div className="tab-body"><ObjectProperties obj={obj} /></div>}
      {tab === 'transitions' && <TransitionsPanel />}
      {tab === 'motion' && <BehaviorsPanel obj={obj} />}
    </>
  )
}

export function Inspector(): JSX.Element {
  const obj = useStore((s) => s.project.objects.find((o) => o.id === s.selectedId))
  return <aside className="panel inspector">{obj ? <ObjectInspector obj={obj} /> : <ProjectSettings />}</aside>
}
