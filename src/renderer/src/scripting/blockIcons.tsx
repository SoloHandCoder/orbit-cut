import { Icon } from '../ui/icons'

/** Icons for blocks that the shared icon set doesn't draw (16px grid, stroked like the rest). */
const P: Record<string, string> = {
  glideTo: 'M2 5.5h2.5M1.5 8h3M2 10.5h2.5M7 8h6.5M10.5 5l3 3-3 3',
  glideTurn: 'M3.2 10A5 5 0 1 1 8 13M8 13l-2.2-1.6M8 13l-1.4 2',
  glideSize: 'M2.5 13.5l4.5-4.5M2.5 13.5v-3.5M2.5 13.5H6M9.5 2.5h4v4M13.5 2.5L9 7',
  glideProp: 'M2 13.5h12M3 11l3-4 3 2 4-5.5M11 3.5h2v2',
  glideColor: 'M5.5 3c1.8 2.2 3 3.7 3 5.2a3 3 0 0 1-6 0c0-1.5 1.2-3 3-5.2zM11 6.5c1.3 1.6 2.5 2.8 2.5 3.9a2.5 2.5 0 0 1-3.4 2.3',
  lookAt: 'M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  cameraLookAt: 'M1.5 5.5h7.5v6H1.5zM9 7.5l3-1.8v5.6L9 9.5M13 3.5l1.5-1.5M13.5 6h1.5',
  cameraZoom: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.3 10.3l3.2 3.2M7 5v4M5 7h4',
  resetTimer: 'M3.5 9a4.5 4.5 0 1 0 1.3-3.2M3.5 3v3h3M8 7v2.5l1.5 1',
  stopwatch: 'M8 4.5a4.75 4.75 0 1 0 0 9.5 4.75 4.75 0 0 0 0-9.5zM6.5 1.75h3M8 2v2.5M8 9.25l2-2M12.3 4.6l1 1',
  forEachClone: 'M5.5 5.5h7v7h-7zM3.5 10.5v-7h7M7.5 10.5a1.5 1.5 0 1 0 3 0M10.5 10.5V9',
  deleteAllClones: 'M5.5 5.5h7v7h-7zM3.5 10.5v-7h7M7.5 7.5l3 3M10.5 7.5l-3 3',
  cloneCount: 'M5.5 5.5h7v7h-7zM3.5 10.5v-7h7M8.5 8l1-0.8v4.3',
  lerp: 'M2.5 11.5h2M11.5 4.5h2M4.5 11.5l7-7M7 9a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  mapRange: 'M3 2.5v11M13 2v12M3 6l10-3M3 10l10 3',
  ease: 'M2.5 13.5C9 13.5 7 2.5 13.5 2.5M2.5 13.5h.01M13.5 2.5h.01',
  progress: 'M2 6h12v4H2zM2 8h7.5',
  oscillate: 'M3 5h10M3 11h10M11 3l2 2-2 2M5 9l-2 2 2 2',
  randomInt: 'M3 3h10v10H3zM6 6h.01M10 10h.01M8 8h.01M10 6h.01M6 10h.01',
  randomChoice: 'M3 3h10v10H3zM6.3 6.5a1.7 1.7 0 1 1 2.4 1.5c-.5.3-.7.6-.7 1.2M8 11h.01',
  mod: 'M5 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM11 9.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12.5 3.5l-9 9',
  beatPhase: 'M2.5 13V4M13.5 13V4M2.5 12.5c4 0 7-6.5 11-6.5',
  formatNumber: 'M2.5 4.5h4v7h-4zM9.5 4.5h4v7h-4zM8 11.5h.01',
  textFormat: 'M6 2.5c-1.5 0-2 .5-2 2V6c0 1-.5 2-1.5 2 1 0 1.5 1 1.5 2v1.5c0 1.5.5 2 2 2M10 2.5c1.5 0 2 .5 2 2V6c0 1 .5 2 1.5 2-1 0-1.5 1-1.5 2v1.5c0 1.5-.5 2-2 2',
  note: 'M3 2.5h10v7l-3.5 4H3zM9.5 13.5v-4H13M5.5 5.5h5M5.5 8h3',
  frame: 'M2 4.5h12v9H2zM2 4.5v-2h5v2',
  tidy: 'M2.5 3.5h4v3h-4zM9.5 3.5h4v3h-4zM2.5 9.5h4v3h-4zM6.5 5h3M4.5 6.5v3',
  magnet: 'M4 2.5v6a4 4 0 0 0 8 0v-6M4 5.5h2.5M9.5 5.5H12M6.5 2.5v6a1.5 1.5 0 0 0 3 0v-6',
  map: 'M2 4l4-1.5 4 1.5 4-1.5v9.5L10 13.5 6 12 2 13.5zM6 2.5V12M10 4v9.5',
  help: 'M8 1.75a6.25 6.25 0 1 0 0 12.5 6.25 6.25 0 0 0 0-12.5zM6.2 6.2a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.2v.3M8 11.5h.01',
  warn: 'M8 2.5l6 10.5H2zM8 6.5v3M8 11.2h.01',
  cut: 'M4.5 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM11.5 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 10l6.5-8M10 10L3.5 2',
  unlink: 'M6.5 9.5l3-3M5 7.5l-1.5 1.5a2.1 2.1 0 0 0 3 3L8 10.5M11 8.5l1.5-1.5a2.1 2.1 0 0 0-3-3L8 5.5M2.5 2.5l2 2M13.5 13.5l-2-2'
}

export function BlockIcon({ name, size = 14 }: { name: string; size?: number }): JSX.Element {
  const d = P[name]
  if (!d) return <Icon name={name} size={size} />
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}
