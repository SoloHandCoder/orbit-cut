// Builds a demo project in the real app and captures the README screenshots, the demo video and GIFs.
// Usage: npm run build && node scripts/readme-media.mjs <assetsDir> <outDir>
//   assetsDir must contain sunset.png, glow.png, city.png and beat.mp3.
// Without a GPU (CI/containers) run under xvfb-run with SOFTWARE_GL=1.
import { createRequire } from 'module'
import { execFileSync, execSync } from 'child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }
const ffmpeg = req(resolve('node_modules/ffmpeg-static'))
const [assets, outDir] = process.argv.slice(2).map((p) => resolve(p))
mkdirSync(outDir, { recursive: true })
const videoDir = join(outDir, '.rec')
rmSync(videoDir, { recursive: true, force: true })
const dataUrl = (f, mime) => `data:${mime};base64,${readFileSync(join(assets, f)).toString('base64')}`
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const W = 1440, H = 880

async function launch(scale, record) {
  const userData = mkdtempSync(join(tmpdir(), 'orbit-media-'))
  writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false }))
  const app = await pw._electron.launch({
    env: { ...process.env, ORBIT_USER_DATA: userData },
    executablePath: req(resolve('node_modules/electron')),
    args: [resolve('out/main/index.js'), '--no-sandbox', `--force-device-scale-factor=${scale}`, ...gl],
    ...(record ? { recordVideo: { dir: videoDir, size: { width: W, height: H } } } : {})
  })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [W, H])
  await page.waitForSelector('.toolbar')
  await page.waitForTimeout(500)
  return { app, page }
}

async function closeClean(app, page) {
  await page.evaluate(() => window.__orbit.setState({ dirty: false }))
  await page.waitForTimeout(200)
  await app.close()
}

async function buildDemo(page) {
  await page.evaluate(async ({ imgs, beat }) => {
    const S = () => window.__orbit.getState()
    S().edit((p) => ({ ...p, name: 'Night drive', background: '#120f24', duration: 6 }))
    await S().addImages(imgs)
    const [cam, sunset, glow, city] = S().project.objects
    const place = (o, v) => S().updateObject(o.id, (x) => ({ ...x, base: { ...x.base, ...v } }))
    place(sunset, { px: -3.3, py: 0.2, pz: -0.8, ry: 24 })
    place(glow, { px: 0, py: 0.35, pz: -1.8, sx: 2.2, sy: 2.7 })
    place(city, { px: 3.3, py: 0.2, pz: -0.8, ry: -24 })
    place(cam, { px: -5.5, py: 1.4, pz: 8.5, ty: 0.7, fov: 46 })
    const key = (id, prop, t, v) => { S().set({ time: t }); S().setProp(id, prop, v) }
    key(cam.id, 'px', 3, 0); key(cam.id, 'pz', 3, 7.2); key(cam.id, 'py', 3, 0.9)
    key(cam.id, 'px', 6, 5.8); key(cam.id, 'pz', 6, 8.4); key(cam.id, 'py', 6, 2.1)
    const tr = (id, kind, t, d) => { S().set({ selectedId: id, time: t }); S().applyTransition(kind, d) }
    tr(sunset.id, 'flyInLeft', 0.2, 1)
    tr(glow.id, 'dropIn', 0.5, 1.1)
    tr(city.id, 'flyInRight', 0.8, 1)
    S().set({ selectedId: glow.id })
    S().set({ time: 0 })
    S().addText()
    const title = S().selectedId
    S().updateText(title, { content: 'Night drive', font: 'Bahnschrift', weight: 700, letterSpacing: 6, outlineWidth: 0 })
    S().updateObject(title, (o) => ({ ...o, base: { ...o.base, py: 2.45, pz: 0.4, sx: 1.25, sy: 1.25 } }))
    tr(title, 'typeOn', 1.3, 1.2)
    S().addText()
    const sub = S().selectedId
    S().updateText(sub, { content: 'made with Orbit Cut', weight: 400, color: '#c9bcff' })
    S().updateObject(sub, (o) => ({ ...o, base: { ...o.base, py: 1.82, pz: 0.4, sx: 0.55, sy: 0.55 } }))
    tr(sub, 'riseIn', 2.6, 0.8)
    await S().addSounds([{ name: 'Night drive beat', dataUrl: beat }])
    const c = S().project.clips[0]
    S().updateClip(c.id, { length: 6, fadeIn: 0.3, fadeOut: 1.2, volume: 0.9 })
    S().set({ selectedClipId: null, selectedKey: null, time: 2.9, selectedId: null })
  }, {
    imgs: [
      { name: 'Sunset', dataUrl: dataUrl('sunset.png', 'image/png') },
      { name: 'Glow', dataUrl: dataUrl('glow.png', 'image/png') },
      { name: 'City', dataUrl: dataUrl('city.png', 'image/png') }
    ],
    beat: dataUrl('beat.mp3', 'audio/mpeg')
  })
  // A floating Glow panel, added from the Motion tab like a person would.
  await page.click('.outliner >> text=Glow')
  await page.click('.tabs >> text=Motion')
  await page.click('.tile >> text=Float up & down')
  await page.click('.tabs >> text=Properties')
  await page.waitForTimeout(800)
}

const gif = (input, output, { start = 0, dur, width, fps }) =>
  execFileSync(ffmpeg, ['-loglevel', 'error', '-y', '-ss', String(start), ...(dur ? ['-t', String(dur)] : []), '-i', input,
    '-vf', `fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff:max_colors=200[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`,
    '-loop', '0', output])

// 1) Screenshots at 2x
{
  const { app, page } = await launch(2, false)
  await buildDemo(page)
  const shot = (name) => page.screenshot({ path: join(outDir, name) })
  await page.click('.outliner >> text=Camera')
  await page.waitForTimeout(400)
  await shot('editor.png')

  await page.click('.toolbar >> text=Camera')
  await page.evaluate(() => window.__orbit.getState().set({ selectedId: null, time: 3.2 }))
  await page.waitForTimeout(500)
  await shot('camera-view.png')
  await page.click('.toolbar >> text=Free')

  await page.click('.outliner >> text=Sunset')
  await page.waitForTimeout(300)
  await page.locator('.segment').first().click()
  await page.click('.preset >> text=Overshoot')
  await page.evaluate(() => window.__orbit.getState().set({ time: 0.9 }))
  await page.waitForTimeout(400)
  await shot('speed-curve.png')

  await page.click('.outliner >> text=Night drive')
  await page.evaluate(() => window.__orbit.getState().set({ selectedKey: null, time: 1.9 }))
  await page.waitForTimeout(400)
  await shot('text.png')

  await page.click('.tl-row.audio .clip')
  await page.waitForTimeout(300)
  await shot('audio.png')
  await page.evaluate(() => window.__orbit.getState().set({ selectedClipId: null }))

  // Scripting window
  await page.click('.outliner >> text=Glow')
  const [sw] = await Promise.all([app.waitForEvent('window'), page.click('.toolbar >> text=Scripting')])
  await sw.waitForSelector('.sw-palette')
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.getTitle().includes('Scripting')); w?.setContentSize(1280, 760) })
  await sw.locator('select[aria-label="Recipes for"]').selectOption({ label: 'Glow' })
  await sw.click('.palette-item >> text=Wobble')
  await sw.waitForTimeout(300)
  await page.evaluate(() => window.__orbit.getState().set({ time: 2.2 }))
  await sw.waitForTimeout(900)
  await sw.screenshot({ path: join(outDir, 'scripting.png') })
  await sw.close()

  // Export dialog + the demo video itself (720p for the GIF)
  const mp4 = join(outDir, 'demo.mp4')
  await app.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }) }, mp4)
  await page.click('.toolbar >> text=Export')
  await page.click('.modal >> text=720p')
  await page.waitForTimeout(300)
  await shot('export.png')
  await page.click('.modal >> text=Export…')
  await page.waitForSelector('text=Exported in', { timeout: 300000 })
  await closeClean(app, page)
  gif(mp4, join(outDir, 'demo.gif'), { width: 720, fps: 20 })
}

// 2) The editor in action (recorded at 1x)
{
  const { app, page } = await launch(1, true)
  await buildDemo(page)
  await page.click('.outliner >> text=Camera')
  await page.evaluate(() => window.__orbit.getState().set({ time: 0 }))
  await page.waitForTimeout(600)
  const t0 = Date.now()
  await page.evaluate(() => window.__orbit.getState().set({ playing: true }))
  await page.waitForTimeout(6500)
  await page.evaluate(() => window.__orbit.getState().set({ playing: false }))
  const lead = (t0 - (await page.evaluate(() => performance.timeOrigin))) / 1000
  await page.evaluate(() => window.__orbit.setState({ dirty: false }))
  await page.waitForTimeout(200)
  await page.close()
  await app.close()
  const webm = readdirSync(videoDir).find((f) => f.endsWith('.webm'))
  gif(join(videoDir, webm), join(outDir, 'editor.gif'), { start: Math.max(0, lead - 0.3), dur: 6.5, width: 960, fps: 12 })
  rmSync(videoDir, { recursive: true, force: true })
}
console.log('done:', readdirSync(outDir).join(', '))
