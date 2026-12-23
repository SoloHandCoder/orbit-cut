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

const scripts = () => S(() => window.__orbit.getState().project.scripts ?? [])
const scriptNamed = async (name) => (await scripts()).find((x) => x.name === name)
const vars = () => S(() => window.__orbit.getState().project.variables ?? [])
const at = (id, t) => S(([id, t]) => window.__orbitEval(id, t), [id, t])

// A red box in front of the camera, a ball beside it, and a text.
const { box, sphere, label } = await S(() => {
  const s = () => window.__orbit.getState()
  s().addObject('box')
  const box = s().selectedId
  s().addObject('sphere')
  const sphere = s().selectedId
  s().addText()
  const label = s().selectedId
  s().edit((p) => ({
    ...p,
    background: '#000000',
    objects: p.objects.map((o) =>
      o.id === box ? { ...o, name: 'Box', color: '#ff0000', finish: 'glow', base: { ...o.base, px: 0, py: 0.5, pz: 0, sx: 2.4, sy: 2.4, sz: 2.4 } }
        : o.id === sphere ? { ...o, name: 'Ball', base: { ...o.base, px: 3, py: 0.5, pz: 0 } }
        : o.id === label ? { ...o, name: 'Score', base: { ...o.base, px: 0, py: 3, pz: 0 } } : o)
  }))
  s().set({ selectedId: box })
  return { box, sphere, label }
})
check((await scripts()).length === 0, 'a new project starts with no scripts')

// ---- 1. Open the scripting window
const [sw] = await Promise.all([app.waitForEvent('window'), page.keyboard.press('Control+k')])
sw.on('pageerror', (e) => errors.push('scripting: ' + String(e)))
sw.on('console', (m) => m.type() === 'error' && errors.push('scripting: ' + m.text()))
await sw.waitForSelector('.sw-palette')
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('#scripting')).setContentSize(1440, 900))
await sw.waitForTimeout(500)
check(await sw.isVisible('.sw-scripts >> text=No scripts yet'), 'scripting window opened, with no scripts yet')

// ---- 2. Make a script and name it
await sw.click('.sw-scripts >> text=New script')
await sw.waitForSelector('.script-rename')
await sw.keyboard.type('Color loop')
await sw.keyboard.press('Enter')
await sw.waitForTimeout(300)
let sc = await scriptNamed('Color loop')
check(sc && sc.nodes.length === 0, 'New script, typed a name: "Color loop" is made and empty')
check(await sw.isVisible('.canvas-empty >> text=is empty'), 'the empty canvas says how to start')
await shot(sw, '01-new-script')

// ---- 3. Build it: right-click → Every few seconds, drop its arrow → Shift color → Set color
const node = (id) => sw.locator(`.react-flow__node[data-id="${id}"]`)
const handle = (nodeId, h) => sw.locator(`.react-flow__node[data-id="${nodeId}"] .react-flow__handle[data-handleid="${h}"]`)
const settle = async (...locs) => {
  // Wait for the view to stop gliding (fitting and scrolling animate).
  let prev = await Promise.all(locs.map((l) => l.boundingBox()))
  for (let i = 0; i < 30; i++) {
    await sw.waitForTimeout(250)
    const next = await Promise.all(locs.map((l) => l.boundingBox()))
    const moved = next.reduce((m, b, k) => m + Math.abs(b.x - prev[k].x) + Math.abs(b.y - prev[k].y), 0)
    prev = next
    if (moved < 0.5) break
  }
  return prev
}
const drag = async (from, to) => {
  const [a, b] = await settle(from, to)
  await sw.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await sw.waitForTimeout(80)
  await sw.mouse.down()
  await sw.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 })
  await sw.mouse.up()
  await sw.waitForTimeout(300)
}
/** Drag a wire from a handle onto empty canvas, then pick a block in the search that opens. */
const dropWireAndPick = async (from, text, dx = 300, dy = 40) => {
  const [h] = await settle(from)
  // Keep the drop point on the canvas: go down instead of right near its edge.
  const p = await sw.locator('.react-flow__pane').boundingBox()
  if (h.x + dx > p.x + p.width - 60) { dx = -120; dy = 200 }
  await sw.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
  await sw.mouse.down()
  await sw.mouse.move(h.x + dx, h.y + dy, { steps: 12 })
  await sw.mouse.up()
  await sw.waitForSelector('.bs-box', { timeout: 3000 })
  await sw.keyboard.type(text)
  await sw.waitForTimeout(150)
  await sw.keyboard.press('Enter')
  await sw.waitForTimeout(350)
}
const lastNode = async (name) => (await scriptNamed(name)).nodes.at(-1)

const pane = await sw.locator('.react-flow__pane').boundingBox()
await sw.mouse.click(pane.x + pane.width * 0.15, pane.y + pane.height * 0.3, { button: 'right' })
await sw.waitForSelector('.bs-box')
await sw.keyboard.type('every few')
await sw.keyboard.press('Enter')
await sw.waitForTimeout(300)
const every = await lastNode('Color loop')
check(every?.type === 'everySeconds', 'right-click search added an Every few seconds event')

await dropWireAndPick(handle(every.id, 'then'), 'shift color')
const shift = await lastNode('Color loop')
sc = await scriptNamed('Color loop')
check(shift.type === 'shiftColor' && sc.edges.some((e) => e.source === every.id && e.sourceHandle === 'then' && e.target === shift.id && e.targetHandle === 'run'),
  'dropping its arrow and picking Shift color wires the event to it')
// Its Variable field offers "New Color variable…"
await node(shift.id).locator('select[aria-label="Variable"]').selectOption({ label: 'New color variable…' })
await sw.waitForTimeout(300)
let vs = await vars()
const colorVar = vs.find((v) => v.type === 'color')
check(colorVar && (await scriptNamed('Color loop')).nodes.find((n) => n.id === shift.id).data.var === colorVar.id, `made a color variable from the block ("${colorVar?.name}")`)
// Give it the box's red as its start value, through the store (the color picker is a native dialog).
await S((id) => {
  const s = window.__orbit.getState()
  s.setVariables(s.project.variables.map((v) => (v.id === id ? { ...v, initial: '#ff0000' } : v)))
}, colorVar.id)

await dropWireAndPick(handle(shift.id, 'then'), 'set color')
const setc = await lastNode('Color loop')
check(setc.type === 'setColor', 'chained a Set color action after it')
await node(setc.id).locator('select[aria-label="Object"]').selectOption({ label: 'Box' })
await sw.waitForTimeout(200)
// Use the color variable in its Color input with the little variable slot.
await node(setc.id).locator('button[aria-label="Variable for Color"]').click()
await sw.click(`.menu-item >> text="${colorVar.name}"`)
await sw.waitForTimeout(300)
const setcData = (await scriptNamed('Color loop')).nodes.find((n) => n.id === setc.id).data
check(setcData.$color === colorVar.id && setcData.obj === box, 'picked Box and bound the Color input to the variable from its slot')
check(await node(setc.id).locator('.var-chip').isVisible(), 'the input shows the variable as a chip')
const c0 = (await at(box, 0)).color, c1 = (await at(box, 1)).color, c25 = (await at(box, 2.5)).color
check(c0 === undefined && c1 === '#ff8000' && c25 !== c1, `the box changes color each second: ${c0} → ${c1} → ${c25}`)
check((await at(box, 1.99)).color === c1, 'and stays put between seconds (the box keeps its own red until 1s)')
await page.evaluate(() => window.__orbit.getState().setTime(1.5))
await sw.click('.canvas-tools >> text=Fit all')
await sw.waitForTimeout(500)
await shot(sw, '02-color-loop')

// ---- 4. Wires are checked by type: a value can't go into Run
await sw.fill('.palette-search', 'Number')
await sw.click('.palette-item.block >> text="Number"')
await sw.fill('.palette-search', '')
await sw.waitForTimeout(300)
const num = await lastNode('Color loop')
await drag(handle(num.id, 'out'), handle(setc.id, 'run'))
check(!(await scriptNamed('Color loop')).edges.some((e) => e.source === num.id), 'a number wire is refused by an arrow input')
// The new block scrolls into view; fit everything so the Shift color block isn't behind a side panel.
await sw.click('.canvas-tools >> text=Fit all')
await drag(handle(num.id, 'out'), handle(shift.id, 'hue'))
check((await scriptNamed('Color loop')).edges.some((e) => e.source === num.id && e.targetHandle === 'hue'), 'but goes into a number input')
await sw.keyboard.press('Control+z')
await sw.waitForTimeout(200)
await sw.keyboard.press('Control+z')
await sw.waitForTimeout(300)
check(!(await scriptNamed('Color loop')).nodes.some((n) => n.id === num.id), 'Ctrl+Z in the scripting window undoes the wire and the block')

// ---- 5. Drag a variable from the Variables list onto a block's input
await sw.click('.sw-scripts >> text=New script')
await sw.waitForSelector('.script-rename')
await sw.keyboard.type('Ball moves')
await sw.keyboard.press('Enter')
await sw.waitForTimeout(300)
await sw.click('.var-add >> text=Position')
await sw.waitForTimeout(300)
const posVar = (await vars()).find((v) => v.type === 'vector')
await S((id) => {
  const s = window.__orbit.getState()
  s.setVariables(s.project.variables.map((v) => (v.id === id ? { ...v, name: 'Ball spot', initial: [-3, 1, 0] } : v)))
}, posVar.id)
await sw.fill('.palette-search', 'On start')
await sw.click('.palette-item.block >> text="On start"')
await sw.fill('.palette-search', '')
await sw.waitForTimeout(300)
const st = await lastNode('Ball moves')
await dropWireAndPick(handle(st.id, 'then'), 'move to')
const mv = await lastNode('Ball moves')
check(mv.type === 'moveTo', 'On start → Move to')
await node(mv.id).locator('select[aria-label="Object"]').selectOption({ label: 'Ball' })
await sw.waitForTimeout(300)
await settle(node(mv.id))
await sw.dragAndDrop(`.var-row:has(input[value="Ball spot"]) .var-grip`, `.react-flow__node[data-id="${mv.id}"] .gport.in:has-text("Position")`)
await sw.waitForTimeout(300)
const mvData = (await scriptNamed('Ball moves')).nodes.find((n) => n.id === mv.id).data
check(mvData.$to === posVar.id, 'dragged the Ball spot variable onto the Position input')
const b0 = await at(sphere, 0.5)
check(Math.abs(b0.px + 3) < 1e-6 && Math.abs(b0.py - 1) < 1e-6, `the ball sits at the variable's position (${b0.px}, ${b0.py})`)
// Drag an object from the Objects list onto the canvas: it becomes an object block.
await sw.dragAndDrop('.sw-objects li:has-text("Box")', '.react-flow__pane', { targetPosition: { x: pane.width * 0.7, y: pane.height * 0.12 } })
await sw.waitForTimeout(300)
const objBlock = await lastNode('Ball moves')
if (objBlock.type !== 'objectRef') console.log('after object drop:', box, sphere, JSON.stringify((await scriptNamed('Ball moves')).nodes.map((n) => [n.type, n.data, n.position])))
check(objBlock.type === 'objectRef' && objBlock.data.obj === box, 'dragged Box from the Objects list onto the canvas: an object block')
await shot(sw, '03-variables')

// ---- 6. Recipes: a row of clones, and a score text
await sw.locator('select[aria-label="Recipes for"]').selectOption({ label: 'Box' })
await sw.click('.palette-item >> text=Make a row of copies')
await sw.waitForTimeout(400)
const rowScript = (await scripts()).at(-1)
check(/copies/.test(rowScript.name) && rowScript.nodes.some((n) => n.type === 'clone'), `recipe made its own script "${rowScript.name}"`)
const copies = await Promise.all([1, 2, 3, 4, 5].map((n) => at(`${box}~${n}`, 3)))
check(copies.slice(0, 4).every((c) => c && c.visible !== false) && copies[4]?.visible === false, 'by 3s there are 4 copies of the box')
check(copies.slice(0, 4).every((c, i) => Math.abs(c.px - 1.6 * (i + 1)) < 1e-6), `each further right: ${copies.slice(0, 4).map((c) => c.px.toFixed(1)).join(', ')}`)
check((await at(`${box}~1`, 0.2))?.visible === false, 'and none yet at 0.2s')

await sw.locator('select[aria-label="Recipes for"]').selectOption({ label: 'Score' })
await sw.click('.palette-item >> text=Count on screen')
await sw.waitForTimeout(400)
check((await at(label, 0)).text === 'Score: 0' && (await at(label, 3.2)).text === 'Score: 3', 'Count on screen recipe: the text reads Score: 0, then Score: 3 at 3s')

// ---- 7. Switch a script off, delete one, undo
await sw.locator(`input[aria-label="${rowScript.name} on"]`).uncheck()
await sw.waitForTimeout(300)
check((await scriptNamed(rowScript.name)).disabled === true && (await at(`${box}~1`, 3))?.visible === false, 'switching the copies script off: no copies')
await sw.locator(`input[aria-label="${rowScript.name} on"]`).check()
await sw.waitForTimeout(300)
check(!(await scriptNamed(rowScript.name)).disabled, 'and back on')
const n = (await scripts()).length
await sw.click(`button[aria-label="Delete Ball moves"]`)
await sw.waitForTimeout(300)
check((await scripts()).length === n - 1 && Math.abs((await at(sphere, 0.5)).px - 3) < 1e-6, 'deleting "Ball moves" puts the ball back')
await sw.click('.react-flow__pane')
await sw.keyboard.press('Control+z')
await sw.waitForTimeout(300)
check((await scripts()).length === n, 'Ctrl+Z brings the script back')
// Rename by double-click
await sw.dblclick('.script-row >> text=Ball moves')
await sw.waitForSelector('.script-rename')
await sw.keyboard.type('Ball start')
await sw.keyboard.press('Enter')
await sw.waitForTimeout(300)
check(!!(await scriptNamed('Ball start')), 'double-click a script to rename it')

// ---- 8. The main window: Motion tab lists scripts using an object; saved projects keep scripts
await S((id) => window.__orbit.getState().set({ selectedId: id, inspectorTab: 'motion' }), box)
await page.waitForTimeout(300)
const using = await page.locator('.script-list li').allTextContents()
check(using.some((t) => /Color loop/.test(t)) && using.some((t) => /copies/.test(t)), `Motion tab lists scripts that use Box (${using.length})`)
const saved = JSON.parse(await S(() => JSON.stringify(window.__orbit.getState().project)))
check(saved.scripts.length === n && saved.variables.length >= 4 && saved.objects.every((o) => !o.graph), 'the project file carries scripts and variables, not per-object scripts')
await shot(page, '04-main-window')

// ---- 9. Right-click a block → Duplicate
{
  await sw.click('.script-row >> text=Color loop')
  await sw.waitForTimeout(500)
  const before = (await scriptNamed('Color loop')).nodes.length
  const [vb] = await settle(node(setc.id))
  await sw.mouse.click(vb.x + 30, vb.y + 10, { button: 'right' })
  await sw.click('.menu >> text=Duplicate')
  await sw.waitForTimeout(300)
  check((await scriptNamed('Color loop')).nodes.length === before + 1, 'right-click a block → Duplicate')
  await sw.keyboard.press('Control+z')
  await sw.waitForTimeout(300)
  check((await scriptNamed('Color loop')).nodes.length === before, 'undo removes it again')
}

// ---- 9b. Editing: copy/paste between scripts, box select, frames, notes, tidy up, wire cutting
{
  await sw.click('.script-row >> text=Color loop')
  await sw.waitForTimeout(500)
  await sw.click('.canvas-tools >> text=Fit all')
  await sw.waitForTimeout(500)
  // Blocks that ran on this frame glow: Every few seconds fires exactly at 1s.
  await S(() => window.__orbit.getState().setTime(1))
  await sw.waitForTimeout(400)
  check(await node(every.id).locator('.gnode.ran').count() === 1 && await node(setc.id).locator('.gnode.ran').count() === 1, 'at 1s the event and the blocks it ran are lit up')
  check(await sw.locator('.react-flow__edge.firing').count() >= 2, 'and the arrows it followed too')
  await S(() => window.__orbit.getState().setTime(1.5))
  await sw.waitForTimeout(400)
  check(await sw.locator('.gnode.ran').count() === 0, 'at 1.5s nothing ran, nothing is lit')

  // Copy a block, paste it into another script.
  const [hb] = await settle(node(setc.id))
  await sw.mouse.click(hb.x + 60, hb.y + 12)
  await sw.keyboard.press('Control+c')
  await sw.click('.script-row >> text=Ball start')
  await sw.waitForTimeout(500)
  const before = (await scriptNamed('Ball start')).nodes.length
  const pp = await sw.locator('.react-flow__pane').boundingBox()
  await sw.mouse.move(pp.x + pp.width * 0.5, pp.y + pp.height * 0.75)
  await sw.mouse.click(pp.x + pp.width * 0.5, pp.y + pp.height * 0.75)
  await sw.keyboard.press('Control+v')
  await sw.waitForTimeout(400)
  let ball = await scriptNamed('Ball start')
  check(ball.nodes.length === before + 1 && ball.nodes.at(-1).type === 'setColor' && ball.nodes.at(-1).data.$color === colorVar.id, 'Ctrl+C in one script, Ctrl+V in another pastes the block (with its variable)')
  await sw.keyboard.press('Control+d')
  await sw.waitForTimeout(400)
  check((await scriptNamed('Ball start')).nodes.length === before + 2, 'Ctrl+D duplicates the pasted block')
  await sw.keyboard.press('Control+z')
  await sw.waitForTimeout(300)
  check((await scriptNamed('Ball start')).nodes.length === before + 1, 'Ctrl+Z undoes the duplicate')

  // The pasted block nothing starts gets a warning; a Move by without an object an error.
  check(await sw.locator('.gnode-issue.warn').count() >= 1, 'a block nothing starts shows a warning badge')
  await sw.click('.canvas-tools >> text=Fit all')
  await sw.waitForTimeout(400)
  await sw.mouse.click(pp.x + pp.width * 0.2, pp.y + pp.height * 0.85, { button: 'right' })
  await sw.waitForSelector('.bs-box')
  await sw.keyboard.type('move by')
  await sw.keyboard.press('Enter')
  await sw.waitForTimeout(400)
  check(await sw.locator('.gnode-issue.error').count() >= 1 && await sw.isVisible('.canvas-issues >> text=Pick an object'), 'a Move by with no object shows an error badge and a friendly message')
  await sw.click('.canvas-issues >> text=Show me')
  await sw.waitForTimeout(400)
  check(await sw.locator('.react-flow__node.selected').count() === 1, '"Show me" selects the block that needs a look')

  // Box select by dragging across empty space, then frame the selection.
  await sw.click('.canvas-tools >> text=Fit all')
  await sw.waitForTimeout(500)
  await sw.mouse.move(pp.x + 8, pp.y + 60)
  await sw.mouse.down()
  await sw.mouse.move(pp.x + pp.width - 8, pp.y + pp.height - 8, { steps: 10 })
  await sw.mouse.up()
  await sw.waitForTimeout(300)
  ball = await scriptNamed('Ball start')
  const selCount = await sw.locator('.react-flow__node.selected').count()
  check(selCount === ball.nodes.length, `dragging across empty space selects the blocks in the box (${selCount} of ${ball.nodes.length})`)
  await sw.keyboard.press('Control+g')
  await sw.waitForTimeout(400)
  ball = await scriptNamed('Ball start')
  check(ball.nodes.some((n) => n.type === 'frame' && n.data.w > 200), 'Ctrl+G puts a frame around them')

  // Right-click search offers a note.
  await sw.mouse.click(pp.x + pp.width * 0.9, pp.y + pp.height * 0.15, { button: 'right' })
  await sw.waitForSelector('.bs-box')
  await sw.keyboard.type('note')
  await sw.keyboard.press('Enter')
  await sw.waitForTimeout(400)
  ball = await scriptNamed('Ball start')
  const note = ball.nodes.find((n) => n.type === 'note')
  check(!!note, 'the block search adds a sticky note')
  await node(note.id).locator('textarea').fill('Moves the ball to its spot')
  await sw.click('.react-flow__pane', { position: { x: pp.width - 40, y: 70 } })
  await sw.waitForTimeout(300)
  check((await scriptNamed('Ball start')).nodes.find((n) => n.id === note.id).data.text === 'Moves the ball to its spot', 'typing in the note saves its text')

  // Tidy up the colour loop: blocks laid out left to right along the arrows.
  await sw.click('.script-row >> text=Color loop')
  await sw.waitForTimeout(500)
  await sw.click('.canvas-tools >> text=Tidy up')
  await sw.waitForTimeout(500)
  sc = await scriptNamed('Color loop')
  const px = (id) => sc.nodes.find((n) => n.id === id).position.x
  check(px(every.id) < px(shift.id) && px(shift.id) < px(setc.id), 'Tidy up lays the chain out left to right')

  // Alt+click a wire removes it; Ctrl+Z puts it back.
  await sw.click('.canvas-tools >> text=Fit all')
  await sw.waitForTimeout(500)
  const edgesBefore = sc.edges.length
  const wire = sw.locator(`.react-flow__edge.flow`).first()
  const wb = await wire.locator('.react-flow__edge-interaction').boundingBox()
  await sw.keyboard.down('Alt')
  await sw.mouse.click(wb.x + wb.width / 2, wb.y + wb.height / 2)
  await sw.keyboard.up('Alt')
  await sw.waitForTimeout(300)
  check((await scriptNamed('Color loop')).edges.length === edgesBefore - 1, 'Alt+click on a wire removes it')
  await sw.keyboard.press('Control+z')
  await sw.waitForTimeout(300)
  check((await scriptNamed('Color loop')).edges.length === edgesBefore, 'Ctrl+Z puts the wire back')
  await shot(sw, '05-editing')
}

// ---- 9c. New blocks: Glide back and forth moves the ball smoothly; Pop in grows the score
{
  await sw.locator('select[aria-label="Recipes for"]').selectOption({ label: 'Ball' })
  await sw.click('.palette-item >> text=Glide back and forth')
  await sw.waitForTimeout(400)
  const g = (await scripts()).at(-1)
  check(g.nodes.filter((n) => n.type === 'glideTo').length === 2, 'Glide back and forth recipe uses two Glide to blocks')
  const xs = await Promise.all([0, 0.5, 1, 2].map(async (t) => (await at(sphere, t)).px))
  // (Ball start puts it at -3 first; the glide starts from there.)
  check(xs[1] > xs[0] + 0.5 && xs[1] < 4.9 && Math.abs(xs[2] - 5) < 0.05 && Math.abs(xs[3] - 3) < 0.05, `the ball glides smoothly to 5, then back to 3 (${xs.map((x) => x.toFixed(2)).join(', ')})`)
  // A camera block added from the search starts with the camera picked.
  await sw.click('.canvas-tools >> text=Fit all')
  await sw.waitForTimeout(400)
  const pp = await sw.locator('.react-flow__pane').boundingBox()
  await sw.mouse.click(pp.x + pp.width * 0.5, pp.y + pp.height * 0.85, { button: 'right' })
  await sw.waitForSelector('.bs-box')
  await sw.keyboard.type('zoom camera')
  await sw.keyboard.press('Enter')
  await sw.waitForTimeout(400)
  const zoom = (await scripts()).at(-1).nodes.at(-1)
  const camId = await S(() => window.__orbit.getState().project.cameraId)
  check(zoom.type === 'cameraZoom' && zoom.data.obj === camId, 'Zoom camera starts with the camera picked')
  await shot(sw, '06-glide')
  await sw.click(`button[aria-label="Delete ${g.name}"]`)
  await sw.waitForTimeout(300)
}

await S(() => window.__orbit.getState().setTime(0))
// The copies script would cover the box in the middle of the frame: switch it off for the export.
await sw.locator(`input[aria-label="${rowScript.name} on"]`).uncheck()
await sw.waitForTimeout(200)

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
