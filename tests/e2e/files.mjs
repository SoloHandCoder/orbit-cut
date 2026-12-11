// End-to-end test for 0.7.5: Project files, pasting pictures, textures (also from scripts), the color picker
// and export details. Usage: npm run build && xvfb-run -a node tests/e2e/files.mjs <outDir>   (SOFTWARE_GL=1 without a GPU)
import { createRequire } from 'module'
import { execFileSync, execSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }

const outDir = resolve(process.argv[2] ?? 'out-e2e-files')
mkdirSync(outDir, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'orbit-files-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false }))
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const errors = []
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok - ${what}`)
}
const shot = (p, name) => p.screenshot({ path: join(outDir, `${name}.png`) })

const app = await pw._electron.launch({
  executablePath: req(resolve('node_modules/electron')),
  args: [resolve('out/main/index.js'), '--no-sandbox', `--force-device-scale-factor=${process.env.SCALE ?? 1}`, ...gl],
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

// A box in front of the camera on black.
const box = await S(() => {
  const s = () => window.__orbit.getState()
  s().addObject('box')
  const id = s().selectedId
  s().edit((p) => ({ ...p, background: '#000000', objects: p.objects.map((o) => (o.id === id ? { ...o, name: 'Box', color: '#ff0000', finish: 'glow', base: { ...o.base, px: 0, py: 0.5, pz: 0, ry: 0, sx: 2.4, sy: 2.4, sz: 2.4 } } : o)) }))
  return id
})

/** Paste a solid-color picture as if copied from a web page. */
const pastePicture = (color, alt) => S(async ([color, alt]) => {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  g.fillStyle = color
  g.fillRect(0, 0, 64, 64)
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'))
  const dt = new DataTransfer()
  dt.items.add(new File([blob], 'image.png', { type: 'image/png' }))
  dt.setData('text/html', `<img alt="${alt}" src="https://example.com/pics/${alt}.png">`)
  window.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }))
}, [color, alt])
const waitFor = async (fn, what) => {
  for (let i = 0; i < 40; i++) {
    if (await fn()) return true
    await page.waitForTimeout(150)
  }
  throw new Error(`FAILED: timed out waiting for ${what}`)
}

// ---- 1. Project files panel
await page.click('.toolbar >> text=Project files')
await page.waitForSelector('.files')
check(await page.isVisible('.files-empty >> text=No files yet'), 'Project files button opens the panel, empty at first')

// ---- 2. Paste pictures: into Project files only while it's open, into the scene too otherwise
const objCount = (await P()).objects.length
await pastePicture('#ff8800', 'Orange')
await waitFor(async () => Object.keys((await P()).images).length === 1, 'pasted picture')
let images = Object.values((await P()).images)
check(images[0].name === 'Orange' && (await P()).objects.length === objCount, 'Ctrl+V a picture copied in a browser: in Project files, named from the page, not in the scene')
check(await page.isVisible('.file-row >> text=Orange'), 'it shows in the panel')
await page.click('.dock-tab[data-panel="outliner"]')
await pastePicture('#22cc44', 'Green')
await waitFor(async () => Object.keys((await P()).images).length === 2, 'second picture')
let p = await P()
check(p.objects.length === objCount + 1 && p.objects.at(-1).kind === 'image', 'with the scene list showing, a pasted picture also becomes a panel')
const orange = images[0].id
const green = Object.values(p.images).find((x) => x.name === 'Green').id
// The panel is in the way of the box: take it out again (the picture stays in Project files).
await S(() => window.__orbit.getState().removeSelected())
check(Object.keys((await P()).images).length === 2, 'deleting the panel keeps the picture in Project files')

// Copying an object puts text on the clipboard, so Ctrl+V pastes the object.
await S((id) => window.__orbit.getState().set({ selectedId: id }), box)
await page.keyboard.press('Control+c')
await page.keyboard.press('Control+v')
await waitFor(async () => (await P()).objects.length === objCount + 1, 'object paste')
check((await P()).objects.at(-1).kind === 'box', 'Ctrl+C, Ctrl+V on an object still pastes the object')
await S(() => window.__orbit.getState().removeSelected())

// ---- 3. Texture from Properties
await S((id) => window.__orbit.getState().set({ selectedId: id, inspectorTab: 'properties' }), box)
await page.click('.tex-add')
await page.click(`.tex-pick button[title="Orange"]`)
p = await P()
let b = p.objects.find((o) => o.id === box)
check(b.textureId === orange && b.color === '#ffffff', 'Add a texture… → pick Orange: textured, tint turned white')
check(await page.isVisible('.tex-current >> text=Orange') && await page.isVisible('.prop-group >> text=Tint'), 'Properties shows the texture and calls the color Tint')
await page.waitForTimeout(500)
await shot(page, '01-texture')

// ---- 4. Drag a picture from Project files over the Scene tab onto a shape
await page.click('.dock-tab[data-panel="files"]')
await page.waitForSelector('.file-row >> text=Green')
const src = await page.locator('.file-row:has-text("Green")').boundingBox()
await page.mouse.move(src.x + src.width / 2, src.y + src.height / 3)
await page.mouse.down()
const tab = await page.locator('.dock-tab[data-panel="outliner"]').boundingBox()
await page.mouse.move(tab.x + tab.width / 2, tab.y + tab.height / 2, { steps: 10 })
await page.waitForTimeout(300)
await page.waitForSelector('.outliner li:has-text("Box")')
const row = await page.locator('.outliner li:has-text("Box")').boundingBox()
await page.mouse.move(row.x + row.width / 2, row.y + row.height / 2, { steps: 10 })
await page.mouse.up()
await page.waitForTimeout(300)
b = (await P()).objects.find((o) => o.id === box)
check(b.textureId === green, 'dragged Green over the Scene tab and onto Box: it is the texture now')
await S(() => window.__orbit.getState().undo())
check((await P()).objects.find((o) => o.id === box).textureId === orange, 'undo puts Orange back')

// ---- 5. Set texture from a script: Green from 1s
await S(([box, green]) => {
  const s = window.__orbit.getState()
  s.addScript({
    name: 'Swap texture',
    nodes: [
      { id: 'a', type: 'atTime', position: { x: 0, y: 0 }, data: { time: 1 } },
      { id: 'b', type: 'setTexture', position: { x: 300, y: 0 }, data: { obj: box, image: green, tiles: 1 } }
    ],
    edges: [{ id: 'e', source: 'a', sourceHandle: 'then', target: 'b', targetHandle: 'run' }]
  })
}, [box, green])
check((await S(([id]) => window.__orbitEval(id, 0.5), [box])).texture === undefined && (await S(([id]) => window.__orbitEval(id, 1.5), [box])).texture === green, 'Set texture block switches to Green at 1s')
// The scripting window lists pictures in the block's Picture field.
const [sw] = await Promise.all([app.waitForEvent('window'), page.keyboard.press('Control+k')])
sw.on('pageerror', (e) => errors.push('scripting: ' + String(e)))
await sw.waitForSelector('.gnode')
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#scripting')).setContentSize(1280, 760))
await sw.waitForTimeout(600)
const opts = await sw.locator('.gnode select[aria-label="Picture"] option').allTextContents()
check(opts.includes('No texture') && opts.includes('Orange') && opts.includes('Green'), `the block's Picture field lists Project files (${opts.join(', ')})`)
await sw.locator('.gnode select[aria-label="Picture"]').selectOption({ label: 'Orange' })
await sw.waitForTimeout(300)
check((await P()).scripts[0].nodes.find((n) => n.type === 'setTexture').data.image === orange, 'picking a picture in the scripting window updates the script')
await sw.locator('.gnode select[aria-label="Picture"]').selectOption({ label: 'Green' })
await sw.waitForTimeout(300)
await sw.screenshot({ path: join(outDir, '02-set-texture-block.png') })
await sw.close()

// ---- 6. The color picker
await S((cam) => window.__orbit.getState().set({ selectedId: cam }), (await P()).cameraId)
await page.waitForSelector('button[aria-label="Background color"]')
await page.click('button[aria-label="Background color"]')
await page.waitForSelector('.color-pop')
await shot(page, '03-color-picker')
await page.fill('input[aria-label="Background color hex"]', '#203040')
await page.keyboard.press('Enter')
await page.waitForTimeout(200)
check((await P()).background === '#203040' && !(await page.isVisible('.color-pop')), 'typed a hex code and Enter: background is #203040, picker closed')
await page.click('button[aria-label="Background color"]')
const sv = await page.locator('.cp-sv').boundingBox()
await page.mouse.move(sv.x + sv.width * 0.9, sv.y + sv.height * 0.1)
await page.mouse.down()
await page.mouse.move(sv.x + sv.width * 0.95, sv.y + sv.height * 0.05, { steps: 4 })
await page.mouse.up()
const dragged = (await P()).background
check(dragged !== '#203040', `dragging in the color square changes it (${dragged})`)
const hue = await page.locator('.cp-hue').boundingBox()
await page.mouse.click(hue.x + hue.width * 0.33, hue.y + hue.height / 2)
const hued = (await P()).background
check(hued !== dragged, `clicking the hue bar changes the hue (${hued})`)
await page.click('.cp-swatches button[aria-label="#000000"]')
check((await P()).background === '#000000', 'a swatch sets it exactly')
await page.keyboard.press('Escape')
check(!(await page.isVisible('.color-pop')), 'Esc closes the picker')
await S(() => window.__orbit.getState().undo())
check((await P()).background === '#203040', 'one undo takes back the whole visit to the picker')
await S(() => window.__orbit.getState().redo())
check((await P()).background === '#000000', 'redo')

// ---- 7. Export with details
const outFile = join(outDir, 'texture.mp4')
await app.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }) }, outFile)
await S(() => {
  const s = window.__orbit.getState()
  s.setDuration(2)
  s.set({ selectedId: null })
})
await page.click('.toolbar >> text=Export')
await page.click('.modal >> text=720p')
await page.click('.modal >> text=Export…')
await page.waitForSelector('.export-details .xs-meter', { timeout: 60000 })
await page.waitForTimeout(2500)
await shot(page, '04-export-details')
const meters = await page.locator('.xs-meter').count()
const labels = await page.locator('.xs-stat .xs-label').allTextContents()
check(meters === 4 && labels.join('|').includes('Rendering') && labels.join('|').includes('Encoding'), `export shows ${meters} meters and stats: ${labels.join(', ')}`)
const cpuText = await page.locator('.xs-meter[aria-label="CPU, whole computer"] .xs-value').textContent()
check(/\d+% of \d+ cores/.test(cpuText), `CPU reads like "${cpuText}"`)
await page.waitForSelector('text=Exported in', { timeout: 300000 })
const summary = await page.locator('.export-summary').textContent()
check(/File size/.test(summary) && /frames\/s/.test(summary) && /MB|KB/.test(summary), 'when done it shows a summary with file size, speed, CPU and memory')
await shot(page, '05-export-done')
{
  const shown = await page.locator('.export-summary dt:has-text("File size") + dd').textContent()
  const m = shown.match(/([\d.]+)\s*(B|KB|MB|GB)/)
  const shownBytes = m ? parseFloat(m[1]) * { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 }[m[2]] : 0
  const real = statSync(outFile).size
  check(Math.abs(shownBytes - real) / real < 0.1, `the summary's file size (${shown}) matches the file on disk (${real} bytes)`)
}
await page.click('.modal >> text=Done')
check(existsSync(outFile), 'exported')
const ff = req(resolve('node_modules/ffmpeg-static'))
const pixel = (t) => {
  const buf = execFileSync(ff, ['-loglevel', 'error', '-ss', String(t), '-i', outFile, '-frames:v', '1', '-vf', 'crop=40:40:620:320,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  return [...buf.subarray(0, 3)]
}
const p0 = pixel(0.5), p1 = pixel(1.5)
console.log('box pixel at 0.5s and 1.5s:', JSON.stringify([p0, p1]))
check(p0[0] > 200 && p0[1] > 90 && p0[1] < 170 && p0[2] < 60, 'video at 0.5s: the box wears the orange texture')
check(p1[1] > 150 && p1[0] < 90 && p1[2] < 110, 'video at 1.5s: the script swapped it to the green texture')

// ---- 8. Delete a picture from Project files
await page.click('.dock-tab[data-panel="files"]')
await page.click('.file-row:has-text("Orange")', { button: 'right' })
const del = await page.locator('.menu-item:has-text("Delete")').textContent()
check(/texture/.test(del), `the delete item says what goes with it ("${del.trim()}")`)
await page.click('.menu-item:has-text("Delete")')
p = await P()
check(!p.images[orange] && !p.objects.find((o) => o.id === box).textureId, 'deleting Orange takes it off the box')
await S(() => window.__orbit.getState().undo())
check(!!(await P()).images[orange], 'undo brings it back')
await shot(page, '06-project-files')

await S(() => window.__orbit.setState({ dirty: false }))
await page.waitForTimeout(200)
await app.close()
console.log('errors:', JSON.stringify(errors))
if (errors.length) process.exit(1)
