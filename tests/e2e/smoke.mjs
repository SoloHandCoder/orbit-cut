// End-to-end smoke test: launches the built app, builds a small scene, exports an MP4.
// Usage: npm run build && xvfb-run -a node tests/e2e/smoke.mjs <image1> <image2> <outDir> [audio.mp3]
// Without a GPU (CI/containers) set SOFTWARE_GL=1.
import { createRequire } from 'module'
import { execSync } from 'child_process'
const req = createRequire(import.meta.url)
let pw
try { pw = req('playwright') } catch { pw = req(execSync('npm root -g').toString().trim() + '/playwright') }
const electron = pw._electron
import { mkdtempSync, readFileSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

const [img1, img2, outDir, audioFile] = process.argv.slice(2)
const shot = (page, name) => page.screenshot({ path: join(outDir, `${name}.png`) })
const toDataUrl = (p) => `data:image/png;base64,${readFileSync(p).toString('base64')}`

// APP_EXE=path/to/packaged/app tests the packaged build instead of out/.
const exe = process.env.APP_EXE ? resolve(process.env.APP_EXE) : req(resolve('node_modules/electron'))
// A throwaway settings folder with the start screen off, so the test starts in the editor.
const userData = mkdtempSync(join(tmpdir(), 'orbit-e2e-'))
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ showWelcome: false }))
const app = await electron.launch({ env: { ...process.env, ORBIT_USER_DATA: userData }, executablePath: exe, args: [...(process.env.APP_EXE ? [] : [resolve('out/main/index.js')]), '--no-sandbox', ...(process.env.SOFTWARE_GL ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : [])], cwd: resolve('.') })
const page = await app.firstWindow()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
await page.setViewportSize({ width: 1500, height: 920 }).catch(() => {})
await page.waitForSelector('.toolbar')
await page.waitForTimeout(800)
await shot(page, '01-start')

// Import two images as panels
await page.evaluate(async ([a, b]) => {
  await window.__orbit.getState().addImages([{ name: 'Pattern', dataUrl: a }, { name: 'Fractal', dataUrl: b }])
}, [toDataUrl(img1), toDataUrl(img2)])
await page.waitForTimeout(500)

// Animate: transitions on both images, camera move, spin behavior
await page.evaluate(() => {
  const s = window.__orbit.getState()
  const [, img1, img2] = s.project.objects
  s.set({ selectedId: img1.id, time: 0 })
  s.applyTransition('flyInLeft', 1)
  s.set({ selectedId: img2.id, time: 0.5 })
  s.applyTransition('dropIn', 1)
  s.set({ time: 3 })
  s.applyTransition('spinOut', 1)
  const cam = s.project.objects[0]
  s.set({ selectedId: cam.id, time: 4 })
  window.__orbit.getState().setProp(cam.id, 'px', 3)
  window.__orbit.getState().setProp(cam.id, 'pz', 6)
  window.__orbit.getState().set({ selectedId: img1.id, time: 1.5 })
})
await page.click('.tabs >> text=Transitions')
await page.waitForTimeout(200)
await shot(page, '02a-transitions')
await page.click('.tabs >> text=Motion')
await page.click('.tile >> text=Spin forever')
await page.waitForTimeout(400)
await shot(page, '02b-motion')
await page.click('.tabs >> text=Properties')
await page.waitForTimeout(200)
await shot(page, '02-scene')

// Text with a typing effect
await page.click('.toolbar >> text=Text')
await page.fill('.text-input', 'Orbit Cut\nmade in 3D')
await page.evaluate(() => {
  const s = window.__orbit.getState()
  const id = s.selectedId
  s.updateText(id, { outlineWidth: 6, outlineColor: '#1a1240' })
  s.setProp(id, 'py', 1.9)
  s.set({ time: 0.2 })
  window.__orbit.getState().applyTransition('typeOn', 1.5)
  window.__orbit.getState().set({ time: 1.0 })
})
await page.waitForTimeout(400)
await shot(page, '02c-text-typing')
const textState = await page.evaluate(() => {
  const s = window.__orbit.getState()
  const o = s.project.objects.find((x) => x.kind === 'text')
  return { name: o.name, reveal: o.tracks.reveal?.length }
})
console.log('text object:', JSON.stringify(textState))

// Audio
if (audioFile) {
  await page.evaluate(async (dataUrl) => {
    await window.__orbit.getState().addSounds([{ name: 'beat', dataUrl }])
  }, `data:audio/mpeg;base64,${readFileSync(audioFile).toString('base64')}`)
  await page.waitForTimeout(800)
  await page.evaluate(() => {
    const s = window.__orbit.getState()
    s.updateClip(s.project.clips[0].id, { fadeIn: 0.5, fadeOut: 1, volume: 0.8 })
  })
  await page.waitForTimeout(300)
  await shot(page, '02d-audio')
  // play for a moment: time must advance from the audio clock
  await page.evaluate(() => window.__orbit.getState().set({ time: 0, playing: true }))
  await page.waitForTimeout(1200)
  const played = await page.evaluate(() => { const s = window.__orbit.getState(); s.set({ playing: false }); return s.time })
  console.log('time after 1.2s of playback:', played.toFixed(2))
  if (!(played > 0.6 && played < 2)) throw new Error('playback clock did not advance')
  await page.evaluate(() => window.__orbit.getState().set({ selectedClipId: null, time: 1.5 }))
}

// Open a speed curve: click the first segment
await page.locator('.segment').first().click()
await page.waitForTimeout(200)
await page.click('.preset >> text=Overshoot')
await page.waitForTimeout(200)
await shot(page, '03-curve')

// Camera view
await page.click('.toolbar >> text=Camera')
await page.waitForTimeout(400)
await shot(page, '04-camera-view')

// Scripting window (for the first image, which has a Spin block)
await page.evaluate(() => { const s = window.__orbit.getState(); s.set({ selectedId: s.project.objects[1].id }) })
const [sw] = await Promise.all([app.waitForEvent('window'), page.click('.toolbar >> text=Scripting')])
sw.on('pageerror', (e) => errors.push('scripting: ' + String(e)))
await sw.setViewportSize({ width: 1200, height: 760 }).catch(() => {})
await sw.waitForSelector('.gnode', { timeout: 15000 })
await sw.waitForTimeout(600)
await shot(sw, '05-scripting')
// add a Wave block and a Float preset (its own script)
await sw.fill('.palette-search', 'Wave')
await sw.click('.palette-item.block >> text="Wave"')
await sw.fill('.palette-search', '')
await sw.waitForTimeout(300)
// change the Spin script's speed to 2× and check the main window got it
await sw.click('.script-row >> text=spin forever')
await sw.waitForTimeout(400)
const speed = sw.locator('.gnode', { hasText: 'Start motion' }).locator('input[aria-label="Speed"]')
await speed.fill('2')
await speed.press('Enter')
await sw.waitForTimeout(300)
const synced = await page.evaluate(() => {
  const s = window.__orbit.getState()
  const all = s.project.scripts.flatMap((x) => x.nodes)
  return { scripts: s.project.scripts.map((x) => x.name), types: all.map((n) => n.type), speed: all.find((n) => n.type === 'startMotion')?.data.speed }
})
console.log('synced to main window:', JSON.stringify(synced))
if (synced.speed !== 2 || !synced.types.includes('sin')) throw new Error('scripting window did not sync')
// clicking an object in the scripting window selects it in the editor
await sw.click('.sw-objects >> text=Fractal')
await sw.waitForTimeout(300)
const sel = await page.evaluate(() => { const s = window.__orbit.getState(); return s.project.objects.find((o) => o.id === s.selectedId)?.name })
console.log('selected in main after clicking in scripting window:', sel)
if (sel !== 'Fractal') throw new Error('selection did not sync')
await shot(sw, '05b-scripting-edited')
await sw.close()

// Export (stub the save dialog in the main process)
const outFile = join(outDir, 'export.mp4')
await app.evaluate(({ dialog }, file) => {
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
}, outFile)
await page.evaluate(() => window.__orbit.getState().edit((p) => ({ ...p, duration: 4 })))
await page.click('.toolbar >> text=Export')
await page.click('.modal >> text=720p')
await page.waitForTimeout(200)
await shot(page, '06-export-dialog')
const t0 = Date.now()
await page.click('.modal >> text=Export…')
await page.waitForSelector('text=Exported in', { timeout: 180000 })
console.log(`export took ${((Date.now() - t0) / 1000).toFixed(1)}s`)
const info = (() => { try { execSync(`"${req(resolve('node_modules/ffmpeg-static'))}" -hide_banner -i "${outFile}"`, { stdio: 'pipe' }) } catch (e) { return String(e.stderr) } return '' })()
console.log('export streams:', info.split('\n').filter((l) => /Stream|Duration/.test(l)).map((l) => l.trim()).join(' | '))
if (audioFile && !/Audio: aac/.test(info)) throw new Error('export has no audio track')
await shot(page, '07-export-done')
console.log('errors:', JSON.stringify(errors, null, 1))
// Mark the project clean so closing doesn't stop at the "Save changes?" prompt.
await page.evaluate(() => window.__orbit.setState({ dirty: false }))
await page.waitForTimeout(200)
await app.close()
