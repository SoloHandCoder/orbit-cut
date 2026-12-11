// End-to-end test for the camera's background color and background picture, checked in exported pixels.
// Usage: npm run build && xvfb-run -a node tests/e2e/background.mjs <outDir>   (SOFTWARE_GL=1 without a GPU)
import { createRequire } from 'module'
import { execFileSync, execSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }

const outDir = resolve(process.argv[2] ?? 'out-e2e-background')
mkdirSync(outDir, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'orbit-bg-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false }))
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const errors = []
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok - ${what}`)
}
const ff = req(resolve('node_modules/ffmpeg-static'))

// A square picture: left half blue, right half yellow.
const picture = join(outDir, 'split.png')
execFileSync(ff, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x0000ff:s=200x400', '-f', 'lavfi', '-i', 'color=c=0xffff00:s=200x400',
  '-filter_complex', 'hstack', '-frames:v', '1', picture])

const app = await pw._electron.launch({
  executablePath: req(resolve('node_modules/electron')),
  args: [resolve('out/main/index.js'), '--no-sandbox', ...gl],
  env: { ...process.env, ORBIT_USER_DATA: userData }
})
const page = await app.firstWindow()
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1440, 880))
await page.waitForSelector('.toolbar')
await page.waitForTimeout(500)
const S = (fn, arg) => page.evaluate(fn, arg)
const project = () => S(() => {
  const p = window.__orbit.getState().project
  return { background: p.background, id: p.backgroundImageId, fit: p.backgroundFit, dim: p.backgroundDim, images: Object.keys(p.images) }
})
await app.evaluate(({ dialog }, file) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] }) }, picture)

// ---- 1. Click the camera: its properties have a Background section
await S(() => { const st = window.__orbit.getState(); window.__orbit.setState({ selectedId: st.project.objects.find((o) => o.kind === 'camera').id }) })
await page.waitForSelector('.bg-controls')
check(true, 'the camera properties have a Background section')
await page.click('button[aria-label="Background color"]')
await page.fill('input[aria-label="Background color hex"]', '#00ff00')
await page.keyboard.press('Enter')
await page.waitForTimeout(200)
check((await project()).background === '#00ff00', 'background color set from the camera')

// ---- 2. Import a picture
await page.click('text=Import background picture…')
await page.waitForSelector('.bg-picture')
let p = await project()
check(p.id && p.images.includes(p.id), 'background picture imported into the project')
await page.waitForTimeout(700)
await page.screenshot({ path: join(outDir, '01-camera-background.png') })

// ---- 3. Export and read pixels
let n = 0
const exportClip = async () => {
  const file = join(outDir, `bg-${++n}.mp4`)
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, file)
  await S(() => window.__orbit.getState().setDuration(0.2))
  await page.click('.toolbar >> text=Export')
  await page.click('.modal >> text=720p')
  await page.click('.modal >> text=Export…')
  await page.waitForSelector('text=Exported in', { timeout: 300000 })
  await page.click('.modal >> text=Done').catch(() => page.keyboard.press('Escape'))
  await page.waitForTimeout(300)
  check(existsSync(file), `exported ${file.split('/').pop()}`)
  return file
}
/** Average color of a small patch at (fx, fy), as fractions of the frame. */
const pixel = (file, fx, fy) => {
  const probe = execFileSync(ff, ['-loglevel', 'error', '-i', file, '-frames:v', '1', '-vf', `crop=16:16:(iw-16)*${fx}:(ih-16)*${fy},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  return [...probe.subarray(0, 3)]
}
const near = (a, b, tol = 40) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < tol
const BLUE = [0, 0, 255], YELLOW = [255, 255, 0], GREEN = [0, 255, 0]

// Fill (default): the square picture covers the 16:9 frame, so the far left is blue and the far right yellow.
let f = await exportClip()
let px = [pixel(f, 0.02, 0.5), pixel(f, 0.98, 0.5), pixel(f, 0.02, 0.02)]
console.log('fill:', JSON.stringify(px))
check(near(px[0], BLUE) && near(px[1], YELLOW) && near(px[2], BLUE), 'Fill: the picture covers the whole frame')

// Fit: bars of background color left and right, the picture in the middle.
await page.click('.bg-controls >> text=Fit')
f = await exportClip()
px = [pixel(f, 0.02, 0.5), pixel(f, 0.4, 0.5), pixel(f, 0.6, 0.5), pixel(f, 0.98, 0.5)]
console.log('fit:', JSON.stringify(px))
check(near(px[0], GREEN) && near(px[1], BLUE) && near(px[2], YELLOW) && near(px[3], GREEN), 'Fit: whole picture with the background color around it')

// Darken 50%.
await page.locator('input[aria-label="Darken the picture"]').fill('0.5')
await page.waitForTimeout(200)
check((await project()).dim === 0.5, 'Darken set to 50%')
f = await exportClip()
px = [pixel(f, 0.4, 0.5)]
console.log('darkened:', JSON.stringify(px))
check(near(px[0], [0, 0, 128], 30), 'Darken: the picture is half as bright')
await page.locator('input[aria-label="Darken the picture"]').fill('0')

// A tall 9:16 video with Fit: bars top and bottom instead.
await S(() => window.__orbit.getState().edit((x) => ({ ...x, aspect: '9:16' })))
await page.waitForTimeout(300)
f = await exportClip()
px = [pixel(f, 0.5, 0.03), pixel(f, 0.25, 0.5), pixel(f, 0.75, 0.5), pixel(f, 0.5, 0.97)]
console.log('tall fit:', JSON.stringify(px))
check(near(px[0], GREEN) && near(px[1], BLUE) && near(px[2], YELLOW) && near(px[3], GREEN), 'tall video: the picture fits with bars top and bottom')
await page.screenshot({ path: join(outDir, '02-tall-fit.png') })

// Stretch on a tall video: blue fills the left half to the top.
await page.click('.bg-controls >> text=Stretch')
f = await exportClip()
px = [pixel(f, 0.25, 0.03), pixel(f, 0.75, 0.97)]
check(near(px[0], BLUE) && near(px[1], YELLOW), 'Stretch fills the frame')

// ---- 4. Remove, and undo
await S(() => { const st = window.__orbit.getState(); window.__orbit.setState({ selectedId: st.project.objects.find((o) => o.kind === 'camera').id }) })
await page.click('.bg-controls >> text=Remove')
await page.waitForTimeout(200)
p = await project()
check(!p.id && p.images.length === 1, 'Remove clears the background and keeps the picture in Project files')
await page.keyboard.press('Control+z')
await page.waitForTimeout(200)
p = await project()
check(p.id && p.images.includes(p.id), 'Undo brings it back')
f = await exportClip()
check(near(pixel(f, 0.25, 0.03), BLUE), 'and it renders again after undo')

// ---- 5. It survives saving and opening
const saved = await S(() => JSON.stringify(window.__orbit.getState().project))
const raw = JSON.parse(saved)
check(raw.backgroundImageId && raw.images[raw.backgroundImageId] && raw.backgroundFit === 'stretch', 'saved project keeps the picture and fit')

await page.evaluate(() => window.__orbit.setState({ dirty: false }))
await page.waitForTimeout(200)
await app.close()
console.log('errors:', JSON.stringify(errors))
if (errors.length) process.exit(1)
