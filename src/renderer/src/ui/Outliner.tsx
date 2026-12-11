import { useShallow } from 'zustand/react/shallow'
import { objectsUsed } from '../core/graph'
import { useEffect, useMemo, useRef, useState } from 'react'
import { pickForMenu, pickWith, selectionOf, useStore } from '../store'
import { Icon, KIND_ICON } from './icons'
import { Menu, type MenuItem } from './Menu'
import { objectMenu, sceneMenu } from './sceneMenus'
import { ASSET_DRAG } from './files'
import { isShape } from '../core/types'

const DRAG_TYPE = 'application/x-orbit-object'

function RenameField({ name, onDone }: { name: string; onDone: (v: string | null) => void }): JSX.Element {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return (
    <input
      ref={ref}
      className="rename"
      defaultValue={name}
      aria-label="Name"
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => onDone(e.currentTarget.value)}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Enter') onDone(e.currentTarget.value)
        if (e.key === 'Escape') onDone(null)
      }}
    />
  )
}

export function Outliner(): JSX.Element {
  const objects = useStore((s) => s.project.objects)
  const scripts = useStore((s) => s.project.scripts)
  const scriptedIds = useMemo(() => new Set((scripts ?? []).filter((x) => !x.disabled).flatMap((x) => [...objectsUsed(x)])), [scripts])
  const images = useStore((s) => s.project.images)
  const selected = useStore(useShallow((s) => selectionOf(s)))
  const renamingId = useStore((s) => s.renamingId)
  const set = useStore((s) => s.set)
  const updateObject = useStore((s) => s.updateObject)
  const reorder = useStore((s) => s.reorderObject)
  const [dropAt, setDropAt] = useState<{ id: string; after: boolean; onto?: boolean } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)

  const finishRename = (id: string, v: string | null): void => {
    set({ renamingId: null })
    const name = v?.trim()
    if (name && name !== objects.find((o) => o.id === id)?.name) updateObject(id, (o) => ({ ...o, name }))
  }

  return (
    <aside
      className="panel outliner"
      onContextMenu={(e) => {
        e.preventDefault()
        setMenu({ x: e.clientX, y: e.clientY, items: sceneMenu() })
      }}
    >
      {menu && <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
      <div className="panel-head">
        <LeftTabs />
        <span className="muted">{objects.length}</span>
      </div>
      <ul onDragLeave={(e) => e.currentTarget === e.target && setDropAt(null)}>
        {objects.map((o) => {
          const animated = Object.keys(o.tracks).length > 0
          const scripted = scriptedIds.has(o.id)
          const cls = [selected.includes(o.id) && 'sel', !o.visible && 'hidden', dropAt?.id === o.id && (dropAt.onto ? 'drop-onto' : dropAt.after ? 'drop-after' : 'drop-before')].filter(Boolean).join(' ')
          return (
            <li
              key={o.id}
              className={cls}
              onClick={(e) => pickWith(o.id, e, true)}
              onDoubleClick={() => set({ renamingId: o.id })}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                pickForMenu(o.id)
                setMenu({ x: e.clientX, y: e.clientY, items: objectMenu(o.id) })
              }}
              draggable={renamingId !== o.id}
              title="Double-click to rename, drag to reorder. Ctrl-click or Shift-click to pick several."
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_TYPE, o.id)
                e.dataTransfer.effectAllowed = 'move'
              }}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes(ASSET_DRAG) && (isShape(o.kind) || o.kind === 'image')) {
                  // A picture from Project files: texture for a shape, new picture for a panel.
                  e.preventDefault()
                  e.stopPropagation()
                  e.dataTransfer.dropEffect = 'copy'
                  setDropAt({ id: o.id, after: false, onto: true })
                  return
                }
                if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
                e.preventDefault()
                e.stopPropagation()
                const r = e.currentTarget.getBoundingClientRect()
                setDropAt({ id: o.id, after: e.clientY > r.top + r.height / 2 })
              }}
              onDrop={(e) => {
                const asset = e.dataTransfer.getData(ASSET_DRAG)
                if (asset) {
                  e.preventDefault()
                  e.stopPropagation()
                  setDropAt(null)
                  const a = JSON.parse(asset) as { kind: string; id: string }
                  if (a.kind !== 'image') return
                  set({ selectedId: o.id })
                  if (o.kind === 'image') updateObject(o.id, (x) => ({ ...x, imageId: a.id }))
                  else useStore.getState().setTexture(o.id, a.id)
                  return
                }
                const id = e.dataTransfer.getData(DRAG_TYPE)
                if (!id) return
                e.preventDefault()
                e.stopPropagation()
                const r = e.currentTarget.getBoundingClientRect()
                const to = objects.findIndex((x) => x.id === o.id) + (e.clientY > r.top + r.height / 2 ? 1 : 0)
                reorder(id, to)
                setDropAt(null)
              }}
              onDragEnd={() => setDropAt(null)}
            >
              {o.kind === 'image' && o.imageId && images[o.imageId] ? (
                <img className="thumb" src={images[o.imageId].dataUrl} alt="" />
              ) : o.textureId && images[o.textureId] ? (
                <span className="thumb textured" title={`Texture: ${images[o.textureId].name}`}>
                  <img src={images[o.textureId].dataUrl} alt="" />
                  <Icon name={KIND_ICON[o.kind]} size={11} />
                </span>
              ) : (
                <span className="thumb icon"><Icon name={KIND_ICON[o.kind]} /></span>
              )}
              {renamingId === o.id ? <RenameField name={o.name} onDone={(v) => finishRename(o.id, v)} /> : <span className="name">{o.name}</span>}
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
          <p className="hint">Drop pictures, videos or 3D models onto the window, or use Import in the toolbar. Each one becomes something you can move around in 3D.</p>
        </div>
      )}
    </aside>
  )
}

/** Switches the left column between the scene list and Project files. */
export function LeftTabs(): JSX.Element {
  const left = useStore((s) => s.leftPanel)
  const set = useStore((s) => s.set)
  return (
    <div className="left-tabs" role="tablist" aria-label="Left panel">
      <button
        role="tab"
        aria-selected={left === 'scene'}
        className={left === 'scene' ? 'on' : ''}
        onClick={() => set({ leftPanel: 'scene' })}
        // Dragging a picture from Project files over this tab opens the scene list, to drop it on a shape.
        onDragEnter={(e) => e.dataTransfer.types.includes(ASSET_DRAG) && set({ leftPanel: 'scene' })}
        title="Scene list. Drag a picture from Project files here, then onto a shape, to use it as a texture"
      >
        Scene
      </button>
      <button role="tab" aria-selected={left === 'files'} className={left === 'files' ? 'on' : ''} onClick={() => set({ leftPanel: 'files' })}>Project files</button>
    </div>
  )
}
