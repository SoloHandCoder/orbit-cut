import { createContext } from 'react'
import type { Issue, Val } from '../core/graph'
import type { NodeGraph, Variable, VarType } from '../core/types'
import type { MenuItem } from '../ui/Menu'

export interface CanvasObject { id: string; name: string }

/** What every block on the canvas can read and do. */
export interface Ctx {
  graph: NodeGraph
  values: Record<string, Val>
  variables: Variable[]
  objects: CanvasObject[]
  images: CanvasObject[]
  /** Mistakes found in the script, by block id. */
  issues: Record<string, Issue>
  /** Blocks that ran on the frame at the playhead. */
  ran: Set<string>
  /** Inputs and outputs that have a wire, as `nodeId:handleId`. */
  wired: Set<string>
  update: (id: string, patch: Record<string, number | string | null>) => void
  /** Notes and frames: new size (and place, when resized from the left or top). */
  resize: (id: string, r: { x: number; y: number; width: number; height: number }) => void
  newVariable: (type: VarType) => string
  openMenu: (x: number, y: number, items: MenuItem[]) => void
}
export const GraphCtx = createContext<Ctx | null>(null)

export const DRAG_TYPE = 'application/x-orbit-node'
/** A variable dragged from the Variables panel. */
export const VAR_DRAG = 'application/x-orbit-var'
/** An object dragged from the Objects panel. */
export const OBJ_DRAG = 'application/x-orbit-object'

export const VAR_TYPE_LABEL: Record<VarType, string> = {
  number: 'number', bool: 'true/false', color: 'color', text: 'text', vector: 'position', object: 'object'
}
export const VAR_ICON: Record<VarType, string> = {
  number: 'varNumber', bool: 'varBool', color: 'varColor', text: 'text', vector: 'move', object: 'box'
}
