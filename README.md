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
becomes a textured panel at its real aspect ratio.

### Project files and pasting pictures
**Project files** (next to Scripting in the toolbar, or Ctrl+L) lists every picture, sound and font in the
project, with where each one is used. Import into it, drag a file into the scene or onto a shape, rename it,
or delete it (it tells you what goes with it first).

**Paste pictures straight in:** copy a picture in your browser (right-click, Copy image) and press Ctrl+V in
Orbit Cut. With Project files open it's just added to the list; otherwise it also lands in the scene as a
panel. A copied picture link works too: Orbit Cut downloads it.

<img src="docs/media/project-files.png" alt="Project files panel with pictures, a sound and where each is used">

### Textures
Put any picture on a shape: select it and use **Add a texture…** in Properties, or drag a picture from
Project files onto the shape (in the view or the scene list). **Tiles** repeats the picture across the
surface, and the shape's color becomes a tint over it.

<img src="docs/media/textures.png" alt="A crate, a planet and a ring with pictures on them, and the Texture controls">

### Shapes and finishes
13 shapes from the **Shapes** menu or a right-click: box, sphere, plane, cylinder, cone, pyramid, torus,
ring, disc, capsule, gem, star and heart. Give any of them a finish: matte, glossy, metal, glow (ignores
lighting) or wire. Add a **Star field** for an instant space backdrop.

<img src="docs/media/shapes.png" alt="Every shape in different finishes over a star field">

### Right-click menus
Right-click empty space to add anything right where you clicked, paste, or toggle the grid and guides.
Right-click an object (in the view or the scene list) to copy, duplicate, rename, hide, focus it, add a
transition or a motion, change its finish, move it in front of the camera or reset it. Menus work with the
arrow keys too.

<img src="docs/media/right-click.png" alt="Right-click menu on a torus with the Bring in submenu open">

### Camera
Move it, aim it at a point or an object, roll it, and zoom it (field of view). **Camera view** (C) shows
exactly what gets exported.

<img src="docs/media/camera-view.png" alt="Camera view showing the exact frame that will be exported">

**Background:** click the camera to set the background color or import a background picture. Pick
**Fill** (covers the frame), **Fit** (the whole picture, with the color around it) or **Stretch**, and
**Darken** it so things in front stand out. It's in Project settings too, and it's exported with the video.

<img src="docs/media/camera-background.png" alt="Camera selected, with a sunset background picture behind a city panel and a title">

### Timeline with no end
The timeline keeps going as far as you scroll. Keyframes or audio placed past the end make the video
longer on their own. Drag the **End** marker to trim it (the part after the end is shaded and not
exported), double-click it or press **Fit length** to fit the video to what's in it, and **Show all** to
zoom out to everything. Videos can be up to an hour long.

<img src="docs/media/timeline.png" alt="A 42 second timeline trimmed to 30 seconds with the playhead past the end">

### Keyframes and speed curves
With Auto-key on, changing any value at a new time sets a keyframe. The diamond next to each value adds
or removes one. Click the bar between two keyframes to shape the move with a curve, CapCut style.
There are 11 presets, including overshoot and wind-up.

<img src="docs/media/speed-curve.png" alt="Speed curve editor with presets">

### Text
Add text with the Text button or T. Start from one of ten styles (Big title, Caption, Subtitle, Lower third,
Neon, Gold serif, Wide caps, Typewriter, Sticker, Handwritten) or set it up yourself: a system font or your
own `.ttf`/`.otf`, weight, italic, alignment, line height, letter spacing, outline and a background box.
Text is a real object in the scene, so it moves, spins and fades like everything else. The **Type on** and
**Type off** transitions (or the Text reveal value) uncover it letter by letter, word by word or line by line.

<img src="docs/media/text.png" alt="A neon title with the ten text styles in the Properties panel">

### 3D models
Import `.glb`, `.gltf` or `.obj` files (Import, then 3D model, or drag them in). Models are centered and sized
to fit, move and animate like any other object, and models with their own animations can play them at any speed.

<img src="docs/media/model.png" alt="A torus knot model selected in the free view">

### Videos as panels
Put an MP4, WebM or MOV on a panel in the scene, like a floating screen. Choose when it starts, its speed,
and whether it loops or holds its last frame. Its sound can go on the timeline with one click. Exports
show the exact frame for each moment, so the video always lines up.

<img src="docs/media/video.png" alt="A video playing on a panel next to a title, with the video's controls">

### Camera effects
Select the camera and open **Effects**: glow (bloom), exposure, contrast, saturation, warmth, vignette, film
grain and color fringe. Every effect can be keyframed, so a flash of glow can land on a beat. One-click looks:
Dreamy glow, Cinematic, Neon night, Retro film, Black and white and Glitchy.

<img src="docs/media/effects.png" alt="Camera view with glow, contrast and vignette, and the Effects tab">

### Audio and beat sync
Import MP3, WAV, OGG, M4A or FLAC (Import, then Audio), or drag files in. Each sound gets a lane with its
waveform under the timeline. Drag a clip to move it, drag its edges to trim, and set volume, fade in and
fade out. Audio plays in sync while you preview and is mixed into the exported MP4.

Orbit Cut finds the beat of each song: the tempo shows on the clip, and every beat is marked on the ruler.
The playhead and keyframes snap to beats (hold Alt to place freely), **[** and **]** jump between them, and
scripts get an **On beat** event plus **Beat pulse** and **Beats so far** blocks.

<img src="docs/media/beats.png" alt="A song on the timeline with its beats marked on the ruler and 120 BPM on the clip">

### Picking several things
Ctrl-click or Shift-click in the scene list or the 3D view to pick several objects, or press Ctrl+A for all.
Move, turn and resize them together with the gizmo, copy, duplicate, hide or delete them in one go, spread
them out evenly, and give them a transition that starts **one after another**.

<img src="docs/media/multi-select.png" alt="Three glowing gems selected together, with the panel for several objects">

### Transitions
32 one-click transitions. Bring in: fly in from either side, drop, rise, slide up or down, spin, zoom
punch, pop, elastic pop, flip, swing, stretch, roll, unfold, from far away, tilt up and fade. Take out:
fly out left, right or up, fall away, sink, spin, flip, roll, squash away, fly at the camera, shrink and
fade. Plus type on and type off for text.

### Scripting window
Visual scripting in its own window (Scripting button or Ctrl+K), so you can put it on a second monitor.
A project starts with **no scripts**. Press **New script**, give it a name, and build it. Each script can
work on any object, and you can have as many as you like.

- **Arrows run things.** Events and actions have arrows. An event's arrow runs the action it points to,
  and that action's arrow runs the next one. Value blocks (maths, compare, text) have no arrows; you
  wire their outputs into inputs instead. Wires are checked: a number can't go into an arrow input.
- **Events**: *On start*, *Every frame*, *Every few seconds*, *At time*, *When it becomes true* and
  *When I get a message*.
- **Flow**: *If*, *Repeat*, *Wait* (later blocks run after a pause) and *Send message*.
- **Objects**: show, hide or switch on and off, set color, set text, *Set texture* (any picture from Project files, with tiles), *Move to* / *Move by*, *Turn to* /
  *Turn by*, *Set size* / *Change size*, set or change any property, start or stop a motion (spin,
  float, pulse…), *Clone* (up to 200 copies, each moved or changed on its own), delete a copy, reset.
- **Reading the scene**: the position, rotation, size, color, text and visibility of any object, the
  distance between two positions, time, plus maths, true/false logic, text joining and color mixing.
- **Variables**: numbers, true/false, colors, text, positions (x, y, z) and objects. Every script shares them.
- **Every input has a variable slot.** Click the little slot next to an input to use a variable there,
  or make a new one. You can also drag a variable from the list onto an input, or drag it onto the
  canvas to get a Variable block. Drag an object from the Objects list onto an object input or the canvas.
- **Recipes** start you off with a whole script: change color every second, blink, appear at 2s, count up
  and grow, switch on and off, **make a row of copies**, **count on screen** (for text) and wander around.
- **Right-click the canvas** (or press **Shift+A**) to search for a block and drop it right there.
  Drag a wire out and let go on empty space to get only the blocks that fit, already connected.
  Right-click a block to duplicate or delete it.
- Switch any script off and on, rename it (double-click) or delete it. Undo works for all of it.
- Copying or duplicating an object also copies the scripts that only control that object.

Scripts run frame by frame from the start of the video, so scrubbing, playback and the exported MP4
always match. Projects from older versions open with their scripts turned into named project scripts.

<img src="docs/media/scripting.png" alt="The Row of copies script: On start, Wait, Clone, Move by and If, with arrows between them">

<img src="docs/media/scripting-events.png" alt="Score counter script: every second change a number variable and set the text to Score: and the number">

<img src="docs/media/scripting-color.png" alt="A color variable that shifts hue every second, used in the Set color block's Color input">

<img src="docs/media/block-search.png" alt="Right-click search in the scripting window">

### MP4 export
16:9, 9:16 or 1:1 at 720p, 1080p or 4K, and 24, 30 or 60 fps. Every frame is rendered in full and
encoded with H.264 by a bundled ffmpeg, so the video never stutters, and the audio is mixed in as AAC.

While it runs you see the time left, how fast frames render and encode, the file size so far, and how much
CPU and memory Orbit Cut and the whole computer are using, plus which graphics card renders. A summary
follows at the end.

<img src="docs/media/export.png" alt="Export dialog">

**Export queue:** set up a video, press **Add to queue…**, change the shape or size and add another, then
**Export all**. Handy for a wide YouTube cut, a tall TikTok cut and a square post of the same project.

<img src="docs/media/export-queue.png" alt="Export dialog with three videos in the queue">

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

### Color picker
Every color in the app opens the same picker: a shade square, a hue bar, a hex box, an eyedropper for
picking from anywhere on screen, a palette and your recent colors. A whole visit to the picker undoes in one step.

<img src="docs/media/color-picker.png" alt="The color picker open on a shape's tint">

### Also
- Projects save as `.orbit` files with images, fonts and audio embedded.
- Undo and redo for everything.
- Asks before closing or switching projects with unsaved changes.
- Remembers the window's size and position.
- Double-click a name in the scene list to rename it, and drag to reorder.
- Copy and paste objects (Ctrl+C / Ctrl+V) with their animation and effects, and F to focus the view on one.

## Shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Step one frame |
| W / E / R | Move / rotate / scale |
| C | Toggle camera view |
| T | Add text |
| , / . | Previous / next keyframe |
| [ / ] | Previous / next beat |
| Ctrl+click / Shift+click | Pick several objects |
| Ctrl+A | Select all objects |
| F | Focus the view on the selection |
| F2 | Rename selected |
| Ctrl+C / Ctrl+V | Copy / paste objects, or paste a copied picture |
| Ctrl+L | Show Project files |
| Right-click | Add menu, or the object's menu |
| ? | Show all shortcuts |
| Ctrl+, | Settings |
| Delete | Delete selected keyframe or object |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo |
| Ctrl+S / Ctrl+O / Ctrl+N | Save / open / new |
| Ctrl+D | Duplicate |
| Ctrl+E | Export |
| Ctrl+K | Open the scripting window |
| Shift+A | Search for a block (scripting window) |
| Ctrl+D | Duplicate selected blocks (scripting window) |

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

Right-click menus, shapes, copy/paste and the open-ended timeline:

```bash
node tests/e2e/editing.mjs ./out-e2e-editing
```

Camera background color and picture (Fill, Fit, Stretch, Darken; checked in exported pixels):

```bash
node tests/e2e/background.mjs ./out-e2e-background
```

Scripting: named scripts, arrows, variables in inputs, clones and text (checks the exported video's pixels too):

```bash
node tests/e2e/scripting.mjs ./out-e2e-scripting
```

Project files, pasting pictures, textures (also from scripts), the color picker and export details:

```bash
node tests/e2e/files.mjs ./out-e2e-files
```

Regenerate the screenshots and GIFs in `docs/media` (needs a build first):

```bash
node scripts/readme-media.mjs <folder with sunset.png, glow.png, city.png, beat.mp3> <output folder>
node scripts/readme-media-shapes.mjs docs/media
```

## Releasing

1. Bump `version` in `package.json`: by 0.0.5 for a big update, 0.0.1 for a small one.
2. Write the release notes in `docs/releases/v<version>.md`, with screenshots in `docs/releases/v<version>/`.
3. Commit and push to `main`.
4. The **Release** workflow sees the new version, builds `Orbit-Cut-Setup-<version>.exe` on Windows and
   publishes it as release `v<version>`, creating the tag for you. Installed copies pick the update up
   automatically and offer to restart. The notes file becomes the release's description.

## Repo rules

- `main` always runs. Bigger features go on their own branch.
- Short commit messages in the imperative: "Add speed curve presets".
- Build output and installers never go in git. Installers live on Releases.
