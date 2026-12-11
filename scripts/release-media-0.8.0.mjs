// Captures the screenshots for the 0.8.0 release notes (camera effects, 3D models, video panels, text styles,
// beat sync, multi-select and the export queue) and refreshes the matching pictures in docs/media.
// Usage: npm run build && node scripts/release-media-0.8.0.mjs <assetsDir> [outDir]
//   assetsDir must contain sunset.png, city.png, glow.png and beat.mp3. Without a GPU run under xvfb-run with SOFTWARE_GL=1.
import { createRequire } from 'module'
import { execFileSync, execSync } from 'child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }
const assets = resolve(process.argv[2])
const outDir = resolve(process.argv[3] ?? 'docs/releases/v0.8.0')
const media = resolve('docs/media')
mkdirSync(outDir, { recursive: true })
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const ff = req(resolve('node_modules/ffmpeg-static'))
const tmp = mkdtempSync(join(tmpdir(), 'orbit-rel-080-'))
const dataUrl = (f, type = 'image/png') => `data:${type};base64,` + readFileSync(f.includes('/') ? f : join(assets, f)).toString('base64')

/** A torus knot as an OBJ file, so the model shots have something better than a cube. */
function torusKnotObj(p = 2, q = 3, segs = 220, sides = 18) {
  const v = [], n = [], f = []
  const at = (t) => {
    const r = 2 + Math.cos(q * t)
    return [r * Math.cos(p * t), r * Math.sin(p * t), Math.sin(q * t)]
  }
  for (let i = 0; i < segs; i++) {
    const t = (i / segs) * Math.PI * 2
    const c = at(t), c2 = at(t + 0.001)
    const T = c2.map((x, k) => x - c[k]); const tl = Math.hypot(...T); T.forEach((_, k) => (T[k] /= tl))
    let N = [c[0], c[1], 0]; const d = N[0] * T[0] + N[1] * T[1]; N = N.map((x, k) => x - d * T[k]); const nl = Math.hypot(...N); N = N.map((x) => x / nl)
    const B = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]]
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2
      const dir = N.map((x, k) => Math.cos(a) * x + Math.sin(a) * B[k])
      v.push(c.map((x, k) => x + 0.45 * dir[k]))
      n.push(dir)
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j + 1, b = ((i + 1) % segs) * sides + j + 1, c = ((i + 1) % segs) * sides + ((j + 1) % sides) + 1, d = i * sides + ((j + 1) % sides) + 1
    f.push(`f ${a}//${a} ${b}//${b} ${c}//${c} ${d}//${d}`)
  }
  return [...v.map((x) => `v ${x.map((y) => y.toFixed(4)).join(' ')}`), ...n.map((x) => `vn ${x.map((y) => y.toFixed(4)).join(' ')}`), ...f].join('\n')
}
const knot = join(tmp, 'Torus knot.obj')
writeFileSync(knot, torusKnotObj())
const clipFile = join(tmp, 'Fractal zoom.mp4')
execFileSync(ff, ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'mandelbrot=s=640x360:rate=30', '-t', '4', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', clipFile])

const userData = mkdtempSync(join(tmpdir(), 'orbit-rel-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false }))
const app = await pw._electron.launch({
  env: { ...process.env, ORBIT_USER_DATA: userData },
  executablePath: req(resolve('node_modules/electron')),
  args: [resolve('out/main/index.js'), '--no-sandbox', '--force-device-scale-factor=2', ...gl]
})
const page = await app.firstWindow()
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 880))
await page.waitForSelector('.toolbar')
await page.waitForTimeout(500)
const S = (fn, arg) => page.evaluate(fn, arg)
const shot = async (name, toMedia) => {
  await page.screenshot({ path: join(outDir, name) })
  if (toMedia) copyFileSync(join(outDir, name), join(media, toMedia))
}

// The scene: a sunset backdrop, a metal torus knot, a video screen, a title and three glowing gems.
const ids = await S(async ({ sunset, beat, knot, clip }) => {
  const s = () => window.__orbit.getState()
  s().edit((p) => ({ ...p, name: 'Neon drop', background: '#07060f', duration: 8 }))
  const [sun] = await s().addToLibrary('image', [{ name: 'Sunset', dataUrl: sunset }])
  s().edit((p) => ({ ...p, backgroundImageId: sun, backgroundDim: 0.55 }))
  const [model] = await s().addToLibrary('model', [{ name: 'Torus knot', dataUrl: knot }])
  s().placeAsset('model', model)
  const knotId = s().selectedId
  s().updateObject(knotId, (o) => ({ ...o, color: '#c9b8ff', base: { ...o.base, px: -2.6, py: 0.3, pz: 0, rx: 20, ry: 30, sx: 1.4, sy: 1.4, sz: 1.4 } }))
  const [video] = await s().addToLibrary('video', [{ name: 'Fractal zoom', dataUrl: clip }])
  s().set({ time: 0 })
  s().placeAsset('video', video)
  const vid = s().selectedId
  s().updateObject(vid, (o) => ({ ...o, base: { ...o.base, px: 2.1, py: 0.5, pz: -0.6, ry: -18 } }))
  const gems = []
  for (let i = 0; i < 3; i++) {
    s().addObject('gem')
    const id = s().selectedId
    s().updateObject(id, (o) => ({ ...o, name: `Gem ${i + 1}`, finish: 'glow', color: ['#ff4fd8', '#4fd8ff', '#ffd84f'][i], base: { ...o.base, px: -1.2 + i * 1.2, py: -1.55, pz: 1.2, sx: 0.55, sy: 0.55, sz: 0.55 } }))
    gems.push(id)
  }
  s().addText()
  const title = s().selectedId
  s().updateText(title, { content: 'NEON DROP' })
  s().updateObject(title, (o) => ({ ...o, name: 'Title', base: { ...o.base, py: 2.75, pz: 0.5, sx: 1.1, sy: 1.1, sz: 1.1 } }))
  await s().addSounds([{ name: 'Beat', dataUrl: beat }])
  const cam = s().project.objects.find((o) => o.kind === 'camera')
  s().updateObject(cam.id, (o) => ({ ...o, base: { ...o.base, px: 0, py: 0.3, pz: 8.5, tx: 0, ty: 0.1, tz: 0, rz: 0, fov: 50, bloom: 0.9, contrast: 0.15, saturation: 0.2, vignette: 0.4, warmth: -0.1 } }))
  s().set({ selectedId: cam.id, selectedClipId: null, time: 1.2, view: 'camera', inspectorTab: 'effects' })
  return { knot: knotId, vid, gems, title, cam: cam.id }
}, { sunset: dataUrl('sunset.png'), beat: dataUrl('beat.mp3', 'audio/mpeg'), knot: dataUrl(knot, 'text/plain'), clip: dataUrl(clipFile, 'video/mp4') })
await page.waitForFunction(() => Object.values(window.__orbit.getState().project.sounds).every((x) => x.beats), null, { timeout: 60000 })
await page.waitForTimeout(2500)

// 1. Camera effects: the Effects tab with a look applied, in camera view.
await shot('effects.png', 'effects.png')

// 2. Text styles: the title with the style tiles.
await page.click('.toolbar >> text=Free').catch(() => {})
await S((id) => window.__orbit.getState().set({ selectedId: id, selectedIds: [id], inspectorTab: 'properties', view: 'camera' }), ids.title)
await page.waitForSelector('.text-presets')
await page.click('.text-presets >> text=Neon')
await page.waitForTimeout(900)
await shot('text-styles.png', 'text.png')

// 3. A 3D model selected.
await S((id) => window.__orbit.getState().set({ selectedId: id, selectedIds: [id], view: 'free' }), ids.knot)
await page.waitForTimeout(1200)
await shot('model.png', 'model.png')

// 4. The video panel and its controls.
await S((id) => window.__orbit.getState().set({ selectedId: id, selectedIds: [id], view: 'camera', time: 2.4 }), ids.vid)
await page.waitForTimeout(1500)
await shot('video.png', 'video.png')

// 5. Beat sync: the song selected, beats on the ruler.
await S(() => { const s = window.__orbit.getState(); s.set({ selectedId: null, selectedIds: [], selectedClipId: s.project.clips[0].id, time: 2.004 }) })
await page.waitForSelector('text=BPM')
await page.waitForTimeout(800)
await shot('beats.png', 'beats.png')

// 6. Three gems picked together, one after another transitions.
await S((gems) => window.__orbit.getState().set({ selectedClipId: null, view: 'free', time: 0 }), ids.gems)
const rows = page.locator('.outliner li')
await rows.filter({ hasText: 'Gem 1' }).click()
await rows.filter({ hasText: 'Gem 3' }).click({ modifiers: ['Shift'] })
await page.waitForTimeout(800)
await shot('multi-select.png', 'multi-select.png')
await page.click('.inspector .tabs >> text=Transitions')
await page.click('.inspector [title="Each one starts 0.3s after the one before"]')
await page.click('.inspector .tile >> text=Pop in')
await page.waitForTimeout(600)
await shot('stagger.png')

// 7. The export queue with three videos lined up.
const files = ['Neon drop 16x9 1080p.mp4', 'Neon drop 9x16 1080p.mp4', 'Neon drop 1x1 720p.mp4'].map((f) => join(userData, f))
await app.evaluate(({ dialog }, f) => { let i = 0; dialog.showSaveDialog = async () => ({ canceled: false, filePath: f[i++] }) }, files)
await page.click('.toolbar >> text=Export')
await page.click('.modal >> text=1080p')
await page.click('.modal >> text=Add to queue…')
await page.click('.modal >> text=Tall 9:16')
await page.click('.modal >> text=Add to queue…')
await page.click('.modal >> text=Square 1:1')
await page.click('.modal >> text=720p')
await page.click('.modal >> text=Add to queue…')
await page.waitForTimeout(400)
await shot('export-queue.png', 'export-queue.png')
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
console.log('done:', outDir)
