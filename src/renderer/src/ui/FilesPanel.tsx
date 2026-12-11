import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { isShape, type AssetKind, type FontAsset } from '../core/types'
import { Icon } from './icons'
import { Menu, type MenuItem } from './Menu'
import { ASSET_DRAG, assetUsage, dataUrlBytes, fmtBytes, kindOfFile, readAsDataUrl } from './files'
import { ensureFont, fontFamily } from '../viewport/textCanvas'
import { LeftTabs } from './Outliner'

type Filter = 'all' | AssetKind
const FILTERS: [Filter, string][] = [['all', 'All'], ['image', 'Pictures'], ['video', 'Videos'], ['model', '3D'], ['sound', 'Sounds'], ['font', 'Fonts']]
const fmtDur = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

function Rename({ name, onDone }: { name: string; onDone: (v: string | null) => void }): JSX.Element {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return (
    <input
      ref={ref}
      className="rename"
      aria-label="File name"
      defaultValue={name}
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

function FontSample({ font }: { font: FontAsset }): JSX.Element {
  const fonts = useStore((s) => s.project.fonts)
  const style = { font: font.id, weight: 400, italic: false } as Parameters<typeof fontFamily>[0]
  const [family, setFamily] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    ensureFont(style, fonts).then(() => alive && setFamily(fontFamily(style, fonts)))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [font.id, fonts])
  return <span className="font-sample" style={{ fontFamily: family ?? undefined }}>Aa</span>
}

/** Every picture, sound and font in the project, whether or not it's in the scene yet. */
export function FilesPanel(): JSX.Element {
  const project = useStore((s) => s.project)
  const selectedId = useStore((s) => s.selectedId)
  const s = useStore.getState()
  const [filter, setFilter] = useState<Filter>('all')
  const [picked, setPicked] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)
  const [over, setOver] = useState(false)
  const [playing, setPlaying] = useState<string | null>(null)
  const player = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => player.current?.pause(), [])

  const images = Object.values(project.images)
  const sounds = Object.values(project.sounds)
  const fonts = Object.values(project.fonts)
  const models = Object.values(project.models)
  const videos = Object.values(project.videos)
  const total = useMemo(
    () => [...images, ...sounds, ...fonts, ...models, ...videos].reduce((n, a) => n + dataUrlBytes(a.dataUrl), 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.images, project.sounds, project.fonts, project.models, project.videos]
  )
  const selected = project.objects.find((o) => o.id === selectedId)
  const shape = selected && isShape(selected.kind) ? selected : undefined
  const text = selected?.kind === 'text' ? selected : undefined

  const preview = (id: string, url: string): void => {
    player.current?.pause()
    if (playing === id) return setPlaying(null)
    const a = new Audio(url)
    a.onended = () => setPlaying(null)
    a.play().catch(() => setPlaying(null))
    player.current = a
    setPlaying(id)
  }

  const itemsFor = (kind: AssetKind, id: string, name: string): MenuItem[] => {
    const used = assetUsage(project, kind, id)
    const common: MenuItem[] = [
      { kind: 'separator' },
      { label: 'Rename', icon: 'text', shortcut: 'F2', onSelect: () => setRenaming(id) },
      {
        label: used.count ? `Delete (also ${kind === 'font' ? 'resets' : 'removes'} ${used.text})` : 'Delete',
        icon: 'trash',
        danger: true,
        onSelect: () => s.removeAsset(kind, id)
      }
    ]
    if (kind === 'image') {
      return [
        { kind: 'heading', label: name },
        { label: 'Add to scene as a panel', icon: 'plus', onSelect: () => s.placeAsset('image', id) },
        shape
          ? { label: `Use as texture on ${shape.name}`, icon: 'texture', onSelect: () => s.setTexture(shape.id, id) }
          : { label: 'Use as texture (select a shape first)', icon: 'texture', disabled: true },
        { label: project.backgroundImageId === id ? 'Background picture' : 'Set as background', icon: 'camera', checked: project.backgroundImageId === id, onSelect: () => s.edit((p) => ({ ...p, backgroundImageId: id })) },
        ...common
      ]
    }
    if (kind === 'sound') {
      return [
        { kind: 'heading', label: name },
        { label: 'Add at the playhead', icon: 'plus', onSelect: () => s.placeAsset('sound', id) },
        { label: 'Find the beats', icon: 'beat', onSelect: () => s.detectBeats(id) },
        ...common
      ]
    }
    if (kind === 'model') {
      return [{ kind: 'heading', label: name }, { label: 'Add to scene', icon: 'plus', onSelect: () => s.placeAsset('model', id) }, ...common]
    }
    if (kind === 'video') {
      return [
        { kind: 'heading', label: name },
        { label: 'Add to scene at the playhead', icon: 'plus', onSelect: () => s.placeAsset('video', id) },
        { label: 'Add its sound to the timeline', icon: 'music', onSelect: () => void s.addVideoSound(id) },
        ...common
      ]
    }
    return [
      { kind: 'heading', label: name },
      { label: text ? `Use on ${text.name}` : 'Add a text in this font', icon: 'font', onSelect: () => s.placeAsset('font', id) },
      ...common
    ]
  }
  const openMenu = (e: React.MouseEvent, kind: AssetKind, id: string, name: string): void => {
    e.preventDefault()
    e.stopPropagation()
    setPicked(id)
    setMenu({ x: e.clientX, y: e.clientY, items: itemsFor(kind, id, name) })
  }
  const dragStart = (e: React.DragEvent, kind: AssetKind, id: string): void => {
    e.dataTransfer.setData(ASSET_DRAG, JSON.stringify({ kind, id }))
    e.dataTransfer.effectAllowed = 'copy'
  }
  const rename = (kind: AssetKind, id: string) => (v: string | null): void => {
    setRenaming(null)
    if (v?.trim()) s.renameAsset(kind, id, v)
  }
  const row = (kind: AssetKind, id: string, name: string, body: JSX.Element, meta: string): JSX.Element => {
    const used = assetUsage(project, kind, id)
    return (
      <li
        key={id}
        className={`file-row kind-${kind} ${picked === id ? 'sel' : ''}`}
        draggable={renaming !== id}
        onDragStart={(e) => dragStart(e, kind, id)}
        onClick={() => setPicked(id)}
        onDoubleClick={() => s.placeAsset(kind, id)}
        onContextMenu={(e) => openMenu(e, kind, id, name)}
        onKeyDown={(e) => {
          if (e.key === 'F2') setRenaming(id)
          if (e.key === 'Enter') s.placeAsset(kind, id)
        }}
        tabIndex={0}
        title={kind === 'image' ? 'Double-click to add it to the scene. Drag it onto a shape in the scene list to use it as a texture' : 'Double-click to add it'}
      >
        {body}
        <span className="file-info">
          {renaming === id ? <Rename name={name} onDone={rename(kind, id)} /> : <span className="file-name">{name}</span>}
          <span className="file-meta">{meta}</span>
          <span className={`file-used ${used.count ? '' : 'unused'}`}>{used.count ? `Used: ${used.text}` : 'Not used yet'}</span>
        </span>
        <button className="icon-btn small file-more" aria-label={`More for ${name}`} title="More" onClick={(e) => openMenu(e, kind, id, name)}>
          <Icon name="chevron" size={12} />
        </button>
      </li>
    )
  }

  const onDrop = async (e: React.DragEvent): Promise<void> => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    e.stopPropagation()
    setOver(false)
    const files = [...e.dataTransfer.files]
    for (const kind of ['image', 'video', 'model', 'sound', 'font'] as AssetKind[]) {
      const these = files.filter((f) => kindOfFile(f.name) === kind)
      if (these.length) await s.addToLibrary(kind, await Promise.all(these.map(readAsDataUrl)))
    }
  }

  const show = (k: AssetKind): boolean => filter === 'all' || filter === k
  const count: Record<Filter, number> = {
    all: images.length + sounds.length + fonts.length + models.length + videos.length,
    image: images.length, sound: sounds.length, font: fonts.length, model: models.length, video: videos.length
  }
  const importMenu: MenuItem[] = [
    { label: 'Pictures…', icon: 'image', onSelect: () => s.importToLibrary('image') },
    { label: 'Videos…', icon: 'video', onSelect: () => s.importToLibrary('video') },
    { label: '3D models…', icon: 'model', onSelect: () => s.importToLibrary('model') },
    { label: 'Sounds or music…', icon: 'music', onSelect: () => s.importToLibrary('sound') },
    { label: 'Font…', icon: 'font', onSelect: () => s.importToLibrary('font') }
  ]

  return (
    <aside
      className={`panel files ${over ? 'drop-over' : ''}`}
      aria-label="Project files"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        e.stopPropagation()
        setOver(true)
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setOver(false)}
      onDrop={onDrop}
    >
      {menu && <Menu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
      <div className="panel-head">
        <LeftTabs />
      </div>
      <div className="files-head">
        <button
          className="tb-btn small"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            setMenu({ x: r.left, y: r.bottom + 4, items: importMenu })
          }}
        >
          <Icon name="plus" size={13} /> Import
        </button>
        <span className="muted files-total" title="Everything is stored inside the .orbit project file">{count.all ? `${count.all} ${count.all === 1 ? 'file' : 'files'}, ${fmtBytes(total)}` : ''}</span>
      </div>
      <div className="seg small files-filter" role="tablist" aria-label="Show">
        {FILTERS.map(([f, label]) => (
          <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {label}
            {count[f] > 0 && <span className="n">{count[f]}</span>}
          </button>
        ))}
      </div>

      {count.all === 0 ? (
        <div className="files-empty">
          <Icon name="library" size={26} />
          <p><strong>No files yet.</strong></p>
          <p>Drop pictures, videos, 3D models, sounds or fonts here, or press Import. They're saved in the project, and stay out of the scene until you add them.</p>
        </div>
      ) : (
        <div className="files-list">
          {show('image') && images.length > 0 && (
            <section>
              {filter === 'all' && <h4>Pictures</h4>}
              <ul className="file-grid">
                {images.map((a) =>
                  row('image', a.id, a.name, <img className="file-thumb" src={a.dataUrl} alt="" draggable={false} />, `${a.width}×${a.height}, ${fmtBytes(dataUrlBytes(a.dataUrl))}`)
                )}
              </ul>
            </section>
          )}
          {show('video') && videos.length > 0 && (
            <section>
              {filter === 'all' && <h4>Videos</h4>}
              <ul className="file-grid">
                {videos.map((a) =>
                  row('video', a.id, a.name, a.poster ? <img className="file-thumb" src={a.poster} alt="" draggable={false} /> : <span className="file-thumb icon"><Icon name="video" size={22} /></span>, `${fmtDur(a.duration)}, ${a.width}×${a.height}, ${fmtBytes(dataUrlBytes(a.dataUrl))}`)
                )}
              </ul>
            </section>
          )}
          {show('model') && models.length > 0 && (
            <section>
              {filter === 'all' && <h4>3D models</h4>}
              <ul className="file-rows">
                {models.map((a) =>
                  row('model', a.id, a.name, <span className="font-sample"><Icon name="model" size={16} /></span>, `${a.animations.length ? `${a.animations.length} ${a.animations.length === 1 ? 'animation' : 'animations'}, ` : ''}${fmtBytes(dataUrlBytes(a.dataUrl))}`)
                )}
              </ul>
            </section>
          )}
          {show('sound') && sounds.length > 0 && (
            <section>
              {filter === 'all' && <h4>Sounds</h4>}
              <ul className="file-rows">
                {sounds.map((a) =>
                  row(
                    'sound',
                    a.id,
                    a.name,
                    <button
                      className={`file-play ${playing === a.id ? 'on' : ''}`}
                      aria-label={playing === a.id ? `Stop ${a.name}` : `Play ${a.name}`}
                      title={playing === a.id ? 'Stop' : 'Listen'}
                      onClick={(e) => {
                        e.stopPropagation()
                        preview(a.id, a.dataUrl)
                      }}
                    >
                      <Icon name={playing === a.id ? 'pause' : 'play'} size={13} />
                    </button>,
                    `${fmtDur(a.duration)}, ${fmtBytes(dataUrlBytes(a.dataUrl))}`
                  )
                )}
              </ul>
            </section>
          )}
          {show('font') && fonts.length > 0 && (
            <section>
              {filter === 'all' && <h4>Fonts</h4>}
              <ul className="file-rows">{fonts.map((a) => row('font', a.id, a.name, <FontSample font={a} />, fmtBytes(dataUrlBytes(a.dataUrl))))}</ul>
            </section>
          )}
          {show(filter === 'all' ? 'image' : filter) && count[filter] === 0 && <p className="hint">None yet. Press Import or drop some here.</p>}
          <p className="hint files-tip">Double-click a file, or drag it onto the 3D view, to add it. To texture a shape, drag a picture over the Scene tab and drop it on the shape.</p>
        </div>
      )}
    </aside>
  )
}
