// End-to-end test for 0.9: camera paths, particle emitters, GIF / PNG / see-through WebM and MOV /
// draft exports, platform templates with safe zones, and the new camera effects and transitions.
// Usage: npm run build && xvfb-run -a node tests/e2e/v090.mjs <outDir> [section…]
//   (SOFTWARE_GL=1 without a GPU). Sections: particles path formats templates effects (default: all).
import { createRequire } from 'module'
import { execFileSync, execSync, spawnSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
import { createHash } from 'crypto'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }

const outDir = resolve(process.argv[2] ?? 'out-e2e-v090')
const only = process.argv.slice(3)
const run = (name) => only.length === 0 || only.includes(name)
mkdirSync(outDir, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'orbit-090-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false, videoEncoder: 'cpu', revealAfterExport: false }))
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const ff = req(resolve('node_modules/ffmpeg-static'))
const errors = []
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok - ${what}${errors.length ? ` [errors so far: ${errors.length}]` : ''}`)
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
const stage = (duration = 1) => S((duration) => {
  const s = window.__orbit.getState()
  s.edit((p) => ({ ...p, aspect: '16:9', duration, background: '#000000', backgroundImageId: undefined, objects: p.objects.filter((o) => o.id === p.cameraId), clips: [], scripts: [], variables: [] }))
  const cam = window.__orbit.getState().project.objects.find((o) => o.kind === 'camera')
  s.updateObject(cam.id, (o) => {
    const c = { ...o, tracks: {}, base: { ...o.base, px: 0, py: 0, pz: 6, tx: 0, ty: 0, tz: 0, rz: 0, fov: 50, bloom: 0, vignette: 0, saturation: 0, contrast: 0, grain: 0, scanlines: 0, glitch: 0, burn: 0, blur: 0, pixelate: 0, fringe: 0, warmth: 0, exposure: 0 } }
    delete c.camPath
    return c
  })
  s.pick(null)
  s.set({ autoKey: false, time: 0, view: 'free' })
  window.__orbitFeatures.useFeatures.setState({ safeZone: 'off', exportFormat: 'mp4', exportTransparent: true, pathPoint: null })
}, duration)
const viewport = async () => {
  const b = await page.locator('.dock-panel.on .viewport').boundingBox()
  return { cx: b.x + b.width / 2, cy: b.y + b.height / 2, b }
}
const info = (f) => { try { execFileSync(ff, ['-hide_banner', '-i', f], { stdio: 'pipe' }) } catch (e) { return String(e.stderr) } return '' }
/** One decoded frame as raw bytes (rgba), at a time in seconds. */
const frameAt = (file, at, { decoder = [], w = 64, h = 36 } = {}) =>
  execFileSync(ff, ['-loglevel', 'error', ...decoder, '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'])
const md5 = (buf) => createHash('md5').update(buf).digest('hex')
const frameCount = (file) => {
  const txt = String(spawnSync(ff, ['-hide_banner', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' }).stderr)
  const m = [...txt.matchAll(/frame=\s*(\d+)/g)].pop()
  return m ? +m[1] : -1
}
/** Brightness (0..255) of the pixel at fx, fy (0..1) of a raw rgba frame. */
const lumaAt = (buf, w, h, fx, fy) => {
  const x = Math.min(w - 1, Math.floor(fx * w)), y = Math.min(h - 1, Math.floor(fy * h)), i = (y * w + x) * 4
  return (buf[i] + buf[i + 1] + buf[i + 2]) / 3
}

/** Exports through the export window with the given format and options. Returns the path written. */
async function exportVia({ format = 'mp4', file, res = 180, transparent, gif }) {
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, file)
  await page.click('.toolbar >> text=Export')
  await page.waitForSelector('.modal .fmt-grid')
  await page.click(`.modal .fmt-grid button[data-format="${format}"]`)
  if (transparent !== undefined) {
    const box = page.locator('[data-testid="transparent"]')
    if ((await box.isChecked()) !== transparent) await box.click()
  }
  if (format === 'gif') {
    await page.click(`.modal [aria-label="GIF size"] >> text=${gif?.size ?? 240}p`)
    await page.click(`.modal [aria-label="GIF frame rate"] >> text=${gif?.fps ?? 10} fps`)
  } else {
    await page.click('.modal .prop-group:has(> label:text-matches("^Resolution")) >> button:has-text("Custom")')
    const r = page.locator('input[aria-label="Custom resolution, pixels on the short side"]')
    await r.fill(String(res))
    await r.press('Enter')
  }
  await page.waitForTimeout(150)
  await page.click('.modal >> text=Export…')
  await page.waitForSelector('.modal >> text=/Exported in/', { timeout: 600000 })
  const path = await page.textContent('.modal .path')
  await page.click('.modal >> text=Done')
  return path.trim()
}

// ---- Particles: from the Add menu, settings, and the same particles in every export
if (run('particles')) {
  await stage(1)
  const { cx, cy } = await viewport()
  await page.mouse.click(cx + 40, cy + 60, { button: 'right' })
  await page.waitForSelector('.menu')
  await page.hover('.menu-item >> text=Add')
  await page.waitForSelector('.menu >> nth=1')
  await page.hover('.menu-item >> text=Particles')
  await page.waitForSelector('.menu >> nth=2')
  const labels = await page.locator('.menu >> nth=2').locator('.menu-item').allInnerTexts()
  check(['Confetti', 'Sparks', 'Snow', 'Floating dust', 'Bubbles', 'Hearts'].every((l) => labels.some((x) => x.includes(l))), `Add > Particles lists every preset (${labels.join(', ').replace(/\n/g, ' ')})`)
  await page.click('.menu >> nth=2 >> .menu-item:has-text("Confetti")')
  let em = (await P()).objects.at(-1)
  check(em.kind === 'particles' && em.emitter?.preset === 'confetti', 'Add > Particles > Confetti adds a confetti emitter')
  await page.waitForSelector('section[aria-label="Particles"]')
  check(await page.isVisible('section[aria-label="Particles"] [aria-label="Particle preset"]'), 'the inspector shows the particle settings')
  await page.click('section[aria-label="Particles"] [aria-label="Particle preset"] >> text=Sparks')
  em = (await P()).objects.at(-1)
  check(em.emitter.preset === 'sparks' && em.emitter.additive && em.name === 'Sparks', 'picking Sparks switches the preset (and the name)')
  await page.click('section[aria-label="Particles"] [aria-label="Particle preset"] >> text=Confetti')
  const amount = page.locator('section[aria-label="Particles"] input[aria-label="Amount"]')
  await amount.fill('200')
  em = (await P()).objects.at(-1)
  check(em.emitter.rate === 200, `the Amount slider sets particles per second (${em.emitter.rate})`)
  await S(() => {
    const s = window.__orbit.getState()
    const o = s.project.objects.at(-1)
    s.updateObject(o.id, (x) => ({ ...x, base: { ...x.base, px: 0, py: -1.5, pz: 0 }, emitter: { ...x.emitter, seed: 11, burst: 150 } }))
    s.set({ time: 0.8, view: 'camera' })
  })
  await page.waitForTimeout(800)
  await shot(page, '01-confetti')
  await S(() => window.__orbit.getState().set({ time: 0, view: 'free' }))
  const before = await S(() => window.__orbitFreeCam())
  check(Math.hypot(before[0] - 7, before[1] - 5, before[2] - 11) < 0.01, `switching back from Camera view leaves the free view where it was (${before.map((v) => v.toFixed(2))})`)
  const a = await exportVia({ file: join(outDir, 'particles-a.mp4'), res: 180 })
  const b = await exportVia({ file: join(outDir, 'particles-b.mp4'), res: 180 })
  const fa = frameAt(a, 0.8, { w: 320, h: 180 }), fb = frameAt(b, 0.8, { w: 320, h: 180 })
  let lit = 0
  for (let i = 0; i < fa.length; i += 4) if (fa[i] + fa[i + 1] + fa[i + 2] > 120) lit++
  check(lit > 60, `particles show in the exported video (${lit} bright pixels on black)`)
  check(md5(fa) === md5(fb), 'two exports show exactly the same particles')
  const early = frameAt(a, 0.1, { w: 320, h: 180 })
  check(md5(early) !== md5(fa), 'and they move between frames')
}

// ---- Camera paths: draw one, edit its points, and the camera flies along it in the export
if (run('path')) {
  await stage(1)
  await S(() => {
    const s = window.__orbit.getState()
    s.addObject('box')
    const box = window.__orbit.getState().project.objects.at(-1)
    s.updateObject(box.id, (o) => ({ ...o, color: '#ffffff', finish: 'glow', base: { ...o.base, px: 0, py: 0, pz: 0 } }))
    s.pick(s.project.cameraId)
    s.set({ inspectorTab: 'properties' })
  })
  await page.waitForTimeout(500)

  await page.waitForSelector('[data-testid="add-path"]')
  await page.click('[data-testid="add-path"]')
  let cam = (await P()).objects.find((o) => o.kind === 'camera')
  check(cam.camPath?.enabled && cam.camPath.points.length === 3, 'Draw a camera path gives the camera a path with three points')
  check(cam.camPath.look === 'target' && cam.camPath.lookAtId === (await P()).objects.at(-1).id, 'it aims at the first thing in the scene')
  await page.click('section[aria-label="Camera path"] >> text=Add point')
  cam = (await P()).objects.find((o) => o.kind === 'camera')
  check(cam.camPath.points.length === 4, 'Add point adds a fourth point')
  await page.click('section[aria-label="Camera path"] [aria-label="Remove point 4"]')
  cam = (await P()).objects.find((o) => o.kind === 'camera')
  check(cam.camPath.points.length === 3, 'a point can be removed')
  await page.keyboard.press('Control+z')
  cam = (await P()).objects.find((o) => o.kind === 'camera')
  check(cam.camPath.points.length === 4, 'undo brings it back')
  // Pick a point in the list: it gets a drag handle in the 3D view and number fields.
  await page.click('section[aria-label="Camera path"] .fc-points li >> nth=1 >> .fc-xyz')
  check(await S(() => window.__orbitFeatures.useFeatures.getState().pathPoint) === 1, 'clicking a point in the list picks it for dragging')
  await page.waitForTimeout(600)
  await shot(page, '02-camera-path')
  const p0 = await S((id) => window.__orbitEval(id, 0), cam.id), p1 = await S((id) => window.__orbitEval(id, 1), cam.id)
  check(Math.hypot(p0.px - p1.px, p0.py - p1.py, p0.pz - p1.pz) > 1, 'the camera moves along the path over time')
  check(Math.abs(p1.tx) < 1e-6 && Math.abs(p1.ty) < 1e-6, 'and keeps looking at the box')
  await page.click('section[aria-label="Camera path"] >> text=Orbit around')
  cam = (await P()).objects.find((o) => o.kind === 'camera')
  check(cam.camPath.closed && cam.camPath.points.length === 6, 'Orbit around replaces it with a closed loop')

  // A straight sideways path, looking far down -Z: the box slides across the frame.
  await S((id) => {
    const s = window.__orbit.getState()
    s.updateObject(id, (o) => ({ ...o, base: { ...o.base, tx: 0, ty: 0, tz: -1000 }, camPath: { enabled: true, points: [[-2, 0, 6], [0, 0, 6], [2, 0, 6]], start: 0, end: 1, ease: { x1: 0, y1: 0, x2: 1, y2: 1 }, look: 'keys', lookAtId: null, closed: false } }))
    s.pick(null)
  }, cam.id)
  const file = await exportVia({ file: join(outDir, 'path.mp4'), res: 180 })
  const first = frameAt(file, 0, { w: 320, h: 180 }), last = frameAt(file, 0.96, { w: 320, h: 180 })
  const l0 = [lumaAt(first, 320, 180, 0.7, 0.5), lumaAt(first, 320, 180, 0.3, 0.5)]
  const l1 = [lumaAt(last, 320, 180, 0.7, 0.5), lumaAt(last, 320, 180, 0.3, 0.5)]
  check(l0[0] > 150 && l0[1] < 40, `at the start the box is right of center (${l0.map(Math.round)})`)
  check(l1[1] > 150 && l1[0] < 40, `at the end it is left of center: the camera flew the path (${l1.map(Math.round)})`)
  // Turned off, the camera stays put.
  await S((id) => window.__orbit.getState().updateObject(id, (o) => ({ ...o, camPath: { ...o.camPath, enabled: false } })), cam.id)
  const off = await S((id) => [window.__orbitEval(id, 0).px, window.__orbitEval(id, 1).px], cam.id)
  check(off[0] === 0 && off[1] === 0, 'with the path off the camera uses its own position again')
}

// ---- Export formats: GIF, PNG frames, see-through WebM and MOV, draft
if (run('formats')) {
  await stage(0.5)
  await S(() => {
    const s = window.__orbit.getState()
    s.addObject('sphere')
    const o = window.__orbit.getState().project.objects.at(-1)
    s.updateObject(o.id, (x) => ({ ...x, color: '#ff4d8d', finish: 'glow', base: { ...x.base, px: 0, py: 0, pz: 0, sx: 2, sy: 2, sz: 2 } }))
    s.pick(null)
  })
  await page.click('.toolbar >> text=Export')
  await page.click('.modal .fmt-grid button[data-format="webm"]')
  check(await page.isVisible('[data-testid="transparent"]') && (await page.textContent('.modal h2')).includes('WebM'), 'picking WebM offers a see-through background')
  await page.click('.modal .fmt-grid button[data-format="gif"]')
  check(await page.isVisible('.modal [aria-label="GIF size"]') && !(await page.isVisible('[data-testid="transparent"]')), 'GIF shows its own sizes and no see-through choice')
  await shot(page, '03-export-formats')
  await page.click('.modal >> text=Cancel')

  const gif = await exportVia({ format: 'gif', file: join(outDir, 'clip.gif'), gif: { size: 240, fps: 10 } })
  const gi = info(gif)
  check(/Video: gif/.test(gi) && /426x240/.test(gi), `the GIF is a 426×240 GIF (${(gi.match(/Video: .*/) ?? [''])[0].slice(0, 80)})`)
  check(frameCount(gif) === 5, `the GIF has 5 frames for 0.5 s at 10 fps (${frameCount(gif)})`)

  const webm = await exportVia({ format: 'webm', file: join(outDir, 'overlay.webm'), res: 180, transparent: true })
  const wi = info(webm)
  check(/vp9/.test(wi) && /alpha_mode\s*:\s*1/i.test(wi), 'the WebM is VP9 with an alpha channel')
  const wf = frameAt(webm, 0.2, { decoder: ['-c:v', 'libvpx-vp9'], w: 64, h: 36 })
  const cornerA = wf[3], centerA = wf[(18 * 64 + 32) * 4 + 3]
  check(cornerA < 10 && centerA > 245, `its background is see-through and the ball is solid (corner alpha ${cornerA}, center ${centerA})`)

  const mov = await exportVia({ format: 'mov', file: join(outDir, 'overlay.mov'), res: 180, transparent: true })
  const mi = info(mov)
  check(/prores/i.test(mi) && /yuva444p/.test(mi), `the MOV is ProRes 4444 with alpha (${(mi.match(/Video: .*/) ?? [''])[0].slice(0, 90)})`)

  const pngBase = join(outDir, 'frames')
  rmSync(pngBase, { recursive: true, force: true })
  const dir = await exportVia({ format: 'png', file: pngBase, res: 180, transparent: true })
  const pngs = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.png')) : []
  check(pngs.length === 15, `PNG frames: 15 pictures for 0.5 s at 30 fps (${pngs.length} in ${dir})`)
  check(/rgba/.test(info(join(dir, pngs[0]))), 'the pictures keep the see-through background')

  const draft = await exportVia({ format: 'draft', file: join(outDir, 'draft.mp4'), res: 360 })
  check(/, 320x180/.test(info(draft)), 'the draft is half the size (320×180 for 360p)')
}

// ---- Platform templates and safe zones
if (run('templates')) {
  await S(() => { window.__orbit.getState().set({ dirty: false }); return window.__orbit.getState().newFromTemplate('tiktok') })
  await page.waitForTimeout(400)
  let p = await P()
  check(p.aspect === '9:16' && p.objects.some((o) => o.emitter?.preset === 'confetti'), 'the TikTok template is 9:16 with a confetti pop')
  await S(() => window.__orbit.getState().set({ view: 'free', time: 2.6, selectedId: null }))
  const { cx, cy } = await viewport()
  await page.mouse.click(cx + 200, cy + 100, { button: 'right' })
  await page.hover('.menu-item >> text=Safe zones')
  await page.waitForSelector('.menu >> nth=1')
  await page.click('.menu >> nth=1 >> .menu-item:has-text("TikTok")')
  await page.waitForSelector('.safe-zones[data-zone="tiktok"]')
  check((await S(() => window.__orbit.getState().view)) === 'camera', 'turning on safe zones switches to Camera view')
  check(await page.locator('.safe-zones .sz-covered').count() === 4, 'TikTok safe zones mark the four covered areas')
  await page.waitForTimeout(800)
  await shot(page, '04-tiktok-safe-zones')
  await page.click('.sz-badge button')
  check(!(await page.isVisible('.safe-zones')), 'the × on the badge hides them')
  await S(() => { window.__orbit.getState().set({ dirty: false }); return window.__orbit.getState().newFromTemplate('ytIntro') })
  p = await P()
  const cam = p.objects.find((o) => o.id === p.cameraId)
  check(p.aspect === '16:9' && cam.camPath?.enabled, 'the YouTube intro swoops in on a camera path')
  await S(() => window.__orbit.getState().set({ view: 'camera', time: 2.4 }))
  await page.waitForTimeout(1000)
  await shot(page, '05-youtube-intro')
  for (const id of ['shorts', 'insta', 'insta45']) {
    await S((id) => { window.__orbit.getState().set({ dirty: false }); return window.__orbit.getState().newFromTemplate(id) }, id)
    p = await P()
    check(p.objects.length > 2, `the ${id} template builds (${p.aspect})`)
  }
  check((await P()).aspect === '4:5', 'Instagram portrait is 4:5')
}

// ---- New camera effects, looks and transitions
if (run('effects')) {
  await stage(2)
  await S(() => {
    const s = window.__orbit.getState()
    s.addText()
    s.updateText(window.__orbit.getState().selectedId, { content: 'GLITCH', weight: 900 })
    s.addObject('torus')
    const t = window.__orbit.getState().project.objects.at(-1)
    s.updateObject(t.id, (o) => ({ ...o, base: { ...o.base, px: 0, py: -1.4, pz: -1 }, finish: 'glossy' }))
    s.pick(s.project.cameraId)
    s.set({ inspectorTab: 'effects', view: 'camera', time: 0.5 })
  })
  await page.waitForSelector('.looks')
  for (const name of ['VHS', 'Light leak', 'Arcade', 'Glitch storm']) check(await page.isVisible(`.looks >> text=${name}`), `the ${name} look is offered`)
  await page.click('.looks >> text=VHS')
  const cam = (await P()).objects.find((o) => o.kind === 'camera')
  check(cam.base.scanlines > 0 && cam.base.fringe > 0, 'VHS turns on scanlines and color fringe')
  check(await page.isVisible('.effects >> text=Film burn') && await page.isVisible('.effects >> text=Pixelate'), 'the new effects have sliders')
  await page.waitForTimeout(600)
  await shot(page, '06-vhs-look')
  // Transitions: the new ones are offered and land back where they started.
  const text = (await P()).objects.find((o) => o.kind === 'text')
  await S((id) => { const s = window.__orbit.getState(); s.pick(id); s.set({ inspectorTab: 'transitions', time: 0 }) }, text.id)
  for (const label of ['Glitch in', 'Spiral in', 'Bounce in', 'Typewriter pop', 'Zoom through', 'Pop out']) check(await page.isVisible(`.tab-body >> text=${label}`), `the ${label} transition is offered`)
  await page.click('.tab-body >> text=Glitch in')
  const g = (await P()).objects.find((o) => o.id === text.id)
  check(g.tracks.px?.length >= 7, `Glitch in adds a jittery set of keyframes (${g.tracks.px?.length})`)
}

check(errors.length === 0, `no errors in the page (${JSON.stringify(errors.slice(0, 5))})`)
console.log('errors:', JSON.stringify(errors))
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
