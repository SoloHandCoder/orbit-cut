import { useEffect, useMemo, useState } from 'react'
import { useStore } from '../store'
import { audio } from '../audio/engine'
import type { AudioClip, SoundAsset } from '../core/types'
import { Icon } from './icons'

const PEAKS_PER_SEC = 60

function Waveform({ sound, clip, width }: { sound: SoundAsset; clip: AudioClip; width: number }): JSX.Element | null {
  const [, bump] = useState(0)
  useEffect(() => audio.onLoaded(() => bump((n) => n + 1)), [])
  useEffect(() => {
    audio.load(sound).catch(() => {})
  }, [sound])
  const peaks = audio.peaks.get(sound.id)
  const d = useMemo(() => {
    if (!peaks || width < 2) return ''
    const cols = Math.min(Math.floor(width / 2), 2000)
    const from = clip.offset * PEAKS_PER_SEC
    const span = clip.length * PEAKS_PER_SEC
    let top = '', bottom = ''
    for (let i = 0; i <= cols; i++) {
      const a = Math.floor(from + (i / cols) * span)
      const b = Math.max(a + 1, Math.floor(from + ((i + 1) / cols) * span))
      let m = 0
      for (let k = a; k < b && k < peaks.length; k++) m = Math.max(m, peaks[k])
      const x = ((i / cols) * 100).toFixed(2)
      top += `${i ? 'L' : 'M'}${x},${(50 - m * 46).toFixed(1)} `
      bottom = `L${x},${(50 + m * 46).toFixed(1)} ` + bottom
    }
    return top + bottom + 'Z'
  }, [peaks, clip.offset, clip.length, width])
  if (!d) return null
  return (
    <svg className="wave" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
      <path d={d} />
    </svg>
  )
}

export function AudioLanes({ pps, labelW, width, snap }: { pps: number; labelW: number; width: number; snap: (t: number) => number }): JSX.Element {
  const clips = useStore((s) => s.project.clips)
  const sounds = useStore((s) => s.project.sounds)
  const selected = useStore((s) => s.selectedClipId)
  const { set, beginEdit, updateClip, addSounds } = useStore.getState()

  const drag = (c: AudioClip, mode: 'move' | 'left' | 'right') => (e: React.PointerEvent): void => {
    e.stopPropagation()
    set({ selectedClipId: c.id, selectedKey: null, playing: false })
    const x0 = e.clientX
    const snd = sounds[c.soundId]
    let moved = false
    const move = (m: PointerEvent): void => {
      const dx = (m.clientX - x0) / pps
      if (!moved && Math.abs(m.clientX - x0) < 3) return
      if (!moved) {
        moved = true
        beginEdit()
      }
      if (mode === 'move') updateClip(c.id, { start: snap(c.start + dx) }, false)
      else if (mode === 'left') {
        // Trim the front: can't go before the start of the file or past the end of the clip.
        const d = Math.min(c.length - 0.05, Math.max(-c.offset, snap(c.start + dx) - c.start))
        updateClip(c.id, { start: c.start + d, offset: c.offset + d, length: c.length - d }, false)
      } else {
        const maxLen = (snd?.duration ?? c.offset + c.length) - c.offset
        updateClip(c.id, { length: Math.min(maxLen, Math.max(0.05, snap(c.start + c.length + dx) - c.start)) }, false)
      }
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <>
      <div className="tl-row section">
        <div className="tl-label" style={{ width: labelW }}>
          <Icon name="music" size={14} /> Audio
          <button className="icon-btn ghost add-audio" title="Add music or sound" onClick={async () => addSounds(await window.api.importAudio())}>
            <Icon name="plus" size={14} />
          </button>
        </div>
        <div className="tl-lane" style={{ width }} />
      </div>
      {clips.length === 0 && (
        <div className="tl-row audio empty">
          <div className="tl-label muted" style={{ width: labelW }}>No audio yet</div>
          <div className="tl-lane" style={{ width }}><span className="lane-hint">Drop a song or sound here, or use Import, then Audio, in the toolbar.</span></div>
        </div>
      )}
      {clips.map((c) => {
        const snd = sounds[c.soundId]
        const w = c.length * pps
        return (
          <div key={c.id} className={`tl-row audio ${selected === c.id ? 'sel' : ''}`}>
            <div className="tl-label" style={{ width: labelW }} onClick={() => set({ selectedClipId: c.id, selectedKey: null })}>
              <button
                className="icon-btn ghost"
                title={c.muted ? 'Unmute' : 'Mute'}
                aria-label={c.muted ? 'Unmute' : 'Mute'}
                onClick={(e) => {
                  e.stopPropagation()
                  updateClip(c.id, { muted: !c.muted })
                }}
              >
                <Icon name={c.muted ? 'mute' : 'volume'} size={14} />
              </button>
              <span className="clip-name">{snd?.name ?? 'Missing sound'}</span>
            </div>
            <div className="tl-lane" style={{ width }}>
              <div className={`clip ${selected === c.id ? 'sel' : ''} ${c.muted ? 'muted' : ''}`} style={{ left: c.start * pps, width: Math.max(4, w) }} onPointerDown={drag(c, 'move')} title="Drag to move. Drag the edges to trim.">
                {snd && <Waveform sound={snd} clip={c} width={w} />}
                {w > 70 && <span className="clip-title">{snd?.name ?? 'Missing sound'}</span>}
                {c.fadeIn > 0 && <div className="fade in" style={{ width: c.fadeIn * pps }} />}
                {c.fadeOut > 0 && <div className="fade out" style={{ width: c.fadeOut * pps }} />}
                <div className="trim left" onPointerDown={drag(c, 'left')} />
                <div className="trim right" onPointerDown={drag(c, 'right')} />
              </div>
            </div>
          </div>
        )
      })}
    </>
  )
}
