<p align="center">
  <img src="docs/media/icon.png" width="112" alt="Orbit Cut icon">
</p>

<h1 align="center">Orbit Cut</h1>

<p align="center">
  <b>Make 3D clips without learning Blender.</b><br>
  Drop your pictures, videos and 3D models into a scene, fly a camera through it, add text, effects and music,
  and export an MP4 ready for TikTok, Shorts or YouTube.
</p>

<p align="center">
  <a href="https://github.com/SoloHandCoder/orbit-cut/releases/latest"><img src="https://img.shields.io/github/v/release/SoloHandCoder/orbit-cut?label=latest&color=9d7bff" alt="Latest release"></a>
  <a href="https://github.com/SoloHandCoder/orbit-cut/releases"><img src="https://img.shields.io/github/downloads/SoloHandCoder/orbit-cut/total?color=35c48d" alt="Downloads"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-3fc6e8" alt="Windows 10 and 11">
</p>

<p align="center">
  <a href="https://github.com/SoloHandCoder/orbit-cut/releases/latest"><b>⬇ Download for Windows</b></a>
  &nbsp;&nbsp;
  <a href="#make-your-first-clip">Make your first clip</a>
  &nbsp;&nbsp;
  <a href="#everything-it-does">Everything it does</a>
</p>

<p align="center">
  <img src="docs/media/demo.gif" width="760" alt="A clip made in Orbit Cut: three image panels fly in, the camera drifts past, and a title types on">
</p>
<p align="center"><sub>This clip was exported straight from Orbit Cut.</sub></p>

## Why Orbit Cut

- **Simple on purpose.** One window, a timeline you already understand, and right-click menus that add things
  where you clicked. No modelling, no node trees you have to learn before you can make anything.
- **Looks good fast.** 43 one-click transitions, 13 text styles, 14 camera looks like Neon night and VHS,
  confetti and sparks, camera paths you draw, and a CapCut-style speed curve on every move.
- **Real video out.** Every frame is rendered in full and encoded by ffmpeg, so the MP4 never stutters,
  in any shape (9:16, 16:9, 1:1 or your own), up to 8K and 120 fps. Or export a GIF, PNG frames, or a
  see-through video to lay over footage in CapCut.
- **Scripting when you want it.** Visual blocks with arrows for the repeating stuff: blink, count up, clone,
  wait until something happens, react to the beat.
- **Find anything with Ctrl+P.** Type what you want to do and press Enter.
- **Free, and it keeps itself up to date.**

<p align="center">
  <img src="docs/media/editor.gif" width="760" alt="Scrubbing and playing the timeline in the editor">
</p>

## Make your first clip

1. **Download** `Orbit-Cut-Setup-<version>.exe` from [the latest release](https://github.com/SoloHandCoder/orbit-cut/releases/latest)
   and run it. Windows may say it "protected your PC", because the installer isn't code-signed: press
   **More info**, then **Run anyway**.
2. On the start screen pick **Title intro**, or **Blank** to start from nothing.
3. Drag a few pictures onto the window. Each one becomes a panel in 3D.
4. Select a panel, open **Transitions** and click **Fly in**. Press **Space** to watch it.
5. Select the **Camera**, move the playhead to 3s and drag the camera somewhere new. That's a camera move.
6. Press **Ctrl+E**, pick **Tall 9:16** and export.

## A tour

<table>
  <tr>
    <td width="50%"><img src="docs/media/shapes.png" alt="Twelve new shapes in glossy, metal and glow finishes under a gradient title"></td>
    <td width="50%"><img src="docs/media/effects.png" alt="Camera view with glow, contrast and vignette"></td>
  </tr>
  <tr>
    <td><b>25 shapes and 5 finishes.</b> Knots, springs, lightning bolts, moons, gems, hearts and more, in matte, glossy, metal, glow or wire.</td>
    <td><b>Camera effects.</b> Glow, grading, vignette, film grain and color fringe, all keyframeable, plus one-click looks.</td>
  </tr>
  <tr>
    <td><img src="docs/media/text-settings.png" alt="A gradient title with the text settings: case, fill, shadow and wrap"></td>
    <td><img src="docs/media/scripting-docked.png" alt="The scripting panel docked next to the 3D view with a Wait until script"></td>
  </tr>
  <tr>
    <td><b>Text that looks designed.</b> 13 styles, gradient fills, soft shadows, outlines, boxes and type-on reveals.</td>
    <td><b>Visual scripting.</b> In its own window or docked as a tab, with events, waits, loops, variables and clones.</td>
  </tr>
  <tr>
    <td><img src="docs/media/beats.png" alt="A song on the timeline with its beats marked on the ruler"></td>
    <td><img src="docs/media/export.png" alt="The export window with a custom 4:5 shape and the size and time estimate"></td>
  </tr>
  <tr>
    <td><b>Beat sync.</b> Songs are analysed for you, beats are marked on the ruler, and keyframes snap to them.</td>
    <td><b>Export your way.</b> Any shape, size and frame rate, with a file size and time estimate, and a queue.</td>
  </tr>
  <tr>
    <td><img src="docs/media/camera-path.png" alt="A curved camera path flying past three shapes, with its settings"></td>
    <td><img src="docs/media/particles.png" alt="Confetti bursting behind a gradient title, with the particle settings"></td>
  </tr>
  <tr>
    <td><b>Camera paths.</b> Draw a curve in the 3D view, or start from Orbit around, Fly through or Swoop reveal.</td>
    <td><b>Particles.</b> Confetti, sparks, snow, dust, bubbles and hearts that match exactly in every export.</td>
  </tr>
  <tr>
    <td><img src="docs/media/move-panels.png" alt="Dragging the Project files tab to the right side of the window"></td>
    <td><img src="docs/media/theme-light.png" alt="The editor in the Light theme"></td>
  </tr>
  <tr>
    <td><b>Your layout.</b> Drag any panel's tab to another side, or put scripting next to the 3D view.</td>
    <td><b>Themes.</b> Graphite, Midnight, Studio grey, Black, Dusk, Light and Paper, with your own accent color.</td>
  </tr>
</table>

## Everything it does

### Images, videos and 3D models
- **Pictures** (PNG, JPG, WebP, GIF, SVG) become panels at their real shape. Import them, drag them in, or
  **paste them straight from your browser** with Ctrl+V (a copied picture link works too).
- **Videos** (MP4, WebM, MOV, MKV) play on a panel like a floating screen. Choose when they start, their speed, and
  whether they loop or hold the last frame. Their sound can go on the timeline with one click.
- **3D models** (`.glb`, `.gltf`, `.obj`) are centered and sized to fit. Models with their own animations can play them.
- **Project files** (Ctrl+L) lists every picture, video, model, sound and font in the project, and where each is used.

<img src="docs/media/video.png" alt="A video playing on a panel next to a title, with the video's controls">

### Shapes, textures and the scene
- **25 shapes**, grouped in the right-click **Add → Shapes** menu: Basic (box, rounded box, sphere, low-poly ball,
  cylinder, tube, cone, pyramid, capsule, hexagon, wedge), Curvy (torus, knot, spring, teardrop, ring, disc, plane)
  and Symbols (star, heart, arrow, plus, moon, lightning bolt, gem). Add a **Star field** for an instant space backdrop.
- **Finishes:** matte, glossy, metal, glow (ignores lighting) and wire.
- **Textures:** put any picture on any shape, tile it, and tint it with the shape's color.
- **Background:** a color or a picture behind everything, with Fill, Fit or Stretch, and a Darken slider.

<img src="docs/media/right-click.png" alt="Right-click Add menu with the Shapes submenu grouped into Basic, Curvy and Symbols">

### Camera
- Move it, aim it at a point or an object, roll it and zoom it. **Camera view** (C) shows exactly what gets exported.
- **Fly around the free view** like in a game: hold the right mouse button and use **W A S D**, **Q** and **E**
  for down and up, and **Shift** to go faster.
- **Effects** on the camera: glow, exposure, contrast, saturation, warmth, vignette, film grain and color fringe.
  Plus blur, glitch, scanlines, pixelate and film burn. 14 looks, including Dreamy glow, Cinematic, Neon night,
  VHS, Teal and orange, Vaporwave, Light leak, Noir and Arcade.
- **Camera paths:** draw a curved path in the free view and drag its points. Choose when it runs, how it eases,
  and whether the camera looks at an object or where it's going. Ready moves: Orbit around, Fly through,
  Crane up, Push in and Swoop reveal.
- **Safe zones** (right-click the 3D view) show where TikTok, Shorts, Reels and YouTube cover the frame.

### Animation
- **Keyframes:** with Auto-key on, changing any value at a new time sets a keyframe.
- **Speed curves:** click between two keyframes and shape the move with a curve, CapCut style. 11 presets,
  including overshoot and wind-up.
- **43 transitions:** fly in, drop, rise, slide, spin, spiral, zoom punch, zoom through, pop, elastic pop, bounce,
  flip, swing, stretch, roll, unfold, tilt up, glitch, flicker, fade, and their take-out partners, plus type on,
  type off and typewriter pop for text.
- **Particles:** confetti, sparks, snow, floating dust, bubbles and hearts, with control over shape, colors, glow,
  amount, speed, gravity, wind, lifetime and size.
- **Motions** that run on their own: spin, float, pulse, wobble, orbit, shake, bounce, heartbeat, flicker and sway.
- **A timeline with no end.** Drag the End marker to trim. Videos can be up to an hour long.
- **Pick several things** with Ctrl- or Shift-click and move, copy, hide or animate them together, or give them
  a transition that starts one after another.

<img src="docs/media/speed-curve.png" alt="Speed curve editor with presets">

### Text
- **13 styles** to start from: Big title, Caption, Subtitle, Lower third, Neon, Gold serif, Wide caps, Typewriter,
  Sticker, Handwritten, Sunset, Drop shadow and Label. They're in the right-click **Add → Styled text** menu too.
- System fonts or your own `.ttf` / `.otf`, weight, italic, alignment, line height and letter spacing.
- **Letters:** as typed, UPPER, lower or Title Case, and underline.
- **Fill:** solid, or a gradient that fades down or across.
- **Shadow:** color, strength, blur and offset. **Outline**, and a **background box** with rounded corners and padding.
- **Wrap width** breaks long lines for you.
- **Reveal** letter by letter, word by word or line by line.

<img src="docs/media/text.png" alt="A neon title with the text styles in the Properties panel">

### Audio and beat sync
- MP3, WAV, OGG, M4A or FLAC, each on its own lane with its waveform. Move, trim, fade and set the volume.
- Beats are found for you and marked on the ruler. The playhead and keyframes snap to them (hold Alt to place
  freely) and **[** / **]** jump between them.

### Scripting
Build scripts from blocks, in their own window (Ctrl+K, handy on a second monitor) or docked as a tab next to
the 3D view (right-click the Scripting button). A project starts with no scripts: press **New script**, name it,
and add blocks.

- **Arrows run things.** An event's arrow runs the action it points to, and that action's arrow runs the next one.
  Value blocks (maths, compare, text) have no arrows; you wire their outputs into inputs.
- **Events:** On start, Every frame, Every few seconds, At time, When it becomes true, When I get a message and On beat.
- **Flow:** If, Repeat, Wait, **Wait until**, **Repeat until**, **Repeat while**, **Repeat for some seconds** and Send message.
- **Objects:** show, hide, set color, text or texture, move, turn, resize, set or change any property, start or stop
  a motion, clone (up to 200 copies) and reset.
- **Variables:** numbers, true/false, colors, text, positions and objects. Every input has a slot to drop one in.
- **Smooth changes:** glide to a place, angle, size, color or any value over time, with a choice of easing.
- **Camera blocks:** point the camera at something, zoom it, or make an object face another.
- **Recipes** start you off with whole scripts, and **right-click the canvas** (or Shift+A) to search for any block.
  Drop a wire on empty space and the search shows only blocks that fit.
- **Editing:** copy, paste and duplicate blocks (even into another script), box-select, sticky notes, frames,
  Tidy up, a minimap and snap to grid. Wires light up as events fire, and blocks with a problem get a badge
  that explains it.

Scripts run frame by frame from the start, so scrubbing, playback and the exported MP4 always match.

<img src="docs/media/scripting.png" alt="A script that makes a row of copies do the wave, with live values and lit wires">

### Export
- **Shape:** Wide 16:9, Tall 9:16, Square 1:1, or **Custom**: type your own, like 4:5 or 21:9.
- **Resolution:** 720p, 1080p, 4K, or **Custom** pixels on the short side (144 to 4320).
- **Frame rate:** 24, 30, 60, or **Custom**.
- **Estimates before you start:** the file size and how long it will take. They get more accurate after your
  first export, because Orbit Cut learns how fast your computer is.
- **While it runs:** time left, frames per second, the file so far, CPU and memory use, and which graphics card and
  video encoder are working.
- **Uses your graphics card's video encoder** (NVIDIA, Intel or AMD) when it finds one, or the CPU.
- **Formats:** MP4, a fast half-size Draft MP4, GIF, PNG frames, and see-through WebM or MOV (ProRes 4444)
  for laying over other footage.
- **Export queue:** line up a wide, a tall and a square version and press **Export all**.

<img src="docs/media/export-queue.png" alt="Export dialog with three videos in the queue">

### Settings
Open with the gear or Ctrl+,.

- **Updates:** check now, check on start, download automatically, and the release notes.
- **Appearance:** seven themes, an accent color, interface size (or Ctrl+= / Ctrl+-), reduce motion, and reset the panel layout.
- **General:** autosave, the start screen and recent projects.
- **Editor:** the speed curve new keyframes start with, auto-key, snapping, grid and guides, flying speed,
  following the playhead, and asking before deleting.
- **Export:** the defaults the export window starts with, and the folder videos are saved to.
- **Performance:** use the graphics card or not, which video encoder, preview quality, a frame rate counter,
  and forgetting the export estimates.
- **Shortcuts:** every keyboard shortcut. Press ? to jump straight there.

<img src="docs/media/settings.png" alt="Settings on the Appearance page with the Midnight theme and a cyan accent">

### And also
- **Command palette** (Ctrl+P): search over 100 actions, every Settings page and every object.
- Start-screen templates for TikTok, Shorts, YouTube and Instagram.
- A start screen with recent projects and templates, and crash recovery if the app ever closes before you saved.
- Projects save as `.orbit` files with every picture, video, model, font and sound inside.
- Undo and redo for everything, and a prompt before closing with unsaved changes.
- Copy and paste objects with their animation and effects.
- Orbit Cut's own color picker with an eyedropper, a palette and recent colors.

## Shortcuts

<details>
<summary>Show every shortcut</summary>

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Step one frame |
| W / E / R | Move / rotate / scale |
| Right mouse + W A S D, Q / E | Fly around the free view (Shift for faster) |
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
| Ctrl+= / Ctrl+- / Ctrl+0 | Bigger / smaller / normal interface size |
| Delete | Delete selected keyframe or object |
| Ctrl+Z / Ctrl+Shift+Z | Undo / redo |
| Ctrl+S / Ctrl+O / Ctrl+N | Save / open / new |
| Ctrl+D | Duplicate |
| Ctrl+E | Export |
| Ctrl+P | Command palette: search every action |
| Ctrl+K | Open scripting |
| Shift+A | Search for a block (scripting) |

Drag any number field sideways to scrub it (Shift is fine, Ctrl is coarse).
</details>

## Develop

Built with Electron, TypeScript, React, Three.js (react-three-fiber), React Flow and a bundled ffmpeg.

```bash
npm install
npm run dev        # run with hot reload
npm test           # unit tests
npm run typecheck
```

<details>
<summary>End-to-end tests and screenshots</summary>

Each test launches the real app (run `npm run build` first; without a GPU use `xvfb-run -a` and `SOFTWARE_GL=1`).

```bash
node tests/e2e/smoke.mjs image1.png image2.png ./out-e2e [sound.mp3]   # build a scene and export a video
node tests/e2e/settings.mjs ./out-e2e-settings      # start screen, settings, recent projects, recovery
node tests/e2e/editing.mjs ./out-e2e-editing        # right-click menus, shapes, copy/paste, timeline
node tests/e2e/background.mjs ./out-e2e-background  # camera background, checked in exported pixels
node tests/e2e/scripting.mjs ./out-e2e-scripting    # scripts, arrows, variables, clones
node tests/e2e/files.mjs ./out-e2e-files            # Project files, pasting, textures, color picker
node tests/e2e/v080.mjs ./out-e2e-v080              # models, videos, effects, beats, multi-select, queue
node tests/e2e/v085.mjs ./out-e2e-v085              # shapes, flying, text, waits, custom export, themes, panels
```

Regenerate the screenshots and GIFs in `docs/media`:

```bash
node scripts/readme-media.mjs <folder with sunset.png, glow.png, city.png, beat.mp3> <output folder>
node scripts/release-media-0.8.5.mjs <same folder>
```
</details>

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
