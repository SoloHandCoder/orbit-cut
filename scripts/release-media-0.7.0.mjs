// Captures the screenshots for the 0.7.0 release notes (named project scripts, arrows, variables in
// inputs, clones, text) and refreshes the scripting pictures in docs/media.
// Usage: npm run build && node scripts/release-media-0.7.0.mjs <assetsDir> [outDir]
//   assetsDir must contain sunset.png and city.png. Without a GPU run under xvfb-run with SOFTWARE_GL=1.
import { createRequire } from 'module'
import { execSync } from 'child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }
const assets = resolve(process.argv[2])
const outDir = resolve(process.argv[3] ?? 'docs/releases/v0.7.0')
const media = resolve('docs/media')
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
const S = (fn, arg) => page.evaluate(fn, arg)

// A sunset behind a glowing box, a city panel and a score text.
await S(async ({ sunset, city }) => {
  const S = () => window.__orbit.getState()
  S().edit((p) => ({ ...p, name: 'Copy machine', background: '#140f2b', duration: 5 }))
  await S().setBackgroundImage({ name: 'Sunset', dataUrl: sunset })
  S().setBackgroundFit?.('fill')
  await S().addImages([{ name: 'City', dataUrl: city }])
  const panel = S().selectedId
  S().updateObject(panel, (o) => ({ ...o, base: { ...o.base, px: 3.2, py: 0.3, pz: -2.5, ry: -18, sx: 0.6, sy: 0.6 } }))
  S().addObject('box')
  const box = S().selectedId
  S().updateObject(box, (o) => ({ ...o, name: 'Cube', color: '#ff5d8f', finish: 'glow', base: { ...o.base, px: -3.6, py: -0.6, pz: 0, sx: 0.8, sy: 0.8, sz: 0.8 } }))
  S().addText()
  const title = S().selectedId
  S().updateText(title, { content: 'Score: 0', weight: 700, letterSpacing: 2 })
  S().updateObject(title, (o) => ({ ...o, name: 'Score', base: { ...o.base, px: 0, py: 1.9, pz: 0.6 } }))
  const cam = S().project.objects.find((o) => o.kind === 'camera')
  S().updateObject(cam.id, (o) => ({ ...o, base: { ...o.base, px: 0, py: 0.4, pz: 8, rx: 0, ry: 0, rz: 0 } }))
  S().set({ selectedId: box, time: 0 })
}, { sunset: dataUrl('sunset.png'), city: dataUrl('city.png') })

const [sw] = await Promise.all([app.waitForEvent('window'), page.click('.toolbar >> text=Scripting')])
await sw.waitForSelector('.sw-palette')
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#scripting')).setContentSize(1440, 880))
await sw.waitForTimeout(600)
const recipe = async (obj, label) => {
  await sw.locator('select[aria-label="Recipes for"]').selectOption({ label: obj })
  await sw.click(`.palette-item >> text=${label}`)
  await sw.waitForTimeout(400)
}
const fit = async () => {
  await sw.click('.canvas-tools >> text=Fit all')
  await sw.waitForTimeout(900)
  await sw.click('.react-flow__pane', { position: { x: 5, y: 5 } })
  await sw.waitForTimeout(200)
}
const rename = (from, to) => S(([from, to]) => {
  const s = window.__orbit.getState()
  const sc = s.project.scripts.find((x) => x.name === from)
  s.updateScript(sc.id, (x) => ({ ...x, name: to }))
}, [from, to])

// 1. An empty new script
await sw.click('.sw-scripts >> text=New script')
await sw.waitForSelector('.script-rename')
await sw.keyboard.type('My first script')
await sw.keyboard.press('Enter')
await sw.waitForTimeout(500)
await sw.screenshot({ path: join(outDir, 'new-script.png') })
await S(() => { const s = window.__orbit.getState(); s.deleteScript(s.project.scripts[0].id) })

// 2. Recipes, each its own named script
await recipe('Score', 'Count on screen')
await rename('Score: count on screen', 'Score counter')
await recipe('Cube', 'Change color every second')
await rename('Cube: change color every second', 'Cube colors')
await recipe('Cube', 'Make a row of copies')
await rename('Cube: make a row of copies', 'Row of copies')
await S(() => window.__orbit.getState().setTime(3.2))
await sw.click('.script-row >> text=Row of copies')
await sw.waitForTimeout(500)
await fit()
await sw.screenshot({ path: join(outDir, 'scripts.png') })
copyFileSync(join(outDir, 'scripts.png'), join(media, 'scripting.png'))

// 3. Variable slot menu on an input
await sw.click('.script-row >> text=Cube colors')
await sw.waitForTimeout(500)
await fit()
await sw.screenshot({ path: join(outDir, 'color-script.png') })
copyFileSync(join(outDir, 'color-script.png'), join(media, 'scripting-color.png'))
const setColor = sw.locator('.gnode', { hasText: 'Set color' })
await setColor.locator('button[aria-label="Stop using Cube color"]').click()
await sw.waitForTimeout(200)
await setColor.locator('button[aria-label="Variable for Color"]').click()
await sw.waitForSelector('.menu')
await sw.waitForTimeout(300)
const nb = await setColor.boundingBox()
const mb = await sw.locator('.menu').boundingBox()
const x0 = Math.min(nb.x, mb.x) - 30, y0 = Math.min(nb.y, mb.y) - 30
await sw.screenshot({ path: join(outDir, 'variable-slot.png'), clip: { x: x0, y: y0, width: Math.max(nb.x + nb.width, mb.x + mb.width) + 30 - x0, height: Math.max(nb.y + nb.height, mb.y + mb.height) + 30 - y0 } })
await sw.click('.menu-item >> text=Cube color')
await sw.waitForTimeout(300)

// 4. Score text script
await sw.click('.script-row >> text=Score counter')
await sw.waitForTimeout(500)
await fit()
await sw.screenshot({ path: join(outDir, 'text-script.png') })
copyFileSync(join(outDir, 'text-script.png'), join(media, 'scripting-events.png'))

// 5. The result in the editor at 3.2s: four copies, a new color, the score
await S(() => window.__orbit.getState().set({ selectedId: null }))
await page.click('.toolbar >> text=Camera')
await page.waitForTimeout(1500)
await page.screenshot({ path: join(outDir, 'result.png') })

await S(() => window.__orbit.setState({ dirty: false }))
await page.waitForTimeout(200)
await app.close()
console.log('done')
