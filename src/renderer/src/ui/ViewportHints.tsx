import { useState } from 'react'
import { useStore } from '../store'
import { Icon } from './icons'

/** First steps, shown over the 3D view while the scene holds nothing but the camera. */
export function ViewportHints(): JSX.Element | null {
  const empty = useStore((s) => s.project.objects.length <= 1)
  const busy = useStore((s) => s.playing || s.exporting)
  const [dismissed, setDismissed] = useState(false)
  if (!empty || busy || dismissed) return null
  const s = useStore.getState()
  return (
    <div className="vp-hint" role="note" aria-label="Getting started">
      <span className="vp-hint-text"><strong>Empty scene.</strong> Add something to animate:</span>
      <button onClick={s.addText} title="Add text (T)"><Icon name="text" size={14} /> Text</button>
      <button onClick={() => s.addObject('box')} title="Add a box (more in Shapes in the toolbar)"><Icon name="box" size={14} /> Shape</button>
      <button onClick={async () => s.addImages(await window.api.importImages())} title="Import pictures (Ctrl+I)"><Icon name="image" size={14} /> Picture</button>
      <button onClick={() => s.set({ welcomeOpen: true })} title="Start from a template"><Icon name="home" size={14} /> Template</button>
      <button className="icon-btn ghost" onClick={() => setDismissed(true)} title="Hide this tip" aria-label="Hide this tip"><Icon name="close" size={13} /></button>
    </div>
  )
}
