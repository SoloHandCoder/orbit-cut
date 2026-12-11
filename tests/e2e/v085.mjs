// End-to-end test for 0.8.5: new shapes, WASD flying, more text settings, Wait until / Repeat until,
// custom export sizes with estimates, themes and settings, and panels you can move (scripting docked).
// Usage: npm run build && xvfb-run -a node tests/e2e/v085.mjs <outDir> [section…]
//   (SOFTWARE_GL=1 without a GPU). Sections: shapes fly text scripts export settings dock (default: all).
import { createRequire } from 'module'
import { execFileSync, execSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }

const outDir = resolve(process.argv[2] ?? 'out-e2e-v085')
const only = process.argv.slice(3)
const run = (name) => only.length === 0 || only.includes(name)
mkdirSync(outDir, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'orbit-085-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false, videoEncoder: 'cpu' }))
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const ff = req(resolve('node_modules/ffmpeg-static'))
const errors = []
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok - ${what}${errors.length ? ` [errors so far: ${errors.length}]` : ''}`)
}
const shot = (p, name) => p.screenshot({ path: join(outDir, `${name}.png`) })

const app = await pw._electron.launch({
  executablePath: req(resolve('node_modules/electron')),
  args: [resolve('out/main/index.js'), '--no-sandbox', '--force-device-scale-factor=1', ...gl],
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
const settings = () => JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))
const savedSettings = async (pred, what) => {
  for (let i = 0; i < 40; i++) {
    try { if (pred(settings())) return true } catch {}
    await page.waitForTimeout(100)
  }
  throw new Error(`FAILED: settings file never showed ${what}`)
}
const stage = () => S(() => {
  const s = window.__orbit.getState()
  s.edit((p) => ({ ...p, background: '#000000', backgroundImageId: undefined, objects: p.objects.filter((o) => o.id === p.cameraId), clips: [], scripts: [], variables: [] }))
  const cam = window.__orbit.getState().project.objects.find((o) => o.kind === 'camera')
  s.updateObject(cam.id, (o) => ({ ...o, tracks: {}, base: { ...o.base, px: 0, py: 0, pz: 6, tx: 0, ty: 0, tz: 0, rz: 0, fov: 50, bloom: 0, vignette: 0, saturation: 0 } }))
  s.pick(null)
  s.set({ autoKey: false, time: 0 })
})
const viewport = async () => {
  const b = await page.locator('.dock-panel.on .viewport').boundingBox()
  return { cx: b.x + b.width / 2, cy: b.y + b.height / 2, b }
}
const pixel = (file, fx, fy, at = 0) => {
  const probe = execFileSync(ff, ['-loglevel', 'error', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', `crop=8:8:(iw-8)*${fx}:(ih-8)*${fy},scale=1:1`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  return [...probe.subarray(0, 3)]
}
const info = (f) => { try { execFileSync(ff, ['-hide_banner', '-i', f], { stdio: 'pipe' }) } catch (e) { return String(e.stderr) } return '' }

// ---- New shapes, grouped, and styled text from the Add menu
if (run('shapes')) {
  await stage()
  const { cx, cy } = await viewport()
  await page.mouse.click(cx + 150, cy + 120, { button: 'right' })
  await page.waitForSelector('.menu')
  await page.hover('.menu-item >> text=Add')
  await page.waitForSelector('.menu >> nth=1')
  await page.hover('.menu-item >> text=Shapes')
  await page.waitForSelector('.menu >> nth=2')
  const heads = await page.locator('.menu >> nth=2').locator('.menu-heading').allInnerTexts()
  check(heads.join(',') === 'Basic,Curvy,Symbols,Backdrops', `the Shapes menu is grouped (${heads.join(', ')})`)
  for (const label of ['Rounded box', 'Knot', 'Spring', 'Lightning bolt', 'Moon', 'Low-poly ball']) {
    check(await page.locator('.menu >> nth=2').locator(`.menu-item:has-text("${label}")`).count() > 0, `Shapes lists ${label}`)
  }
  await shot(page, '01-shapes-menu')
  await page.click('.menu-item >> text=Lightning bolt')
  check((await P()).objects.some((o) => o.kind === 'bolt'), 'Add > Shapes > Lightning bolt adds a bolt')
  await S(() => {
    const s = window.__orbit.getState()
    const kinds = ['roundedBox', 'tube', 'hexagon', 'wedge', 'knot', 'spring', 'arrow', 'plus', 'moon', 'teardrop', 'icosphere']
    kinds.forEach((k, i) => {
      s.addObject(k)
      const o = window.__orbit.getState().project.objects.at(-1)
      s.updateObject(o.id, (x) => ({ ...x, color: ['#ff5fa2', '#5ad7ff', '#f5b83d', '#8bd67c'][i % 4], finish: i % 2 ? 'glossy' : 'matte', base: { ...x.base, px: (i % 6) * 1.5 - 3.75, py: i < 6 ? 1 : -1, pz: 0, ry: 30, rx: 20 } }))
    })
    s.pick(null)
    s.set({ view: 'camera' })
  })
  await page.waitForTimeout(600)
  await shot(page, '02-new-shapes')
  check((await P()).objects.filter((o) => o.kind !== 'camera').length === 12, 'all the new shapes are in the scene')
  await S(() => window.__orbit.getState().set({ view: 'free' }))

  // Styled text straight from the Add menu.
  await page.mouse.click(cx - 150, cy - 80, { button: 'right' })
  await page.hover('.menu-item >> text=Add')
  await page.hover('.menu-item >> text=Styled text')
  await page.waitForSelector('.menu >> nth=2')
  await page.click('.menu >> nth=2 >> .menu-item:has-text("Sunset")')
  const t = (await P()).objects.at(-1)
  check(t.kind === 'text' && t.text.gradient === '#ff4f8b', 'Add > Styled text > Sunset adds text with the Sunset gradient')
}

// ---- WASD flying while the right mouse button is held
if (run('fly')) {
  await stage()
  await S(() => window.__orbit.getState().set({ view: 'free', gizmo: 'rotate' }))
  await page.waitForTimeout(200)
  const { cx, cy } = await viewport()
  const before = await S(() => window.__orbitFreeCam())
  await page.mouse.move(cx, cy)
  await page.mouse.down({ button: 'right' })
  await page.keyboard.down('w')
  await page.waitForTimeout(700)
  await page.keyboard.up('w')
  const afterW = await S(() => window.__orbitFreeCam())
  const moved = Math.hypot(afterW[0] - before[0], afterW[1] - before[1], afterW[2] - before[2])
  const closer = Math.hypot(...afterW) < Math.hypot(...before)
  check(moved > 0.8 && closer, `holding the right button and W flies forward (${moved.toFixed(2)} units)`)
  await page.keyboard.down('e')
  await page.waitForTimeout(400)
  await page.keyboard.up('e')
  const afterE = await S(() => window.__orbitFreeCam())
  check(afterE[1] > afterW[1] + 0.4, 'E flies up')
  await page.mouse.up({ button: 'right' })
  await page.waitForTimeout(200)
  check(!(await page.isVisible('.menu')), 'releasing the button after flying opens no menu')
  check((await S(() => window.__orbit.getState().gizmo)) === 'rotate', 'W while flying does not switch to the move tool')
  await page.mouse.click(cx, cy)
  await page.keyboard.press('w')
  check((await S(() => window.__orbit.getState().gizmo)) === 'translate', 'W on its own still picks the move tool')
  const still = await S(() => window.__orbitFreeCam())
  check(Math.hypot(still[0] - afterE[0], still[1] - afterE[1], still[2] - afterE[2]) < 0.01, 'W on its own does not fly')
}

// ---- More text settings
if (run('text')) {
  await stage()
  await S(() => {
    const s = window.__orbit.getState()
    s.addText()
    const id = window.__orbit.getState().selectedId
    s.updateText(id, { content: '██', font: 'DejaVu Sans', weight: 400, color: '#ff0000', letterSpacing: 0 })
    s.updateObject(id, (o) => ({ ...o, base: { ...o.base, px: 0, py: 0, pz: 0, sx: 4, sy: 4, sz: 1 } }))
  })
  await page.waitForTimeout(300)
  await page.click('.text-controls >> button:has-text("Fade down")')
  let t = (await P()).objects.at(-1).text
  check(t.gradient && t.gradientDir === 'down', 'Fade down turns on a gradient fill')
  await S(() => { const s = window.__orbit.getState(); s.updateText(s.selectedId, { gradient: '#0000ff' }) })
  await page.click('.text-controls >> button:has-text("ABC")')
  await page.click('.text-controls button[title="Underline"]')
  t = (await P()).objects.at(-1).text
  check(t.textCase === 'upper' && t.underline === true, 'letter case and underline are set from the panel')
  // Shadow strength turns the shadow on, with blur and offset fields.
  const strength = page.locator('.text-controls .prop-group:has(> label:text-is("Shadow")) input.num').first()
  await strength.fill('0.7')
  await strength.press('Enter')
  await page.waitForTimeout(200)
  t = (await P()).objects.at(-1).text
  check(t.shadowOpacity === 0.7 && t.shadowBlur > 0, `a shadow strength turns the shadow on (${t.shadowOpacity}, blur ${t.shadowBlur})`)
  check(await page.isVisible('.text-controls >> text=Blur'), 'shadow blur and offsets show once the shadow is on')
  await S(() => { const s = window.__orbit.getState(); s.updateText(s.selectedId, { shadowOpacity: 0, underline: false }) })
  await page.locator('.inspector').evaluate((el) => (el.scrollTop = 520))
  await shot(page, '03-text-settings')

  // Export one frame: the gradient goes from red at the top to blue at the bottom.
  const file = join(outDir, 'text-gradient.mp4')
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, file)
  await S(() => { const s = window.__orbit.getState(); s.pick(null); s.setDuration(0.2) })
  await page.click('.toolbar >> text=Export')
  await page.click('.modal >> text=720p')
  await page.click('.modal >> text=Export…')
  await page.waitForSelector('text=Exported in', { timeout: 300000 })
  await page.click('.modal >> text=Done')
  const top = pixel(file, 0.5, 0.41), bottom = pixel(file, 0.5, 0.57)
  check(top[0] > top[2] + 40 && bottom[2] > bottom[0] + 40, `the gradient runs red to blue down the text (top ${top}, bottom ${bottom})`)
}

// ---- Wait until and the frame-by-frame repeats
if (run('scripts')) {
  await stage()
  const box = await S(() => {
    const s = window.__orbit.getState()
    s.addObject('box')
    const id = window.__orbit.getState().project.objects.at(-1).id
    const N = (id, type, data = {}, x = 0) => ({ id, type, position: { x, y: 0 }, data })
    const A = (a, b, h = 'then') => ({ id: `${a}>${b}:${h}`, source: a, sourceHandle: h, target: b, targetHandle: 'run' })
    const W = (a, ah, b, bh) => ({ id: `${a}.${ah}>${b}.${bh}`, source: a, sourceHandle: ah, target: b, targetHandle: bh })
    s.addScript({
      id: 'sc1', name: 'Wait for it',
      nodes: [N('st', 'onStart'), N('hide', 'setVisible', { obj: id, mode: 'hide' }), N('wu', 'waitUntil', {}), N('t', 'time'), N('cmp', 'compare', { op: '≥', b: 1 }), N('show', 'setVisible', { obj: id, mode: 'show' }),
        N('rf', 'repeatFor', { seconds: 0.5 }), N('grow', 'changeSize', { obj: id, by: 0.1, per: 'once' })],
      edges: [A('st', 'hide'), A('hide', 'wu'), A('wu', 'show'), W('t', 'out', 'cmp', 'a'), W('cmp', 'out', 'wu', 'cond'), A('show', 'rf'), A('rf', 'grow', 'loop')]
    }, [])
    return id
  })
  const at = (t) => S(([id, t]) => window.__orbitEval(id, t), [box, t])
  check((await at(0.5)).visible === false, 'Wait until holds the chain while the check is false')
  check((await at(1)).visible === true, 'Wait until carries on when the check turns true at 1s')
  const sx = (await at(2)).sx
  check(Math.abs(sx - 2.5) < 0.01, `Repeat for 0.5s runs its loop on 15 frames (size ${sx})`)
}

// ---- Custom export sizes, estimates, and the encoder in use
if (run('export')) {
  await stage()
  await S(() => { const s = window.__orbit.getState(); s.addObject('box'); s.pick(null); s.setDuration(0.4) })
  // Forget what earlier sections' exports taught it.
  await S(() => window.api.setSettings({ exportLearned: { msPerMpx: null, bytesPerMpx: { high: null, standard: null } } }))
  await page.waitForTimeout(200)
  await page.click('.toolbar >> text=Export')
  check(await page.isVisible('[data-testid="est-size"]') && await page.isVisible('[data-testid="est-time"]'), 'the export window shows a file size and time estimate before exporting')
  const guess = await page.textContent('[data-testid="est-time"]')
  check(/^roughly/.test(guess), `before any export the time is a guess (${guess})`)
  // Custom shape, resolution and frame rate.
  await page.click('.modal .prop-group:has(> label:text-is("Shape")) >> button:has-text("Custom")')
  const shape = page.locator('input[aria-label="Custom shape, width to height"]')
  await shape.fill('banana')
  await shape.press('Enter')
  check((await P()).aspect === '16:9' && await page.isVisible('text=Not a size it can use'), 'a shape that is not a size is refused and put back')
  await shape.fill('4:5')
  await shape.press('Enter')
  check((await P()).aspect === '4:5', 'a custom 4:5 shape is used')
  await page.click('.modal .prop-group:has(> label:text-is("Resolution")) >> button:has-text("Custom")')
  const res = page.locator('input[aria-label="Custom resolution, pixels on the short side"]')
  await res.fill('400')
  await res.press('Enter')
  await page.click('.modal .prop-group:has(> label:text-is("Frame rate")) >> button:has-text("Custom")')
  const fps = page.locator('input[aria-label="Custom frame rate"]')
  await fps.fill('25')
  await fps.press('Enter')
  await page.waitForTimeout(200)
  check((await page.textContent('.export-estimate')).includes('400×500'), 'the estimate shows the custom size, 400×500')
  await shot(page, '04-export-custom')
  const file = join(outDir, 'custom.mp4')
  await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }) }, file)
  await page.click('.modal >> text=Export…')
  await page.waitForSelector('.export-details')
  await page.waitForSelector('.xs-gpu:has-text("Encoding with")', { timeout: 60000 })
  check((await page.textContent('.export-details')).includes('the CPU (x264)'), 'while exporting it says which encoder is used')
  await page.waitForSelector('text=Exported in', { timeout: 300000 })
  await page.click('.modal >> text=Done')
  const probe = info(file)
  check(/, 400x500/.test(probe) && /25 fps/.test(probe), `the video is 400×500 at 25 fps (${(probe.match(/, \d+x\d+.*?fps/) ?? [''])[0]})`)
  await savedSettings((s) => s.exportLearned?.msPerMpx > 0 && s.exportLearned.bytesPerMpx.high > 0, 'learned export speed and size')
  await page.click('.toolbar >> text=Export')
  const learned = await page.textContent('[data-testid="est-time"]')
  check(/^about/.test(learned) && /^about/.test(await page.textContent('[data-testid="est-size"]')), `after an export the estimates come from this computer (${learned})`)
  await page.keyboard.press('Escape')
  await page.click('.modal >> text=Cancel').catch(() => {})
  await S(() => window.__orbit.getState().edit((p) => ({ ...p, aspect: '16:9' })))
}

// ---- Themes, accent, interface size and the other new settings
if (run('settings')) {
  await page.keyboard.press('Control+,')
  await page.click('.set-nav >> text=Appearance')
  await page.click('.theme-pick:has-text("Light")')
  check((await S(() => document.documentElement.dataset.theme)) === 'light', 'picking Light switches the theme')
  const bg = await S(() => getComputedStyle(document.querySelector('.dock-area')).backgroundColor)
  check(bg === 'rgb(246, 246, 249)', `panels turn light (${bg})`)
  await page.click('.accent-picks button[aria-label="Green"]')
  check((await S(() => getComputedStyle(document.documentElement).getPropertyValue('--select').trim())) === '#35c48d', 'the accent color changes')
  await shot(page, '05-settings-light')
  const w0 = await S(() => window.innerWidth)
  await page.click('.set-row:has-text("Interface size") >> text=125%')
  await page.waitForTimeout(300)
  const w1 = await S(() => window.innerWidth)
  check(w1 < w0 * 0.85, `Interface size 125% makes everything bigger (${w0} → ${w1} CSS px wide)`)
  await page.keyboard.press('Control+0')
  await page.waitForTimeout(300)
  check((await S(() => window.innerWidth)) === w0, 'Ctrl+0 puts the size back to 100%')
  await savedSettings((s) => s.theme === 'light' && s.accent === '#35c48d' && s.uiScale === 1, 'theme, accent and size')
  await page.click('.set-nav >> text=Performance')
  await page.click('#s-gpu')
  check(await page.isVisible('.restart-note >> text=Restart now'), 'turning the graphics card off asks for a restart')
  await page.click('#s-gpu')
  check(!(await page.isVisible('.restart-note')), 'turning it back on takes the note away')
  check(await page.isVisible('text=No hardware video encoder was found') || await page.isVisible('text=Found:'), 'it says which hardware encoders it found')
  await page.click('#s-fps')
  await page.click('.set-nav >> text=Editor')
  check(await page.isVisible('text=Flying speed') && await page.isVisible('text=Ask before deleting'), 'Editor has the flying speed and delete confirmation')
  await page.click('#s-cdel')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  check(await page.isVisible('.fps-badge'), 'Show the frame rate puts a counter on the 3D view')
  // Ask before deleting.
  await stage()
  await S(() => { const s = window.__orbit.getState(); s.addObject('box'); s.pick(window.__orbit.getState().project.objects.at(-1).id) })
  let asked = ''
  page.once('dialog', (d) => { asked = d.message(); d.dismiss() })
  await page.mouse.move(10, 10)
  await page.keyboard.press('Delete')
  await page.waitForTimeout(200)
  check(asked.includes('Delete') && (await P()).objects.some((o) => o.kind === 'box'), `Delete asks first, and Cancel keeps the object ("${asked}")`)
  await S(() => window.api.setSettings({ theme: 'graphite', accent: '#9d7bff', showFps: false, confirmDelete: false }))
}

// ---- Panels you can move, and scripting inside the main window
if (run('dock')) {
  await stage()
  // Drag the Project files tab to the right side.
  const tab = await page.locator('.dock-tab[data-panel="files"]').boundingBox()
  await page.mouse.move(tab.x + 20, tab.y + 10)
  await page.mouse.down()
  await page.mouse.move(tab.x + 120, tab.y + 80, { steps: 4 })
  await page.mouse.move(1380, 300, { steps: 6 })
  check(await page.isVisible('.dock-drop-zone >> text=Right side'), 'dragging a tab shows where it will land')
  await shot(page, '06-dock-drag')
  await page.mouse.up()
  await savedSettings((s) => s.layout.right.includes('files') && !s.layout.left.includes('files'), 'files on the right')
  check(await page.isVisible('.dock-right .dock-tab[data-panel="files"]'), 'Project files is now a tab on the right side')
  // Right-click a tab to move it.
  await page.click('.dock-tab[data-panel="files"]', { button: 'right' })
  await page.click('.menu-item >> text=Bottom')
  check(await page.isVisible('.dock-bottom .dock-tab[data-panel="files"]'), 'right-click > Bottom moves it under the timeline tab')
  // Resize the left side.
  const split = await page.locator('.ws-split.x').first().boundingBox()
  await page.mouse.move(split.x + 1, split.y + 200)
  await page.mouse.down()
  await page.mouse.move(split.x + 81, split.y + 200, { steps: 5 })
  await page.mouse.up()
  await savedSettings((s) => Math.abs(s.layout.leftWidth - 312) <= 2, 'a wider left side')
  check(true, 'dragging the divider resizes the left side, and it is saved')

  // Dock scripting from the toolbar's right-click menu.
  await page.click('.toolbar >> text=Scripting', { button: 'right' })
  await page.click('.menu-item >> text=Put it inside this window')
  await page.waitForSelector('.dock-center .sw.docked')
  check(await page.isVisible('.dock-center .dock-tab[data-panel="scripting"][aria-selected="true"]'), 'scripting opens as a tab next to the 3D view')
  await page.click('.sw.docked >> text=New script')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(200)
  check((await P()).scripts.length === 1, 'New script in the docked panel makes a script in the project')
  await page.fill('.sw.docked .sw-palette input[placeholder="Find a block"]', 'until')
  check(await page.isVisible('.sw.docked >> text=Wait until') && await page.isVisible('.sw.docked >> text=Repeat until'), 'the new Wait until and Repeat until blocks are in the list')
  await page.click('.sw.docked .sw-palette >> text=Wait until')
  await page.waitForTimeout(300)
  check((await P()).scripts[0].nodes.some((n) => n.type === 'waitUntil'), 'clicking Wait until adds it to the script')
  // Keys typed in the docked panel stay there: Delete removes the block, not the selected object.
  await S(() => { const s = window.__orbit.getState(); s.addObject('box'); s.pick(window.__orbit.getState().project.objects.at(-1).id) })
  const objsBefore = (await P()).objects.length
  await page.click('.sw.docked .react-flow__node >> nth=0')
  await page.keyboard.press('Delete')
  await page.waitForTimeout(300)
  check((await P()).objects.length === objsBefore, 'Delete inside docked scripting does not delete the selected object')
  check(!(await P()).scripts[0].nodes.some((n) => n.type === 'waitUntil'), 'Delete inside docked scripting removes the block')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(300)
  check((await P()).scripts[0].nodes.some((n) => n.type === 'waitUntil'), 'Ctrl+Z brings the block back, once')
  await shot(page, '07-scripting-docked')
  // The 3D view keeps running behind the tab: switching back shows it straight away.
  await page.click('.dock-tab[data-panel="viewport"]')
  check(await page.isVisible('.dock-panel.on canvas'), 'the 3D view is back when its tab is picked')
  const blockShows = await S(() => {
    const n = document.querySelector('.sw.docked .react-flow__node')
    let el = n, op = 1
    while (el) { op *= +getComputedStyle(el).opacity; el = el.parentElement }
    return getComputedStyle(n).visibility === 'visible' && op > 0
  })
  check(!blockShows, 'the blocks of the hidden scripting tab are not drawn over the 3D view')
  // Open in its own window again.
  const [win2] = await Promise.all([app.waitForEvent('window'), page.click('.dock-tab[data-panel="scripting"]', { button: 'right' }).then(() => page.click('.menu-item >> text=Open in its own window'))])
  await win2.waitForSelector('.sw')
  check(!(await page.isVisible('.dock-tab[data-panel="scripting"]')), 'Open in its own window takes the tab away')
  check(await win2.isVisible('button[aria-label="Dock in the main window"]'), 'the scripting window has a button to dock it again')
  await win2.click('button[aria-label="Dock in the main window"]')
  await page.waitForSelector('.dock-center .sw.docked')
  check(true, 'the dock button in the scripting window puts it back inside the main window')
  await page.waitForTimeout(500)
  check((await app.windows()).length === 1, 'and closes its own window')
  // Reset layout.
  await page.keyboard.press('Control+,')
  await page.click('.set-nav >> text=Appearance')
  await page.click('text=Reset layout')
  await page.keyboard.press('Escape')
  await savedSettings((s) => s.layout.left.join() === 'outliner,files' && s.layout.center.length === 0 && s.layout.leftWidth === 232, 'the default layout')
  check(await page.isVisible('.dock-left .dock-tab[data-panel="files"]'), 'Reset layout puts every panel back')
}

check(errors.length === 0, `no errors in the page (${JSON.stringify(errors.slice(0, 5))})`)
console.log('errors:', JSON.stringify(errors))
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
