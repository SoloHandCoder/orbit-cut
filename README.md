# Orbit Cut

A simple 3D animation editor for making clips. Drop in images as panels floating in 3D, fly a camera
through them, add punchy transitions, shape every move with a speed curve, and export an MP4.

## What's in it

- **Images as panels**: import PNG/JPG/WebP/GIF/SVG (button, Ctrl+I, or drag onto the window). Each one becomes a textured panel at its real aspect ratio.
- **Shapes**: box, sphere, plane.
- **Camera**: move it, aim it at any point or object, roll and zoom (field of view). 🎥 Camera view (C) shows exactly what gets exported.
- **Keyframes**: with Auto-key on, change any value at a new time and it is keyed. The ◆ next to each value adds or removes a key.
- **Speed curves**: click the bar between two keyframes to drag a curve (like CapCut's). 11 presets, including overshoot and wind-up.
- **Transitions**: one click fly in/out, drop, rise, spin, zoom punch, pop, flip, swing, fade, shrink.
- **Scripting window (visual scripting)**: its own window (Toolbar → Scripting, or Ctrl+K) that you can put on a second monitor. Connect blocks to make motion that keeps going on top of keyframes: spin, float, pulse, wobble, orbit, plus math blocks (time, number, add, multiply, wave) wired to any property. Each block shows its live value at the playhead, and the window stays in sync with the editor.
- **MP4 export**: 16:9, 9:16 or 1:1 at 720p, 1080p or 4K, and 24, 30 or 60 fps. Every frame is rendered offscreen and encoded with H.264 by a bundled ffmpeg, so the video never stutters.
- **Projects** save as `.orbit` files with images embedded.
- **Auto update** from this repo's GitHub Releases.

## Shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Step one frame |
| W / E / R | Move / rotate / scale |
| C | Toggle camera view |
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
node tests/e2e/smoke.mjs image1.png image2.png ./out-e2e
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
