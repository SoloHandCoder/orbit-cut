// Captures the README screenshots for shapes, finishes, the right-click menu and the open-ended timeline.
// Usage: npm run build && node scripts/readme-media-shapes.mjs <outDir>
// Without a GPU (CI/containers) run under xvfb-run with SOFTWARE_GL=1.
import { createRequire } from 'module'
import { execSync } from 'child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }
const outDir = resolve(process.argv[2] ?? 'docs/media')
mkdirSync(outDir, { recursive: true })
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const W = 1440, H = 880

const userData = mkdtempSync(join(tmpdir(), 'orbit-media-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false }))
const app = await pw._electron.launch({
  env: { ...process.env, ORBIT_USER_DATA: userData },
  executablePath: req(resolve('node_modules/electron')),
  args: [resolve('out/main/index.js'), '--no-sandbox', '--force-device-scale-factor=2', ...gl]
})
const page = await app.firstWindow()
await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [W, H])
await page.waitForSelector('.toolbar')
await page.waitForTimeout(500)
const shot = (name) => page.screenshot({ path: join(outDir, name) })

// A showcase: two rows of shapes in different finishes, under a star field, with a slow camera push.
await page.evaluate(() => {
  const S = () => window.__orbit.getState()
  S().edit((p) => ({ ...p, name: 'Shapes', background: '#0d0b1c', duration: 4 }))
  const row1 = [['box', '#5ad7ff', 'glossy'], ['sphere', '#ff5fa2', 'glossy'], ['cylinder', '#ffb347', 'metal'], ['cone', '#8b7bff', 'matte'], ['pyramid', '#ffd84d', 'wire'], ['torus', '#ff5fa2', 'metal'], ['ring', '#5ad7ff', 'glow']]
  const row2 = [['disc', '#ffb347', 'matte'], ['capsule', '#9cf28a', 'glossy'], ['gem', '#8b7bff', 'glossy'], ['star', '#ffd84d', 'glow'], ['heart', '#ff4d6d', 'glossy'], ['plane', '#5ad7ff', 'wire']]
  const place = (row, y) => row.forEach(([kind, color, finish], i) => {
    S().addObject(kind)
    const id = S().selectedId
    const x = (i - (row.length - 1) / 2) * 1.6
    S().edit((p) => ({ ...p, objects: p.objects.map((o) => (o.id === id ? { ...o, color, finish, base: { ...o.base, px: x, py: y, pz: 0, ry: 0.5, rx: 0.25 } } : o)) }))
  })
  place(row1, 1.9)
  place(row2, 0.2)
  S().addObject('particles')
  const cam = S().project.objects.find((o) => o.kind === 'camera')
  S().edit((p) => ({ ...p, objects: p.objects.map((o) => (o.id === cam.id ? { ...o, base: { ...o.base, px: 0, py: 1.1, pz: 9, rx: 0, ry: 0, rz: 0 } } : o)) }))
  S().set({ selectedId: null, time: 0 })
})
await page.click('.toolbar >> text=Camera')
await page.waitForTimeout(800)
await shot('shapes.png')

// Right-click a shape: its menu with Bring in opened.
await page.click('.toolbar >> text=Free')
await page.waitForTimeout(600)
const torus = await page.evaluate(() => window.__orbit.getState().project.objects.find((o) => o.kind === 'torus').id)
await page.waitForTimeout(400)
const c = await page.evaluate((id) => window.__orbitScreenOf(id), torus)
await page.mouse.click(c.x - 14, c.y, { button: 'right' })
await page.waitForSelector('.menu-heading')
await page.hover('.menu-item >> text=Bring in')
await page.waitForTimeout(300)
await shot('right-click.png')
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')

// A long timeline: keys out to 42s, trimmed to 30s, playhead past the end.
await page.evaluate((id) => {
  const S = () => window.__orbit.getState()
  S().set({ selectedId: id })
  S().set({ autoKey: true })
  for (const [t, v] of [[12, 3], [26, 0], [42, 2]]) {
    S().set({ time: t })
    S().setProp(id, 'ry', v)
  }
  S().setDuration(30, true)
  S().set({ time: 34 })
}, torus)
await page.waitForTimeout(300)
await page.click('text=Show all')
await page.waitForTimeout(500)
await shot('timeline.png')

// Scripting window: a Count up recipe (events, If, Compare, variables) on the box, color cycle on the torus.
await page.evaluate(() => window.__orbit.getState().set({ time: 0 }))
const [sw] = await Promise.all([app.waitForEvent('window'), page.keyboard.press('Control+k')])
await sw.waitForSelector('.sw-palette')
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#scripting')).setContentSize(1440, 860))
await sw.waitForTimeout(500)
await sw.locator('select[aria-label="Recipes for"]').selectOption({ label: 'Torus' })
await sw.click('.palette-item >> text=Change color every second')
await sw.locator('select[aria-label="Recipes for"]').selectOption({ label: 'Box' })
await sw.waitForTimeout(300)
await sw.click('.palette-item >> text=Count up and grow')
await page.evaluate(() => window.__orbit.getState().setTime(3.2))
await sw.waitForTimeout(300)
await sw.click('.canvas-tools >> text=Fit all')
await sw.waitForTimeout(900)
await sw.click('.react-flow__pane')
await sw.waitForTimeout(300)
await sw.screenshot({ path: join(outDir, 'scripting-events.png') })
await sw.click('.script-row >> text=Torus: change color')
await sw.waitForTimeout(900)
await sw.screenshot({ path: join(outDir, 'scripting-color.png') })

await page.evaluate(() => window.__orbit.setState({ dirty: false }))
await page.waitForTimeout(200)
await app.close()
console.log('done')
