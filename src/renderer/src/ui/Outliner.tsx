import { useStore } from '../store'
import { Icon } from './icons'

const ICON = { image: 'image', box: 'box', sphere: 'sphere', plane: 'plane', camera: 'camera' } as const

export function Outliner(): JSX.Element {
  const objects = useStore((s) => s.project.objects)
  const images = useStore((s) => s.project.images)
  const selectedId = useStore((s) => s.selectedId)
  const set = useStore((s) => s.set)
  const updateObject = useStore((s) => s.updateObject)
  return (
    <aside className="panel outliner">
      <div className="panel-head">
        <h2>Scene</h2>
        <span className="muted">{objects.length}</span>
      </div>
      <ul>
        {objects.map((o) => {
          const animated = Object.keys(o.tracks).length > 0
          const scripted = o.graph.nodes.length > 0
          return (
            <li key={o.id} className={`${o.id === selectedId ? 'sel' : ''} ${o.visible ? '' : 'hidden'}`} onClick={() => set({ selectedId: o.id })}>
              {o.kind === 'image' && o.imageId && images[o.imageId] ? (
                <img className="thumb" src={images[o.imageId].dataUrl} alt="" />
              ) : (
                <span className="thumb icon"><Icon name={ICON[o.kind]} /></span>
              )}
              <span className="name">{o.name}</span>
              <span className="flags">
                {animated && <span title="Has keyframes"><Icon name="key" size={11} /></span>}
                {scripted && <span title="Has scripting blocks"><Icon name="nodes" size={12} /></span>}
              </span>
              {o.kind !== 'camera' && (
                <button
                  className="icon-btn ghost eye"
                  title={o.visible ? 'Hide' : 'Show'}
                  onClick={(e) => {
                    e.stopPropagation()
                    updateObject(o.id, (x) => ({ ...x, visible: !x.visible }))
                  }}
                >
                  <Icon name={o.visible ? 'eye' : 'eyeOff'} size={14} />
                </button>
              )}
            </li>
          )
        })}
      </ul>
      {objects.length <= 1 && (
        <div className="empty-scene">
          <p>Your scene is empty.</p>
          <p className="hint">Drop images onto the window, or use Images in the toolbar. Each image becomes a panel you can move around in 3D.</p>
        </div>
      )}
    </aside>
  )
}
