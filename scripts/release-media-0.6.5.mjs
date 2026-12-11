// Captures the screenshots for the 0.6.5 release notes (camera background, right-click block search).
// Usage: npm run build && node scripts/release-media-0.6.5.mjs <assetsDir> <outDir>
//   assetsDir must contain sunset.png and city.png. Without a GPU run under xvfb-run with SOFTWARE_GL=1.
import { createRequire } from 'module'
import { execSync } from 'child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }
const assets = resolve(process.argv[2])
const outDir = resolve(process.argv[3] ?? 'docs/releases/v0.6.5')
mkdirSync(outDir, { recursive: true })
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const dataUrl = (f) => 'data:image/png;base64,' + readFileSync(join(assets, f)).toString('base64')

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

// A sunset picture behind a floating city panel and a title.
await page.evaluate(async ({ sunset, city }) => {
  const S = () => window.__orbit.getState()
  S().edit((p) => ({ ...p, name: 'Golden hour', background: '#140f2b', duration: 5 }))
  await S().setBackgroundImage({ name: 'Sunset', dataUrl: sunset })
  await S().addImages([{ name: 'City', dataUrl: city }])
  const panel = S().selectedId
  S().updateObject(panel, (o) => ({ ...o, base: { ...o.base, px: 0, py: -0.2, pz: 0, ry: -14, sx: 0.8, sy: 0.8 } }))
  S().addText()
  const title = S().selectedId
  S().updateText(title, { content: 'Golden hour', weight: 700, letterSpacing: 4 })
  S().updateObject(title, (o) => ({ ...o, base: { ...o.base, py: 1.9, pz: 0.6 } }))
  const cam = S().project.objects.find((o) => o.kind === 'camera')
  S().updateObject(cam.id, (o) => ({ ...o, base: { ...o.base, px: 0, py: 0.6, pz: 7.5, rx: 0, ry: 0, rz: 0 } }))
  S().set({ selectedId: cam.id, time: 0 })
}, { sunset: dataUrl('sunset.png'), city: dataUrl('city.png') })
await page.click('.toolbar >> text=Camera')
await page.waitForTimeout(1200)
await page.screenshot({ path: join(outDir, 'camera-background.png') })

// Fit with a darker picture, to show the other controls.
await page.click('.bg-controls >> text=Fit')
await page.locator('input[aria-label="Darken the picture"]').fill('0.35')
await page.locator('input[aria-label="Background color"]').fill('#1d1638')
await page.waitForTimeout(800)
await page.locator('.bg-controls').screenshot({ path: join(outDir, 'background-controls.png') })
await page.click('.bg-controls >> text=Fill')
await page.locator('input[aria-label="Darken the picture"]').fill('0')

// Scripting window: right-click search, then a wire dropped on empty space.
const [sw] = await Promise.all([app.waitForEvent('window'), page.click('.toolbar >> text=Scripting')])
await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((x) => x.getTitle().includes('Scripting')); w?.setContentSize(1280, 760) })
await sw.waitForSelector('.sw-palette')
await sw.click('.sw-objects >> text=City')
await sw.click('.palette-item >> text=Blink on and off')
await sw.waitForTimeout(400)
await sw.click('.canvas-tools >> text=Fit all')
await sw.waitForTimeout(500)
const pane = await sw.locator('.react-flow__pane').boundingBox()
await sw.mouse.click(pane.x + pane.width * 0.3, pane.y + pane.height * 0.72, { button: 'right' })
await sw.waitForSelector('.bs-box')
await sw.keyboard.type('col')
await sw.waitForTimeout(300)
await sw.screenshot({ path: join(outDir, 'right-click-search.png') })
await sw.keyboard.press('Escape')

const ev = await sw.evaluate(() => document.querySelector('.react-flow__node')?.getAttribute('data-id'))
const h = await sw.locator(`.react-flow__node[data-id="${ev}"] .react-flow__handle.source`).first().boundingBox()
await sw.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
await sw.mouse.down()
await sw.mouse.move(h.x + 120, h.y + 170, { steps: 12 })
await sw.mouse.up()
await sw.waitForSelector('.bs-box')
await sw.waitForTimeout(300)
await sw.screenshot({ path: join(outDir, 'wire-drop-search.png') })
await sw.keyboard.press('Escape')

await page.evaluate(() => window.__orbit.setState({ dirty: false }))
await app.close()
console.log('done')
