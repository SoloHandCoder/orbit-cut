import { useStore } from '../store'

const ICON = { image: '🖼', box: '◼', sphere: '●', plane: '▭', camera: '🎥' } as const

export function Outliner(): JSX.Element {
  const objects = useStore((s) => s.project.objects)
  const images = useStore((s) => s.project.images)
  const selectedId = useStore((s) => s.selectedId)
  const set = useStore((s) => s.set)
  const updateObject = useStore((s) => s.updateObject)
  return (
    <aside className="panel outliner">
      <h3>Scene</h3>
      <ul>
        {objects.map((o) => (
          <li key={o.id} className={o.id === selectedId ? 'sel' : ''} onClick={() => set({ selectedId: o.id })}>
            {o.kind === 'image' && o.imageId && images[o.imageId] ? (
              <img className="thumb" src={images[o.imageId].dataUrl} alt="" />
            ) : (
              <span className="icon" style={{ color: o.kind === 'camera' ? '#ffd24d' : o.color }}>{ICON[o.kind]}</span>
            )}
            <span className="name">{o.name}</span>
            {(Object.keys(o.tracks).length > 0 || o.graph.nodes.length > 0) && <span className="anim-dot" title="Animated">◆</span>}
            {o.kind !== 'camera' && (
              <button
                className="eye"
                title={o.visible ? 'Hide' : 'Show'}
                onClick={(e) => {
                  e.stopPropagation()
                  updateObject(o.id, (x) => ({ ...x, visible: !x.visible }))
                }}
              >
                {o.visible ? '👁' : '–'}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="hint">Tip: drop images onto the window to add them as panels.</p>
    </aside>
  )
}
