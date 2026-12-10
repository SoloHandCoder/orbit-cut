import type { Ease } from './types'

export const EASE_PRESETS: Record<string, Ease> = {
  Linear: { x1: 0, y1: 0, x2: 1, y2: 1 },
  'Ease in': { x1: 0.42, y1: 0, x2: 1, y2: 1 },
  'Ease out': { x1: 0, y1: 0, x2: 0.58, y2: 1 },
  'Ease in-out': { x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
  Smooth: { x1: 0.65, y1: 0, x2: 0.35, y2: 1 },
  Snap: { x1: 0.9, y1: 0, x2: 0.1, y2: 1 },
  'Fast start': { x1: 0.05, y1: 0.9, x2: 0.3, y2: 1 },
  'Slow start': { x1: 0.8, y1: 0, x2: 0.95, y2: 0.4 },
  Overshoot: { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 },
  'Wind up': { x1: 0.36, y1: -0.6, x2: 0.66, y2: -0.1 },
  'Wind up + overshoot': { x1: 0.68, y1: -0.6, x2: 0.32, y2: 1.6 }
}

export const DEFAULT_EASE: Ease = EASE_PRESETS['Ease in-out']
