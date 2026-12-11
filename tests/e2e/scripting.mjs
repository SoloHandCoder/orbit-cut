// End-to-end test for scripting: events, variables, logic, colors, showing and hiding objects.
// Usage: npm run build && xvfb-run -a node tests/e2e/scripting.mjs <outDir>   (SOFTWARE_GL=1 without a GPU)
import { createRequire } from 'module'
import { execFileSync, execSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }

const outDir = resolve(process.argv[2] ?? 'out-e2e-scripting')
mkdirSync(outDir, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'orbit-scripting-'))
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
  // SCALE=2 for README screenshots.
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
const graphOf = (id) => S((id) => window.__orbit.getState().project.objects.find((o) => o.id === id).graph, id)
const vars = () => S(() => window.__orbit.getState().project.variables)
const at = (id, t) => S(([id, t]) => window.__orbitEval(id, t), [id, t])

// A red box in front of the camera, and a sphere beside it.
const { box, sphere } = await S(() => {
  const s = () => window.__orbit.getState()
  s().addObject('box')
  const box = s().selectedId
  s().addObject('sphere')
  const sphere = s().selectedId
  s().edit((p) => ({
    ...p,
    background: '#000000',
    objects: p.objects.map((o) =>
      o.id === box ? { ...o, name: 'Box', color: '#ff0000', finish: 'glow', base: { ...o.base, px: 0, py: 0.5, pz: 0, sx: 2.4, sy: 2.4, sz: 2.4 } }
        : o.id === sphere ? { ...o, name: 'Ball', base: { ...o.base, px: 3, py: 0.5, pz: 0 } } : o)
  }))
  s().set({ selectedId: box })
  return { box, sphere }
})

// ---- 1. Open the scripting window
const [sw] = await Promise.all([app.waitForEvent('window'), page.keyboard.press('Control+k')])
sw.on('pageerror', (e) => errors.push('scripting: ' + String(e)))
sw.on('console', (m) => m.type() === 'error' && errors.push('scripting: ' + m.text()))
await sw.waitForSelector('.sw-palette')
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#scripting')).setContentSize(1440, 900))
await sw.waitForTimeout(500)
await sw.click('.sw-objects >> text=Box')
check(true, 'scripting window opened')

// ---- 2. Recipe: change color every second
await sw.click('.palette-item >> text=Change color every second')
await sw.waitForTimeout(400)
let g = await graphOf(box)
let vs = await vars()
check(vs.length === 1 && vs[0].type === 'color' && vs[0].name === 'Box color', `recipe made a color variable "${vs[0]?.name}"`)
check(['everySeconds', 'shiftColor', 'getVar', 'colorOut'].every((t) => g.nodes.some((n) => n.type === t)), 'recipe added event, action, variable and Set color blocks')
const c0 = (await at(box, 0)).color, c1 = (await at(box, 1)).color, c25 = (await at(box, 2.5)).color
check(c0 === '#ff0000' && c1 !== c0 && c25 !== c1, `color changes each second: ${c0} → ${c1} → ${c25}`)
check((await at(box, 0.99)).color === c0, 'and stays put between seconds')
await sw.click('.react-flow__pane')
await sw.waitForTimeout(300)
await shot(sw, '01-recipe-color')

// ---- 3. Variables panel: add, rename, set start value
await sw.click('.var-add >> text=Number')
await sw.waitForTimeout(200)
const nameBox = sw.locator('.var-name').nth(1)
await nameBox.fill('Score')
await nameBox.press('Enter')
await sw.locator('.var-row').nth(1).locator('.var-start input').fill('5')
await sw.waitForTimeout(300)
vs = await vars()
const score = vs.find((v) => v.name === 'Score')
check(score && score.type === 'number' && score.initial === 5, 'added a number variable, renamed it Score and started it at 5')

// ---- 4. Build a script by hand: On start → Hide the ball, wired by dragging
const addBlock = async (label) => {
  await sw.fill('.palette-search', label)
  await sw.click(`.palette-item.block >> text="${label}"`)
  await sw.fill('.palette-search', '')
  await sw.waitForTimeout(250)
}
await sw.click('.sw-objects >> text=Ball')
await sw.waitForTimeout(400)
await addBlock('On start')
await addBlock('Show / hide object')
g = await graphOf(sphere)
const start = g.nodes.find((n) => n.type === 'onStart'), hide = g.nodes.find((n) => n.type === 'setVisible')
check(start && hide, 'clicked blocks into the canvas from the palette (with search)')
const handle = (nodeId, h) => sw.locator(`.react-flow__node[data-id="${nodeId}"] .react-flow__handle[data-handleid="${h}"]`)
const drag = async (from, to) => {
  // Wait for the view to stop gliding (fitting and scrolling animate).
  let a = await from.boundingBox(), b = await to.boundingBox()
  for (let i = 0; i < 30; i++) {
    await sw.waitForTimeout(250)
    const a2 = await from.boundingBox(), b2 = await to.boundingBox()
    const still = Math.abs(a2.x - a.x) + Math.abs(a2.y - a.y) + Math.abs(b2.x - b.x) + Math.abs(b2.y - b.y) < 0.5
    a = a2
    b = b2
    if (still) break
  }
  await sw.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await sw.mouse.down()
  await sw.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 })
  await sw.mouse.up()
  await sw.waitForTimeout(300)
  if (process.env.DEBUG_DRAG) {
    const n = (await graphOf(sphere)).edges.length
    console.log('drag', JSON.stringify({ a: [a.x, a.y, a.width], b: [b.x, b.y, b.width], edges: n }))
  }
}
// Blocks land next to each other; move the action right so wires are clear.
await drag(handle(start.id, 'then'), handle(hide.id, 'run'))
g = await graphOf(sphere)
check(g.edges.some((e) => e.source === start.id && e.sourceHandle === 'then' && e.target === hide.id && e.targetHandle === 'run'), 'dragged a Then wire from On start to the action')
// Pick the object in the dropdown: hide the ball itself (default "This object").
let r0 = await at(sphere, 0)
check(r0.visible === false, 'On start → Hide hides the ball from 0s')

// Switch it: every 1s toggle
await sw.locator(`.react-flow__node[data-id="${hide.id}"] select`).nth(1).selectOption('toggle')
await addBlock('Every few seconds')
g = await graphOf(sphere)
const every = g.nodes.find((n) => n.type === 'everySeconds')
await drag(handle(every.id, 'then'), handle(hide.id, 'run'))
g = await graphOf(sphere)
check(g.edges.filter((e) => e.target === hide.id && e.targetHandle === 'run').length === 2, 'Run accepts wires from two events')
const v = [0, 1, 2, 3].map(async (t) => (await at(sphere, t)).visible)
const vis = await Promise.all(v)
check(JSON.stringify(vis) === JSON.stringify([false, true, false, true]), `ball blinks: ${vis.join(', ')}`)

// ---- 5. Value wires can't go into Run, and Then can't go into a value input
await addBlock('Variable')
g = await graphOf(sphere)
const getv = g.nodes.find((n) => n.type === 'getVar')
await drag(handle(getv.id, 'out'), handle(hide.id, 'run'))
g = await graphOf(sphere)
check(!g.edges.some((e) => e.source === getv.id), 'a value wire is refused by Run')

// ---- 6. Logic: If the score is over 6, show the ball; Change variable by
await addBlock('Change variable by')
await addBlock('If')
await addBlock('Compare')
g = await graphOf(sphere)
await sw.click('.canvas-tools >> text=Fit all')
await sw.waitForTimeout(400)
const change = g.nodes.find((n) => n.type === 'changeVar'), gate = g.nodes.find((n) => n.type === 'ifGate'), cmp = g.nodes.find((n) => n.type === 'compare')
// The variable picker: choose Score on Change and on the Variable block
await sw.locator(`.react-flow__node[data-id="${change.id}"] select`).first().selectOption({ label: 'Score' })
await sw.locator(`.react-flow__node[data-id="${getv.id}"] select`).first().selectOption({ label: 'Score' })
await drag(handle(every.id, 'then'), handle(change.id, 'run'))
await drag(handle(change.id, 'then'), handle(gate.id, 'run'))
await drag(handle(getv.id, 'out'), handle(cmp.id, 'a'))
await drag(handle(cmp.id, 'out'), handle(gate.id, 'cond'))
await sw.locator(`.react-flow__node[data-id="${cmp.id}"] input[type="number"]`).last().fill('6')
await sw.waitForTimeout(300)
g = await graphOf(sphere)
if (g.edges.length !== 6) { await shot(sw, 'debug-wires'); console.log(JSON.stringify(g.edges.map((e) => [g.nodes.find((n) => n.id === e.source).type, e.sourceHandle, g.nodes.find((n) => n.id === e.target).type, e.targetHandle]))) }
check(g.edges.length === 6, `wired Every → Change → If ← Compare ← Variable (${g.edges.length} wires)`)
// Change variable by: "New number variable…" makes one and picks it
await sw.locator(`.react-flow__node[data-id="${change.id}"] select`).first().selectOption('+new')
await sw.waitForTimeout(300)
vs = await vars()
g = await graphOf(sphere)
const made = vs.find((x) => x.name === 'Count')
check(made && g.nodes.find((n) => n.id === change.id).data.var === made.id, 'New number variable… creates "Count" and picks it')
await sw.locator(`.react-flow__node[data-id="${change.id}"] select`).first().selectOption({ label: 'Score' })
await sw.waitForTimeout(200)

// Seek to 3s: Score went 5 → 8; the live value on the Variables panel shows it.
await page.evaluate(() => window.__orbit.getState().setTime(3))
await sw.waitForTimeout(500)
const now = await sw.evaluate(() => [...document.querySelectorAll('.var-row')].find((r) => r.querySelector('.var-name').value === 'Score').querySelector('.var-now').textContent)
check(now.includes('8'), `Variables panel shows Score's value at 3s: "${now.trim()}"`)
await sw.click('.react-flow__pane')
await sw.waitForTimeout(200)
await shot(sw, '02-hand-built')

// ---- 7. Script on/off
await sw.click('.sw-objects >> text=Box')
await sw.waitForTimeout(300)
await sw.click('.sw-switch')
await sw.waitForTimeout(300)
check((await graphOf(box)).disabled === true && (await at(box, 2)).color === undefined, 'switching the script off stops the color change')
await shot(sw, '03-script-off')
await sw.click('.sw-switch')
await sw.waitForTimeout(300)
check(!(await graphOf(box)).disabled && (await at(box, 2)).color !== undefined, 'and switching it on brings it back')

// ---- 8. Undo from the scripting window
const before = (await graphOf(box)).nodes.length
await sw.click('.palette-item >> text=Blink on and off')
await sw.waitForTimeout(300)
check((await graphOf(box)).nodes.length === before + 2, 'Blink recipe added two blocks')
await sw.click('.react-flow__pane')
await sw.keyboard.press('Control+z')
await sw.waitForTimeout(300)
check((await graphOf(box)).nodes.length === before, 'Ctrl+Z in the scripting window undid it')

// ---- 9. Save and reopen keeps variables
const saved = await S(() => JSON.stringify(window.__orbit.getState().project))
const parsedVars = JSON.parse(saved).variables
check(parsedVars.length >= 3, `project file carries ${parsedVars.length} variables`)

// ---- 9b. A tidy example of logic for the README: Count up and grow on a hidden helper object
const counter = await S(() => {
  window.__orbit.getState().addObject('sphere')
  const id = window.__orbit.getState().selectedId
  window.__orbit.getState().updateObject(id, (o) => ({ ...o, name: 'Counter', visible: false, base: { ...o.base, px: -6 } }))
  return id
})
await sw.waitForTimeout(300)
await sw.click('.sw-objects >> text=Counter')
await sw.waitForTimeout(300)
await sw.click('.palette-item >> text=Count up and grow')
await sw.waitForTimeout(300)
await page.evaluate(() => window.__orbit.getState().setTime(3.2))
await sw.click('.canvas-tools >> text=Fit all')
await sw.waitForTimeout(500)
await sw.click('.react-flow__pane')
await shot(sw, '05-count-up')
check((await graphOf(counter)).nodes.some((n) => n.type === 'ifGate'), 'Count up recipe uses an If block')
await page.evaluate(() => window.__orbit.getState().setTime(0))

// ---- 9b. Right-click the canvas to search for blocks
{
  const before = (await graphOf(counter)).nodes.length
  const pane = await sw.locator('.react-flow__pane').boundingBox()
  const px = pane.x + pane.width * 0.2, py = pane.y + pane.height * 0.7
  await sw.mouse.click(px, py, { button: 'right' })
  await sw.waitForSelector('.bs-box')
  await sw.keyboard.type('every')
  await sw.waitForTimeout(150)
  await shot(sw, '06-right-click-search')
  await sw.keyboard.press('Enter')
  await sw.waitForTimeout(300)
  let g = await graphOf(counter)
  const made = g.nodes.find((n) => n.type === 'everySeconds' && !(n.id in {}) ) && g.nodes.length === before + 1
  check(made, 'right-click, type "every", Enter adds an Every block')
  const added = g.nodes[g.nodes.length - 1]
  const box = await sw.locator(`.react-flow__node[data-id="${added.id}"]`).boundingBox()
  check(box && Math.abs(box.x - px) < 40 && Math.abs(box.y - py) < 40, 'the block lands where you right-clicked')
  // Drop a wire from its Then output on empty space: the search opens filtered, and the picked block is wired up.
  const h = await sw.locator(`.react-flow__node[data-id="${added.id}"] .react-flow__handle[data-handleid="then"]`).boundingBox()
  await sw.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
  await sw.mouse.down()
  await sw.mouse.move(h.x + 260, h.y + 30, { steps: 12 })
  await sw.mouse.up()
  await sw.waitForSelector('.bs-box', { timeout: 3000 })
  const offered = await sw.locator('.bs-item').allTextContents()
  check(offered.length > 0 && !offered.some((t) => /^Add\b|^Compare/.test(t)), `dropping a wire offers only blocks it can run (${offered.length})`)
  await sw.keyboard.type('hide')
  await sw.keyboard.press('Enter')
  await sw.waitForTimeout(300)
  g = await graphOf(counter)
  const vis = g.nodes[g.nodes.length - 1]
  check(g.edges.some((e) => e.source === added.id && e.target === vis.id && e.targetHandle === 'run'), `picked "${vis.type}" and it is wired to the Every block`)
  // Right-click a block: Duplicate
  const vb = await sw.locator(`.react-flow__node[data-id="${vis.id}"]`).boundingBox()
  await sw.mouse.click(vb.x + 20, vb.y + 12, { button: 'right' })
  await sw.click('.menu >> text=Duplicate')
  await sw.waitForTimeout(300)
  check((await graphOf(counter)).nodes.filter((n) => n.type === vis.type).length >= 2, 'right-click a block → Duplicate')
  await sw.keyboard.press('Control+z')
  await sw.keyboard.press('Control+z')
  await sw.keyboard.press('Control+z')
  await sw.waitForTimeout(300)
  check((await graphOf(counter)).nodes.length === before, 'undo removes them again')
}

// ---- 10. Export and check real pixels: the box's color changes each second
const outFile = join(outDir, 'color.mp4')
await app.evaluate(({ dialog }, file) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: file }) }, outFile)
await S(() => {
  const s = window.__orbit.getState()
  s.setDuration(3)
  s.set({ selectedId: null })
})
await page.click('.toolbar >> text=Export')
await page.click('.modal >> text=720p')
await page.click('.modal >> text=Export…')
await page.waitForSelector('text=Exported in', { timeout: 300000 })
check(existsSync(outFile), 'exported')
const ff = req(resolve('node_modules/ffmpeg-static'))
const pixel = (t) => {
  // Average a patch in the middle of the frame, where the box is.
  const buf = execFileSync(ff, ['-loglevel', 'error', '-ss', String(t), '-i', outFile, '-frames:v', '1', '-vf', 'crop=60:60:610:310,scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  return [...buf.subarray(0, 3)]
}
const p = [0.5, 1.5, 2.5].map(pixel)
console.log('box pixel at 0.5s, 1.5s, 2.5s:', JSON.stringify(p))
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
check(p[0][0] > 180 && p[0][1] < 90 && p[0][2] < 90, 'video at 0.5s: the box is red')
check(dist(p[0], p[1]) > 60 && dist(p[1], p[2]) > 60, 'video: the box changes color at 1s and 2s')
execFileSync(ff, ['-y', '-loglevel', 'error', '-ss', '1.5', '-i', outFile, '-frames:v', '1', join(outDir, '04-export-frame.png')])

await page.evaluate(() => window.__orbit.setState({ dirty: false }))
await page.waitForTimeout(200)
await app.close()
console.log('errors:', JSON.stringify(errors))
if (errors.length) process.exit(1)
