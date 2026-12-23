import { useState } from 'react'
import { selectionOf, useStore } from '../store'
import { useShallow } from 'zustand/react/shallow'
import { evaluateObject } from '../core/evaluate'
import { TIME_EPS } from '../core/tracks'
import { isShape, PROP_LABELS, type AnimProp, type BackgroundFit, type Finish, type SceneObject } from '../core/types'
import { MAX_DURATION } from '../core/timeline'

const FINISHES: [Finish, string][] = [['matte', 'Matte'], ['glossy', 'Glossy'], ['metal', 'Metal'], ['glow', 'Glow'], ['wire', 'Wire']]
import { AspectPicker } from './ExportPickers'
import { NumberField } from './NumberField'
import { TransitionsPanel } from './TransitionsPanel'
import { BehaviorsPanel } from './BehaviorsPanel'
import { TextControls } from './TextControls'
import { Icon, KIND_ICON } from './icons'
import { ColorField } from './ColorField'
import { EffectsPanel } from './EffectsPanel'
import { Section } from './Section'
import { CameraPathPanel } from './CameraPathPanel'
import { ParticlesPanel } from './ParticlesPanel'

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

export function KeyButton({ obj, prop }: { obj: SceneObject; prop: AnimProp }): JSX.Element {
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

/** One animatable value: a scrubbable number and its keyframe button. Several make an X/Y/Z row. */
function PropField({ obj, p, step, value, axis }: { obj: SceneObject; p: AnimProp; step: number; value: number; axis?: boolean }): JSX.Element {
  const { setProp, beginEdit } = useStore.getState()
  return (
    <div className={`prop ${axis ? 'vec-cell' : ''}`} title={PROP_LABELS[p]}>
      {axis && <span className={`axis axis-${p[1]}`}>{p[1].toUpperCase()}</span>}
      <NumberField
        value={value}
        step={step}
        digits={p === 'fov' || p[0] === 'r' ? 1 : 2}
        min={p === 'opacity' || p === 'reveal' ? 0 : p === 'fov' ? 5 : undefined}
        max={p === 'opacity' || p === 'reveal' ? 1 : p === 'fov' ? 150 : undefined}
        onBegin={beginEdit}
        onChange={(v, final) => setProp(obj.id, p, v, final)}
      />
      <KeyButton obj={obj} prop={p} />
    </div>
  )
}

function ObjectProperties({ obj }: { obj: SceneObject }): JSX.Element {
  const time = useStore((s) => s.time)
  const cameraId = useStore((s) => s.project.cameraId)
  const objects = useStore((s) => s.project.objects)
  const { setProp, beginEdit, updateObject, setFinish, resetTransform } = useStore.getState()
  const isCam = obj.id === cameraId
  const r = evaluateObject(obj, time)
  const lookAtTargets = objects.filter((o) => o.id !== obj.id)
  const groups = GROUPS.filter((g) => (isCam ? !g.object : !g.camera && (!g.text || obj.kind === 'text')))
  const vectors = groups.filter((g) => g.props.length > 1)
  const singles = groups.filter((g) => g.props.length === 1)
  const resettable: Record<string, 'position' | 'rotation' | 'scale'> = { Position: 'position', Rotation: 'rotation', Scale: 'scale' }
  return (
    <>
      {obj.kind === 'text' && <Section id="text" title="Text" icon="text"><TextControls obj={obj} /></Section>}
      {obj.kind === 'model' && <Section id="model" title="3D model" icon="model"><ModelControls obj={obj} /></Section>}
      {obj.kind === 'video' && <Section id="video" title="Video" icon="video"><VideoControls obj={obj} /></Section>}
      <Section id={isCam ? 'camera' : 'transform'} title={isCam ? 'Camera' : 'Transform'} icon={isCam ? 'camera' : 'move'}>
        {vectors.map((g) => (
          <div className="prop-group vec" key={g.title}>
            <div className="vec-head">
              <label>{g.title}</label>
              {!isCam && resettable[g.title] && (
                <button className="mini-btn" title={`Reset ${g.title.toLowerCase()}`} onClick={() => resetTransform(obj.id, resettable[g.title])}><Icon name="reset" size={12} /></button>
              )}
              {isCam && g.title === 'Position' && <button className="mini-btn" title="Reset position" onClick={() => resetTransform(obj.id, 'position')}><Icon name="reset" size={12} /></button>}
            </div>
            <div className="prop-fields">
              {g.props.map((p) => <PropField key={p} obj={obj} p={p} step={g.step} value={r[p]} axis />)}
            </div>
          </div>
        ))}
        {singles.map((g) => (
          <div className="prop-group single" key={g.title}>
            <label>{g.title}</label>
            <div className="prop-fields">
              <PropField obj={obj} p={g.props[0]} step={g.step} value={r[g.props[0]]} />
            </div>
          </div>
        ))}
        {isCam && (
          <div className="prop-group single">
            <label>Aim at</label>
            <select
              value=""
              aria-label="Aim at object"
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
              <option value="">Choose an object…</option>
              {lookAtTargets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        )}
      </Section>
      {isCam && <CameraPathPanel obj={obj} />}
      {obj.emitter && <ParticlesPanel obj={obj} />}
      {isCam && <Section id="background" title="Background" icon="image"><BackgroundControls /></Section>}
      {!isCam && obj.kind !== 'image' && obj.kind !== 'text' && !obj.emitter && (
        <Section id="look" title="Look" icon="effects">
          <div className="prop-group">
            <label>{obj.textureId ? 'Tint' : 'Color'}</label>
            <ColorField label={obj.textureId ? 'Tint' : 'Color'} showHex value={obj.color} onBegin={beginEdit} onChange={(c) => updateObject(obj.id, (o) => ({ ...o, color: c }), false)} />
          </div>
          {isShape(obj.kind) && <TextureControls obj={obj} />}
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
        </Section>
      )}
    </>
  )
}

/** Which built-in animation a 3D model plays, and how fast. */
function ModelControls({ obj }: { obj: SceneObject }): JSX.Element {
  const model = useStore((s) => (obj.modelId ? s.project.models[obj.modelId] : undefined))
  const { updateObject, beginEdit } = useStore.getState()
  if (!model) return <p className="hint">This model's file is missing from Project files.</p>
  return (
    <>
      <div className="prop-group">
        <label>Animation</label>
        {model.animations.length ? (
          <select value={obj.modelAnim ?? ''} onChange={(e) => updateObject(obj.id, (o) => ({ ...o, modelAnim: e.target.value || undefined }))}>
            <option value="">Still (no animation)</option>
            {model.animations.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        ) : (
          <span className="muted">This model has no animations</span>
        )}
      </div>
      {!!obj.modelAnim && (
        <div className="prop-group">
          <label>Animation speed</label>
          <NumberField value={obj.modelSpeed ?? 1} step={0.05} digits={2} min={0} max={10} onBegin={beginEdit} onChange={(v, final) => updateObject(obj.id, (o) => ({ ...o, modelSpeed: v }), final)} />
        </div>
      )}
    </>
  )
}

/** When a video panel starts, whether it loops, and its speed. */
function VideoControls({ obj }: { obj: SceneObject }): JSX.Element {
  const video = useStore((s) => (obj.videoId ? s.project.videos[obj.videoId] : undefined))
  const time = useStore((s) => s.time)
  const hasSound = useStore((s) => s.project.clips.some((c) => s.project.sounds[c.soundId]?.name === `${video?.name ?? ''} (sound)`))
  const { updateObject, beginEdit, addVideoSound } = useStore.getState()
  if (!video) return <p className="hint">This video's file is missing from Project files.</p>
  const up = (k: 'videoStart' | 'videoSpeed') => (v: number, final: boolean) => updateObject(obj.id, (o) => ({ ...o, [k]: v }), final)
  return (
    <>
      <div className="prop-group">
        <label>Starts playing at</label>
        <div className="inline">
          <NumberField value={obj.videoStart ?? 0} step={0.1} digits={2} min={0} onBegin={beginEdit} onChange={up('videoStart')} />
          <button className="tb-btn" onClick={() => updateObject(obj.id, (o) => ({ ...o, videoStart: Math.round(time * 1000) / 1000 }))} title="Start the video at the playhead">At playhead</button>
        </div>
      </div>
      <div className="prop-group">
        <label>Speed</label>
        <NumberField value={obj.videoSpeed ?? 1} step={0.05} digits={2} min={0.1} max={4} onBegin={beginEdit} onChange={up('videoSpeed')} />
      </div>
      <div className="prop-group">
        <label>When it ends</label>
        <div className="seg small" role="radiogroup" aria-label="When the video ends">
          <button role="radio" aria-checked={!obj.videoLoop} className={!obj.videoLoop ? 'on' : ''} onClick={() => updateObject(obj.id, (o) => ({ ...o, videoLoop: false }))}>Hold last frame</button>
          <button role="radio" aria-checked={!!obj.videoLoop} className={obj.videoLoop ? 'on' : ''} onClick={() => updateObject(obj.id, (o) => ({ ...o, videoLoop: true }))}>Loop</button>
        </div>
      </div>
      <p className="hint">{video.width}×{video.height}, {video.duration.toFixed(1)}s. The video's own sound isn't played unless you add it to the timeline.</p>
      {!hasSound && (
        <div className="row buttons">
          <button onClick={() => addVideoSound(video.id)}><Icon name="music" size={14} /> Add its sound to the timeline</button>
        </div>
      )}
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
        <ColorField label="Background color" value={bg} onBegin={beginEdit} onChange={(c) => edit((x) => ({ ...x, background: c }), false)} />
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
  const count = p.objects.length - 1
  return (
    <>
      <div className="obj-head project-head">
        <span className="thumb icon"><Icon name="sliders" /></span>
        <div className="project-title">
          <strong>Project</strong>
          <span className="muted">{count === 0 ? 'Empty scene' : `${count} object${count === 1 ? '' : 's'}`} · {p.duration.toFixed(1)}s · {p.fps} fps</span>
        </div>
      </div>
      <div className="tab-body project-body">
        <Section id="project" title="Video" icon="video">
          <div className="prop-group">
            <label>Name</label>
            <input className="name-input boxed" value={p.name} onKeyDown={(e) => e.stopPropagation()} onChange={(e) => edit((x) => ({ ...x, name: e.target.value }), false)} />
          </div>
          <div className="prop-group">
            <label>Length (seconds)</label>
            <NumberField value={p.duration} step={0.5} digits={1} min={0.5} max={MAX_DURATION} onChange={(v) => edit((x) => ({ ...x, duration: v }))} />
          </div>
          <div className="prop-group">
            <label>Video shape</label>
            <AspectPicker value={p.aspect} onChange={(a) => edit((x) => ({ ...x, aspect: a }))} />
          </div>
        </Section>
        <Section id="background" title="Background" icon="image"><BackgroundControls /></Section>
        <div className="tip-card">
          <Icon name="info" size={14} />
          <p>Select something in the scene to edit and animate it. Switch to Camera view (<kbd>C</kbd>) to see exactly what will be exported, or press <kbd>Ctrl</kbd>+<kbd>P</kbd> to find any command.</p>
        </div>
      </div>
    </>
  )
}


function ObjectInspector({ obj }: { obj: SceneObject }): JSX.Element {
  const tab = useStore((s) => s.inspectorTab)
  const isCam = useStore((s) => s.project.cameraId === obj.id)
  const { set, updateObject, removeSelected, duplicateSelected } = useStore.getState()
  const tabs = isCam
    ? ([['properties', 'Properties'], ['effects', 'Effects'], ['transitions', 'Transitions'], ['motion', 'Motion']] as const)
    : ([['properties', 'Properties'], ['transitions', 'Transitions'], ['motion', 'Motion']] as const)
  const shown = !isCam && tab === 'effects' ? 'properties' : tab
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
          <button key={k} role="tab" aria-selected={shown === k} className={shown === k ? 'on' : ''} onClick={() => set({ inspectorTab: k })}>{label}</button>
        ))}
      </div>
      {shown === 'properties' && <div className="tab-body"><ObjectProperties obj={obj} /></div>}
      {shown === 'effects' && <EffectsPanel obj={obj} />}
      {shown === 'transitions' && <TransitionsPanel />}
      {shown === 'motion' && <BehaviorsPanel obj={obj} />}
    </>
  )
}

export function Inspector(): JSX.Element {
  const obj = useStore((s) => s.project.objects.find((o) => o.id === s.selectedId))
  const many = useStore((s) => selectionOf(s).length > 1)
  return <aside className="panel inspector">{many ? <MultiInspector /> : obj ? <ObjectInspector obj={obj} /> : <ProjectSettings />}</aside>
}

/** Several objects picked at once (Ctrl/Shift-click or Ctrl+A). */
function MultiInspector(): JSX.Element {
  const ids = useStore(useShallow((s) => selectionOf(s)))
  const objects = useStore((s) => s.project.objects)
  const time = useStore((s) => s.time)
  const tab = useStore((s) => s.inspectorTab)
  const { set, pick, removeSelected, duplicateSelected, copySelected, setVisible, spreadSelected, setPropMany, beginEdit, edit } = useStore.getState()
  const sel = ids.map((id) => objects.find((o) => o.id === id)).filter((o): o is SceneObject => !!o)
  const shown = tab === 'transitions' ? 'transitions' : 'properties'
  const allHidden = sel.every((o) => !o.visible)
  const colorable = sel.filter((o) => o.kind !== 'image' && o.kind !== 'text' && o.kind !== 'camera')
  const first = sel[sel.length - 1]
  const opacity = first ? evaluateObject(first, time).opacity : 1
  return (
    <>
      <div className="obj-head">
        <span className="thumb icon"><Icon name="select" /></span>
        <strong className="multi-title">{sel.length} objects</strong>
        <button className="icon-btn ghost" title="Copy all (Ctrl+C)" onClick={copySelected}><Icon name="copy" /></button>
        <button className="icon-btn ghost" title="Duplicate all (Ctrl+D)" onClick={duplicateSelected}><Icon name="plus" /></button>
        <button className="icon-btn ghost danger" title="Delete all (Del)" onClick={removeSelected}><Icon name="trash" /></button>
      </div>
      <div className="tabs" role="tablist">
        {([['properties', 'Properties'], ['transitions', 'Transitions']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={shown === k} className={shown === k ? 'on' : ''} onClick={() => set({ inspectorTab: k })}>{label}</button>
        ))}
      </div>
      {shown === 'transitions' ? (
        <TransitionsPanel />
      ) : (
        <div className="tab-body">
          <ul className="multi-list" aria-label="Selected objects">
            {sel.map((o) => (
              <li key={o.id}>
                <Icon name={KIND_ICON[o.kind]} size={13} />
                <button className="link-btn" title="Select only this one" onClick={() => pick(o.id)}>{o.name}</button>
                <button className="icon-btn small ghost" title="Leave this one out" aria-label={`Leave ${o.name} out`} onClick={() => pick(o.id, 'toggle')}><Icon name="close" size={11} /></button>
              </li>
            ))}
          </ul>
          <p className="hint">Drag the arrows in the 3D view to move, turn or resize them together. Ctrl-click to add or leave out more.</p>
          <div className="prop-group">
            <label>Opacity for all</label>
            <NumberField value={opacity} step={0.02} digits={2} min={0} max={1} onBegin={beginEdit} onChange={(v) => setPropMany(ids, 'opacity', v, false)} />
          </div>
          {colorable.length > 0 && (
            <div className="prop-group">
              <label>Color for all</label>
              <ColorField
                label="Color for all"
                showHex
                value={colorable[colorable.length - 1].color}
                onBegin={beginEdit}
                onChange={(c) => edit((p) => ({ ...p, objects: p.objects.map((o) => (colorable.some((x) => x.id === o.id) ? { ...o, color: c } : o)) }), false)}
              />
            </div>
          )}
          <div className="prop-group">
            <label>Arrange</label>
            <div className="seg small wrap">
              <button disabled={sel.length < 3} title="Space them evenly from left to right" onClick={() => spreadSelected('px')}>Spread across</button>
              <button disabled={sel.length < 3} title="Space them evenly from bottom to top" onClick={() => spreadSelected('py')}>Spread up</button>
              <button disabled={sel.length < 3} title="Space them evenly from back to front" onClick={() => spreadSelected('pz')}>Spread in depth</button>
            </div>
          </div>
          <div className="row buttons">
            <button onClick={() => setVisible(ids, allHidden)}><Icon name={allHidden ? 'eye' : 'eyeOff'} size={14} /> {allHidden ? 'Show all' : 'Hide all'}</button>
          </div>
        </div>
      )}
    </>
  )
}

/** A picture from Project files wrapped around a shape, and how often it repeats. */
function TextureControls({ obj }: { obj: SceneObject }): JSX.Element {
  const images = useStore((s) => s.project.images)
  const { setTexture, updateObject, beginEdit, addToLibrary, set } = useStore.getState()
  const [choosing, setChoosing] = useState(false)
  const tex = obj.textureId ? images[obj.textureId] : undefined
  const list = Object.values(images)
  const importOne = async (): Promise<void> => {
    const files = await window.api.importImages()
    if (!files.length) return
    const [id] = await addToLibrary('image', files)
    if (id) setTexture(obj.id, id)
    setChoosing(false)
  }
  return (
    <div className="prop-group tex-controls">
      <label>Texture</label>
      {tex ? (
        <div className="tex-current">
          <img src={tex.dataUrl} alt="" />
          <span className="tex-name" title={tex.name}>{tex.name}</span>
          <button className="tb-btn small" onClick={() => setChoosing((c) => !c)} aria-expanded={choosing}>Change</button>
          <button className="icon-btn small" title="Take the texture off" aria-label="Remove texture" onClick={() => setTexture(obj.id, null)}><Icon name="close" size={12} /></button>
        </div>
      ) : (
        <button className="tb-btn tex-add" onClick={() => setChoosing((c) => !c)} aria-expanded={choosing}><Icon name="texture" size={14} /> Add a texture…</button>
      )}
      {choosing && (
        <div className="tex-pick" role="listbox" aria-label="Pictures in Project files">
          {list.map((img) => (
            <button
              key={img.id}
              role="option"
              aria-selected={img.id === obj.textureId}
              className={img.id === obj.textureId ? 'on' : ''}
              title={img.name}
              onClick={() => {
                setTexture(obj.id, img.id)
                setChoosing(false)
              }}
            >
              <img src={img.dataUrl} alt={img.name} />
            </button>
          ))}
          <button className="tex-import" onClick={importOne} title="Import a picture into Project files and use it"><Icon name="plus" size={16} /><span>Import…</span></button>
        </div>
      )}
      {choosing && list.length === 0 && <p className="hint">No pictures in Project files yet. Import one, or paste one with Ctrl+V.</p>}
      {tex && (
        <div className="tex-tiles">
          <span className="muted">Tiles</span>
          <NumberField value={obj.textureTiles ?? 1} step={0.25} digits={2} min={0.1} max={50} onBegin={beginEdit} onChange={(v, f) => updateObject(obj.id, (o) => ({ ...o, textureTiles: v }), f)} />
          <button className="link-btn" onClick={() => useStore.getState().showPanel('files')}>Project files</button>
        </div>
      )}
    </div>
  )
}
