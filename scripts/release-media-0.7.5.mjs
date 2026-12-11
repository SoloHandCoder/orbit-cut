// Captures the screenshots for the 0.7.5 release notes (Project files, textures, the Set texture block,
// the color picker and export details) and refreshes the matching pictures in docs/media.
// Usage: npm run build && node scripts/release-media-0.7.5.mjs <assetsDir> [outDir]
//   assetsDir must contain sunset.png, city.png, glow.png and beat.mp3. Without a GPU run under xvfb-run with SOFTWARE_GL=1.
import { createRequire } from 'module'
import { execSync } from 'child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }
const assets = resolve(process.argv[2])
const outDir = resolve(process.argv[3] ?? 'docs/releases/v0.7.5')
const media = resolve('docs/media')
mkdirSync(outDir, { recursive: true })
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const dataUrl = (f, type = 'image/png') => `data:${type};base64,` + readFileSync(join(assets, f)).toString('base64')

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

// A small product scene: a textured box, a textured sphere and a gem over a sunset.
const ids = await S(async ({ sunset, city, glow, beat }) => {
  const s = () => window.__orbit.getState()
  s().edit((p) => ({ ...p, name: 'Texture test', background: '#120d26', duration: 4 }))
  const [sun, cty, glw] = await s().addToLibrary('image', [
    { name: 'Sunset', dataUrl: sunset }, { name: 'City at night', dataUrl: city }, { name: 'Glow', dataUrl: glow }
  ])
  await s().addToLibrary('sound', [{ name: 'Beat', dataUrl: beat }])
  s().edit((p) => ({ ...p, backgroundImageId: sun }))
  const add = (kind, name, base, extra = {}) => {
    s().addObject(kind)
    const id = s().selectedId
    s().updateObject(id, (o) => ({ ...o, name, finish: 'glossy', ...extra, base: { ...o.base, ...base } }))
    return id
  }
  const box = add('box', 'Crate', { px: -2.2, py: 0.2, pz: 0, ry: 28, rx: -12, sx: 1.6, sy: 1.6, sz: 1.6 })
  s().setTexture(box, cty)
  const ball = add('sphere', 'Planet', { px: 0.6, py: 0.4, pz: -0.6, sx: 1.5, sy: 1.5, sz: 1.5 })
  s().setTexture(ball, sun)
  const torus = add('torus', 'Ring', { px: 2.8, py: 0.1, pz: 0.2, rx: 60, sx: 1.1, sy: 1.1, sz: 1.1 })
  s().setTexture(torus, glw)
  s().updateObject(torus, (o) => ({ ...o, textureTiles: 3 }))
  const cam = s().project.objects.find((o) => o.kind === 'camera')
  s().updateObject(cam.id, (o) => ({ ...o, base: { ...o.base, px: 0, py: 0.6, pz: 8, rx: -3, ry: 0, rz: 0 } }))
  s().set({ selectedId: box, time: 0, view: 'camera' })
  return { box, ball, torus, sun, cty, glw }
}, { sunset: dataUrl('sunset.png'), city: dataUrl('city.png'), glow: dataUrl('glow.png'), beat: dataUrl('beat.mp3', 'audio/mpeg') })
await page.waitForTimeout(1500)

// 1. Textures: the Crate selected, with its Texture controls and the picture picker open.
await page.click('.inspector >> text=Change').catch(() => {})
await page.waitForTimeout(400)
await shot('textures.png', 'textures.png')
await page.keyboard.press('Escape')

// 2. Project files panel.
await page.click('.toolbar >> text=Project files')
await page.waitForTimeout(600)
await shot('project-files.png', 'project-files.png')
await page.click('.file-row:has-text("Glow")', { button: 'right' })
await page.waitForTimeout(300)
await shot('project-files-menu.png')
await page.keyboard.press('Escape')
await page.click('.left-tabs >> text=Scene')

// 3. Color picker on the Ring's tint.
await S((id) => window.__orbit.getState().set({ selectedId: id }), ids.torus)
await page.waitForTimeout(400)
await page.locator('.inspector .color-field').first().click()
await page.waitForTimeout(400)
await shot('color-picker.png', 'color-picker.png')
await page.keyboard.press('Escape')

// 4. Set texture block in the scripting window.
await S(([box, sun, cty]) => {
  const s = window.__orbit.getState()
  s.addScript({
    name: 'Swap the crate',
    nodes: [
      { id: 'a', type: 'everySeconds', position: { x: 0, y: 40 }, data: { seconds: 1 } },
      { id: 'c', type: 'compare', position: { x: 20, y: 230 }, data: { op: '>', b: 2 } },
      { id: 't', type: 'time', position: { x: -300, y: 250 }, data: {} },
      { id: 'i', type: 'ifGate', position: { x: 340, y: 40 }, data: {} },
      { id: 'b', type: 'setTexture', position: { x: 680, y: -80 }, data: { obj: box, image: sun, tiles: 2 } },
      { id: 'd', type: 'setTexture', position: { x: 680, y: 180 }, data: { obj: box, image: cty, tiles: 1 } }
    ],
    edges: [
      { id: 'e1', source: 'a', sourceHandle: 'then', target: 'i', targetHandle: 'run' },
      { id: 'e2', source: 'i', sourceHandle: 'true', target: 'b', targetHandle: 'run' },
      { id: 'e3', source: 'i', sourceHandle: 'false', target: 'd', targetHandle: 'run' },
      { id: 'e4', source: 't', sourceHandle: 'out', target: 'c', targetHandle: 'a' },
      { id: 'e5', source: 'c', sourceHandle: 'out', target: 'i', targetHandle: 'cond' }
    ]
  })
}, [ids.box, ids.sun, ids.cty])
const [sw] = await Promise.all([app.waitForEvent('window'), page.keyboard.press('Control+k')])
await sw.waitForSelector('.gnode')
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#scripting')).setContentSize(1440, 880))
await sw.waitForTimeout(800)
await sw.click('text=Fit all').catch(() => {})
await sw.waitForTimeout(600)
await sw.screenshot({ path: join(outDir, 'set-texture.png') })
await sw.close()

// 5. Export details while it runs.
await app.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }) }, join(userData, 'out.mp4'))
await page.click('.toolbar >> text=Export')
await page.click('.modal >> text=720p')
await page.waitForTimeout(300)
await page.click('.modal >> text=Export…')
await page.waitForSelector('.export-details .xs-meter', { timeout: 60000 })
// Wait until the encoder has written enough frames for a size estimate.
await page.waitForFunction(() => /about .* at the end/.test(document.querySelector('.export-details')?.textContent ?? ''), null, { timeout: 600000, polling: 500 })
await page.waitForTimeout(1500)
await shot('export-details.png', 'export.png')
await page.waitForSelector('.export-summary', { timeout: 600000 })
await page.waitForTimeout(400)
await shot('export-done.png')
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
console.log('done:', outDir)
