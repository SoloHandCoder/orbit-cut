import { NODE_SPECS } from '../core/graph'
import type { GEdge, GNode, NodeGraph } from '../core/types'

/** Blocks copied with Ctrl+C. Kept in localStorage so the scripting window and docked scripting share it. */
export interface Clip { v: 1; nodes: GNode[]; edges: GEdge[] }
const KEY = 'orbit-cut:script-clipboard'

/** The chosen blocks and the wires between them. */
export function clipOf(graph: NodeGraph, ids: Iterable<string>): Clip {
  const set = new Set(ids)
  return {
    v: 1,
    nodes: graph.nodes.filter((n) => set.has(n.id)).map((n) => ({ ...n, data: { ...n.data } })),
    edges: graph.edges.filter((e) => set.has(e.source) && set.has(e.target)).map((e) => ({ ...e }))
  }
}

/** Copies of the clip's blocks with new ids, their top-left corner at `at`. */
export function pasteClip(clip: Clip, at: { x: number; y: number }, mkId: (p: string) => string): { nodes: GNode[]; edges: GEdge[] } {
  const nodes = clip.nodes.filter((n) => n.type in NODE_SPECS)
  if (!nodes.length) return { nodes: [], edges: [] }
  const minX = Math.min(...nodes.map((n) => n.position.x)), minY = Math.min(...nodes.map((n) => n.position.y))
  const ids = new Map(nodes.map((n) => [n.id, mkId('n')]))
  return {
    nodes: nodes.map((n) => ({ ...n, id: ids.get(n.id)!, position: { x: Math.round(at.x + n.position.x - minX), y: Math.round(at.y + n.position.y - minY) }, data: { ...n.data } })),
    edges: clip.edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => ({ ...e, id: mkId('e'), source: ids.get(e.source)!, target: ids.get(e.target)! }))
  }
}

export function writeClip(clip: Clip): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(clip))
  } catch {
    // Storage full or unavailable: copying just doesn't happen.
  }
}

export function readClip(): Clip | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Clip | null
    return c && c.v === 1 && Array.isArray(c.nodes) && Array.isArray(c.edges) && c.nodes.length ? c : null
  } catch {
    return null
  }
}
