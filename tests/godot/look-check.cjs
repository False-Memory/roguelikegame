#!/usr/bin/env node
// The fight's 3D look in the Godot web build, in a headless browser (no window appears): a picture of every stage,
// then the busiest fight the game makes (220 foes and the stage's master at once) with its frame times measured
// in the page. Pictures go to tests/out/style/ as godot-look-*.png (not committed).
//   node tests/godot/look-check.cjs              build the web export first
//   node tests/godot/look-check.cjs --no-build   use the build made last
//   LOOK_S=20 node tests/godot/look-check.cjs    measure the crowd for 20 s (default 15)
// Uses the probe's look commands (godot/view/web_probe.gd: look:<stage>, crowd:<n>, master, masters, rival:<hero>,
// volley).
// Prints INFO lines and LOOK CHECK PASSED, or the reasons and LOOK CHECK FAILED. It fails on a script error in the
// page or a master or rival drawn without its model, not on a slow frame: the frame numbers depend on this computer
// and are reported, not judged.
const fs = require('fs'), path = require('path')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')

const OUT = path.join(REPO, 'tests', 'out', 'style')
const LOOK_S = Number(process.env.LOOK_S || 15)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const quant = (ft, f) => ft.length ? ft[Math.min(ft.length - 1, Math.floor(f * ft.length))].toFixed(1) : 'NaN'

async function main() {
  if (!process.argv.includes('--no-build')) {
    const err = build()
    if (err) { console.log('FAIL the web build: ' + err); console.log('LOOK CHECK FAILED'); process.exit(1) }
  }
  fs.mkdirSync(OUT, { recursive: true })
  const { server, base } = await start(WEB, 0)
  const browser = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio'] })
  const bad = []
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await context.newPage()
    const log = []
    page.on('console', m => { log.push(m.text()); if (/SCRIPT ERROR|^ERROR|USER ERROR/.test(m.text())) bad.push(m.text()) })
    page.on('pageerror', e => bad.push('page error: ' + e.message))
    await page.goto(base + '?probe')
    const wait = async (re, ms, from = 0) => {
      const end = Date.now() + ms
      while (Date.now() < end) { if (log.slice(from).some(l => re.test(l))) return true; await sleep(100) }
      return false
    }
    if (!await wait(/^WEBREADY/, 90000)) throw new Error('the lobby did not take input')
    if (!await wait(/^WEBWARM/, 90000)) throw new Error('the world was not ready')
    await page.focus('canvas')
    await page.keyboard.press('Escape'); await sleep(300)
    const call = async c => { await page.evaluate(x => window.swornProbe(x), c); await sleep(300) }
    const shot = n => page.screenshot({ path: path.join(OUT, 'godot-look-' + n + '.png') })
    // Keeps the fight running: a level-up hand is answered with its first card.
    const pick = async () => {
      const states = log.filter(l => /^WEBSTATE/.test(l))
      if (states.length && /CHOOSING/.test(states[states.length - 1])) { await page.keyboard.press('Digit1'); await sleep(200) }
    }
    // The lobby loads the first hero's model; the fight copies it from there.
    const modelBy = Date.now() + 60000
    while (Date.now() < modelBy) {
      const n = log.length
      await call('show')
      if (log.slice(n).some(l => /^WEBSHOW .*live=true/.test(l))) break
      await sleep(1000)
    }
    for (let s = 0; s < 6; s++) {
      await call('look:' + s)
      await sleep(2500)
      await pick()
      await shot('stage' + (s + 1))
      const n = log.length
      await call('figure')
      const fig = log.slice(n).find(l => /^WEBFIGURE/.test(l))
      console.log('INFO look-check stage ' + (s + 1) + ' ' + (fig || 'WEBFIGURE none'))
      if (fig && /model=-/.test(fig)) bad.push('stage ' + (s + 1) + ': the hero is drawn without its model')
    }
    // The busiest fight: stage 1, 220 foes walking in, the master called.
    await call('look:0')
    await sleep(1000)
    // Every look of shot fanned out from the hero, and the status marks on four foes, close up.
    await call('crowd:12')
    await sleep(2000)
    await pick()
    await call('lookset:zoom=0.6')
    await call('volley')
    await shot('shots')
    await call('lookset:zoom=1')
    await call('crowd:220')
    await call('master')
    const settle = Date.now() + 6000
    while (Date.now() < settle) { await pick(); await sleep(250) }
    await shot('crowd')
    // Close up (a third of the distance), for judging the foes' models by eye.
    await call('lookset:zoom=0.33')
    await sleep(700)
    await shot('crowd-near')
    await call('lookset:zoom=1')
    await page.evaluate(() => { window.__ft = []; let last = performance.now(); const f = t => { window.__ft.push(t - last); last = t; if (window.__ft.length < 100000) requestAnimationFrame(f) }; requestAnimationFrame(f) })
    const from = log.length
    const end = Date.now() + LOOK_S * 1000
    const keys = ['KeyD', 'KeyS', 'KeyA', 'KeyW']
    for (let i = 0; Date.now() < end; i++) {
      await pick()
      const k = keys[i % 4]
      await page.keyboard.down(k); await sleep(600); await page.keyboard.up(k)
    }
    const ft = (await page.evaluate(() => window.__ft)).slice(5).sort((a, b) => a - b)
    await shot('crowd-late')
    const stats = log.slice(from).filter(l => /^WEB(STAT|PROF) /.test(l))
    // The master's model (masters come from the web host's bosses/ folder) and a rival, close up.
    let master = ''
    const masterBy = Date.now() + 30000
    while (Date.now() < masterBy) {
      await pick()
      const n = log.length
      await call('masters')
      master = log.slice(n).find(l => /^WEBMASTER/.test(l)) || ''
      if (/shown=[1-9]/.test(master) || /loading=0/.test(master) && /failed=[1-9]/.test(master)) break
      await sleep(1000)
    }
    if (!/shown=[1-9]/.test(master)) bad.push('the master is drawn without its model: ' + (master || 'WEBMASTER none'))
    await call('rival:2')
    await call('lookset:zoom=0.5')
    // Taken when no card hand is open (a crowd this size drops chests and levels the hero quickly).
    await sleep(1500)
    for (let i = 0; i < 40; i++) {
      await pick(); await sleep(150)
      const states = log.filter(l => /^WEBSTATE/.test(l))
      if (/RUNNING/.test(states[states.length - 1] || '')) break
    }
    await shot('master')
    {
      const n = log.length
      await call('masters')
      master = log.slice(n).find(l => /^WEBMASTER/.test(l)) || 'WEBMASTER none'
      console.log('INFO look-check ' + master)
      if (!/rivals_came=[1-9]/.test(master)) bad.push('the rival is drawn without its hero model: ' + master)
    }
    for (const l of stats) console.log('INFO look-check ' + l)
    const avg = ft.length ? (ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(2) : 'NaN'
    console.log(`INFO look-check crowd raf_frames=${ft.length} frame_avg_ms=${avg} frame_p50_ms=${quant(ft, 0.5)} frame_p95_ms=${quant(ft, 0.95)} frame_p99_ms=${quant(ft, 0.99)} frame_max_ms=${quant(ft, 1)} over_20ms=${ft.filter(t => t > 20).length}`)
    const slow = log.filter(l => /^WEBSLOW/.test(l))
    if (slow.length) console.log('INFO look-check slow frames: ' + slow.slice(0, 10).join(' | '))
    await context.close()
  } catch (e) {
    bad.push(String(e && e.stack || e))
  } finally {
    await browser.close()
    server.close()
  }
  for (const b of bad) console.log('FAIL ' + b)
  console.log(bad.length ? 'LOOK CHECK FAILED' : 'LOOK CHECK PASSED')
  process.exit(bad.length ? 1 : 0)
}

main()
