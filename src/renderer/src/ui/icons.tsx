import type { SVGProps } from 'react'

/** Small stroke icon set, 16px grid, drawn for Orbit Cut. */
const P: Record<string, string> = {
  plus: 'M8 3v10M3 8h10',
  image: 'M2.5 3.5h11v9h-11zM2.5 10.5l3-3 3 3 2-2 3 3M10.5 6.2a.7.7 0 1 0 0-.01',
  box: 'M8 2l5.5 3v6L8 14l-5.5-3V5zM2.5 5L8 8l5.5-3M8 8v6',
  sphere: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM2 8c0 1.6 2.7 2.8 6 2.8s6-1.2 6-2.8',
  plane: 'M1.5 10.5L5 4.5h9.5L11 10.5z',
  move: 'M8 1.5v13M1.5 8h13M8 1.5L6 3.5M8 1.5l2 2M8 14.5l-2-2M8 14.5l2-2M1.5 8l2-2M1.5 8l2 2M14.5 8l-2-2M14.5 8l-2 2',
  rotate: 'M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.8h-2.8',
  scale: 'M2.5 13.5h5v-5h-5zM7.5 8.5l6-6M9.5 2.5h4v4',
  camera: 'M1.5 4.5h9v7h-9zM10.5 7l4-2.5v7l-4-2.5',
  free: 'M8 1.5L14 5v6l-6 3.5L2 11V5zM8 8.2V14.5M8 8.2L14 5M8 8.2L2 5',
  eye: 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  eyeOff: 'M2 2l12 12M6.6 4c.4-.1.9-.2 1.4-.2 4 0 6.5 4.5 6.5 4.5s-.6 1.1-1.7 2.2M11 11.5c-.9.6-1.9 1-3 1-4 0-6.5-4.5-6.5-4.5s.9-1.6 2.6-3',
  undo: 'M5.5 3L2.5 6l3 3M2.5 6h7a4 4 0 0 1 0 8h-3',
  redo: 'M10.5 3l3 3-3 3M13.5 6h-7a4 4 0 0 0 0 8h3',
  play: 'M4.5 2.8v10.4L13 8z',
  pause: 'M4.5 3v10M11.5 3v10',
  start: 'M3.5 3v10M13 3L6 8l7 5z',
  export: 'M8 1.5v8.5M4.8 6.8L8 10l3.2-3.2M2.5 11v2.5h11V11',
  nodes: 'M2 3.5h4.5v3H2zM9.5 9.5H14v3H9.5zM6.5 5h1.5a1.5 1.5 0 0 1 1.5 1.5v3.5',
  trash: 'M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4',
  copy: 'M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3',
  key: 'M8 2.5l5.5 5.5L8 13.5 2.5 8z',
  close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  file: 'M3.5 1.5h6l3 3v10h-9zM9.5 1.5v3h3',
  folder: 'M1.5 4V13h13V5.5H7.5L6 4z',
  save: 'M2.5 2.5h9l2 2v9h-11zM5 2.5v4h6v-4M5 13.5v-4h6v4',
  text: 'M3 3.5h10M8 3.5v9.5M6 13h4',
  music: 'M6 12V3.5l7.5-1.5V10.5M6 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM13.5 10.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  volume: 'M2 6h2.5L8 3v10L4.5 10H2zM10.5 5.5a3.5 3.5 0 0 1 0 5M12.5 3.5a6.5 6.5 0 0 1 0 9',
  mute: 'M2 6h2.5L8 3v10L4.5 10H2zM10.5 6l4 4M14.5 6l-4 4',
  font: 'M2.5 13.5L6.5 2.5h1l4 11M4 9.5h6M12 8.5c.5-.7 1.2-1 2-1 1 0 1.5.6 1.5 1.5v4.5M15.5 11c-1.8 0-3.3.3-3.3 1.4 0 .7.5 1.1 1.2 1.1 1.1 0 2.1-.8 2.1-2',
  // transitions
  typeOn: 'M2 4.5h7M5.5 4.5v8M11.5 3v10M10 3h3M10 13h3',
  typeOff: 'M2 4.5h7M5.5 4.5v8M11 8h4',
  inLeft: 'M1.5 8h9M7 4.5L10.5 8 7 11.5M13.5 3v10',
  inRight: 'M14.5 8h-9M9 4.5L5.5 8 9 11.5M2.5 3v10',
  drop: 'M8 1.5v9M4.5 7L8 10.5 11.5 7M3 14h10',
  rise: 'M8 14.5v-9M4.5 9L8 5.5 11.5 9M3 2h10',
  spinIn: 'M8 2.5a5.5 5.5 0 1 1-5.2 3.7M2.5 2.5v3.7h3.7M8 8h.01',
  zoom: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.3 10.3L14 14M7 5v4M5 7h4',
  pop: 'M8 4.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M3 13l1-1M12 4l1-1',
  flip: 'M8 1.5v13M6 4L2.5 12.5H6zM10 4l3.5 8.5H10z',
  swing: 'M8 1.5v2M8 3.5L4 12.5M8 3.5l4 9M3 12.5h10',
  fade: 'M3 3h2v10H3zM7 3h2v10H7zM11 3h2v10h-2z',
  outRight: 'M2.5 3v10M5.5 8h9M11 4.5L14.5 8 11 11.5',
  outUp: 'M8 14.5v-12M4.5 6L8 2.5 11.5 6M3 14h10',
  spinOut: 'M8 13.5a5.5 5.5 0 1 1 5.2-3.7M13.5 13.5V9.8H9.8',
  shrink: 'M2.5 2.5l4 4M13.5 2.5l-4 4M2.5 13.5l4-4M13.5 13.5l-4-4M6.5 3v3.5H3M9.5 3v3.5H13M6.5 13v-3.5H3M9.5 13v-3.5H13',
  // motion
  spin: 'M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.8h-2.8',
  bob: 'M1.5 8c1.6-3 3.3-3 4.9 0s3.3 3 4.9 0 2.2-1.5 3.2-1.5',
  pulse: 'M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13',
  wobble: 'M1.5 8l2-3 2 6 2-7 2 8 2-6 2 4 1.5-2',
  orbit: 'M8 6.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM14.5 8c0 1.9-2.9 3.5-6.5 3.5S1.5 9.9 1.5 8 4.4 4.5 8 4.5s6.5 1.6 6.5 3.5z',
  time: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM8 4.5V8l2.5 1.5',
  number: 'M5.5 2.5l-1 11M11.5 2.5l-1 11M2.5 6h11M2 10h11',
  add: 'M8 3v10M3 8h10',
  multiply: 'M4 4l8 8M12 4l-8 8',
  sin: 'M1.5 8c1.1-4.5 2.2-4.5 3.25 0s2.15 4.5 3.25 0 2.2-4.5 3.25 0 2.15 4.5 3.25 0',
  output: 'M2.5 8h8M7.5 4.5L11 8l-3.5 3.5M13.5 2.5v11'
}

export type IconName = keyof typeof P

export const KIND_ICON = { image: 'image', box: 'box', sphere: 'sphere', plane: 'plane', camera: 'camera', text: 'text' } as const

export function Icon({ name, size = 16, ...rest }: { name: IconName | string; size?: number } & SVGProps<SVGSVGElement>): JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      <path d={P[name] ?? P.plus} />
    </svg>
  )
}
