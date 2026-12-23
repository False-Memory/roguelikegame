#!/usr/bin/env node
// The Godot web build in a headless browser (no window appears): build it, serve it on this computer, load it,
// and check that the lobby comes up, a fight starts by key and plays by scripted keys for PLAY_S seconds, the run is
// banked into the preview save key while the browser game's key mistbound.survival.v1 stays exactly as it was, a
// reload plays from the preview key, and with the cloud-only flags set (this build's and the browser game's; no
// sign-in on this server) the build still keeps its working copy under its own key only and touches neither flag. A fight
// asked for the moment the lobby opens starts once the world's shaders are compiled, and compiles none itself. Prints INFO lines with the frame
// time and the fight's step time measured in the browser, and WEB CHECK PASSED (exit 0) or WEB CHECK FAILED.
//   node tests/godot/web-check.cjs              build, then check
//   node tests/godot/web-check.cjs --no-build   check the build made last
//   PLAY_S=60 node tests/godot/web-check.cjs    play longer (default 30 s)
//   TEST_BROWSER=chrome ...                     the browser (tests/lib/browser.cjs; Edge by default on Windows)
//   WEB_CHECK_GPU=0 ...                         software WebGL (SwiftShader) instead of the default headless GPU path
// Needs tests/node_modules (playwright-core, tests/README.md). Not part of tests/all.cjs: it checks the Godot build,
// not the JavaScript game, and it makes the web export first.
const fs = require('fs'), path = require('path')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')

const KEY = 'sworntotheend.account.v1', JS_KEY = 'mistbound.survival.v1', CLOUD = 'sworntotheend.cloud.only.v1', JS_CLOUD = 'mistbound.cloud.only.v1'
const PLAY_S = +(process.env.PLAY_S || 30)
const failures = []
const fail = why => { failures.push(why); console.log('FAIL ' + why) }
const sleep = ms => new Promise(r => setTimeout(r, ms))

// A page of the build with its console collected. init runs before the page's own scripts on its first load only.
async function open(browser, base, init) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const page = await context.newPage()
  const log = [], music = [], heroes = []
  page.on('console', m => log.push({ type: m.type(), text: m.text() }))
  page.on('response', r => {
    if (r.url().includes('/music/')) music.push(r.status() + ' ' + r.url().split('/music/')[1])
    if (r.url().includes('/heroes/')) heroes.push(r.status() + ' ' + r.url().split('/heroes/')[1])
  })
  page.on('pageerror', e => log.push({ type: 'error', text: 'pageerror: ' + e.message }))
  await page.addInitScript(v => {
    if (sessionStorage.getItem('webcheck.seeded')) return
    sessionStorage.setItem('webcheck.seeded', '1')
    for (const [a, b] of Object.entries(JSON.parse(v))) localStorage.setItem(a, b)
  }, JSON.stringify(init || {}))
  const t0 = Date.now()
  await page.goto(base + '?probe')
  return { context, page, log, music, heroes, t0 }
}

// Waits until a console line matches re (searching from line `from`); returns its index or -1.
async function waitLine(p, re, ms, from = 0) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const i = p.log.findIndex((m, j) => j >= from && re.test(m.text))
    if (i >= 0) return i
    await sleep(100)
  }
  return -1
}

// A notice that opens with the lobby ("The Meridian Chart has changed", for a save the chart's rebuild touched) is
// read, then closed; a save may open a few, one after another (the welcome, the chart, the ranks, the gear, the heroes).
async function closeNotice(p) {
  for (let n = 0; n < 6; n++) {
    const a = p.log.length
    await p.page.evaluate(() => window.swornProbe('dialog'))
    const j = await waitLine(p, /^WEBCALL dialog /, 3000, a)
    if (j < 0 || !/ dialog=true /.test(p.log[j].text)) return
    console.log('INFO web-check lobby_notice ' + p.log[j].text)
    await p.page.focus('canvas'); await p.page.keyboard.press('Escape'); await sleep(300)
  }
}

const storage = p => p.page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))

// rAF frame times in the page for ms milliseconds, sorted (the first 5 dropped).
async function frameTimes(p, ms) {
  return (await p.page.evaluate(ms => new Promise(done => {
    const ft = []; let last = performance.now(); const end = last + ms
    const f = t => { ft.push(t - last); last = t; if (t < end) requestAnimationFrame(f); else done(ft) }
    requestAnimationFrame(f)
  }), ms)).slice(5).sort((a, b) => a - b)
}
const quant = (ft, f) => ft.length ? ft[Math.min(ft.length - 1, Math.floor(f * ft.length))].toFixed(1) : 'NaN'
const frameLine = ft => `raf_frames=${ft.length} frame_avg_ms=${ft.length ? (ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(2) : 'NaN'} frame_p50_ms=${quant(ft, 0.5)} frame_p95_ms=${quant(ft, 0.95)} frame_p99_ms=${quant(ft, 0.99)} frame_max_ms=${quant(ft, 1)}`

// The lobby's hero figure (HeroShowcase): its model fetched from heroes/ beside the page (not in the download),
// drawn on the Courtyard and turning on the Wanderers page at a steady frame rate, and turned by a mouse drag.
async function lobbyFigure(p) {
  const shown = await waitLine(p, /^WEBSHOW first/, 30000)
  if (shown < 0) { fail('the lobby\'s hero figure was not drawn from its model in 30 s (heroes fetched: ' + (p.heroes.join(', ') || 'none') + ')'); return }
  console.log('INFO web-check ' + p.log[shown].text)
  console.log('INFO web-check heroes_fetched=' + p.heroes.join(', '))
  if (!p.heroes.some(h => /^200 .*\.glb/.test(h))) fail('no hero model was fetched from heroes/')
  for (const m of p.log) if (/^WEBSLOW/.test(m.text)) console.log('INFO web-check lobby ' + m.text)
  const court = await frameTimes(p, 4000)
  console.log('INFO web-check lobby_court ' + frameLine(court))
  await p.page.evaluate(() => window.swornProbe('page:heroes'))
  await sleep(300)
  const s0 = p.log.length
  const spin = await frameTimes(p, 5000)
  console.log('INFO web-check lobby_heroes_spinning ' + frameLine(spin))
  for (const m of p.log.slice(s0)) if (/^WEBSLOW/.test(m.text)) console.log('INFO web-check lobby_heroes ' + m.text)
  if (+quant(spin, 0.5) > 20) fail('the turning figure does not hold 60 fps (median frame ' + quant(spin, 0.5) + ' ms)')
  // A mouse drag across the figure turns it.
  const w0 = p.log.length
  await p.page.evaluate(() => window.swornProbe('where:figure'))
  const wi = await waitLine(p, /^WEBWHERE figure/, 3000, w0)
  const rect = wi >= 0 ? (p.log[wi].text.match(/rect=(-?\d+),(-?\d+),(\d+),(\d+)/) || null) : null
  if (!rect) { fail('the figure has no place to drag: ' + (wi >= 0 ? p.log[wi].text : 'no WEBWHERE')); return }
  const box = await p.page.locator('canvas').boundingBox()
  const view = p.log[wi].text.match(/view=(\d+),(\d+)/)
  const k = box.width / +view[1]
  const cx = box.x + (+rect[1] + +rect[3] / 2) * k, cy = box.y + (+rect[2] + +rect[4] / 2) * k
  const yawOf = async () => { const a = p.log.length; await p.page.evaluate(() => window.swornProbe('show')); const j = await waitLine(p, /^WEBSHOW kind/, 3000, a); return j < 0 ? NaN : +(p.log[j].text.match(/yaw=(-?[0-9.]+)/) || [0, NaN])[1] }
  await p.page.mouse.move(cx, cy)
  await p.page.mouse.down()
  const y0 = await yawOf()
  for (let i = 1; i <= 8; i++) { await p.page.mouse.move(cx + i * 10, cy); await sleep(16) }
  const y1 = await yawOf()
  await p.page.mouse.up()
  console.log(`INFO web-check figure_drag yaw_before=${y0} yaw_after=${y1}`)
  if (!(y1 > y0 + 0.3)) fail('a mouse drag on the figure did not turn it (' + y0 + ' to ' + y1 + ')')
  const last = await (async () => { const a = p.log.length; await p.page.evaluate(() => window.swornProbe('show')); const j = await waitLine(p, /^WEBSHOW kind/, 3000, a); return j < 0 ? '' : p.log[j].text })()
  console.log('INFO web-check ' + last)
  await p.page.evaluate(() => window.swornProbe('page:court'))
  await sleep(300)
  // Another hero chosen: its model is fetched and made a step a frame while the lobby keeps drawing (the frames
  // while it comes), then the first hero again.
  const tapHero = async i => {
    const a = p.log.length
    await p.page.evaluate(n => window.swornProbe('where:hero:' + n), i)
    const j = await waitLine(p, new RegExp('^WEBWHERE hero:' + i + ' '), 3000, a)
    const r = j >= 0 ? (p.log[j].text.match(/rect=(-?\d+),(-?\d+),(\d+),(\d+)/) || null) : null
    if (r) await p.page.mouse.click(box.x + (+r[1] + +r[3] / 2) * k, box.y + (+r[2] + +r[4] / 2) * k)
    return !!r
  }
  if (!await tapHero(1)) { fail('the Courtyard has no tile for the second hero'); return }
  const arriving = await frameTimes(p, 5000)
  console.log('INFO web-check lobby_new_hero ' + frameLine(arriving))
  const next = await (async () => { const a = p.log.length; await p.page.evaluate(() => window.swornProbe('show')); const j = await waitLine(p, /^WEBSHOW kind/, 3000, a); return j < 0 ? '' : p.log[j].text })()
  console.log('INFO web-check ' + next)
  if (!/live=true hero=1 /.test(next)) fail('the second hero\'s model was not shown within 5 s: ' + next)
  await tapHero(0)
  await sleep(300)
}

// Plays: holds direction keys in turn, presses 1 for every card and Space now and then.
async function play(p, seconds) {
  const dirs = [['KeyD'], ['KeyD', 'KeyS'], ['KeyS'], ['KeyA', 'KeyS'], ['KeyA'], ['KeyA', 'KeyW'], ['KeyW'], ['KeyD', 'KeyW']]
  const end = Date.now() + seconds * 1000
  let i = 0
  while (Date.now() < end) {
    const d = dirs[i++ % dirs.length]
    for (const k of d) await p.page.keyboard.down(k)
    for (let t = 0; t < 3; t++) { await sleep(250); await p.page.keyboard.press('Digit1') }
    if (i % 4 === 0) await p.page.keyboard.press('Space')
    for (const k of d) await p.page.keyboard.up(k)
  }
}

function errorsIn(p) {
  return p.log.filter(m => m.type === 'error' || /SCRIPT ERROR|^ERROR|Parse Error|Failed to load/.test(m.text))
    .map(m => m.text.split('\n')[0])
}

// A fight asked for the moment the lobby takes input: it waits for the rest of the world's shaders behind the
// "Preparing the world" screen, starts by itself, and compiles no shader of its own while it runs.
const PROGRAMS = 200          // GL programs linked up to a fight's first seconds (146 when this was written, 360 before)
async function earlyFight(browser, base, jsSave) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  await context.addInitScript(() => {
    window.__links = 0
    const link = WebGL2RenderingContext.prototype.linkProgram
    WebGL2RenderingContext.prototype.linkProgram = function (x) { window.__links++; return link.call(this, x) }
    // The count at the moment the fight begins, before its first frame is drawn.
    const say = console.log
    console.log = function (...a) { if (window.__atStart === undefined && /^WEBSTATE RUNNING/.test(String(a[0]))) window.__atStart = window.__links; return say.apply(this, a) }
  })
  await context.addInitScript(v => localStorage.setItem('mistbound.survival.v1', v), jsSave)
  const page = await context.newPage()
  const e = { page, log: [] }
  page.on('console', m => e.log.push({ type: m.type(), text: m.text() }))
  page.on('pageerror', x => e.log.push({ type: 'error', text: 'pageerror: ' + x.message }))
  await page.goto(base + '?probe')
  const links = () => page.evaluate(() => window.__links)
  if ((await waitLine(e, /^WEBREADY/, 60000)) < 0) { fail('early fight: the lobby did not take input in 60 s'); await context.close(); return }
  const lobby = await links(), t0 = Date.now()
  await page.evaluate(() => window.swornProbe('look:0'))
  const run = await waitLine(e, /^WEBSTATE (RUNNING|CHOOSING)/, 60000)
  if (run < 0) fail('early fight: it did not start in 60 s')
  else {
    const waited = Date.now() - t0, before = await page.evaluate(() => window.__atStart)
    const warm = e.log.findIndex(m => /^WEBWARM/.test(m.text))
    // WEBWARM and the fight's WEBSTATE are printed in the same frame, in either order.
    if (warm < 0 && (await waitLine(e, /^WEBWARM/, 2000)) < 0) fail('early fight: it started before the world\'s shaders were ready')
    const ft = await frameTimes(e, 6000)
    const after = await links()
    console.log(`INFO web-check early_fight wait_ms=${waited} programs_lobby=${lobby} programs_start=${before} programs_after=${after} ${frameLine(ft)}`)
    if (before === undefined) fail('early fight: the start of the fight was not seen')
    if (after > before) fail(`early fight: ${after - before} shader programs were compiled during the fight`)
    if (after > PROGRAMS) fail(`${after} shader programs, at most ${PROGRAMS}: see FxShader`)
    if (lobby * 2 > after) fail(`${lobby} of ${after} shader programs were compiled before the lobby took input`)
  }
  const errs = errorsIn(e)
  if (errs.length) fail('errors in the console (early fight): ' + errs.slice(0, 5).join(' | '))
  await context.close()
}

async function main() {
  if (!process.argv.includes('--no-build')) {
    const t = Date.now()
    const err = build()
    if (err) { console.log('FAIL the web build: ' + err); console.log('WEB CHECK FAILED'); process.exit(1) }
    console.log('INFO web-check build_s=' + ((Date.now() - t) / 1000).toFixed(1))
  }
  const { server, base } = await start(WEB, 0)
  const gpu = process.env.WEB_CHECK_GPU !== '0'
  const browser = await launch({ args: gpu ? ['--ignore-gpu-blocklist', '--mute-audio'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--mute-audio'] })
  try {
    const jsSave = fs.readFileSync(path.join(REPO, 'tests', 'saves', 'fix', 'now.json'), 'utf8')
    const jsRuns = JSON.parse(jsSave).totals.runs
    // 1. The browser game's save is there: read, played, never written.
    const p = await open(browser, base, { [JS_KEY]: jsSave })
    let i = await waitLine(p, /^WEBPROBE ready/, 60000)
    if (i < 0) { fail('the game did not start in 60 s'); return }
    const loadMs = Date.now() - p.t0
    console.log('INFO web-check ' + p.log[i].text)
    if (/=no\b/.test(p.log[i].text)) fail('a character the game uses has no font in the web build')
    if ((await waitLine(p, /^SAVE .* read as ok/, 5000)) < 0) fail('the save was not read as ok')
    if ((await waitLine(p, /^SAVE the browser game's save was read/, 1000)) < 0) fail('the browser game\'s save was not the one read')
    if ((await waitLine(p, /^WEBSTATE MENU/, 5000)) < 0) fail('the lobby did not come up')
    // The lobby takes input first; the world's shaders are compiled behind it afterwards (WEBWARM).
    if ((await waitLine(p, /^WEBREADY/, 60000)) < 0) fail('the lobby did not take input in 60 s')
    const readyMs = Date.now() - p.t0
    await closeNotice(p)
    const warm = await waitLine(p, /^WEBWARM/, 60000)
    if (warm < 0) fail('the world\'s warm-up behind the lobby was not done in 60 s')
    else {
      console.log(`INFO web-check world_ready_ms=${Date.now() - p.t0}`)
      if (warm < p.log.findIndex(m => /^WEBREADY/.test(m.text))) fail('the lobby took input only after the world\'s warm-up')
    }
    const gl = await p.page.evaluate(() => {
      const c = document.createElement('canvas').getContext('webgl2'); if (!c) return 'no webgl2'
      const x = c.getExtension('WEBGL_debug_renderer_info'); return x ? c.getParameter(x.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER)
    })
    const ver = browser.version()
    console.log(`INFO web-check browser=${ver} gl="${gl}" load_to_lobby_ms=${loadMs} lobby_input_ms=${readyMs}`)
    // The download: what the page loads before the game starts (the models and the music are fetched later).
    const sizes = ['index.html', 'index.js', 'index.wasm', 'index.pck'].map(f => [f, fs.existsSync(path.join(WEB, f)) ? fs.statSync(path.join(WEB, f)).size : 0])
    console.log('INFO web-check download ' + sizes.map(([f, n]) => f + '=' + n).join(' ') + ' total=' + sizes.reduce((a, [, n]) => a + n, 0))
    await lobbyFigure(p)
    await p.page.focus('canvas')
    await p.page.keyboard.press('Enter')
    const run = await waitLine(p, /^WEBSTATE (RUNNING|CHOOSING)/, 10000)
    if (run < 0) { fail('Enter in the lobby did not start a fight'); return }
    // rAF frame times in the page during play.
    await p.page.evaluate(() => { window.__ft = []; let last = performance.now(); const f = t => { window.__ft.push(t - last); last = t; if (window.__ft.length < 100000) requestAnimationFrame(f) }; requestAnimationFrame(f) })
    await play(p, PLAY_S)
    const ft = (await p.page.evaluate(() => window.__ft)).slice(5).sort((a, b) => a - b)
    for (const m of p.log) if (/^WEBSLOW/.test(m.text)) console.log('INFO web-check ' + m.text)
    const stats = p.log.slice(run).filter(m => /^WEBSTAT state=(RUNNING|CHOOSING)/.test(m.text)).map(m => m.text)
    for (const s of stats) console.log('INFO web-check ' + s)
    for (const m of p.log) if (/^WEBSOUND/.test(m.text)) console.log('INFO web-check ' + m.text)
    // The recordings are fetched after the start (not in the download), one track at a time as the game wants it.
    console.log('INFO web-check music_fetched=' + (p.music.join(', ') || 'none'))
    if (!p.music.some(m => /^200 /.test(m))) fail('no recording was fetched from music/')
    if (!stats.length) fail('no WEBSTAT line during the fight')
    const num = (s, k) => +(s.match(new RegExp(k + '=([0-9.]+)')) || [0, NaN])[1]
    const fightS = stats.length ? num(stats[stats.length - 1], 'fight_s') : 0
    const steps = stats.reduce((a, s) => a + num(s, 'steps'), 0)
    const stepAvg = steps ? stats.reduce((a, s) => a + num(s, 'steps') * num(s, 'step_avg_ms'), 0) / steps : NaN
    const stepMax = Math.max(...stats.map(s => num(s, 'step_max_ms')))
    const q = f => ft.length ? ft[Math.min(ft.length - 1, Math.floor(f * ft.length))].toFixed(1) : 'NaN'
    const avg = ft.length ? (ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(2) : 'NaN'
    console.log(`INFO web-check play_s=${PLAY_S} fight_s=${fightS} steps=${steps} step_avg_ms=${stepAvg.toFixed(3)} step_max_ms=${stepMax.toFixed(3)} raf_frames=${ft.length} frame_avg_ms=${avg} frame_p50_ms=${q(0.5)} frame_p95_ms=${q(0.95)} frame_p99_ms=${q(0.99)} frame_max_ms=${q(1)}`)
    if (!(fightS > 5)) fail('the fight did not run for 5 s of fight time (fight_s=' + fightS + ')')
    // Leave the run from the pause menu: it is banked as a loss and saved.
    const before = p.log.length
    await p.page.keyboard.press('Escape')
    await sleep(300)
    await p.page.keyboard.press('KeyM')
    if ((await waitLine(p, /^WEBSTATE MENU/, 5000, before)) < 0) { await p.page.keyboard.press('Escape'); await sleep(300); await p.page.keyboard.press('KeyM') }
    if ((await waitLine(p, /^WEBSTATE MENU/, 5000, before)) < 0) fail('the pause menu did not lead back to the lobby')
    await sleep(500)
    const st = await storage(p)
    if (st[JS_KEY] !== jsSave) fail('mistbound.survival.v1 was changed')
    if (!st[KEY]) fail('no save in ' + KEY)
    else {
      const acc = JSON.parse(st[KEY])
      console.log(`INFO web-check preview_key_bytes=${st[KEY].length} runs_before=${jsRuns} runs_after=${acc.totals && acc.totals.runs} sav_n=${acc.sav && acc.sav.n}`)
      if (!(acc.totals && acc.totals.runs > jsRuns)) fail('the run was not banked into the preview save')
    }
    const other = Object.keys(st).filter(k => k !== JS_KEY && k !== KEY)
    if (other.length) fail('other keys written: ' + other.join(', '))
    // 2. A reload plays from the preview key.
    const mark = p.log.length
    await p.page.reload()
    if ((await waitLine(p, /^SAVE .* read as ok/, 60000, mark)) < 0) fail('the reload did not read the save')
    await waitLine(p, /^WEBREADY/, 60000, mark)
    if (p.log.slice(mark).some(m => /the browser game's save was read/.test(m.text))) fail('the reload read the browser game\'s key, not the preview key')
    if ((await storage(p))[JS_KEY] !== jsSave) fail('mistbound.survival.v1 was changed after the reload')
    // 3. The Save page in the browser: the file offered as a download, then loaded back through the file picker.
    await p.page.focus('canvas')
    if (process.env.BENCH === '1') {
      // The fight suites' heaviest crowd scenes, stepped in the browser (WEBBENCH lines from the probe).
      const b0 = p.log.length
      await p.page.evaluate(() => window.swornProbe('bench'))
      if (await waitLine(p, /^WEBBENCH storms/, 600000, b0) < 0) fail('the bench did not finish')
      for (const m of p.log.slice(b0)) if (/^WEBBENCH/.test(m.text)) console.log('INFO web-check ' + m.text)
    }
    await p.page.evaluate(() => window.swornProbe('save_page'))
    const dl = p.page.waitForEvent('download', { timeout: 10000 })
    await p.page.evaluate(() => window.swornProbe('download'))
    let file = null
    try { file = await (await dl).path() } catch (e) { fail('no download was offered: ' + e.message) }
    if (file) {
      const text = fs.readFileSync(file, 'utf8')
      let ok = false
      try { const f = JSON.parse(text); ok = !!(f && f.format && f.data && f.data['mistbound.survival.v1']) } catch { }
      if (!ok) fail('the downloaded save file is not a save file')
      console.log('INFO web-check download_bytes=' + text.length)
      const fc = p.page.waitForEvent('filechooser', { timeout: 10000 })
      const before2 = p.log.length
      await p.page.evaluate(() => window.swornProbe('pick'))
      try {
        await (await fc).setFiles(file)
        await sleep(1500)
        await p.page.evaluate(() => window.swornProbe('dialog'))
        const d = await waitLine(p, /^WEBCALL dialog dialog=true title=Load this progress\?/, 3000, before2)
        if (d < 0) fail('the chosen file did not lead to the load question: ' + p.log.slice(before2).map(m => m.text).filter(t => /WEBCALL/.test(t)).join(' | '))
        else {
          await p.page.evaluate(() => window.swornProbe('confirm'))
          await sleep(500)
          const s2 = await storage(p)
          const kept = Object.keys(s2).filter(k => k.startsWith(KEY + '.before-load-'))
          if (kept.length !== 1) fail('the load did not keep the replaced save (' + Object.keys(s2).join(', ') + ')')
          if (s2[JS_KEY] !== jsSave) fail('mistbound.survival.v1 was changed by the load')
          console.log('INFO web-check load_from_file=ok kept=' + kept.join(','))
        }
      } catch (e) { fail('the file picker did not open: ' + e.message) }
    }
    const errs = errorsIn(p)
    if (errs.length) fail('errors in the console: ' + errs.slice(0, 5).join(' | '))
    await p.context.close()
    // 4. Cloud only: the working copy is kept under the preview key (review finding C1), never the browser game's;
    // the browser game's own cloud-only flag is that game's and stays as it is.
    const c = await open(browser, base, { [JS_KEY]: jsSave, [CLOUD]: '1', [JS_CLOUD]: '1' })
    if ((await waitLine(c, /^SAVE the progress is kept in the cloud/, 60000)) < 0) fail('the cloud-only flag was not seen')
    await waitLine(c, /^WEBWARM/, 90000)
    await closeNotice(c)
    await c.page.focus('canvas')
    await c.page.keyboard.press('Enter')
    const cr = await waitLine(c, /^WEBSTATE (RUNNING|CHOOSING)/, 10000)
    if (cr < 0) fail('cloud only: Enter did not start a fight')
    await play(c, 3)
    const cb = c.log.length
    await c.page.keyboard.press('Escape'); await sleep(300); await c.page.keyboard.press('KeyM')
    await waitLine(c, /^WEBSTATE MENU/, 5000, cb)
    await sleep(300)
    const cs = await storage(c)
    if (!cs[KEY] || Object.keys(cs).length !== 4 || cs[JS_KEY] !== jsSave || cs[CLOUD] !== '1' || cs[JS_CLOUD] !== '1') fail('cloud only: not only the working copy was written: ' + Object.keys(cs).join(', '))
    const cerr = errorsIn(c)
    if (cerr.length) fail('errors in the console (cloud only): ' + cerr.slice(0, 5).join(' | '))
    await c.context.close()
    await earlyFight(browser, base, jsSave)
  } finally {
    await browser.close()
    server.close()
  }
}

main().then(() => {
  console.log(failures.length ? 'WEB CHECK FAILED' : 'WEB CHECK PASSED')
  process.exit(failures.length ? 1 : 0)
}, e => { console.log('FAIL ' + (e && e.stack || e)); console.log('WEB CHECK FAILED'); process.exit(1) })
