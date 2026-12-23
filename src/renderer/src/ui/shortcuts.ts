/** plain: the left side is a description (mouse actions), not keys to press. */
export const SHORTCUTS: { group: string; plain?: boolean; items: [string, string][] }[] = [
  {
    group: 'Playback',
    items: [['Space', 'Play or pause'], ['← / →', 'Step one frame'], [', / .', 'Previous or next keyframe'], ['[ / ]', 'Previous or next beat'], ['Home / End', 'Jump to start or end']]
  },
  {
    group: 'Editing',
    items: [
      ['W / E / R', 'Move, rotate, scale'], ['T', 'Add text'], ['Ctrl+I', 'Import images'],
      ['Ctrl+C / Ctrl+V', 'Copy, paste'], ['Ctrl+D', 'Duplicate'], ['Ctrl+A', 'Select all objects'], ['F2', 'Rename'], ['Delete', 'Delete keyframe, clip or object'], ['Esc', 'Clear selection'],
      ['Ctrl+Z / Ctrl+Shift+Z', 'Undo, redo']
    ]
  },
  {
    group: 'View and windows',
    items: [['Ctrl+P', 'Find any command'], ['C', 'Free view or camera view'], ['F', 'Focus on the selection'], ['Ctrl+K', 'Scripting window'], ['Ctrl+L', 'Project files'], ['Ctrl+,', 'Settings'], ['Ctrl+= / Ctrl+-', 'Bigger or smaller interface'], ['?', 'This list']]
  },
  {
    group: 'Files',
    items: [['Ctrl+N', 'New project'], ['Ctrl+O', 'Open'], ['Ctrl+S / Ctrl+Shift+S', 'Save, save as'], ['Ctrl+E', 'Export MP4']]
  },
  {
    group: 'Mouse',
    plain: true,
    items: [['Drag a number', 'Scrub its value'], ['Ctrl + scroll on the timeline', 'Zoom in or out'], ['Drag in the scene list', 'Reorder'], ['Right-click the 3D view or a name', 'Add, edit and effects menu'], ['Drag the End marker', 'Change the video length'], ['Ctrl or Shift + click', 'Pick several objects'], ['Alt + drag a keyframe', 'Place it without snapping (frames and beats)'], ['Right-drag in the 3D view', 'Pan the view']]
  }
]
