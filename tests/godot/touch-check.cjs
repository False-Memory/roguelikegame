#!/usr/bin/env node
// The Godot web build on a phone held sideways, in a headless browser (no window appears): an 844x390 screen with
// touch (hasTouch, isMobile), fingers sent through the browser's own touch input (CDP Input.dispatchTouchEvent).
// It taps through the lobby (the nav, the chart's + once, a pinch and a pan on the chart, a list dragged, the
// Settings slider), taps Begin, drags the stick and checks the hero moved, taps Wind Step and the pause button, picks
// cards by tap, turns the phone upright (the "turn your phone sideways" hint pauses the run) and back, and leaves the
// run by tap. Prints INFO lines with the frame times during play and TOUCH CHECK PASSED (exit 0) or TOUCH CHECK
// FAILED. Screenshots go to tests/out/touch/.
//   node tests/godot/touch-check.cjs              build, then check
//   node tests/godot/touch-check.cjs --no-build   check the build made last
//   PLAY_S=30 node tests/godot/touch-check.cjs    play longer (default 20 s)
// Needs tests/node_modules (playwright-core, tests/README.md). Not part of tests/all.cjs, as web-check.cjs.
const fs = require('fs'), path = require('path')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')

const JS_KEY = 'mistbound.survival.v1'
const PLAY_S = +(process.env.PLAY_S || 20)
const OUT = path.join(REPO, 'tests', 'out', 'touch')
const failures = []
const fail = why => { failures.push(why); console.log('FAIL ' + why) }
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function waitLine(p, re, ms, from = 0) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const i = p.log.findIndex((m, j) => j >= from && re.test(m))
    if (i >= 0) return i
    await sleep(50)
  }
  return -1
}

// A probe command and the line it printed (WEBWHERE / WEBTOUCH).
async function probe(p, cmd, re) {
  const from = p.log.length
  await p.page.evaluate(c => window.swornProbe(c), cmd)
  const i = await waitLine(p, re, 3000, from)
  return i < 0 ? '' : p.log[i]
}

// What touch has done (WebProbe._touch_state), as an object of strings.
async function state(p) {
  const line = await probe(p, 'touch', /^WEBTOUCH /)
  const o = {}
  for (const kv of line.replace(/^WEBTOUCH /, '').split(' ')) { const [k, v] = kv.split('='); o[k] = v }
  return o
}

const STATES = ['MENU', 'RUNNING', 'CHOOSING', 'PAUSED', 'RESULT']

// Where something is drawn, in CSS pixels: { x, y, w, h, cx, cy } or null.
async function where(p, what) {
  const line = await probe(p, 'where:' + what, /^WEBWHERE /)
  const m = line.match(/view=(\d+),(\d+) rect=(-?\d+),(-?\d+),(\d+),(\d+)/)
  if (!m) return null
  const size = await p.page.evaluate(() => [innerWidth, innerHeight])
  const kx = size[0] / +m[1], ky = size[1] / +m[2]
  const r = { x: +m[3] * kx, y: +m[4] * ky, w: +m[5] * kx, h: +m[6] * ky, k: 1 / kx }
  r.cx = r.x + r.w / 2; r.cy = r.y + r.h / 2
  return r
}

async function main() {
  if (!process.argv.includes('--no-build')) {
    const t = Date.now()
    const err = build()
    if (err) { console.log('FAIL the web build: ' + err); console.log('TOUCH CHECK FAILED'); process.exit(1) }
    console.log('INFO touch-check build_s=' + ((Date.now() - t) / 1000).toFixed(1))
  }
  fs.mkdirSync(OUT, { recursive: true })
  const { server, base } = await start(WEB, 0)
  const browser = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio'] })
  try {
    const jsSave = fs.readFileSync(path.join(REPO, 'tests', 'saves', 'fix', 'now.json'), 'utf8')
    const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
    const page = await context.newPage()
    const p = { page, log: [] }
    page.on('console', m => p.log.push(m.text()))
    page.on('pageerror', e => p.log.push('pageerror: ' + e.message))
    await page.addInitScript(v => {
      if (sessionStorage.getItem('touchcheck.seeded')) return
      sessionStorage.setItem('touchcheck.seeded', '1')
      localStorage.setItem('mistbound.survival.v1', v)
    }, jsSave)
    await page.goto(base + '?probe')
    if ((await waitLine(p, /^WEBREADY/, 90000)) < 0) { fail('the lobby did not take input in 90 s'); return }
    if ((await waitLine(p, /^WEBWARM/, 90000)) < 0) { fail('the world was not ready in 90 s'); return }
    const cdp = await context.newCDPSession(page)
    const fingers = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(q => ({ x: q[0], y: q[1], id: q[2] })) })
    const tap = async (x, y) => { await fingers('touchStart', [[x, y, 1]]); await sleep(60); await fingers('touchEnd', []); await sleep(250) }
    const drag = async (x0, y0, x1, y1, n = 12, hold = 0) => {
      await fingers('touchStart', [[x0, y0, 1]])
      for (let i = 1; i <= n; i++) { await fingers('touchMove', [[x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 1]]); await sleep(16) }
      if (hold) await sleep(hold)
      await fingers('touchEnd', []); await sleep(200)
    }
    const tapAt = async (what, why) => {
      const r = await where(p, what)
      if (!r) { fail(why + ': nothing drawn for ' + what); return false }
      await tap(r.cx, r.cy)
      return true
    }
    const shot = async name => { await page.screenshot({ path: path.join(OUT, name + '.png') }) }
    // A notice that opens with the lobby ("The Meridian Chart has changed", for a save the chart's rebuild touched) is
    // closed with a tap on Close.
    // A save may open a few (the welcome, the chart, the ranks, the gear, the heroes), one after another.
    for (let n = 0; n < 6; n++) {
      const notice = await probe(p, 'dialog', /^WEBCALL dialog /)
      if (!/ dialog=true /.test(notice)) break
      console.log('INFO touch-check lobby_notice ' + notice)
      await tapAt('button:Close', 'the notice\'s Close')
      if (n === 5 && / dialog=true /.test(await probe(p, 'dialog', /^WEBCALL dialog /))) fail('a tap on Close did not close the notice')
    }
    const s0 = await state(p)
    console.log('INFO touch-check start ' + JSON.stringify(s0))
    if (s0.used !== 'true') fail('touch is not in use on a touch screen at start (pointer: coarse)')
    await shot('1-court')

    // The nav and the chart: + once, a pinch, a pan.
    await tapAt('nav:tree', 'the Meridians tab')
    let s = await state(p)
    if (s.page !== 'tree') fail('a tap on the Meridians tab did not open it (page=' + s.page + ')')
    // Deliver both presses before waiting for a redraw. A first click that rebuilds
    // the chart can lose the second one even when the rule-level tap test passes.
    for (const input of ['mouse', 'touch']) {
      const point = await where(p, 'meridian')
      if (!point) { fail('no affordable Meridian point in view'); break }
      const before = +s.meridians
      if (input === 'mouse') await page.mouse.dblclick(point.cx, point.cy)
      else {
        // Queue in order without waiting a full software-rendered frame for each acknowledgement.
        const down = () => fingers('touchStart', [[point.cx, point.cy, 1]])
        const up = () => fingers('touchEnd', [])
        await Promise.all([down(), up(), down(), up()])
      }
      await sleep(500)
      s = await state(p)
      console.log(`INFO touch-check Meridian ${input} ${before} -> ${s.meridians}`)
      if (+s.meridians !== before + 1) fail(`Meridian ${input} double press did not open exactly one point`)
    }
    const z0 = +s.chart.split(',')[0] || 1
    await tapAt('button:+', 'the chart\'s +')
    s = await state(p)
    const z1 = +s.chart.split(',')[0]
    console.log(`INFO touch-check chart_plus zoom ${z0} -> ${z1}`)
    if (Math.abs(z1 - z0 * 1.35) > 0.001) fail(`one tap on + did not zoom once by 1.35 (${z0} -> ${z1}): a tap counted ${Math.abs(z1 - z0 * 1.35 * 1.35) < 0.001 ? 'twice' : 'wrongly'}`)
    const ch = await where(p, 'chart')
    if (!ch) fail('the chart is not drawn')
    else {
      const cx = ch.cx, cy = ch.cy
      await fingers('touchStart', [[cx - 30, cy, 1]])
      await fingers('touchStart', [[cx - 30, cy, 1], [cx + 30, cy, 2]])
      for (let i = 1; i <= 10; i++) { await fingers('touchMove', [[cx - 30 - 3 * i, cy, 1], [cx + 30 + 3 * i, cy, 2]]); await sleep(16) }
      await fingers('touchEnd', [])
      await sleep(250)
      s = await state(p)
      const z2 = +s.chart.split(',')[0]
      console.log(`INFO touch-check pinch zoom ${z1} -> ${z2} (fingers 60 -> 120 apart)`)
      if (!(z2 > z1 * 1.6)) fail(`the pinch did not zoom in (${z1} -> ${z2})`)
      if (s.dialog === 'true') fail('the pinch opened a chart point')
      await shot('2-chart-pinched')
      const c0 = s.chart.split(',').slice(1).map(Number)
      await drag(cx, cy, cx - 120, cy - 40)
      s = await state(p)
      const c1 = s.chart.split(',').slice(1).map(Number)
      console.log(`INFO touch-check pan ${c0} -> ${c1}`)
      // The chart follows the finger (hallPan: window pixels over the zoom), once: 120 CSS pixels is 120 * k view units.
      const want = 120 * (await where(p, 'chart')).k / z2
      if (Math.abs(c1[0] - c0[0] - want) > want * 0.15) fail(`a one-finger drag of 120 did not pan the chart by ${want.toFixed(1)} (${c0} -> ${c1})`)
      if (+s.chart.split(',')[0] !== z2) fail('the one-finger drag zoomed')
      if (s.dialog === 'true') fail('the pan opened a chart point')
    }

    // A list dragged: the Ranks page.
    await tapAt('nav:ranks', 'the Ranks tab')
    s = await state(p)
    if (s.page !== 'ranks') fail('a tap on the Ranks tab did not open it (page=' + s.page + ')')
    const sc0 = +s.scroll
    await drag(420, 300, 420, 240, 8)
    s = await state(p)
    // 60 CSS pixels up: the page follows the finger (in view units), or stops at its end.
    const ranks = await where(p, 'nav:ranks')
    if (!ranks || Math.abs(ranks.k - 600 / 390) > 0.01) fail('the high-DPI landscape phone did not use the compact canvas')
    const wantScroll = Math.min(+s.scroll_top, Math.round(60 * (ranks?.k ?? 0)))
    console.log(`INFO touch-check ranks_scroll ${sc0} -> ${s.scroll} (wanted ${wantScroll}, end ${s.scroll_top})`)
    if (Math.abs(+s.scroll - sc0 - wantScroll) > 4) fail(`dragging the Ranks page up 60 did not scroll it with the finger (${sc0} -> ${s.scroll})`)
    if (s.dialog === 'true') fail('the drag pressed a button')
    await drag(420, 330, 420, 130, 16)
    await shot('3-ranks-scrolled')

    // Settings: the slider dragged.
    await tapAt('button:Settings', 'the Settings button')
    s = await state(p)
    if (s.dialog !== 'true') fail('a tap on Settings did not open it')
    const sl = await where(p, 'slider')
    if (!sl) fail('no slider in the settings')
    else {
      const m0 = +s.master
      await drag(sl.x + sl.w * 0.7, sl.cy, sl.x + sl.w * 0.15, sl.cy, 12)
      s = await state(p)
      console.log(`INFO touch-check slider master ${m0} -> ${s.master}`)
      if (!(+s.master < m0 - 0.2)) fail(`dragging the master slider did not lower it (${m0} -> ${s.master})`)
      await shot('4-settings')
      await drag(sl.x + sl.w * 0.15, sl.cy, sl.x + sl.w * 0.7, sl.cy, 12)
    }
    await tapAt('button:Done', 'the settings\' Done')
    s = await state(p)
    if (s.dialog !== 'false') fail('Done did not close the settings')

    // The lobby's hero figure: a tap on a hero still picks it with the figure on the page, and a finger dragged
    // across the figure turns it and does not scroll the page (court and the Wanderers page).
    const figureDrag = async (where_) => {
      const fg = await where(p, 'figure')
      if (!fg) { fail('no hero figure to drag on the ' + where_); return }
      const a = await state(p)
      await drag(fg.cx - fg.w * 0.25, fg.cy + 20, fg.cx + fg.w * 0.25, fg.cy - 20, 10)
      const b = await state(p)
      console.log(`INFO touch-check figure_drag ${where_} yaw ${a.yaw} -> ${b.yaw} scroll ${a.scroll} -> ${b.scroll} page ${b.page}`)
      if (!(Math.abs(+b.yaw - +a.yaw) > 0.2)) fail(`a finger across the ${where_} figure did not turn it (${a.yaw} -> ${b.yaw})`)
      if (a.scroll !== b.scroll) fail(`a finger across the ${where_} figure scrolled the page (${a.scroll} -> ${b.scroll})`)
      if (b.dialog === 'true') fail(`a finger across the ${where_} figure pressed a button`)
      console.log('INFO touch-check ' + (await probe(p, 'show', /^WEBSHOW /)))
    }
    await tapAt('nav:court', 'the Courtyard tab')
    await tapAt('hero:1', 'the hero Mei Lan')
    s = await state(p)
    if (s.hero_pick !== '1') fail('a tap on Mei Lan beside the figure did not pick her (hero_pick=' + s.hero_pick + ')')
    await figureDrag('court')
    await tapAt('nav:heroes', 'the Wanderers tab')
    s = await state(p)
    if (s.page !== 'heroes') fail('a tap on the Wanderers tab did not open it (page=' + s.page + ')')
    await figureDrag('Wanderers page')
    await shot('4b-heroes-figure')
    await tapAt('nav:court', 'the Courtyard tab')
    await tapAt('hero:0', 'the hero Lin Yue')
    s = await state(p)
    if (s.hero_pick !== '0') fail('a tap on Lin Yue did not pick him back (hero_pick=' + s.hero_pick + ')')

    // Into a fight by tap.
    await tapAt('nav:court', 'the Courtyard tab')
    await shot('5-court-touch')
    const f0 = p.log.length
    await tapAt('button:Enter the courtyard', 'Begin')
    if ((await waitLine(p, /^WEBSTATE (RUNNING|CHOOSING)/, 10000, f0)) < 0) { fail('a tap on Begin did not start a fight'); return }
    await page.evaluate(() => { window.__ft = []; let last = performance.now(); const f = t => { window.__ft.push(t - last); last = t; if (window.__ft.length < 100000) requestAnimationFrame(f) }; requestAnimationFrame(f) })
    // Play: the stick in eight directions, a card picked by tap whenever a hand is out, Wind Step now and then.
    const dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]
    const size = await page.evaluate(() => [innerWidth, innerHeight])
    const mid = [size[0] * 0.45, size[1] * 0.55]
    let end = Date.now() + PLAY_S * 1000
    let moves = 0, moved = 0, picks = 0, dashes = 0, dashTried = 0, k = 0, shotStick = false
    while (Date.now() < end) {
      s = await state(p)
      if (STATES[+s.state] === 'CHOOSING') {
        await sleep(400)   // the taps' grace (350 ms)
        if (!picks) await shot('6-cards')
        if (await tapAt('card:0', 'a card')) picks++
        await sleep(150)
        continue
      }
      if (STATES[+s.state] !== 'RUNNING') { fail('the run is ' + STATES[+s.state] + ' during play'); break }
      if (!k) {
        const inspectStart = Date.now()
        // Deliver a quick tap together. Waiting for a rendered frame between CDP
        // events can turn a 60 ms tap into a long hold on software WebGL.
        const equipped = await where(p, 'equipped')
        if (!equipped) { fail('no equipped art to inspect'); break }
        await page.touchscreen.tap(equipped.cx, equipped.cy)
        await sleep(250)
        const paused = await state(p)
        if (STATES[+paused.state] !== 'PAUSED' || paused.readout !== 'true' || paused.stick !== 'false') {
          fail('tapping an equipped art did not pause and open the build')
          break
        }
        await shot('6-build')
        await tapAt('inspect:totals', 'run totals')
        const totals = await state(p)
        if (STATES[+totals.state] !== 'PAUSED' || totals.inspected !== 'totals') fail('run totals did not open while paused')
        await shot('6-totals')
        await tapAt('inspect:' + paused.inspected, 'the original art')
        if ((await state(p)).inspected !== paused.inspected) fail('could not return to the original art')
        // Keep the same amount of play time for the stick and dash checks after inspecting.
        end += Date.now() - inspectStart
        await tapAt('button:Resume', 'resume from build')
        s = await state(p)
        if (s.readout !== 'false' || STATES[+s.state] === 'PAUSED') fail('build remained open after Resume')
        if (STATES[+s.state] !== 'RUNNING') continue
        // A thumb that steers from the same art moves the hero and does not pause.
        const art = await where(p, 'equipped')
        if (!art) fail('no equipped art to drag from')
        else {
          await drag(art.cx, art.cy, art.cx + 60, art.cy - 40, 8)
          s = await state(p)
          if (s.readout !== 'false' || STATES[+s.state] === 'PAUSED') { fail('dragging from an equipped art opened the build'); break }
          if (STATES[+s.state] !== 'RUNNING') continue
        }
      }
      const d = dirs[k++ % dirs.length]
      const h0 = s.hero.split(',').map(Number)
      await fingers('touchStart', [[mid[0], mid[1], 1]])
      for (let i = 1; i <= 6; i++) { await fingers('touchMove', [[mid[0] + d[0] * 8 * i, mid[1] + d[1] * 8 * i, 1]]); await sleep(16) }
      if (!shotStick) { await sleep(200); await shot('6-stick'); shotStick = true }
      await sleep(700)
      const s2 = await state(p)
      if (STATES[+s2.state] === 'RUNNING' && s2.stick === 'true') {
        const h1 = s2.hero.split(',').map(Number)
        moves++
        const along = (h1[0] - h0[0]) * d[0] + (h1[1] - h0[1]) * d[1]
        if (along > 20) moved++
      }
      if (k % 3 === 0 && STATES[+s2.state] === 'RUNNING' && +s2.charges > 0) {
        // Wind Step with a second finger while the first holds the stick (CDP: the touches held, all of them).
        const dash = await where(p, 'pad:dash')
        const held = [mid[0] + d[0] * 48, mid[1] + d[1] * 48, 1]
        await fingers('touchStart', [held, [dash.cx, dash.cy, 2]])
        await sleep(80)
        const after = await state(p)
        dashTried++
        if (+after.charges < +s2.charges || +after.cool > +s2.cool) dashes++
        if (after.stick !== 'true' && STATES[+after.state] === 'RUNNING') fail('the second finger on Wind Step let the stick go')
      }
      await fingers('touchEnd', [])
      await sleep(50)
    }
    const ft = (await page.evaluate(() => window.__ft)).slice(5).sort((a, b) => a - b)
    const q = f => ft.length ? ft[Math.min(ft.length - 1, Math.floor(f * ft.length))].toFixed(1) : 'NaN'
    const avg = ft.length ? (ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(2) : 'NaN'
    console.log(`INFO touch-check play_s=${PLAY_S} stick_moves=${moves} moved_that_way=${moved} cards_tapped=${picks} dash_taps=${dashTried} dashed=${dashes} raf_frames=${ft.length} frame_avg_ms=${avg} frame_p50_ms=${q(0.5)} frame_p95_ms=${q(0.95)} frame_p99_ms=${q(0.99)} frame_max_ms=${q(1)}`)
    for (const m of p.log) if (/^WEBSTAT state=(RUNNING|CHOOSING)/.test(m)) console.log('INFO touch-check ' + m)
    if (moves < 4) fail('too few stick drags were measured (' + moves + ')')
    if (moved < moves - 1) fail(`the hero did not move the stick's way (${moved} of ${moves} drags)`)
    if (dashTried && dashes < dashTried) fail(`Wind Step by tap did not dash (${dashes} of ${dashTried})`)
    if (!dashTried) fail('Wind Step by tap was never tried')

    // Pause by tap, resume by tap.
    await shot('7-fight')
    // The fight runs on, so a level-up can open its cards just before the tap lands: then the cards first, and again.
    for (let i = 0; i < 4; i++) {
      while (STATES[+(await state(p)).state] === 'CHOOSING') { await sleep(400); await tapAt('card:0', 'a card') }
      await tapAt('pad:pause', 'the pause button')
      s = await state(p)
      if (STATES[+s.state] !== 'CHOOSING') break
    }
    if (STATES[+s.state] !== 'PAUSED') fail('the pause button did not pause (' + STATES[+s.state] + ')')
    await shot('8-pause')
    await tapAt('button:Resume', 'Resume')
    s = await state(p)
    if (STATES[+s.state] !== 'RUNNING' && STATES[+s.state] !== 'CHOOSING') fail('Resume by tap did not resume (' + STATES[+s.state] + ')')

    // Upright: the hint, the run paused; sideways again.
    while (STATES[+(await state(p)).state] === 'CHOOSING') { await sleep(400); await tapAt('card:0', 'a card') }
    await page.setViewportSize({ width: 390, height: 844 })
    await sleep(600)
    s = await state(p)
    if (s.turn !== 'true') fail('upright: no "turn your phone sideways" hint')
    if (STATES[+s.state] !== 'PAUSED') fail('upright: the run did not pause (' + STATES[+s.state] + ')')
    await shot('9-portrait')
    await page.setViewportSize({ width: 844, height: 390 })
    await sleep(600)
    s = await state(p)
    if (s.turn !== 'false') fail('sideways again: the hint stays')
    await shot('10-landscape-again')

    // Leave the run by tap: End run and bank, then menu.
    const l0 = p.log.length
    if (STATES[+s.state] !== 'PAUSED') await tapAt('pad:pause', 'the pause button')
    await tapAt('button:End run and bank, then menu', 'End run, then menu')
    if ((await waitLine(p, /^WEBSTATE MENU/, 5000, l0)) < 0) fail('End run by tap did not lead back to the lobby')
    await sleep(500)
    await shot('11-back-in-lobby')
    const st = await page.evaluate(() => localStorage.getItem('mistbound.survival.v1'))
    if (st !== jsSave) fail('mistbound.survival.v1 was changed')
    const errs = p.log.filter(m => /SCRIPT ERROR|^ERROR|Parse Error|Failed to load|pageerror/.test(m)).map(m => m.split('\n')[0])
    if (errs.length) fail('errors in the console: ' + errs.slice(0, 5).join(' | '))
    await context.close()
  } finally {
    await browser.close()
    server.close()
  }
}

main().then(() => {
  console.log(failures.length ? 'TOUCH CHECK FAILED' : 'TOUCH CHECK PASSED')
  process.exit(failures.length ? 1 : 0)
}, e => { console.log('FAIL ' + (e && e.stack || e)); console.log('TOUCH CHECK FAILED'); process.exit(1) })
