// Captures the screenshots for the 0.8.6 release notes: right-click menus over the timeline, a narrow window,
// the docked scripting panel's narrower columns and the camera looks.
// Usage: npm run build && node scripts/release-media-0.8.6.mjs <assetsDir> [outDir]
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
const outDir = resolve(process.argv[3] ?? 'docs/releases/v0.8.6')
mkdirSync(outDir, { recursive: true })
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const dataUrl = (f) => 'data:image/png;base64,' + readFileSync(join(assets, f)).toString('base64')

const userData = mkdtempSync(join(tmpdir(), 'orbit-rel-086-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false, videoEncoder: 'cpu' }))
const app = await pw._electron.launch({
  env: { ...process.env, ORBIT_USER_DATA: userData },
  executablePath: req(resolve('node_modules/electron')),
  args: [resolve('out/main/index.js'), '--no-sandbox', '--force-device-scale-factor=2', ...gl]
})
const page = await app.firstWindow()
const size = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [w, h])
await size(1440, 880)
await page.waitForSelector('.toolbar')
await page.waitForTimeout(500)
const S = (fn, arg) => page.evaluate(fn, arg)
const shot = (name) => page.screenshot({ path: join(outDir, name) })

// A small scene: two pictures, a title, a camera push.
await S(async ({ sunset, city }) => {
  const s = () => window.__orbit.getState()
  s().edit((p) => ({ ...p, name: 'Night drive', duration: 5 }))
  await s().addImages([{ name: 'Sunset', dataUrl: sunset }, { name: 'City', dataUrl: city }])
  const imgs = s().project.objects.filter((o) => o.kind === 'image')
  s().updateObject(imgs[0].id, (o) => ({ ...o, base: { ...o.base, px: -1.6, ry: 18 } }))
  s().updateObject(imgs[1].id, (o) => ({ ...o, base: { ...o.base, px: 1.6, ry: -18 } }))
  s().addText()
  const t = s().selectedId
  s().updateText(t, { content: 'Night drive', font: 'Arial Black', weight: 900, color: '#ffd36e', gradient: '#ff4f8b', gradientDir: 'down', align: 'center' })
  s().updateObject(t, (o) => ({ ...o, name: 'Title', base: { ...o.base, py: 1.7, pz: 0.5 } }))
  const cam = s().project.objects.find((o) => o.kind === 'camera')
  s().updateObject(cam.id, (o) => ({ ...o, base: { ...o.base, px: 0, py: 0.3, pz: 7.5, tx: 0, ty: 0.3, tz: 0, fov: 50 } }))
  s().pick(null)
  s().set({ time: 0, view: 'camera' })
}, { sunset: dataUrl('sunset.png'), city: dataUrl('city.png') })
await page.waitForTimeout(1500)

// 1. Right-click an object in the scene list: the whole menu shows, over the timeline.
await page.click('.outliner li:has-text("Title")', { button: 'right' })
await page.waitForTimeout(400)
await shot('menu-over-timeline.png')
await page.keyboard.press('Escape')

// 2. Camera looks as chips, with the one in use marked.
await S(() => { const s = window.__orbit.getState(); s.pick(s.project.cameraId); s.set({ inspectorTab: 'effects' }) })
await page.waitForSelector('.effects .looks')
await page.click('.looks >> text=Neon night')
await page.waitForTimeout(1200)
await shot('looks.png')

// 3. Docked scripting with a recipe, columns narrowed.
await S(() => { const s = window.__orbit.getState(); s.set({ inspectorTab: 'properties' }); s.pick(s.project.objects.find((o) => o.name === 'Title').id) })
await page.click('.toolbar >> text=Scripting', { button: 'right' })
await page.click('.menu-item >> text=Put it inside this window')
await page.waitForSelector('.dock-center .sw.docked')
await page.click('.sw.docked >> text=New script')
await page.keyboard.press('Enter')
await page.click('.sw.docked .palette-item:has-text("Change color every second")')
await page.waitForTimeout(1000)
await shot('scripting-docked.png')
await page.click('.dock-tab[data-panel="viewport"]')

// 4. A narrow window: the toolbar keeps its icons and the Export button.
await size(1080, 700)
await page.waitForTimeout(1200)
await shot('narrow-window.png')

await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
console.log('done:', outDir)
