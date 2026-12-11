// End-to-end test for 0.8.0: camera effects, 3D models, video panels, text presets, beat sync,
// multi-select and the export queue. Usage: npm run build && xvfb-run -a node tests/e2e/v080.mjs <outDir> [section…]
//   (SOFTWARE_GL=1 without a GPU). Sections: effects models video text beats select queue (default: all).
import { createRequire } from 'module'
import { execFileSync, execSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }

const outDir = resolve(process.argv[2] ?? 'out-e2e-v080')
const only = process.argv.slice(3)
const run = (name) => only.length === 0 || only.includes(name)
mkdirSync(outDir, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'orbit-080-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false }))
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const ff = req(resolve('node_modules/ffmpeg-static'))
const errors = []
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok - ${what}${errors.length ? ` [errors so far: ${errors.length}]` : ""}`)
}
const shot = (p, name) => p.screenshot({ path: join(outDir, `${name}.png`) })

const app = await pw._electron.launch({
  executablePath: req(resolve('node_modules/electron')),
  args: [resolve('out/main/index.js'), '--no-sandbox', '--force-device-scale-factor=1', ...gl],
  env: { ...process.env, ORBIT_USER_DATA: userData }
})
const page = await app.firstWindow()
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 880))
await page.waitForSelector('.toolbar')
await page.waitForTimeout(500)
const S = (fn, arg) => page.evaluate(fn, arg)
const P = () => S(() => window.__orbit.getState().project)
const fresh = () => S(() => window.__orbit.getState().newProject?.() ?? window.__orbit.getState().reset?.())

let n = 0
const exportClip = async (secs = 0.2) => {
  const file = join(outDir, `clip-${++n}.mp4`)
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, file)
  await S((d) => window.__orbit.getState().setDuration(d), secs)
  await page.click('.toolbar >> text=Export')
  await page.click('.modal >> text=720p')
  await page.click('.modal >> text=Export…')
  await page.waitForSelector('text=Exported in', { timeout: 300000 })
  await page.click('.modal >> text=Done').catch(() => page.keyboard.press('Escape'))
  await page.waitForTimeout(300)
  check(existsSync(file), `exported ${file.split('/').pop()}`)
  return file
}
/** Average color of a small patch at (fx, fy), as fractions of the frame, at time `at`. */
const pixel = (file, fx, fy, at = 0) => {
  const probe = execFileSync(ff, ['-loglevel', 'error', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', `crop=16:16:(iw-16)*${fx}:(ih-16)*${fy},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  return [...probe.subarray(0, 3)]
}
const near = (a, b, tol = 40) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol
const camId = () => S(() => window.__orbit.getState().project.cameraId)
const setCam = (prop, v) => S(([p, v]) => { const s = window.__orbit.getState(); s.setProp(s.project.cameraId, p, v, true) }, [prop, v])

// ---- Camera effects
if (run('effects')) {
  await S(() => window.__orbit.getState().edit((p) => ({ ...p, background: '#ff0000' })))
  let f = await exportClip()
  const plain = pixel(f, 0.5, 0.5)
  check(near(plain, [255, 0, 0], 12), `no effects: red stays red (${plain})`)
  await setCam('saturation', -1)
  f = await exportClip()
  const grey = pixel(f, 0.5, 0.5)
  check(Math.abs(grey[0] - grey[1]) < 12 && Math.abs(grey[1] - grey[2]) < 12 && grey[0] > 25 && grey[0] < 110, `saturation -1 turns red grey (${grey})`)
  await setCam('saturation', 0)
  await setCam('vignette', 1)
  f = await exportClip()
  const mid = pixel(f, 0.5, 0.5), corner = pixel(f, 0, 0)
  check(mid[0] > 200 && corner[0] < mid[0] * 0.5, `vignette darkens the corners (${mid} vs ${corner})`)
  await setCam('vignette', 0)
  // Bloom: a glowing box on black lights up the black around it.
  await S(() => {
    const s = window.__orbit.getState()
    s.edit((p) => ({ ...p, background: '#000000' }))
    s.addObject('box')
    const id = window.__orbit.getState().selectedId
    s.updateObject(id, (o) => ({ ...o, color: '#ffffff', finish: 'glow', base: { ...o.base, px: 0, py: 0, pz: 0, sx: 1, sy: 1, sz: 1, rx: 0, ry: 0, rz: 0 } }))
    const cam = s.project.objects.find((o) => o.id === s.project.cameraId)
    s.updateObject(cam.id, (o) => ({ ...o, base: { ...o.base, px: 0, py: 0, pz: 6, tx: 0, ty: 0, tz: 0, rz: 0 } }))
  })
  f = await exportClip()
  const before = pixel(f, 0.58, 0.5)
  await setCam('bloom', 2.5)
  f = await exportClip()
  const after = pixel(f, 0.58, 0.5)
  check(after[0] > before[0] + 15, `bloom lights up around a glowing box (${before} → ${after})`)
  // The Effects tab, and a look.
  await S(() => { const s = window.__orbit.getState(); s.set({ selectedId: s.project.cameraId, inspectorTab: 'effects', view: 'camera' }) })
  await page.waitForSelector('.effects .looks')
  await page.click('.looks >> text=Cinematic')
  const cam = (await P()).objects.find((o) => o.kind === 'camera')
  check(cam.base.vignette > 0.5 && cam.base.bloom === 0, `the Cinematic look sets vignette and clears bloom (${cam.base.vignette}, ${cam.base.bloom})`)
  await shot(page, 'effects')
}

// A camera at z=6 looking at the origin, black background, nothing else in the scene.
const stage = () => S(() => {
  const s = window.__orbit.getState()
  s.edit((p) => ({ ...p, background: '#000000', backgroundImageId: undefined, objects: p.objects.filter((o) => o.id === p.cameraId), clips: [] }))
  const cam = window.__orbit.getState().project.objects.find((o) => o.kind === 'camera')
  s.updateObject(cam.id, (o) => ({ ...o, tracks: {}, base: { ...o.base, px: 0, py: 0, pz: 6, tx: 0, ty: 0, tz: 0, rz: 0, fov: 50, bloom: 0, vignette: 0, saturation: 0 } }))
  s.pick(null)
})
/** Where world x lands across the frame (0..1), for the staged camera at z=6, fov 50, 16:9. */
const fxOf = (x) => 0.5 + x / (2 * 6 * Math.tan((25 * Math.PI) / 180) * (16 / 9))
const stubOpen = (files) => app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: f }) }, files)
const importVia = async (label) => { await page.click('.toolbar >> text=Import'); await page.click(`.menu >> text=${label}`) }
const dataUrl = (file, mime) => `data:${mime};base64,${readFileSync(file).toString('base64')}`
const assets = mkdtempSync(join(tmpdir(), 'orbit-080-assets-'))

/** A one-unit cube as glTF, with an animation "Slide" moving it from x=-1 to x=1 over one second. */
function cubeGltf() {
  const P = [], N = [], I = []
  const faces = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]
  for (const n of faces) {
    const [a, b] = n[0] ? [[0, 1, 0], [0, 0, 1]] : n[1] ? [[1, 0, 0], [0, 0, 1]] : [[1, 0, 0], [0, 1, 0]]
    const base = P.length / 3
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) P.push(0.5 * (n[k] + u * a[k] + v * b[k]))
      N.push(...n)
    }
    I.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2)
  }
  const times = [0, 1], moves = [-1, 0, 0, 1, 0, 0]
  const parts = [new Float32Array(P), new Float32Array(N), new Uint16Array(I), new Float32Array(times), new Float32Array(moves)]
  const views = [], bufs = []
  let off = 0
  for (const a of parts) {
    const b = Buffer.from(a.buffer)
    const pad = (4 - (b.length % 4)) % 4
    views.push({ buffer: 0, byteOffset: off, byteLength: b.length })
    bufs.push(b, Buffer.alloc(pad))
    off += b.length + pad
  }
  const data = Buffer.concat(bufs)
  return JSON.stringify({
    asset: { version: '2.0' },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, translation: [0, 0, 0] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 }, emissiveFactor: [1, 1, 1] }],
    buffers: [{ byteLength: data.length, uri: `data:application/octet-stream;base64,${data.toString('base64')}` }],
    bufferViews: views,
    accessors: [
      { bufferView: 0, componentType: 5126, count: P.length / 3, type: 'VEC3', min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] },
      { bufferView: 1, componentType: 5126, count: N.length / 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: I.length, type: 'SCALAR' },
      { bufferView: 3, componentType: 5126, count: 2, type: 'SCALAR', min: [0], max: [1] },
      { bufferView: 4, componentType: 5126, count: 2, type: 'VEC3' }
    ],
    animations: [{ name: 'Slide', channels: [{ sampler: 0, target: { node: 0, path: 'translation' } }], samplers: [{ input: 3, output: 4, interpolation: 'LINEAR' }] }]
  })
}

// ---- 3D models
if (run('models')) {
  await stage()
  const gltf = join(assets, 'slider.gltf')
  writeFileSync(gltf, cubeGltf())
  await stubOpen([gltf])
  await importVia('3D model…')
  await page.waitForFunction(() => Object.keys(window.__orbit.getState().project.models).length === 1)
  const model = Object.values((await P()).models)[0]
  check(model.animations.join() === 'Slide', `the glTF's animation is listed (${model.animations})`)
  const obj = (await P()).objects.find((o) => o.kind === 'model')
  check(obj?.modelAnim === 'Slide', 'the model is in the scene, playing its animation')
  await page.waitForSelector('.inspector select option[value="Slide"]', { state: 'attached' })
  await shot(page, 'model')
  const f = await exportClip(1)
  const L = pixel(f, fxOf(-2), 0.5, 0), R = pixel(f, fxOf(2), 0.5, 0)
  const L2 = pixel(f, fxOf(-2), 0.5, 0.9), R2 = pixel(f, fxOf(1.6), 0.5, 0.9)
  check(L[0] > 60 && R[0] < 30, `at 0s the cube is on the left (${L} / ${R})`)
  check(R2[0] > 60 && L2[0] < 30, `at 0.9s it has slid right (${L2} / ${R2})`)
  // OBJ, picked as a file: no animations, still shows.
  const objFile = join(assets, 'tri.obj')
  writeFileSync(objFile, 'v -1 -1 0\nv 1 -1 0\nv 0 1 0\nf 1 2 3\n')
  await S(() => window.__orbit.getState().pick(null))
  await stubOpen([objFile])
  await importVia('3D model…')
  await page.waitForFunction(() => Object.keys(window.__orbit.getState().project.models).length === 2)
  check((await P()).objects.filter((o) => o.kind === 'model').length === 2, 'an OBJ file loads too')
  await page.waitForSelector('.inspector >> text=This model has no animations')
  // Not a model at all: a friendly message, nothing added.
  const bad = join(assets, 'broken.glb')
  writeFileSync(bad, 'nope')
  await stubOpen([bad])
  await importVia('3D model…')
  await page.waitForTimeout(800)
  check(Object.keys((await P()).models).length === 2, 'a broken file is not added')
}

// ---- Video panels
if (run('video')) {
  await stage()
  const vid = join(assets, 'redgreen.mp4')
  execFileSync(ff, ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=320x240:d=1:r=30', '-f', 'lavfi', '-i', 'color=c=lime:s=320x240:d=1:r=30',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-filter_complex', '[0][1]concat=n=2:v=1[v]', '-map', '[v]', '-map', '2', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', vid])
  await stubOpen([vid])
  await importVia('Video…')
  await page.waitForFunction(() => Object.keys(window.__orbit.getState().project.videos).length === 1, null, { timeout: 30000 })
  const v = Object.values((await P()).videos)[0]
  check(Math.abs(v.duration - 2) < 0.2 && v.width === 320 && v.height === 240, `the video's length and size are read (${v.duration}s, ${v.width}×${v.height})`)
  check((await P()).objects.some((o) => o.kind === 'video'), 'the video is on a panel in the scene')
  await page.click('.inspector >> text=Hold last frame')
  await page.click('.inspector >> text=Add its sound to the timeline')
  await page.waitForFunction(() => window.__orbit.getState().project.clips.length === 1)
  await shot(page, 'video')
  const f = await exportClip(2)
  const a = pixel(f, 0.5, 0.5, 0.4), b = pixel(f, 0.5, 0.5, 1.6)
  check(a[0] > 150 && a[1] < 90, `the panel shows red at 0.4s (${a})`)
  check(b[1] > 150 && b[0] < 90, `and green at 1.6s (${b})`)
  const probe = (() => { try { execFileSync(ff, ['-hide_banner', '-i', f], { stdio: 'pipe' }) } catch (e) { return String(e.stderr) } return '' })()
  check(/Audio:/.test(probe), "the video's sound is in the export")
}

// ---- Text presets and reveal
if (run('text')) {
  await stage()
  await S(() => { const s = window.__orbit.getState(); s.addText(); s.updateText(window.__orbit.getState().selectedId, { content: 'one two three' }) })
  await page.click('.text-presets >> text=Caption')
  let t = (await P()).objects.find((o) => o.kind === 'text').text
  check(t.outlineWidth === 10 && t.font === 'Arial Black' && t.content === 'one two three', 'the Caption preset changes the look and keeps the words')
  check(await page.locator('.text-preset.on >> text=Caption').count() === 1, 'the chosen preset is marked')
  await page.click('.inspector >> text=Word by word')
  t = (await P()).objects.find((o) => o.kind === 'text').text
  check(t.revealBy === 'words', 'reveal word by word is set')
  await shot(page, 'text')
}

// ---- Beat sync
if (run('beats')) {
  await stage()
  const mp3 = '/tmp/claude-0/s/889571978381/scratchpad/demo/beat.mp3'
  await S((u) => window.__orbit.getState().addSounds([{ name: 'beat', dataUrl: u }]), dataUrl(mp3, 'audio/mpeg'))
  await page.waitForFunction(() => Object.values(window.__orbit.getState().project.sounds).some((x) => x.name === 'beat' && x.beats?.length), null, { timeout: 60000 })
  const snd = Object.values((await P()).sounds).find((x) => x.name === 'beat')
  check(Math.abs(snd.bpm - 120) < 1.5 && snd.beats.length >= 19, `beats found (${Math.round(snd.bpm)} BPM, ${snd.beats.length} beats)`)
  check(await page.locator('.beat-tick').count() > 4, 'beats are marked on the ruler')
  await S(() => window.__orbit.getState().setTime(0))
  await page.locator('.viewport').click({ position: { x: 5, y: 5 } }).catch(() => {})
  await page.keyboard.press(']')
  const t1 = await S(() => window.__orbit.getState().time)
  check(Math.abs(t1 - snd.beats.find((b) => b > 0.001)) < 0.01, `] jumps to the first beat (${t1})`)
  await page.keyboard.press(']')
  const t2 = await S(() => window.__orbit.getState().time)
  check(t2 > t1 + 0.1, `] again jumps to the next beat (${t2})`)
  // Clicking the ruler a few pixels from a beat snaps the playhead onto it.
  const lane = await page.locator('.tl-ruler .tl-lane').boundingBox()
  const tick = await page.locator('.beat-tick').nth(3).boundingBox()
  await page.mouse.click(tick.x + 3, lane.y + lane.height / 2)
  const t3 = await S(() => window.__orbit.getState().time)
  const beat3 = (await P()).clips[0].start + snd.beats[3]
  check(Math.abs(t3 - beat3) < 0.002, `clicking near a beat snaps to it (${t3} vs ${beat3})`)
  await S(() => window.__orbit.getState().set({ selectedClipId: window.__orbit.getState().project.clips[0].id }))
  await page.waitForSelector('text=BPM')
  await shot(page, 'beats')
}

// ---- Multi-select
if (run('select')) {
  await stage()
  await S(() => { const s = window.__orbit.getState(); s.setTime(0); s.set({ autoKey: false }); for (let i = 0; i < 3; i++) s.addObject('box') })
  const rows = page.locator('.outliner li')
  await rows.nth(1).click()
  await rows.nth(2).click({ modifiers: ['Control'] })
  await rows.nth(3).click({ modifiers: ['Shift'] })
  let sel = await S(() => window.__orbit.getState().selectedIds)
  check(sel.length === 3, `Ctrl- and Shift-click pick three objects (${sel.length})`)
  await page.waitForSelector('.multi-title >> text=3 objects')
  check(await page.locator('.outliner li.sel').count() === 3, 'all three are highlighted in the scene list')
  await page.click('.inspector >> text=Spread across')
  await S(() => { const s = window.__orbit.getState(); const ids = s.selectedIds; s.beginEdit(); ids.forEach((id, i) => s.setProp(id, 'px', i * i * 0.1, false)) })
  await page.click('.inspector >> text=Spread across')
  // Spread keeps the ends and evens out the middle.
  let xs = (await P()).objects.filter((o) => o.kind === 'box').map((o) => o.base.px).sort((a, b) => a - b)
  check(Math.abs(xs[1] - 0.2) < 0.01 && Math.abs(xs[2] - 0.4) < 0.01, `Spread across evens them out (${xs})`)
  await page.click('.inspector .tabs >> text=Transitions')
  await page.click('.inspector [title="Each one starts 0.3s after the one before"]')
  await S(() => window.__orbit.getState().setTime(0))
  await page.click('.inspector .tile >> text=Fade in')
  const starts = (await P()).objects.filter((o) => o.kind === 'box').map((o) => o.tracks.opacity[0].t).sort((a, b) => a - b)
  check(Math.abs(starts[1] - starts[0] - 0.3) < 0.01 && Math.abs(starts[2] - starts[1] - 0.3) < 0.01, `transitions start one after another (${starts})`)
  await page.click('.inspector .tabs >> text=Properties')
  await shot(page, 'select')
  await page.keyboard.press('Control+d')
  check((await P()).objects.filter((o) => o.kind === 'box').length === 6, 'Ctrl+D duplicates all three')
  sel = await S(() => window.__orbit.getState().selectedIds)
  check(sel.length === 3, 'and selects the copies')
  await page.keyboard.press('Delete')
  check((await P()).objects.filter((o) => o.kind === 'box').length === 3, 'Delete removes the selected copies')
  await page.keyboard.press('Control+a')
  sel = await S(() => window.__orbit.getState().selectedIds)
  const cam = await camId()
  check(sel.length === 3 && !sel.includes(cam), 'Ctrl+A selects everything except the camera')
  await page.keyboard.press('Control+c')
  await page.keyboard.press('Control+v')
  await page.waitForTimeout(200)
  check((await P()).objects.filter((o) => o.kind === 'box').length === 6, 'copy and paste brings all three')
  await page.keyboard.press('Control+z')
  check((await P()).objects.filter((o) => o.kind === 'box').length === 3, 'one undo takes the whole paste back')
  // Right-click on one of several: the menu is for all of them.
  await page.keyboard.press('Control+a')
  await rows.nth(2).click({ button: 'right' })
  await page.waitForSelector('.menu >> text=3 objects')
  await page.keyboard.press('Escape')
  // A plain click goes back to one.
  await rows.nth(1).click()
  sel = await S(() => window.__orbit.getState().selectedIds)
  check(sel.length === 1, 'a plain click selects just one again')
}

// ---- Export queue
if (run('queue')) {
  await stage()
  await S(() => { const s = window.__orbit.getState(); s.addObject('box'); s.setDuration(0.2) })
  const files = [join(outDir, 'q-square.mp4'), join(outDir, 'q-tall.mp4')]
  await app.evaluate(({ dialog }, f) => { let i = 0; dialog.showSaveDialog = async () => ({ canceled: false, filePath: f[i++] }) }, files)
  await page.click('.toolbar >> text=Export')
  await page.click('.modal >> text=Square 1:1')
  await page.click('.modal >> text=720p')
  await page.click('.modal >> text=Add to queue…')
  await page.click('.modal >> text=Tall 9:16')
  await page.click('.modal >> text=Add to queue…')
  await page.waitForSelector('.export-queue li >> nth=1')
  check(await page.locator('.export-queue li').count() === 2, 'two videos are queued')
  await shot(page, 'queue')
  await page.click('.modal >> text=Export all (2)')
  await page.waitForSelector('text=Exported 2 videos', { timeout: 300000 })
  await shot(page, 'queue-done')
  const dims = (f) => { try { execFileSync(ff, ['-hide_banner', '-i', f], { stdio: 'pipe' }) } catch (e) { return String(e.stderr).match(/, (\d+)x(\d+)/).slice(1).map(Number) } }
  check(existsSync(files[0]) && existsSync(files[1]), 'both files are written')
  check(dims(files[0]).join('x') === '720x720', `the first is square (${dims(files[0])})`)
  check(dims(files[1]).join('x') === '720x1280', `the second is tall (${dims(files[1])})`)
  check((await S(() => window.__orbit.getState().exportQueue.length)) === 0, 'the queue is empty afterwards')
  await page.click('.modal >> text=Done')
}

console.log('errors:', JSON.stringify(errors))
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
