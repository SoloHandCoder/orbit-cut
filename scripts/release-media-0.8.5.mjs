// Captures the screenshots for the 0.8.5 release notes (grouped shapes, more text settings, scripting docked
// in the main window, moving panels, themes, custom export sizes and the performance settings) and refreshes
// the matching pictures in docs/media.
// Usage: npm run build && node scripts/release-media-0.8.5.mjs <assetsDir> [outDir]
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
const outDir = resolve(process.argv[3] ?? 'docs/releases/v0.8.5')
const media = resolve('docs/media')
mkdirSync(outDir, { recursive: true })
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const dataUrl = (f) => 'data:image/png;base64,' + readFileSync(join(assets, f)).toString('base64')

const userData = mkdtempSync(join(tmpdir(), 'orbit-rel-085-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false, videoEncoder: 'cpu' }))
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
const viewport = async () => {
  const b = await page.locator('.dock-panel.on .viewport').boundingBox()
  return { cx: b.x + b.width / 2, cy: b.y + b.height / 2 }
}

// The scene: every new shape in two rows over a dimmed sunset, with a gradient title above them.
const ids = await S(async ({ sunset }) => {
  const s = () => window.__orbit.getState()
  s().edit((p) => ({ ...p, name: 'Shape shop', background: '#0b0a14', duration: 6 }))
  const [sun] = await s().addToLibrary('image', [{ name: 'Sunset', dataUrl: sunset }])
  s().edit((p) => ({ ...p, backgroundImageId: sun, backgroundDim: 0.6 }))
  const kinds = ['roundedBox', 'tube', 'hexagon', 'wedge', 'knot', 'spring', 'arrow', 'plus', 'moon', 'bolt', 'teardrop', 'icosphere']
  const colors = ['#ff5fa2', '#5ad7ff', '#f5b83d', '#8bd67c', '#b18cff', '#ff8a5c']
  const finishes = ['glossy', 'metal', 'matte', 'glossy', 'metal', 'glow']
  const shapes = kinds.map((k, i) => {
    s().addObject(k)
    const o = s().project.objects.at(-1)
    s().updateObject(o.id, (x) => ({ ...x, color: colors[i % 6], finish: finishes[(i + (i >= 6 ? 3 : 0)) % 6], base: { ...x.base, px: (i % 6) * 1.45 - 3.62, py: i < 6 ? 0.15 : -1.45, pz: 0, ry: 28, rx: 18, sx: 0.85, sy: 0.85, sz: 0.85 } }))
    return o.id
  })
  s().addText()
  const title = s().selectedId
  s().updateText(title, { content: 'New shapes', font: 'Arial Black', weight: 900, color: '#ffd36e', gradient: '#ff4f8b', gradientDir: 'down', align: 'center', letterSpacing: -1, lineHeight: 1, shadowColor: '#000000', shadowOpacity: 0.6, shadowBlur: 20, shadowX: 6, shadowY: 10 })
  s().updateObject(title, (o) => ({ ...o, name: 'Title', base: { ...o.base, px: 0, py: 1.85, pz: 0.4, sx: 1.15, sy: 1.15, sz: 1.15 } }))
  const cam = s().project.objects.find((o) => o.kind === 'camera')
  s().updateObject(cam.id, (o) => ({ ...o, base: { ...o.base, px: 0, py: 0.2, pz: 8.6, tx: 0, ty: 0.05, tz: 0, rz: 0, fov: 50, bloom: 0.35, vignette: 0.3 } }))
  s().pick(null)
  s().set({ time: 0, view: 'camera' })
  return { shapes, title, cam: cam.id }
}, { sunset: dataUrl('sunset.png') })
await page.waitForTimeout(2500)

// 1. The new shapes, in camera view.
await shot('new-shapes.png', 'shapes.png')

// 2. Right-click > Add > Shapes, grouped.
await S(() => window.__orbit.getState().set({ view: 'free' }))
await page.waitForTimeout(800)
{
  const { cx, cy } = await viewport()
  await page.mouse.click(cx - 260, cy + 40, { button: 'right' })
  await page.hover('.menu-item >> text=Add')
  await page.waitForSelector('.menu >> nth=1')
  await page.hover('.menu-item >> text=Shapes')
  await page.waitForSelector('.menu >> nth=2')
  await page.hover('.menu >> nth=2 >> .menu-item:has-text("Knot")')
  await page.waitForTimeout(400)
  await shot('shapes-menu.png', 'right-click.png')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
}

// 3. Text settings: the gradient title selected, the new Letters / Fill / Shadow rows in view.
await S((id) => window.__orbit.getState().set({ selectedId: id, selectedIds: [id], inspectorTab: 'properties', view: 'camera' }), ids.title)
await page.waitForSelector('.text-controls')
await page.waitForTimeout(600)
await page.locator('.text-controls .prop-group:has(> label:text-is("Fill"))').scrollIntoViewIfNeeded()
await page.locator('.inspector').evaluate((el) => (el.scrollTop += 120))
await page.waitForTimeout(400)
await shot('text-settings.png', 'text-settings.png')

// 4. Scripting docked next to the 3D view, with a Wait until script.
await S((shapes) => {
  const s = window.__orbit.getState()
  const bolt = shapes[9], knot = shapes[4]
  const N = (id, type, data, x, y) => ({ id, type, position: { x, y }, data })
  const A = (a, b, h = 'then') => ({ id: `${a}>${b}:${h}`, source: a, sourceHandle: h, target: b, targetHandle: 'run' })
  const W = (a, ah, b, bh) => ({ id: `${a}.${ah}>${b}.${bh}`, source: a, sourceHandle: ah, target: b, targetHandle: bh })
  s.addScript({
    id: 'strike', name: 'Strike when close',
    nodes: [N('st', 'onStart', {}, 0, 0), N('hide', 'setVisible', { obj: bolt, mode: 'hide' }, 200, 0), N('wu', 'waitUntil', {}, 450, 0),
      N('t', 'time', {}, 40, 150), N('cmp', 'compare', { op: '≥', b: 1.5 }, 220, 130),
      N('show', 'setVisible', { obj: bolt, mode: 'show' }, 0, 300), N('ru', 'repeatFor', { seconds: 1 }, 250, 300), N('spin', 'turnBy', { obj: knot, by: '0,6,0' }, 470, 300)],
    edges: [A('st', 'hide'), A('hide', 'wu'), W('t', 'out', 'cmp', 'a'), W('cmp', 'out', 'wu', 'cond'), A('wu', 'show'), A('show', 'ru'), A('ru', 'spin', 'loop')]
  }, [])
  s.pick(null)
}, ids.shapes)
await page.click('.toolbar >> text=Scripting', { button: 'right' })
await page.click('.menu-item >> text=Put it inside this window')
await page.waitForSelector('.dock-center .sw.docked')
await page.waitForTimeout(800)
await page.click('.sw.docked button[title="Fit all blocks in view"]').catch(() => {})
await page.waitForTimeout(600)
await shot('scripting-docked.png', 'scripting-docked.png')

// 5. Dragging the Project files tab to the right side.
await page.click('.dock-tab[data-panel="viewport"]')
await page.waitForTimeout(400)
{
  const tab = await page.locator('.dock-tab[data-panel="files"]').boundingBox()
  await page.mouse.move(tab.x + 20, tab.y + 10)
  await page.mouse.down()
  await page.mouse.move(tab.x + 120, tab.y + 80, { steps: 4 })
  await page.mouse.move(1300, 300, { steps: 6 })
  await page.waitForTimeout(300)
  await shot('move-panels.png', 'move-panels.png')
  await page.keyboard.press('Escape')
  await page.mouse.move(tab.x + 20, tab.y + 10, { steps: 4 })
  await page.mouse.up()
}

// 6. Themes: the Appearance page, then the editor in the Light theme.
await page.keyboard.press('Control+,')
await page.click('.set-nav >> text=Appearance')
await page.click('.theme-pick:has-text("Midnight")')
await page.click('.accent-picks button[aria-label="Cyan"]')
await page.waitForTimeout(500)
await shot('settings-appearance.png', 'settings.png')
await page.click('.set-nav >> text=Performance')
await page.waitForTimeout(400)
await shot('settings-performance.png')
await page.click('.set-nav >> text=Appearance')
await page.click('.theme-pick:has-text("Light")')
await page.click('.accent-picks button[aria-label="Violet"]')
await page.keyboard.press('Escape')
await page.click('.dock-tab[data-panel="outliner"]')
await S((id) => window.__orbit.getState().set({ selectedId: id, selectedIds: [id], view: 'camera', inspectorTab: 'properties' }), ids.shapes[4])
await page.waitForTimeout(1200)
await shot('theme-light.png', 'theme-light.png')
await S(() => window.api.setSettings({ theme: 'graphite', accent: '#9d7bff' }))
await page.waitForTimeout(500)

// 7. Custom export size, with the size and time estimate.
await S(() => { const s = window.__orbit.getState(); s.pick(null); s.set({ view: 'camera' }) })
await page.click('.toolbar >> text=Export')
await page.click('.modal .prop-group:has(> label:text-is("Shape")) >> button:has-text("Custom")')
const shape = page.locator('input[aria-label="Custom shape, width to height"]')
await shape.fill('4:5')
await shape.press('Enter')
await page.click('.modal .prop-group:has(> label:text-is("Frame rate")) >> button:has-text("Custom")')
const fps = page.locator('input[aria-label="Custom frame rate"]')
await fps.fill('50')
await fps.press('Enter')
await page.waitForTimeout(400)
await shot('export-custom.png', 'export.png')
await page.keyboard.press('Escape')

await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
console.log('done:', outDir)
