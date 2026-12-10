// End-to-end test for the start screen, templates, settings, recent projects, crash recovery and the close prompt.
// Usage: npm run build && xvfb-run -a node tests/e2e/settings.mjs <outDir>   (SOFTWARE_GL=1 without a GPU)
import { createRequire } from 'module'
import { execSync } from 'child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }

const outDir = resolve(process.argv[2] ?? 'out-e2e-settings')
mkdirSync(outDir, { recursive: true })
const userData = mkdtempSync(join(tmpdir(), 'orbit-settings-'))
const gl = process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : []
const errors = []
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok - ${what}`)
}
const settingsOnDisk = () => JSON.parse(readFileSync(join(userData, 'settings.json'), 'utf8'))

async function launch() {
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
  return { app, page }
}
const state = (page) => page.evaluate(() => {
  const s = window.__orbit.getState()
  return { objects: s.project.objects.length, name: s.project.name, dirty: s.dirty, welcome: s.welcomeOpen, settings: s.settingsOpen, autoKey: s.autoKey }
})

// ---- 1. First launch: start screen and a template
{
  const { app, page } = await launch()
  await page.waitForSelector('.welcome', { timeout: 5000 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(outDir, '01-welcome.png') })
  check(await page.isVisible('text=Projects you open or save show up here.'), 'start screen shows an empty recent list')
  await page.click('.template >> text=Title intro')
  let st = await state(page)
  check(!st.welcome && st.name === 'Title intro' && st.objects === 3, `title template loaded (${st.objects} objects)`)

  // ---- 1b. Scene list: rename with a double-click, reorder, keyframe jumps, timeline zoom
  await page.dblclick('.outliner li >> text=Your title')
  await page.keyboard.press('Control+A')
  await page.keyboard.type('Big title')
  await page.keyboard.press('Enter')
  check(await page.isVisible('.outliner li >> text=Big title'), 'renamed an object by double-clicking it')
  const order = await page.evaluate(() => {
    const s = window.__orbit.getState()
    const sub = s.project.objects[2]
    s.reorderObject(sub.id, 1)
    return window.__orbit.getState().project.objects.map((o) => o.name)
  })
  check(order[1] === 'a short line about it', `reordered the scene list (${order.join(', ')})`)
  const jumps = await page.evaluate(() => {
    const s = window.__orbit.getState()
    s.set({ selectedId: null, time: 0 })
    const out = []
    for (let i = 0; i < 3; i++) { s.jumpToKey(1); out.push(+window.__orbit.getState().time.toFixed(2)) }
    s.jumpToKey(-1)
    out.push(+window.__orbit.getState().time.toFixed(2))
    return out
  })
  check(jumps[0] > 0 && jumps[1] > jumps[0] && jumps[2] > jumps[1] && jumps[3] === jumps[1], `jumped between keyframes (${jumps.join(' → ')})`)
  const before = await page.evaluate(() => document.querySelector('.tl-lane, .tl-scroll > div')?.getBoundingClientRect().width)
  await page.hover('.tl-scroll')
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -300)
  await page.keyboard.up('Control')
  await page.waitForTimeout(200)
  const after = await page.evaluate(() => document.querySelector('.tl-lane, .tl-scroll > div')?.getBoundingClientRect().width)
  check(after > before, `Ctrl+scroll zoomed the timeline (${Math.round(before)} → ${Math.round(after)} px)`)

  // ---- 2. Settings: open with Ctrl+, and change things
  await page.keyboard.press('Control+Comma')
  await page.waitForSelector('.modal.settings')
  await page.screenshot({ path: join(outDir, '02-settings-general.png') })
  await page.click('.set-nav >> text=Updates')
  await page.click('.update-card >> text=Check for updates').catch(() => {})
  await page.waitForTimeout(300)
  const updLine = await page.textContent('.update-card [role=status]')
  check(/development build|latest|Checking|Last checked/.test(updLine), `updates page reports status: "${updLine}"`)
  await page.screenshot({ path: join(outDir, '03-settings-updates.png') })
  await page.click('[aria-label="Check on start"]')
  await page.click('[aria-label="Download automatically"]')

  await page.click('.set-nav >> text=Editor')
  await page.selectOption('#s-ease', 'Snap')
  await page.click('[aria-label="Show grid"]')
  await page.click('[aria-label="Framing guides"]')
  await page.click('[aria-label="Move snap"] >> text=0.5')
  await page.screenshot({ path: join(outDir, '04-settings-editor.png') })
  await page.click('.set-nav >> text=Shortcuts')
  await page.mouse.move(5, 870)
  await page.screenshot({ path: join(outDir, '05-settings-shortcuts.png') })
  await page.click('.set-nav >> text=About')
  await page.waitForTimeout(200)
  await page.screenshot({ path: join(outDir, '06-settings-about.png') })
  await page.keyboard.press('Escape')
  check((await state(page)).settings === null, 'Esc closes settings')
  await page.waitForTimeout(400)

  const disk = settingsOnDisk()
  check(disk.checkUpdatesOnStart === false && disk.autoDownloadUpdates === false, 'update settings saved to disk')
  check(disk.defaultEase === 'Snap' && disk.showGrid === false && disk.moveSnap === 0.5 && disk.framingGuides === true, 'editor settings saved to disk')

  // New keyframes use the chosen speed curve
  const ease = await page.evaluate(() => {
    const s = window.__orbit.getState()
    const o = s.project.objects.find((x) => x.kind === 'text')
    s.set({ selectedId: o.id, time: 2.5 })
    s.setProp(o.id, 'rz', 30)
    const k = window.__orbit.getState().project.objects.find((x) => x.id === o.id).tracks.rz
    return k[k.length - 1].ease
  })
  check(ease.x1 === 0.9 && ease.x2 === 0.1, 'new keyframes use the default curve from settings')

  // Camera view shows the framing guides
  await page.keyboard.press('c')
  await page.waitForSelector('.guides')
  await page.screenshot({ path: join(outDir, '07-guides.png') })
  check(true, 'framing guides show in camera view')
  await page.keyboard.press('c')

  // ---- 3. Recent projects: save a project file and open it
  const projFile = join(userData, 'My clip.orbit')
  const json = await page.evaluate(() => JSON.stringify(window.__orbit.getState().project))
  writeFileSync(projFile, json)
  // The text edit above left unsaved changes: answer the save prompt with "Don't save".
  await app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false }) })
  const opened = await page.evaluate((f) => window.__orbit.getState().openPath(f), projFile)
  await page.waitForTimeout(300)
  check(opened && settingsOnDisk().recent[0]?.name === 'My clip', 'opened project is first in the recent list')
  const missing = await page.evaluate((f) => window.__orbit.getState().openPath(f), join(userData, 'gone.orbit'))
  check(missing === false && (await page.isVisible('.toast')), 'a missing recent file shows a message instead of crashing')

  // ---- 4. Crash recovery: unsaved edit, autosave, then the app dies
  await page.evaluate(() => {
    const s = window.__orbit.getState()
    s.edit((p) => ({ ...p, name: 'Unsaved work' }))
  })
  await page.evaluate(() => {
    const s = window.__orbit.getState()
    return window.api.writeRecovery({ json: JSON.stringify(s.project), name: s.project.name, path: s.filePath })
  })
  check(existsSync(join(userData, 'recovery.orbit')), 'recovery copy written')
  app.process().kill('SIGKILL')
  await new Promise((r) => setTimeout(r, 800))
}

// ---- 5. Relaunch: offer to restore
{
  const { app, page } = await launch()
  await page.waitForSelector('.recovery', { timeout: 5000 })
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(outDir, '08-recovery.png') })
  check(await page.isVisible('.recent >> text=My clip'), 'recent list survives a restart')
  await page.click('.recovery >> text=Restore')
  await page.waitForSelector('.welcome', { state: 'detached', timeout: 5000 })
  const st = await state(page)
  check(st.name === 'Unsaved work' && st.dirty && !st.welcome, `restored the unsaved work, still marked unsaved (${JSON.stringify(st)})`)
  const grid = await page.evaluate(() => document.querySelector('.welcome') === null)
  check(grid, 'start screen closed after restoring')

  // ---- 6. Close prompt: "Don't save" closes and clears the recovery copy
  await app.evaluate(({ dialog }) => {
    globalThis.__asked = 0
    dialog.showMessageBoxSync = () => { globalThis.__asked++; return 1 }
  })
  await page.waitForTimeout(200)
  const closed = app.waitForEvent('close')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await closed
  check(!existsSync(join(userData, 'recovery.orbit')), "\"Don't save\" closed the app and removed the recovery copy")
  const w = settingsOnDisk().window
  check(w && w.width > 0 && w.height > 0, `window size remembered (${w.width}×${w.height})`)
}

// ---- 7. Close prompt: "Cancel" keeps the window open
{
  const { app, page } = await launch()
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.__orbit.getState().edit((p) => ({ ...p, name: 'Keep me' })))
  await page.waitForTimeout(200)
  await app.evaluate(({ dialog, BrowserWindow }) => {
    dialog.showMessageBoxSync = () => 2
    BrowserWindow.getAllWindows()[0].close()
  })
  await page.waitForTimeout(500)
  check((await state(page)).name === 'Keep me', 'Cancel keeps the window open with the work intact')
  await page.evaluate(() => window.__orbit.setState({ dirty: false }))
  await page.waitForTimeout(200)
  await app.close()
}

console.log('errors:', JSON.stringify(errors))
if (errors.length) process.exit(1)
