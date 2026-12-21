#!/usr/bin/env node
// Screenshots of the Godot web build's menus and fight screens, in a headless browser (no window appears), for
// judging the look: the Sect Hall's pages, How to play, the level-up cards, the pause and the results. They are
// written to tests/out/style/ (not committed) as godot-<screen>.png at 1280x720.
//   node tests/godot/style-shots.cjs              build the web export first, then take the screenshots
//   node tests/godot/style-shots.cjs --no-build   use the build made last
// Plays the browser game's test save (tests/saves/fix/now.json) from a fresh page; changes no file but the pictures.
const fs = require('fs'), path = require('path')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')

const OUT = path.join(REPO, 'tests', 'out', 'style')
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  if (!process.argv.includes('--no-build')) {
    const err = build()
    if (err) { console.log('FAIL the web build: ' + err); process.exit(1) }
  }
  fs.mkdirSync(OUT, { recursive: true })
  const { server, base } = await start(WEB, 0)
  const browser = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio'] })
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await context.newPage()
    const log = []
    page.on('console', m => log.push(m.text()))
    const save = fs.readFileSync(path.join(REPO, 'tests', 'saves', 'fix', 'now.json'), 'utf8')
    await page.addInitScript(v => {
      if (sessionStorage.getItem('shots.seeded')) return
      sessionStorage.setItem('shots.seeded', '1')
      localStorage.setItem('mistbound.survival.v1', v)
    }, save)
    await page.goto(base + '?probe')
    const wait = async (re, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (log.some(l => re.test(l))) return true; await sleep(100) } return false }
    if (!await wait(/^WEBREADY/, 60000)) throw new Error('the lobby did not take input')
    // The lobby's hero figure is drawn from its model once the model has been fetched and read (WEBSHOW first).
    if (!await wait(/^WEBSHOW first .*live=true/, 30000)) console.log('FAIL the hero model did not arrive in 30 s: the shots show the portrait')
    await sleep(800)
    const call = async c => { await page.evaluate(x => window.swornProbe(x), c); await sleep(500) }
    const shot = n => page.screenshot({ path: path.join(OUT, 'godot-' + n + '.png') })
    // A dialog that opens with the lobby (a rank notice) is closed first.
    await page.focus('canvas')
    await page.keyboard.press('Escape'); await sleep(300)
    for (const p of ['court', 'heroes', 'armory', 'tree', 'library', 'bounties', 'records', 'ranks', 'saves']) {
      await call('page:' + p)
      if (p === 'heroes') await sleep(700)  // the figure's ease-in when it moves to this page
      await shot('page-' + p)
    }
    // The Courtyard fits a 1280x720 window with no scrolling.
    await call('page:court'); await call('scroll')
    const sc = log.filter(l => /^WEBSCROLL page=court/.test(l)).pop() || ''
    const m = /content=(\d+) view=(\d+)/.exec(sc)
    if (!m) console.log('FAIL no WEBSCROLL line for the Courtyard')
    else console.log((+m[1] <= +m[2] ? 'PASS' : 'FAIL') + ' the Courtyard at 1280x720: ' + m[1] + ' px of page in ' + m[2] + ' px')
    // The chart zoomed in; the Courtyard on a Tribulation the stage has not opened (now.json opens 1 at most), and on
    // larger windows.
    await call('page:tree'); await call('press:+'); await call('press:+'); await shot('page-tree-zoom')
    await call('page:court')
    for (let i = 0; i < 11; i++) await page.keyboard.press('Minus')
    for (let i = 0; i < 2; i++) await page.keyboard.press('Equal')
    await sleep(400); await shot('court-tribulation-locked')
    for (let i = 0; i < 2; i++) await page.keyboard.press('Minus')
    for (const [w, h] of [[1600, 900], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h }); await sleep(1200); await shot('court-' + w)
    }
    await page.setViewportSize({ width: 1280, height: 720 }); await sleep(1200)
    await call('page:court'); await call('help'); await shot('dialog-help')
    await page.keyboard.press('Escape'); await sleep(300)
    await call('page:armory'); await call('press:Salvage'); await shot('dialog-salvage')
    await page.keyboard.press('Escape'); await sleep(300)
    await call('salvage_item'); await shot('dialog-salvage-item')
    await page.keyboard.press('Escape'); await sleep(300)
    await call('page:court'); await call('press:誓 Vows'); await shot('dialog-vows')
    await page.keyboard.press('Escape'); await sleep(300)
    await call('page:court')
    const from = log.length
    await page.keyboard.press('Enter')
    await sleep(2500)
    await shot('fight')
    // Walks in a circle to gather qi until the first level-up hand is up.
    const keys = ['KeyD', 'KeyS', 'KeyA', 'KeyW']
    const end = Date.now() + 90000
    for (let i = 0; Date.now() < end && !log.slice(from).some(l => /^WEBSTATE CHOOSING/.test(l)); i++) {
      const k = keys[i % 4]
      await page.keyboard.down(k); await sleep(700); await page.keyboard.up(k)
    }
    await sleep(400)
    await shot('cards')
    // Picks cards until the fight runs again, then pauses.
    for (let i = 0; i < 10; i++) {
      const at = log.length
      await page.keyboard.press('Digit1'); await sleep(500)
      const states = log.slice(at).filter(l => /^WEBSTATE/.test(l))
      if (states.length && /RUNNING/.test(states[states.length - 1])) break
    }
    await page.keyboard.press('Escape'); await sleep(600)
    await shot('pause')
    await call('result'); await sleep(400)
    await shot('result')
    console.log('STYLE SHOTS written to ' + OUT)
  } finally {
    await browser.close()
    server.close()
  }
}
main().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1) })
