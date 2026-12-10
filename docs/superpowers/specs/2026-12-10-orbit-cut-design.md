# Orbit Cut — Design (v0.1)

## Intent
A simple desktop 3D animation tool for making good-looking clips: drop images in as
panels floating in 3D space, fly a camera through them, add punchy transitions, shape
every move with a CapCut-style speed curve, and export an MP4. "Blender, but simple."

## Goals (first version)
- Import images (PNG/JPG/WebP/GIF first frame) → each becomes a textured plane ("panel").
- Primitive shapes too (box, sphere, plane) so scenes aren't only images.
- Scene objects + one animatable camera. Select, move/rotate/scale with gizmo and inspector.
- Timeline with keyframes per property (position, rotation, scale, opacity; camera FOV).
- Per-segment speed curve: a draggable cubic-bezier graph between two keyframes, with presets
  (linear, ease in, ease out, ease in-out, back, bounce-ish, snap).
- Transition presets applied to an object at a time: fly in, fly out, spin in, zoom punch,
  fade in/out, drop in, flip in, orbit. They generate editable keyframes.
- Visual scripting: a node graph per object for repeating motion (spin forever, bob/float,
  pulse scale, wobble, orbit around point, look at camera), combining with time inputs,
  math (multiply/add/sin) and outputs to transform properties. Evaluated deterministically
  from time t so export is frame-exact.
- Export MP4 (H.264) via bundled ffmpeg: aspect presets 16:9, 9:16, 1:1; 720p/1080p/4K;
  24/30/60 fps; frame-by-frame offline render (never drops frames).
- Save/open projects (`.orbit` = JSON with images embedded as data).
- Windows installer (NSIS) published as GitHub Release; in-app auto update from
  GitHub Releases of SoloHandCoder/orbit-cut.

## Non-goals (later)
3D model import, text objects, audio, particles, physics, mac/linux installers.

## Anti-goals
- Becoming Blender: no modeling, no modifiers, no deep menus.
- Exports that differ from the preview, or stutter.

## Approach (decided)
Considered: browser app (Three.js + WebCodecs), desktop app, Blender add-on.
User picked **desktop app**. Stack: **Electron + TypeScript + React + Three.js
(react-three-fiber) + React Flow + bundled ffmpeg**, built with electron-vite and
packaged with electron-builder. Tauri rejected (clunky frame transfer, second language);
native C++/Qt or Godot rejected (much slower to build UI-heavy features).

## Architecture
- `src/main` — Electron main: windows, file dialogs, project save/load, export
  (receives PNG/RGBA frames over IPC and pipes them to ffmpeg stdin), auto-updater.
- `src/preload` — typed `window.api` bridge.
- `src/renderer` — React UI. State in a zustand store (project document + UI state, undo).
  - `core/` pure, testable logic: keyframe interpolation, bezier easing, transition presets,
    node-graph evaluation, project schema.
  - Viewport (r3f) renders the scene at time `t`; Export renders the same scene offscreen
    frame by frame at target resolution.
- Animation evaluation: `evaluate(project, t) → per-object transforms` = keyframe tracks
  (with segment easing) then node-graph contributions added on top.

## Repo rules
- `main` always runs; features on branches when work gets bigger.
- Short imperative commit messages. Commits authored by SoloHandCoder only.
- Releases: push a `v*` tag → GitHub Actions builds the Windows installer on a Windows
  runner and publishes the Release (with `latest.yml` for auto-update).

## Left to the builder
UI layout details, exact preset curves, node catalog beyond the list above.
