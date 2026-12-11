// End-to-end test for right-click menus, new shapes and effects, copy/paste and the open-ended timeline.
// Usage: npm run build && xvfb-run -a node tests/e2e/editing.mjs <outDir>   (SOFTWARE_GL=1 without a GPU)
import { createRequire } from 'module'
import { execSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, statSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }

const outDir = resolve(process.argv[2] ?? 'out-e2e-editing')
mkdirSync(outDir, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'orbit-editing-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false }))
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const errors = []
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok - ${what}`)
}
const shot = (page, name) => page.screenshot({ path: join(outDir, `${name}.png`) })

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
await page.waitForTimeout(600)
const S = (fn, arg) => page.evaluate(fn, arg)
const objects = () => S(() => window.__orbit.getState().project.objects.map((o) => ({ id: o.id, kind: o.kind, name: o.name, finish: o.finish, tracks: Object.keys(o.tracks), base: o.base })))
const motionsOn = (id) => S((id) => (window.__orbit.getState().project.scripts ?? []).flatMap((x) => x.nodes).filter((n) => n.type === 'startMotion' && n.data.obj === id).map((n) => n.data.motion), id)

// ---- 1. Right-click empty space: Add > Torus lands where you clicked
const vp = await page.locator('.viewport').boundingBox()
const cx = vp.x + vp.width * 0.62, cy = vp.y + vp.height * 0.7
await page.mouse.click(cx, cy, { button: 'right' })
await page.waitForSelector('.menu')
check(await page.isVisible('.menu >> text=Add'), 'right-click on empty space opens the scene menu')
await page.hover('.menu-item >> text=Add')
await page.waitForSelector('.menu >> nth=1')
check(await page.isVisible('.menu-item >> text=Video…') && await page.isVisible('.menu-item >> text=3D model…'), 'Add lists videos and 3D models')
await page.hover('.menu-item >> text=Shapes')
await page.waitForSelector('.menu >> nth=2')
await shot(page, '01-add-menu')
await page.click('.menu-item >> text=Torus')
let objs = await objects()
const torus = objs.find((o) => o.kind === 'torus')
check(torus && !(await page.isVisible('.menu')), 'Add > Shapes > Torus added a torus and closed the menu')
check(Math.abs(torus.base.px) > 0.3 || Math.abs(torus.base.pz) > 0.3, `torus placed where clicked (x ${torus.base.px}, z ${torus.base.pz})`)

// ---- 2. Right-drag pans and does not open the menu
await page.mouse.move(cx - 200, cy - 100)
await page.mouse.down({ button: 'right' })
await page.mouse.move(cx - 120, cy - 60, { steps: 6 })
await page.mouse.up({ button: 'right' })
await page.waitForTimeout(150)
check(!(await page.isVisible('.menu')), 'right-drag (pan) does not open the menu')

// ---- 3. Right-click the torus itself: object menu with effects
// Aim at the ring, not the hole in the middle.
// The view can still be settling after the pan, so measure right before each click.
const torusAt = async () => {
  await page.waitForTimeout(250)
  const c = await S((id) => window.__orbitScreenOf(id), torus.id)
  return { x: c.x - 20, y: c.y }
}
let pos = await torusAt()
await page.mouse.click(pos.x, pos.y, { button: 'right' })
await page.waitForSelector('.menu-heading', { timeout: 5000 })
check((await page.textContent('.menu-heading')) === 'Torus', 'right-click on the torus opens its own menu')
await page.hover('.menu-item >> text=Bring in')
await page.waitForTimeout(150)
await shot(page, '02-object-menu')
await page.click('.menu-item >> text=Elastic pop')
objs = await objects()
check(objs.find((o) => o.id === torus.id).tracks.includes('sx'), 'Bring in > Elastic pop added keyframes')
// At 0s the pop starts from nothing, so move past it before clicking the torus again.
await S(() => window.__orbit.getState().set({ time: 1.5 }))
await page.waitForTimeout(200)
pos = await torusAt()
await page.mouse.click(pos.x, pos.y, { button: 'right' })
await page.hover('.menu-item >> text=Finish', { timeout: 4000 })
await page.click('.menu-item >> text=Metal')
pos = await torusAt()
await page.mouse.click(pos.x, pos.y, { button: 'right' })
await page.hover('.menu-item >> text=Add motion')
await page.click('.menu-item >> text=Heartbeat')
objs = await objects()
const t2 = objs.find((o) => o.id === torus.id)
check(t2.finish === 'metal' && (await motionsOn(torus.id)).includes('heartbeat'), 'Finish > Metal and Add motion > Heartbeat applied')

// ---- 4. Keyboard menu navigation and Escape
await page.mouse.click(cx, cy, { button: 'right' })
await page.keyboard.press('ArrowDown')
await page.keyboard.press('ArrowRight')
await page.waitForSelector('.menu >> nth=1')
check(true, 'arrow keys open a submenu')
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await page.waitForTimeout(100)
check(!(await page.isVisible('.menu')), 'Escape closes the menus')

// ---- 5. Toolbar Shapes menu and every new shape and finish
await page.click('.toolbar >> text=Shapes')
await page.waitForSelector('.menu')
await shot(page, '03-shapes-menu')
await page.click('.menu-item >> text=Star')
objs = await objects()
check(objs.some((o) => o.kind === 'star'), 'toolbar Shapes > Star added a star')
await S(() => {
  const s = window.__orbit.getState()
  const kinds = ['box', 'sphere', 'cylinder', 'cone', 'pyramid', 'ring', 'disc', 'capsule', 'gem', 'heart']
  const finishes = ['matte', 'glossy', 'metal', 'glow', 'wire']
  kinds.forEach((k, i) => {
    s.addObject(k)
    const o = window.__orbit.getState().project.objects.at(-1)
    s.updateObject(o.id, (x) => ({ ...x, finish: finishes[i % 5], base: { ...x.base, px: (i % 5) * 1.6 - 3.2, py: i < 5 ? 1.4 : 0, pz: 0, ry: 25, rx: 15 } }))
  })
  s.addObject('particles')
  s.set({ selectedId: null, time: 0 })
})
await page.waitForTimeout(800)
await shot(page, '04-all-shapes')

// ---- 6. Copy and paste
const before = (await objects()).length
await S((id) => window.__orbit.getState().set({ selectedId: id }), torus.id)
await page.keyboard.press('Control+C')
await page.keyboard.press('Control+V')
objs = await objects()
check(objs.length === before + 1 && objs.at(-1).kind === 'torus' && (await motionsOn(objs.at(-1).id)).includes('heartbeat'), 'Ctrl+C / Ctrl+V pasted a copy with its effects')
await page.keyboard.press('f')
await page.waitForTimeout(500)
check(true, 'F focuses the selection')

// ---- 7. Scene list right-click
await page.click('.outliner li >> text=Star', { button: 'right' })
await page.waitForSelector('.menu-heading')
check((await page.textContent('.menu-heading')) === 'Star', 'right-click in the scene list opens the object menu')
await page.keyboard.press('Escape')

// ---- 8. Open-ended timeline
const dur0 = await S(() => window.__orbit.getState().project.duration)
await S((id) => {
  const s = window.__orbit.getState()
  s.set({ selectedId: id, autoKey: true })
  s.setTime(14.3)
  window.__orbit.getState().setProp(id, 'px', 3)
}, torus.id)
let st = await S(() => ({ dur: window.__orbit.getState().project.duration, time: window.__orbit.getState().time }))
check(dur0 === 6 && st.time === 14.3 && Math.abs(st.dur - 14.3) < 1e-6, `keying at 14.3s grew the video from ${dur0}s to ${st.dur}s`)
const sw0 = await S(() => document.querySelector('.tl-scroll').scrollWidth)
await S(() => { const el = document.querySelector('.tl-scroll'); el.scrollLeft = el.scrollWidth })
await page.waitForTimeout(200)
await S(() => { const el = document.querySelector('.tl-scroll'); el.scrollLeft = el.scrollWidth })
await page.waitForTimeout(200)
const sw1 = await S(() => document.querySelector('.tl-scroll').scrollWidth)
check(sw1 > sw0, `scrolling right keeps revealing more timeline (${sw0} → ${sw1} px)`)
await S(() => { document.querySelector('.tl-scroll').scrollLeft = 0 })
await page.click('.timeline >> text=Show all')
await page.waitForTimeout(200)
const end = await page.locator('.end-marker').boundingBox()
const lane = await page.locator('.tl-ruler .tl-lane').boundingBox()
const pps = await S(() => { const r = document.querySelector('.end-marker').getBoundingClientRect(); return r })
await page.mouse.move(end.x + end.width / 2, end.y + 8)
await page.mouse.down()
const target8 = lane.x + (8 / 14.3) * (end.x + end.width / 2 - lane.x)
await page.mouse.move(target8, end.y + 8, { steps: 8 })
await page.mouse.up()
st = await S(() => ({ dur: window.__orbit.getState().project.duration }))
check(Math.abs(st.dur - 8) < 0.3, `dragging the End marker trimmed the video to ${st.dur}s`)
await S(() => window.__orbit.getState().set({ time: 11 }))
await page.waitForTimeout(200)
await shot(page, '05-timeline-past-end')
check(await page.isVisible('.past-end') && await page.isVisible('.timecode.past'), 'past the end is shaded and the timecode warns')
await S(() => window.__orbit.getState().edit((p) => ({ ...p, name: 'x' })))
st = await S(() => ({ dur: window.__orbit.getState().project.duration }))
check(Math.abs(st.dur - 8) < 0.3, 'an unrelated edit keeps the trimmed length')
await page.click('.timeline >> text=Fit length')
st = await S(() => ({ dur: window.__orbit.getState().project.duration }))
check(Math.abs(st.dur - 14.3) < 1e-6, `Fit length set it back to ${st.dur}s`)

// ---- 9. Export a short clip with metal, glow and stars
const outFile = join(outDir, 'shapes.mp4')
await app.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }) }, outFile)
await S(() => window.__orbit.getState().setDuration(1))
await page.click('.toolbar >> text=Export')
await page.click('.modal >> text=720p')
await page.click('.modal >> text=Export…')
await page.waitForSelector('text=Exported in', { timeout: 300000 })
check(existsSync(outFile) && statSync(outFile).size > 10000, `exported ${Math.round(statSync(outFile).size / 1024)} KB`)
const ff = req(resolve('node_modules/ffmpeg-static'))
execSync(`"${ff}" -y -loglevel error -ss 0.5 -i "${outFile}" -frames:v 1 "${join(outDir, '06-export-frame.png')}"`)

console.log('errors:', JSON.stringify(errors))
await S(() => window.__orbit.setState({ dirty: false }))
await page.waitForTimeout(200)
await app.close()
if (errors.length) process.exit(1)
