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

// The no-scroll checks that failed; the script ends with exit code 1 when any did.
let failed = 0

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
    if (!await wait(/^WEBWARM/, 60000)) throw new Error('the world was not ready')
    // The lobby's hero figure is drawn from its model once the model has been fetched and read (WEBSHOW first).
    if (!await wait(/^WEBSHOW first .*live=true/, 30000)) console.log('FAIL the hero model did not arrive in 30 s: the shots show the portrait')
    await sleep(800)
    const call = async c => { await page.evaluate(x => window.swornProbe(x), c); await sleep(500) }
    const shot = n => page.screenshot({ path: path.join(OUT, 'godot-' + n + '.png') })
    // A dialog that opens with the lobby (a rank notice) is closed first.
    await page.focus('canvas')
    await page.keyboard.press('Escape'); await sleep(300)
    // A save may open a few (the chart, the ranks, the gear), one after another.
    for (let n = 0; n < 3; n++) {
      await call('dialog')
      if (!/ dialog=true /.test(log.filter(l => /^WEBCALL dialog /.test(l)).pop() || '')) break
      await page.keyboard.press('Escape'); await sleep(300)
    }
    for (const p of ['court', 'heroes', 'armory', 'tree', 'library', 'bounties', 'records', 'ranks', 'saves']) {
      await call('page:' + p)
      if (p === 'heroes') await sleep(700)  // the figure's ease-in when it moves to this page
      await shot('page-' + p)
    }
    // The Courtyard and the Meridian Chart fit a 1280x720 window with no scrolling.
    const fits = async (p, what) => {
      await call('page:' + p); await call('scroll')
      const sc = log.filter(l => new RegExp('^WEBSCROLL page=' + p + ' ').test(l)).pop() || ''
      const m = /content=(\d+) view=(\d+)/.exec(sc)
      if (!m) { failed++; console.log('FAIL no WEBSCROLL line for ' + what); return }
      if (+m[1] > +m[2]) failed++
      console.log((+m[1] <= +m[2] ? 'PASS' : 'FAIL') + ' ' + what + ' at 1280x720: ' + m[1] + ' px of page in ' + m[2] + ' px')
    }
    await fits('court', 'the Courtyard')
    await fits('tree', 'the Meridian Chart')
    // Tailwind II previously repeated the bonus as both a description and a stat line.
    await call('where:meridian:wind_b1_2')
    const point = log.filter(l => /^WEBWHERE meridian:wind_b1_2 /.test(l)).pop() || ''
    const target = point.match(/view=(\d+),(\d+) rect=(-?\d+),(-?\d+),(\d+),(\d+)/)
    if (!target) throw new Error('Tailwind II is missing from the chart')
    await page.mouse.click((+target[3] + target[5] / 2) * 1280 / target[1], (+target[4] + target[6] / 2) * 720 / target[2])
    await sleep(500)
    await shot('tailwind')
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
    // The Ascent's own mode: its looks and the checkpoint to start from.
    await call('page:court'); await call('press:登 Ascent'); await shot('dialog-ascent')
    await page.keyboard.press('Escape'); await sleep(300)
    await call('page:court')
    const from = log.length
    await page.keyboard.press('Enter')
    await sleep(2500)
    await shot('fight')
    // Use the checks-only probe so slow rendering cannot turn the card shot into another fight shot.
    // The master's health over the build bar, a stage event's banner, the hero hurt (tests build only).
    await call('master'); await sleep(1500); await shot('fight-master')
    await call('fx:pickups')
    await shot('pickups')
    await call('fx:level')
    const end = Date.now() + 15000
    while (Date.now() < end && !log.slice(from).some(l => /^WEBSTATE CHOOSING/.test(l))) await sleep(100)
    if (!log.slice(from).some(l => /^WEBSTATE CHOOSING/.test(l))) throw new Error('No level-up hand appeared')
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
    // The results as a full run would fill them (made-up numbers: web_probe.gd _as_if_ran).
    await call('fx:ran'); await call('result'); await sleep(400)
    await shot('result')
    await page.mouse.move(400, 500); await page.mouse.wheel(0, 900); await sleep(300)
    await page.mouse.move(900, 500); await page.mouse.wheel(0, 900); await sleep(500)
    await shot('result-low')
    await page.setViewportSize({ width: 844, height: 390 }); await sleep(1200); await shot('result-phone')
    await page.setViewportSize({ width: 1920, height: 1080 }); await sleep(1200); await shot('result-1920')
    await context.close()
    // The Courtyard with every vow sworn (eighteen tags, the four peak vows too), on an account at the highest rank:
    // it still fits.
    const many = JSON.parse(save)
    many.fame = 2000000
    many.vows.on = { iron: 2, silk: 2, thunder: 2, swift: 2, beggar: 2, twin: 2, bowl: 2, rain: 2, pond: 2, wrath: 2,
      incense: 2, blade: 2, hunted: 2, breath: 2, stars: 1, heart: 1, robe: 1, sealed: 1 }
    const c2 = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const p2 = await c2.newPage()
    const log2 = []
    p2.on('console', m => log2.push(m.text()))
    await p2.addInitScript(v => {
      if (sessionStorage.getItem('shots.seeded')) return
      sessionStorage.setItem('shots.seeded', '1')
      localStorage.setItem('mistbound.survival.v1', v)
    }, JSON.stringify(many))
    await p2.goto(base + '?probe')
    const end2 = Date.now() + 60000
    while (Date.now() < end2 && !log2.some(l => /^WEBREADY/.test(l))) await sleep(100)
    await p2.focus('canvas')
    for (let i = 0; i < 3; i++) { await p2.keyboard.press('Escape'); await sleep(300) }
    await p2.evaluate(() => window.swornProbe('page:court')); await sleep(500)
    await p2.evaluate(() => window.swornProbe('scroll')); await sleep(500)
    await p2.screenshot({ path: path.join(OUT, 'godot-court-many-vows.png') })
    const sc2 = log2.filter(l => /^WEBSCROLL page=court /.test(l)).pop() || ''
    const m2 = /content=(\d+) view=(\d+)/.exec(sc2)
    if (!m2 || +m2[1] > +m2[2]) failed++
    console.log((m2 && +m2[1] <= +m2[2] ? 'PASS' : 'FAIL') + ' the Courtyard with every vow sworn at 1280x720: ' +
      (m2 ? m2[1] + ' px of page in ' + m2[2] + ' px' : 'no WEBSCROLL line'))
    // The Meridian Chart's first prestige layer under way: every Blade point owned on the base chart, layer 1 done,
    // three points of layer 2 open. Shows the base chart's tab (its list of layers), the Prestige tab (Blade's layer
    // drawn alone) and a sealed branch on it; both tabs still fit.
    const chart = JSON.parse(fs.readFileSync(path.join(REPO, 'godot', 'data', 'account', 'chart.json'), 'utf8'))
    const pre = JSON.parse(save)
    pre.tree = chart.nodes.filter(n => n.branch === 0).map(n => n.id)
    pre.prestige = { blade: { done: 1, cur: ['blade_p1', 'blade_p2', 'blade_p3'] } }
    pre.jade = 2000000
    pre.chartRefund = 0  // the points are the port's chart's: no refund of an old chart
    pre.v = 5  // and of today's chart (version 5): the step 4->5 would pay back and clear an older port save's
    const c3 = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const p3 = await c3.newPage()
    const log3 = []
    p3.on('console', m => log3.push(m.text()))
    await p3.addInitScript(v => {
      if (sessionStorage.getItem('shots.seeded')) return
      sessionStorage.setItem('shots.seeded', '1')
      localStorage.setItem('mistbound.survival.v1', v)
    }, JSON.stringify(pre))
    await p3.goto(base + '?probe')
    const end3 = Date.now() + 60000
    while (Date.now() < end3 && !log3.some(l => /^WEBREADY/.test(l))) await sleep(100)
    await p3.focus('canvas')
    for (let i = 0; i < 3; i++) { await p3.keyboard.press('Escape'); await sleep(300) }
    const call3 = async c => { await p3.evaluate(x => window.swornProbe(x), c); await sleep(500) }
    const fits3 = async what => {
      await call3('scroll')
      const sc3 = log3.filter(l => /^WEBSCROLL page=tree /.test(l)).pop() || ''
      const m3 = /content=(\d+) view=(\d+)/.exec(sc3)
      if (!m3 || +m3[1] > +m3[2]) failed++
      console.log((m3 && +m3[1] <= +m3[2] ? 'PASS' : 'FAIL') + ' ' + what + ' at 1280x720: ' +
        (m3 ? m3[1] + ' px of page in ' + m3[2] + ' px' : 'no WEBSCROLL line'))
    }
    await call3('page:tree'); await p3.screenshot({ path: path.join(OUT, 'godot-page-tree-owned.png') })
    await fits3('the Meridian Chart with a branch all owned')
    await call3('press:Prestige'); await p3.screenshot({ path: path.join(OUT, 'godot-page-tree-prestige.png') })
    await fits3('the Prestige tab')
    await call3('press:福 Fortune'); await p3.screenshot({ path: path.join(OUT, 'godot-page-tree-prestige-sealed.png') })
    await fits3('the Prestige tab on a sealed branch')
    await c3.close()
    console.log('STYLE SHOTS written to ' + OUT)
    if (failed) { console.log('STYLE SHOTS FAILED: ' + failed + ' check(s)'); process.exitCode = 1 }
  } finally {
    await browser.close()
    server.close()
  }
}
main().catch(e => { console.log('FAIL ' + (e && e.stack || e)); process.exit(1) })
