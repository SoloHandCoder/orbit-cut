<p align="center">
  <img src="docs/media/icon.png" width="96" alt="Orbit Cut icon">
</p>

<h1 align="center">Orbit Cut</h1>

<p align="center">
  A simple 3D animation editor for making clips.<br>
  Drop images into 3D, fly a camera through them, add transitions, text and music, and export an MP4.
</p>

<p align="center">
  <a href="https://github.com/SoloHandCoder/orbit-cut/releases/latest"><b>Download for Windows</b></a>
</p>

<p align="center">
  <img src="docs/media/demo.gif" width="720" alt="A clip made in Orbit Cut: three image panels fly in, the camera drifts past, and a title types on">
</p>
<p align="center"><sub>Exported straight from the app.</sub></p>

## The editor

<img src="docs/media/editor.gif" alt="Scrubbing and playing the timeline in the editor">

Scene on the left, 3D view in the middle, properties on the right, timeline and speed curve underneath.

## What's in it

### Images as panels
Import PNG, JPG, WebP, GIF or SVG with the button, Ctrl+I, or by dragging onto the window. Each one
becomes a textured panel at its real aspect ratio. There are also box, sphere and plane shapes.

### Camera
Move it, aim it at a point or an object, roll it, and zoom it (field of view). **Camera view** (C) shows
exactly what gets exported.

<img src="docs/media/camera-view.png" alt="Camera view showing the exact frame that will be exported">

### Keyframes and speed curves
With Auto-key on, changing any value at a new time sets a keyframe. The diamond next to each value adds
or removes one. Click the bar between two keyframes to shape the move with a curve, CapCut style.
There are 11 presets, including overshoot and wind-up.

<img src="docs/media/speed-curve.png" alt="Speed curve editor with presets">

### Text
Add text with the Text button or T. Pick a system font or drop in your own `.ttf`/`.otf`, then set weight,
italic, alignment, line height, letter spacing, outline and a background box. Text is a real object in the
scene, so it moves, spins and fades like everything else. The **Type on** and **Type off** transitions
(or the Text reveal value) give you a typing effect.

<img src="docs/media/text.png" alt="Text object selected with its font and style controls">

### Audio
Import MP3, WAV, OGG, M4A or FLAC with the Audio button, or drag files in. Each sound gets a lane with its
waveform under the timeline. Drag a clip to move it, drag its edges to trim, and set volume, fade in and
fade out. Audio plays in sync while you preview and is mixed into the exported MP4.

<img src="docs/media/audio.png" alt="Audio lane with a waveform under the timeline">

### Transitions
One-click fly in/out, drop, rise, spin, zoom punch, pop, flip, swing, fade, shrink, plus type on/off for
text.

### Scripting window
Visual scripting in its own window (Scripting button or Ctrl+K), so you can put it on a second monitor.
Connect blocks to make motion that keeps going on top of your keyframes: spin, float, pulse, wobble and
orbit, plus math blocks (time, number, add, multiply, wave) wired to any property. Every block shows its
live value at the playhead.

<img src="docs/media/scripting.png" alt="Scripting window with Float and Wobble blocks wired to outputs">

### MP4 export
16:9, 9:16 or 1:1 at 720p, 1080p or 4K, and 24, 30 or 60 fps. Every frame is rendered in full and
encoded with H.264 by a bundled ffmpeg, so the video never stutters, and the audio is mixed in as AAC.

<img src="docs/media/export.png" alt="Export dialog">

### Start screen
Opens with your recent projects and four starting points: Blank, Title intro, Kinetic words and Product spin.
If Orbit Cut ever closes before you saved, the start screen offers to restore the autosaved copy.

<img src="docs/media/welcome.png" alt="Start screen with templates and recent projects">

### Settings
Open with the gear in the toolbar or Ctrl+,.

- **Updates**: check now, check on start, download automatically, and a link to the release notes.
- **General**: autosave interval, the start screen, and clearing recent projects.
- **Editor**: the speed curve new keyframes start with, auto-key, snapping for keyframes, moving and rotating,
  the floor grid, and rule-of-thirds guides in camera view.
- **Export**: the resolution, frame rate and quality the export window starts with, and opening the folder when done.
- **Performance**: preview quality for slower computers (exports are always full quality).
- **Shortcuts**: every keyboard shortcut. Press ? to jump straight there.

<img src="docs/media/settings.png" alt="Settings window on the Updates page">

### Also
- Projects save as `.orbit` files with images, fonts and audio embedded.
- Undo and redo for everything.
- Asks before closing or switching projects with unsaved changes.
- Remembers the window's size and position.
- Double-click a name in the scene list to rename it, and drag to reorder.

## Shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Step one frame |
| W / E / R | Move / rotate / scale |
| C | Toggle camera view |
| T | Add text |
| , / . | Previous / next keyframe |
| F2 | Rename selected |
| ? | Show all shortcuts |
| Ctrl+, | Settings |
| Delete | Delete selected keyframe or object |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo |
| Ctrl+S / Ctrl+O / Ctrl+N | Save / open / new |
| Ctrl+D | Duplicate |
| Ctrl+E | Export |
| Ctrl+K | Open the scripting window |

Drag any number field sideways to scrub it (Shift is fine, Ctrl is coarse).

## Develop

```bash
npm install
npm run dev        # run with hot reload
npm test           # unit tests (animation math, encoder)
npm run typecheck
```

End-to-end smoke test (launches the app, builds a scene, exports a video):

```bash
npm run build
node tests/e2e/smoke.mjs image1.png image2.png ./out-e2e [sound.mp3]
```

Start screen, settings, recent projects, crash recovery and the close prompt:

```bash
node tests/e2e/settings.mjs ./out-e2e-settings
```

Regenerate the screenshots and GIFs in `docs/media` (needs a build first):

```bash
node scripts/readme-media.mjs <folder with sunset.png, glow.png, city.png, beat.mp3> <output folder>
```

## Releasing

1. Bump `version` in `package.json` (for example `npm version patch --no-git-tag-version`).
2. Commit and push to `main`.
3. The **Release** workflow sees the new version, builds `Orbit-Cut-Setup-<version>.exe` on Windows and
   publishes it as release `v<version>`, creating the tag for you. Installed copies pick the update up
   automatically and offer to restart.

## Repo rules

- `main` always runs. Bigger features go on their own branch.
- Short commit messages in the imperative: "Add speed curve presets".
- Build output and installers never go in git. Installers live on Releases.
