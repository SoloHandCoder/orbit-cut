import { selectionOf, useStore } from '../store'
import { useSettings } from '../appSettings'
import { TRANSITIONS, transitionAllowed, type TransitionKind } from '../core/transitions'
import { behaviorScript, BEHAVIORS, recipeScript, RECIPES, type BehaviorKind, type RecipeKind } from '../core/scripts'
import { uid } from '../core/ids'
import { isShape, type Finish, type ObjectKind, type ShapeKind } from '../core/types'
import { KIND_ICON } from './icons'
import { kindName } from '../core/factory'
import { TEXT_PRESETS } from '../core/textPresets'
import type { MenuItem } from './Menu'
import { TRANSITION_ICONS } from './TransitionsPanel'
import { addEmitter, createCamPath, useFeatures, type SafeZone } from '../features'
import { EMITTER_LABELS } from '../core/particles'
import { EMITTER_PRESETS } from '../core/types'
import { SAFE_ZONES, SAFE_ZONE_ORDER } from '../viewport/SafeZones'

const st = (): ReturnType<typeof useStore.getState> => useStore.getState()
const FINISHES: [Finish, string][] = [['matte', 'Matte'], ['glossy', 'Glossy'], ['metal', 'Metal'], ['glow', 'Glow'], ['wire', 'Wireframe']]

export function addItems(at?: { x: number; y: number; z: number }): MenuItem[] {
  return [
    { label: 'Images…', icon: 'image', shortcut: 'Ctrl+I', onSelect: async () => st().addImages(await window.api.importImages()) },
    { label: 'Text', icon: 'text', shortcut: 'T', onSelect: () => { st().addText(); if (at) moveSelected(at) } },
    { label: 'Styled text', icon: 'text', submenu: TEXT_PRESETS.map((p): MenuItem => ({ label: p.label, onSelect: () => {
      st().addText()
      const id = st().selectedId
      if (id) st().updateText(id, p.style)
      if (at) moveSelected(at)
    } })) },
    { label: 'Video…', icon: 'video', onSelect: () => void importAndPlace('video') },
    { label: '3D model…', icon: 'model', onSelect: () => void importAndPlace('model') },
    { label: 'Audio…', icon: 'music', onSelect: async () => st().addSounds(await window.api.importAudio()) },
    { kind: 'separator' },
    { label: 'Shapes', icon: 'shapes', submenu: shapeItems(at) },
    { label: 'Particles', icon: 'particles', submenu: EMITTER_PRESETS.map((p): MenuItem => ({ label: EMITTER_LABELS[p], onSelect: () => void addEmitter(p, at) })) }
  ]
}

/** Platform safe zones over Camera view (TikTok, Shorts, Reels, YouTube). */
function safeZoneItems(): MenuItem[] {
  const cur = useFeatures.getState().safeZone
  const pick = (z: SafeZone): void => {
    useFeatures.setState({ safeZone: z })
    if (z !== 'off' && st().view !== 'camera') st().set({ view: 'camera' })
  }
  return [
    { label: 'Off', checked: cur === 'off', onSelect: () => pick('off') },
    ...SAFE_ZONE_ORDER.map((z): MenuItem => ({ label: SAFE_ZONES[z].name, checked: cur === z, onSelect: () => pick(z) }))
  ]
}

/** The Shapes menu, in groups. Every shape kind appears once. */
export const SHAPE_GROUPS: [string, ShapeKind[]][] = [
  ['Basic', ['box', 'roundedBox', 'sphere', 'icosphere', 'cylinder', 'tube', 'cone', 'pyramid', 'capsule', 'hexagon', 'wedge']],
  ['Curvy', ['torus', 'knot', 'spring', 'teardrop', 'ring', 'disc', 'plane']],
  ['Symbols', ['star', 'heart', 'arrow', 'plus', 'moon', 'bolt', 'gem']]
]

/** Every built-in shape, plus the star field. */
export function shapeItems(at?: { x: number; y: number; z: number }): MenuItem[] {
  const item = (k: ShapeKind): MenuItem => ({ label: kindName(k), icon: KIND_ICON[k], onSelect: () => st().addObject(k, at) })
  return SHAPE_GROUPS.flatMap(([label, kinds], i): MenuItem[] => [
    ...(i > 0 ? [{ kind: 'separator' } as MenuItem] : []),
    { kind: 'heading', label },
    ...kinds.map(item)
  ]).concat([{ kind: 'separator' }, { kind: 'heading', label: 'Backdrops' }, { label: 'Star field', icon: 'particles', onSelect: () => st().addObject('particles') }])
}

/** Pick files, put them in Project files, and add each to the scene. */
export async function importAndPlace(kind: 'video' | 'model'): Promise<void> {
  const ids = await st().importToLibrary(kind)
  for (const id of ids) st().placeAsset(kind, id)
}

function moveSelected(at: { x: number; y: number; z: number }): void {
  const id = st().selectedId
  if (!id) return
  st().updateObject(id, (o) => ({ ...o, base: { ...o.base, px: +at.x.toFixed(2), py: +(at.y + 0.5).toFixed(2), pz: +at.z.toFixed(2) } }), false)
}

/** Right-click on empty space. */
export function sceneMenu(at?: { x: number; y: number; z: number }): MenuItem[] {
  const s = st()
  const settings = useSettings.getState()
  return [
    { label: 'Add', icon: 'plus', submenu: addItems(at) },
    { label: 'Paste', icon: 'paste', shortcut: 'Ctrl+V', disabled: !s.canPaste(), onSelect: () => st().paste() },
    { kind: 'separator' },
    { label: 'Camera view', checked: s.view === 'camera', icon: 'camera', shortcut: 'C', onSelect: () => st().set({ view: st().view === 'camera' ? 'free' : 'camera' }) },
    { label: 'Show floor grid', checked: settings.settings.showGrid, onSelect: () => settings.update({ showGrid: !settings.settings.showGrid }) },
    { label: 'Framing guides', checked: settings.settings.framingGuides, onSelect: () => settings.update({ framingGuides: !settings.settings.framingGuides }) },
    { label: 'Safe zones', submenu: safeZoneItems() },
    { kind: 'separator' },
    { label: 'Project settings', icon: 'sliders', onSelect: () => st().set({ selectedId: null }) },
    { label: 'Settings…', icon: 'settings', shortcut: 'Ctrl+,', onSelect: () => st().set({ settingsOpen: 'general' }) }
  ]
}

/** Right-click on an object (in the 3D view or the scene list). */
export function objectMenu(id: string): MenuItem[] {
  const s = st()
  const sel = selectionOf(s)
  if (sel.length > 1 && sel.includes(id)) return multiMenu(sel)
  const o = s.project.objects.find((x) => x.id === id)
  if (!o) return sceneMenu()
  const isCam = o.id === s.project.cameraId
  const select = (): void => st().set({ selectedId: id, selectedClipId: null })
  const transitions = (dir: 'in' | 'out'): MenuItem[] =>
    (Object.entries(TRANSITIONS) as [TransitionKind, (typeof TRANSITIONS)[TransitionKind]][])
      .filter(([, t]) => t.dir === dir && transitionAllowed(t, o.kind))
      .map(([k, t]) => ({ label: t.label, icon: TRANSITION_ICONS[k], onSelect: () => { select(); st().applyTransition(k, 0.8) } }))

  if (isCam) {
    return [
      { kind: 'heading', label: o.name },
      { label: s.view === 'camera' ? 'Back to free view' : 'Look through camera', icon: 'camera', shortcut: 'C', onSelect: () => st().set({ view: st().view === 'camera' ? 'free' : 'camera' }) },
      { label: 'Focus', icon: 'target', shortcut: 'F', onSelect: () => { select(); st().focusSelected() } },
      { label: o.camPath ? 'Edit camera path' : 'Draw a camera path', icon: 'orbit', onSelect: () => {
        select()
        st().set({ inspectorTab: 'properties', view: 'free' })
        if (!o.camPath) createCamPath()
      } },
      { label: 'Motion', icon: 'nodes', submenu: (Object.keys(BEHAVIORS) as BehaviorKind[]).filter((k) => k === 'shake' || k === 'sway' || k === 'bob' || k === 'orbit').map((k) => ({
        label: BEHAVIORS[k].label, icon: k, onSelect: () => { st().addScript(behaviorScript(k, o, uid)) }
      })) },
      { label: 'Reset position', icon: 'reset', onSelect: () => st().resetTransform(id, 'position') }
    ]
  }

  return [
    { kind: 'heading', label: o.name },
    { label: 'Copy', icon: 'copy', shortcut: 'Ctrl+C', onSelect: () => { select(); st().copySelected() } },
    { label: 'Paste', icon: 'paste', shortcut: 'Ctrl+V', disabled: !s.canPaste(), onSelect: () => st().paste() },
    { label: 'Duplicate', icon: 'copy', shortcut: 'Ctrl+D', onSelect: () => { select(); st().duplicateSelected() } },
    { label: 'Rename', icon: 'text', shortcut: 'F2', onSelect: () => st().set({ selectedId: id, renamingId: id }) },
    { label: o.visible ? 'Hide' : 'Show', icon: o.visible ? 'eyeOff' : 'eye', onSelect: () => st().updateObject(id, (x) => ({ ...x, visible: !x.visible })) },
    { label: 'Focus', icon: 'target', shortcut: 'F', onSelect: () => { select(); st().focusSelected() } },
    { kind: 'separator' },
    { label: 'Bring in', icon: 'inLeft', submenu: transitions('in') },
    { label: 'Take out', icon: 'outRight', submenu: transitions('out') },
    { label: 'Add motion', icon: 'nodes', submenu: (Object.keys(BEHAVIORS) as BehaviorKind[]).map((k) => ({
      label: BEHAVIORS[k].label, icon: k, onSelect: () => { st().addScript(behaviorScript(k, o, uid)) }
    })) },
    { label: 'Add script', icon: 'everySeconds', submenu: (Object.keys(RECIPES) as RecipeKind[]).filter((k) => !RECIPES[k].text || o.kind === 'text').map((k) => ({
      label: RECIPES[k].label, icon: `recipe-${k}`, onSelect: () => {
        const r = recipeScript(k, o, uid)
        st().addScript(r.script, r.variables)
      }
    })) },
    ...(isShape(o.kind) ? [{ label: 'Finish', icon: 'sphere', submenu: FINISHES.map(([f, label]): MenuItem => ({ label, checked: (o.finish ?? 'matte') === f, onSelect: () => st().setFinish(id, f) })) } as MenuItem] : []),
    { kind: 'separator' },
    { label: 'Move in front of camera', icon: 'camera', onSelect: () => st().bringToCamera(id) },
    { label: 'Reset', icon: 'reset', submenu: [
      { label: 'Position', onSelect: () => st().resetTransform(id, 'position') },
      { label: 'Rotation', onSelect: () => st().resetTransform(id, 'rotation') },
      { label: 'Scale', onSelect: () => st().resetTransform(id, 'scale') }
    ] },
    { kind: 'separator' },
    { label: 'Delete', icon: 'trash', shortcut: 'Del', danger: true, onSelect: () => { select(); st().removeSelected() } }
  ]
}

/** Right-click on one of several selected objects. */
function multiMenu(ids: string[]): MenuItem[] {
  const s = st()
  const objs = ids.map((id) => s.project.objects.find((o) => o.id === id)).filter((o) => !!o)
  const allHidden = objs.every((o) => !o!.visible)
  const transitions = (dir: 'in' | 'out'): MenuItem[] =>
    (Object.entries(TRANSITIONS) as [TransitionKind, (typeof TRANSITIONS)[TransitionKind]][])
      .filter(([, t]) => t.dir === dir && objs.some((o) => transitionAllowed(t, o!.kind)))
      .map(([k, t]) => ({ label: t.label, icon: TRANSITION_ICONS[k], onSelect: () => st().applyTransition(k, 0.8, 0.2) }))
  return [
    { kind: 'heading', label: `${ids.length} objects` },
    { label: 'Copy', icon: 'copy', shortcut: 'Ctrl+C', onSelect: () => st().copySelected() },
    { label: 'Paste', icon: 'paste', shortcut: 'Ctrl+V', disabled: !s.canPaste(), onSelect: () => st().paste() },
    { label: 'Duplicate', icon: 'copy', shortcut: 'Ctrl+D', onSelect: () => st().duplicateSelected() },
    { label: allHidden ? 'Show' : 'Hide', icon: allHidden ? 'eye' : 'eyeOff', onSelect: () => st().setVisible(ids, allHidden) },
    { kind: 'separator' },
    { label: 'Bring in, one after another', icon: 'inLeft', submenu: transitions('in') },
    { label: 'Take out, one after another', icon: 'outRight', submenu: transitions('out') },
    { label: 'Spread across', disabled: ids.length < 3, onSelect: () => st().spreadSelected('px') },
    { kind: 'separator' },
    { label: 'Select all', shortcut: 'Ctrl+A', onSelect: () => st().selectAll() },
    { label: 'Delete', icon: 'trash', shortcut: 'Del', danger: true, onSelect: () => st().removeSelected() }
  ]
}
