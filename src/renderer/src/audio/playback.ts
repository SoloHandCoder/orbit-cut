import { useStore } from '../store'
import { audio } from './engine'

/** Starts/stops audio with the play button and restarts it when clips change mid-play. */
export function startPlaybackSync(): () => void {
  return useStore.subscribe((s, prev) => {
    const { clips, sounds } = s.project
    if (s.exporting) {
      if (audio.isRunning) audio.stop()
      return
    }
    if (s.playing && !prev.playing) audio.play(s.time, clips, sounds)
    else if (!s.playing && prev.playing) audio.stop()
    else if (s.playing && (clips !== prev.project.clips || sounds !== prev.project.sounds)) audio.play(audio.now(), clips, sounds)
    // Someone moved the playhead while playing (Home key, scripting window): follow it.
    else if (s.playing && s.time !== prev.time && Math.abs(s.time - audio.now()) > 0.15) audio.play(s.time, clips, sounds)
  })
}

/** Called every frame by the viewport while playing. Returns the time to show. */
export function playbackTick(): number {
  const s = useStore.getState()
  let t = audio.now()
  if (t >= s.project.duration) {
    t = 0
    audio.play(0, s.project.clips, s.project.sounds)
  }
  return t
}
