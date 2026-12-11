import { useStore } from '../store'
import { NumberField } from './NumberField'
import { Icon } from './icons'

export function ClipPanel({ id }: { id: string }): JSX.Element | null {
  const clip = useStore((s) => s.project.clips.find((c) => c.id === id))
  const sound = useStore((s) => (clip ? s.project.sounds[clip.soundId] : undefined))
  const duration = useStore((s) => s.project.duration)
  const { updateClip, beginEdit, removeClip, set, fitDurationToAudio } = useStore.getState()
  if (!clip) return null
  const up = (k: 'volume' | 'fadeIn' | 'fadeOut' | 'start') => (v: number, final: boolean) => updateClip(clip.id, { [k]: v }, final)
  const end = clip.start + clip.length
  return (
    <div className="curve-editor clip-panel">
      <div className="curve-head">
        <Icon name="music" size={14} />
        <strong>{sound?.name ?? 'Audio clip'}</strong>
        <span className="muted">{sound ? `${sound.duration.toFixed(1)}s file` : ''}</span>
        <button className="icon-btn ghost" title="Close" onClick={() => set({ selectedClipId: null })}><Icon name="close" size={14} /></button>
      </div>
      <div className="clip-grid">
        <label>Volume</label>
        <div className="inline">
          <input type="range" min={0} max={2} step={0.01} value={clip.volume} onPointerDown={beginEdit} onChange={(e) => updateClip(clip.id, { volume: +e.target.value }, false)} />
          <span className="num-readout">{Math.round(clip.volume * 100)}%</span>
        </div>
        <label>Starts at</label>
        <NumberField value={clip.start} step={0.1} digits={2} onBegin={beginEdit} onChange={up('start')} />
        <label>Fade in</label>
        <NumberField value={clip.fadeIn} step={0.05} digits={2} min={0} max={clip.length} onBegin={beginEdit} onChange={up('fadeIn')} />
        <label>Fade out</label>
        <NumberField value={clip.fadeOut} step={0.05} digits={2} min={0} max={clip.length} onBegin={beginEdit} onChange={up('fadeOut')} />
        <label>Beats</label>
        <div className="inline">
          {sound?.beats?.length ? (
            <span className="beat-readout"><Icon name="beat" size={13} /> {Math.round(sound.bpm ?? 0)} BPM, {sound.beats.length} beats</span>
          ) : (
            <span className="muted">None found</span>
          )}
          <button className="tb-btn" onClick={() => void useStore.getState().detectBeats(clip.soundId)} title="Listen to the song again and mark its beats on the timeline">Find beats</button>
        </div>
      </div>
      {end > duration + 0.05 && (
        <p className="hint">This clip runs {(end - duration).toFixed(1)}s past the end of your video, so the export cuts it there.</p>
      )}
      {!!sound?.beats?.length && <p className="hint">Beats show as small marks on the ruler. Keyframes and the playhead snap to them; hold Alt to place freely. Press [ and ] to jump between beats.</p>}
      <div className="row buttons">
        <button onClick={() => updateClip(clip.id, { muted: !clip.muted })}><Icon name={clip.muted ? 'volume' : 'mute'} size={14} /> {clip.muted ? 'Unmute' : 'Mute'}</button>
        {Math.abs(end - duration) > 0.05 && <button onClick={fitDurationToAudio}>Make video as long as the audio</button>}
        <button className="danger" onClick={() => removeClip(clip.id)}><Icon name="trash" size={14} /> Remove</button>
      </div>
    </div>
  )
}
