// Frame pacing checks (pacer, wave 8). usage: node pace.cjs [unit|real|auto|flow ...] (default: all four)
//  unit: mocked rAF clock: the gate on 60/75/120/144/165/240/360 Hz grids with jitter, gaps and late frames
//  real: real 240 Hz timing, light and worst scene at 1920x1080: interval histogram per cap (Display = the old loop)
//  auto: Auto in the worst and the light scene for 36 s: settle time, changes, governor level
//  flow: veil, pause/resume, level-up panel, a 2 s main-thread block, run clock speed per cap
// Ends with ALL PACE CHECKS PASSED or the failures. Env SECS = seconds per cap in "real" (default 5).
const T = require('../lib/paths.cjs'), { launch } = require('../lib/browser.cjs')
const PAGE = process.env.PAGE || T.pageUrl()
const parts = process.argv.slice(2).length ? process.argv.slice(2) : ['unit', 'real', 'auto', 'fight', 'flow']
const SECS = +(process.env.SECS || 5)
const fails = [], sleep = ms => new Promise(r => setTimeout(r, ms))
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) fails.push(what) }

async function page(b, w, h, mock) {
  const pg = await b.newPage({ viewport: { width: w, height: h } })
  pg.errs = []
  pg.on('pageerror', e => pg.errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') pg.errs.push(m.text()) })
  if (mock) await pg.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.__mock = { on: false, q: [] }
    window.requestAnimationFrame = cb => { if (__mock.on) { __mock.q.push(cb); return 1 } return raf(cb) }
  })
  await pg.goto(PAGE)
  await pg.waitForFunction(() => typeof r3PaceGate === 'function' && typeof start === 'function' && r3Pace.hz > 0, null, { timeout: 20000 })
  return pg
}
// Starts a run (3D, high) and builds the scene: light = stage 0 with 25 foes; worst = 220 foes, maxed build, master.
async function scene(pg, kind) {
  await pg.evaluate(k => {
    stage = 0; chosen = 0; r3SetGfx({ mode: '3d', quality: 'high' }); start()
    window.__k = k
  }, kind)
  await pg.waitForFunction(() => r3On && !r3Warm.on && state === 'running', null, { timeout: 30000 })
  await pg.evaluate(() => {
    if (__k === 'worst') {
      const ids = [...Object.keys(arts), ...fusions.map(f => f.id)]
      for (let pass = 0; pass < 3; pass++) for (const id of ids) for (let k = 0; k < 6; k++) artGrant(id)
      runSummonBoss()
    }
    window.runQueue = function () { } // no choice panels (chests, level-ups): measure the fight itself
    // the hero and the master never fall (a fallen master ends the fight scene)
    { const ot = window.tick; window.tick = function (dt) { p.hp = p.max; if (boss && boss.hp > 0) { boss.__m = boss.__m || boss.hp; if (boss.hp < boss.__m * .5) boss.hp = boss.__m } return ot.call(this, dt) } }
    window.__top = () => {
      if (state === 'choosing') { const b = document.querySelector('#overlay button.choice:not([disabled])'); if (b) b.click(); else resume() }
      if (state !== 'running') return
      p.hp = p.max; if (typeof run === 'object' && run && run.queue) run.queue.length = 0; p.goal = Math.max(p.goal, 1e9) // no level-up panels: measure the fight
      const n = __k === 'worst' ? 220 : 25, kinds = ['bandit', 'bandit', 'scout', 'archer', 'guard', 'bandit', 'warden']
      let g = 0
      while (foes.length < n && g++ < 60) { const a = Math.random() * 6.283, d = 160 + Math.random() * 340; spawn(kinds[g % 7], { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, elite: g % 20 === 0 }) }
    }
    setInterval(__top, 200)
  })
  await sleep(1500)
}
// Records rendered frames for ms milliseconds; returns the intervals and the run clock advance.
async function record(pg, ms) {
  await pg.evaluate(() => {
    r3PaceOpts.rec = []; window.__t0 = time
    // run clock check: simulated seconds (tick dt) against the display time of rendered frames that ticked (a gap over
    // 60 ms counts 60: runFrame's own clamp, the same at every cap)
    if (!window.__simW) {
      window.__simW = { sim: 0, wall: 0, last: 0 }
      const ot = window.tick; window.tick = function (dt) { __simW.sim += dt; return ot.call(this, dt) }
      const og = window.r3PaceGate; window.r3PaceGate = function (now) { const was = r3Pace.now, go = og(now); if (go && was !== now) { if (state === 'running' && __simW.last) __simW.wall += Math.min(60, now - __simW.last); __simW.last = now } return go }
    }
    __simW.sim = 0; __simW.wall = 0
  })
  await sleep(ms)
  return pg.evaluate(() => { const r = r3PaceOpts.rec; r3PaceOpts.rec = null; const iv = []; for (let i = 1; i < r.length; i++)iv.push(r[i] - r[i - 1]); return { iv, span: __simW.wall, sim: __simW.sim, clock: time - __t0, gov: r3Stats.gov, hz: r3Pace.hz, div: r3Pace.div, work: r3Pace.work, gpu: r3Pace.gpu } })
}
function hist(iv, target, ref) {
  const n = iv.length || 1, near = iv.filter(v => Math.abs(v - target) <= 1).length, miss = iv.filter(v => v > target * 1.5).length
  const by = {}; for (const v of iv) { const k = Math.min(6, Math.round(v / ref)); by[k] = (by[k] || 0) + 1 }
  const s = Object.keys(by).sort((a, b) => a - b).map(k => (k == 6 ? '6+' : k) + 'r:' + (100 * by[k] / n).toFixed(1) + '%').join(' ')
  return { near: near / n, miss, worst: Math.max(...iv), n: iv.length, s }
}

async function unit(b) {
  const pg = await page(b, 800, 600, true)
  const res = await pg.evaluate(async () => {
    const out = [], M = __mock, P = r3Pace
    M.on = true
    await new Promise(r => setTimeout(r, 150)) // the loops' pending real callbacks run once and re-request into the mock
    let t = performance.now() + 50
    const step = (tt) => { const q = M.q; M.q = []; for (const cb of q) cb(tt) }
    const jit = () => (Math.random() - .5) * 1.0 // +-0.5 ms
    for (let i = 0; i < 4; i++) step(t += 5) // catch every loop into the mock
    for (const hz of [60, 75, 120, 144, 165, 240, 360]) {
      const ref = 1000 / hz, run = (ms, fn) => { const end = t + ms; while (t < end) { t += ref; step(t + jit()); if (fn) fn() } }
      P.hz = 0; P.cdN = 0; P.quick = true; P.cheap = true
      r3PaceOpts.pin = 60; run(1600) // a cap: mostly skipped (cheap) refreshes, as in the lobby
      const got = P.hz
      const caps = [0, ...r3PaceOffer().map(f => Math.floor(f + .01))]
      const rows = []
      for (const cap of caps) {
        r3PaceOpts.pin = cap; run(100)
        const I = P.div * P.ref
        r3PaceOpts.rec = []; run(3000)
        // a late frame: two refreshes never arrive (the page was busy), then the grid goes on
        const inj = r3PaceOpts.rec.length; t += 2 * ref; run(1000)
        // a hidden tab: 5 s without callbacks
        t += 5000; run(1500)
        const r = r3PaceOpts.rec; r3PaceOpts.rec = null
        const iv = []; for (let i = 1; i < r.length; i++)iv.push(r[i] - r[i - 1])
        const gapI = iv.findIndex(v => v > 4000)
        const before = iv.slice(0, gapI), after = iv.slice(gapI + 1)
        const near = (a, o) => a.filter((v, i) => Math.abs(v - I) <= 1 || Math.abs(i + o - inj) <= 1).length / Math.max(1, a.length) // the 2 intervals around the injected stall are judged by late/short
        const short = iv.filter(v => v < I - 1.01).length // perf2-fix: a late frame re-anchors the slot, so no short interval follows it either
        // drift: before the gap, frame times stay on a grid of whole intervals (slot += I, never slot = now). perf2-fix: a
        // late frame lands on its own refresh and re-anchors the slot there (one long interval, then even ones; the old
        // gate caught up with a short interval), so the grid restarts at a late frame, and a late interval must itself
        // be a whole number of refreshes (lateOff = its distance from one)
        let drift = 0, a = 0, lateOff = 0
        for (let i = 0; i <= gapI; i++) { if (i > 0 && iv[i - 1] > I + 1.01) { a = i; const k = iv[i - 1] / P.ref; lateOff = Math.max(lateOff, Math.abs(k - Math.round(k)) * P.ref); continue } const ph = (r[i] - r[a]) / I; drift = Math.max(drift, Math.abs(ph - Math.round(ph)) * I) }
        rows.push({ cap, div: P.div, I: +I.toFixed(2), n: iv.length, near: +near(before, 0).toFixed(3), nearAfterGap: +near(after, -1e9).toFixed(3), short, drift: +drift.toFixed(2), lateOff: +lateOff.toFixed(2), late: before.filter(v => v > I * 1.5).length, lateAt: before.map((v, i) => v > I * 1.5 ? i + ':' + v.toFixed(1) : 0).filter(x => x).slice(0, 6).join(' ') })
      }
      // display change while running at a cap: 240 -> 144 Hz grid (no resize event): taken after two batches
      out.push({ hz, got, rows, offer: caps })
    }
    // grid change without a reset
    P.hz = 0; P.cdN = 0; P.quick = true; r3PaceOpts.pin = 60
    { const ref = 1000 / 240; for (let i = 0; i < 200; i++) step(t += ref) }
    const was = P.hz
    { const ref = 1000 / 144; for (let i = 0; i < 400; i++) step(t += ref) }
    out.push({ change: [was, P.hz] })
    r3PaceOpts.pin = -1
    M.on = false; const q = M.q; M.q = []; for (const cb of q) requestAnimationFrame(cb)
    return out
  })
  for (const r of res) {
    if (r.change) { check(r.change[0] === 240 && r.change[1] === 144, 'unit: display change 240 -> 144 Hz detected without a resize (' + r.change.join(' -> ') + ')'); continue }
    check(r.got === r.hz, 'unit ' + r.hz + ' Hz: measured ' + r.got + ' Hz; offers ' + r.offer.join(','))
    for (const w of r.rows) {
      const ok = w.near >= .995 && w.nearAfterGap >= .99 && w.short === 0 && w.drift < 1 && w.lateOff < 1 && w.late <= 1
      check(ok, `unit ${r.hz} Hz cap ${w.cap || 'display'} (div ${w.div}, ${w.I} ms): within 1 ms ${(w.near * 100).toFixed(1)}% / after gap ${(w.nearAfterGap * 100).toFixed(1)}%, short ${w.short}, drift ${w.drift} ms, late off-refresh ${w.lateOff} ms, late ${w.late} ${w.late > 1 ? w.lateAt : ''}`)
    }
  }
  check(pg.errs.length === 0, 'unit: no page errors ' + pg.errs.slice(0, 2).join(' | '))
  await pg.close()
}

async function real(b) {
  for (const kind of ['light', 'worst']) {
    const pg = await page(b, 1920, 1080)
    await scene(pg, kind)
    const caps = [0, 120, 80, 60]
    const res = {}
    for (let round = 0; round < 2; round++) for (const cap of caps) {  // round robin twice: A/B in one session
      await pg.evaluate(c => { r3PaceOpts.pin = c }, cap); await sleep(400)
      const r = await record(pg, SECS * 500)
      const o = res[cap] || (res[cap] = { iv: [], span: 0, sim: 0 }); o.iv.push(...r.iv); o.span += r.span; o.sim += r.sim; o.last = r
    }
    for (const cap of caps) {
      const o = res[cap], ref = 1000 / o.last.hz, target = cap ? ref * o.last.div : ref, h = hist(o.iv, target, ref)
      const rate = o.sim / (o.span / 1000), runShare = o.span / (o.iv.reduce((a, b) => a + b, 0) || 1)
      console.log(`${kind.padEnd(5)} cap ${String(cap || 'display').padEnd(7)} target ${target.toFixed(2)} ms  frames ${h.n}  within 1 ms ${(h.near * 100).toFixed(1)}%  missed ${h.miss}  worst ${h.worst.toFixed(1)} ms  run clock ${rate.toFixed(3)} s/s (running ${(runShare * 100).toFixed(0)}%)  gov ${o.last.gov}  work ${o.last.work.toFixed(1)} gpu ${o.last.gpu.toFixed(1)} ms | ${h.s}`)
      if (kind === 'worst' && cap === 60) check(h.near >= .99, 'real worst 1080p cap 60: >= 99% within 1 ms of 16.7 (' + (h.near * 100).toFixed(1) + '%)')
      if (kind === 'light' && cap === 120) check(h.near >= .97, 'real light 1080p cap 120: >= 97% within 1 ms of 8.3 (' + (h.near * 100).toFixed(1) + '%)')
      if (cap) check(Math.abs(rate - 1) < .02, `real ${kind} cap ${cap}: run clock ${rate.toFixed(3)} s per s`)
    }
    check(pg.errs.length === 0, 'real ' + kind + ': no page errors ' + pg.errs.slice(0, 2).join(' | '))
    await pg.close()
  }
}

async function auto(b) {
  for (const [kind, size] of [['worst', [1920, 1080]], ['light', [1920, 1080]], ['worst', [3840, 2160]]]) {
    const pg = await page(b, size[0], size[1])
    await pg.evaluate(() => { r3PaceOpts.pin = 'auto' })
    await scene(pg, kind)
    const t0 = await pg.evaluate(() => { r3Pace.log.length = 0; return r3Pace.now })
    const trace = []
    for (let i = 0; i < 36; i++) { await sleep(1000); trace.push(await pg.evaluate(() => [Math.round(r3PaceCapFps()), r3Stats.gov])) }
    const log = await pg.evaluate(() => r3Pace.log.slice())
    const ch = log.map(e => ({ t: +(e.t - t0 / 1000).toFixed(1), fps: e.fps, why: e.why }))
    const changes = []; for (let i = 1; i < trace.length; i++) if (trace[i][0] !== trace[i - 1][0] || trace[i][1] !== trace[i - 1][1]) changes.push(i)
    const after5 = changes.filter(i => i > 5).length
    console.log(`auto ${kind} ${size.join('x')}: fps/gov per s ${trace.map(x => x[0] + (x[1] ? '/g' + x[1] : '')).join(' ')}`)
    console.log('   log ' + JSON.stringify(ch).slice(0, 600))
    check(after5 <= 2, `auto ${kind} ${size.join('x')}: at most 2 changes (cap or governor) after the first 5 s (${after5})`)
    check(pg.errs.length === 0, 'auto ' + kind + ': no page errors ' + pg.errs.slice(0, 2).join(' | '))
    await pg.close()
  }
}

// Auto and the governor together: a light scene, then extra CPU work per frame (busy-wait in a layer), then none again.
async function fight(b) {
  for (const busy of [11, 22]) {
    const pg = await page(b, 1920, 1080)
    await pg.evaluate(() => { r3PaceOpts.pin = 'auto' })
    await scene(pg, 'light')
    await pg.evaluate(() => { window.__busy = 0; r3Layer({ name: 'pacebusy', order: 999, frame() { if (__busy) { const e = performance.now() + __busy; while (performance.now() < e); } } }) })
    const tr = []
    for (let i = 0; i < 80; i++) {
      if (i === 16) await pg.evaluate(v => { __busy = v }, busy)
      if (i === 44) await pg.evaluate(() => { __busy = 0 })
      await sleep(500); tr.push(await pg.evaluate(() => [Math.round(r3PaceCapFps()), r3Stats.gov]))
    }
    const log = await pg.evaluate(() => r3Pace.log.map(e => e.fps + ':' + e.why).join(' | '))
    let ch = 0; for (let i = 1; i < tr.length; i++) if (tr[i][0] !== tr[i - 1][0] || tr[i][1] !== tr[i - 1][1]) ch++
    console.log('fight busy ' + busy + ' ms (on at 8 s, off at 22 s), cap/gov per 0.5 s: ' + tr.map(x => x[0] + (x[1] ? '/g' + x[1] : '')).join(' '))
    console.log('   log ' + log.slice(0, 500))
    const load = tr.slice(22, 44), lateTail = tr.slice(70)
    if (busy === 11) {
      check(tr.every(x => x[1] === 0), 'fight 11 ms: the governor never lowers quality (Auto lowers the rate instead)')
      check(load.slice(-10).every(x => x[0] === load[load.length - 1][0] && x[0] <= 80), 'fight 11 ms: Auto steady at 80 or 60 under the load (' + load[load.length - 1][0] + ')')
    } else {
      check(load.slice(-6).every(x => x[0] === 60) && load.slice(-6).some(x => x[1] > 0), 'fight 22 ms: Auto at 60 first, then the governor steps down')
      // After the load the governor wins quality back one level about every 4 s, so it is still climbing at the end.
      // What must hold: quality never drops again once the load is gone, and the rate is steady in the last 5 s.
      const after = tr.slice(46)
      check(after.every((x, i) => i === 0 || x[1] <= after[i - 1][1]) && lateTail.every(x => x[0] === lateTail[0][0]), 'fight 22 ms: after the load quality only recovers and the rate is steady in the last 5 s')
    }
    check(ch <= 14, 'fight ' + busy + ' ms: ' + ch + ' changes in 40 s (<= 14)')
    await pg.close()
  }
}

async function flow(b) {
  const pg = await page(b, 1600, 900)
  await pg.evaluate(() => { r3PaceOpts.pin = 60; r3PaceOpts.rec = []; stage = 0; chosen = 0; r3SetGfx({ mode: '3d', quality: 'high' }); start(); window.__v = { warm: 0, tick: 0 }; const ot = window.tick; window.tick = function (dt) { if (r3Warm.on) __v.tick++; return ot.call(this, dt) } })
  await pg.waitForFunction(() => r3On && !r3Warm.on && state === 'running', null, { timeout: 30000 })
  const v = await pg.evaluate(() => ({ ticksInVeil: __v.tick, warm: r3Warm.ms }))
  check(v.ticksInVeil === 0, `flow: no tick behind the veil (warm ${v.warm} ms, ticks ${v.ticksInVeil})`)
  await sleep(1000)
  let r = await record(pg, 2000)
  check(Math.abs(r.sim / (r.span / 1000) - 1) < .03 && hist(r.iv, 16.667, 4.1667).near > .97, `flow: after the veil the run clock runs at ${(r.sim / (r.span / 1000)).toFixed(3)} s/s, paced ${(hist(r.iv, 16.667, 4.1667).near * 100).toFixed(1)}%`)
  await pg.evaluate(() => { p.hp = p.max; pauseGame() })
  r = await record(pg, 1000)
  check(r.sim === 0 && r.iv.length > 50, `flow: paused: clock still (${r.sim}), frames go on at the cap (${r.iv.length})`)
  await pg.evaluate(() => resume())
  r = await record(pg, 1000)
  check(Math.abs(r.sim / (r.span / 1000) - 1) < .05 && Math.max(...r.iv) < 25, `flow: resumed: ${(r.sim / (r.span / 1000)).toFixed(3)} s/s, worst ${Math.max(...r.iv).toFixed(1)} ms`)
  await pg.evaluate(() => { p.hp = p.max; runLevelUp() })
  await sleep(300)
  const st = await pg.evaluate(() => state)
  r = await record(pg, 800)
  check(st === 'choosing' && r.sim === 0 && r.iv.length > 40, `flow: level-up panel (${st}): clock still, ${r.iv.length} frames`)
  await pg.evaluate(() => { const b = document.querySelector('#overlay button.choice:not([disabled])'); if (b) b.click() })
  await sleep(300)
  // a 2 s block of the main thread (a stand-in for a hidden tab or a long stall): no burst afterwards
  await pg.evaluate(() => { r3PaceOpts.rec = []; window.__t0 = time; setTimeout(() => { const e = performance.now() + 2000; while (performance.now() < e); }, 300) })
  await sleep(3500)
  r = await pg.evaluate(() => { const a = r3PaceOpts.rec; r3PaceOpts.rec = null; const iv = []; for (let i = 1; i < a.length; i++)iv.push(a[i] - a[i - 1]); return { iv, sim: time - __t0 } })
  const big = r.iv.findIndex(x => x > 1500), aft = r.iv.slice(big + 1)
  check(big >= 0 && aft.length > 30 && aft.filter((x, i) => x < 15 && !(i > 0 && aft[i - 1] > 17.7)).length === 0 /* back on the grid after a late frame is fine */ && hist(aft, 16.667, 4.1667).near > .95, `flow: after a 2 s stall: no burst (shortest ${Math.min(...aft).toFixed(1)} ms), paced ${(hist(aft, 16.667, 4.1667).near * 100).toFixed(1)}%, run clock +${r.sim.toFixed(2)} s in 3.5 s; around: ${r.iv.slice(Math.max(0, big - 2), big + 6).map(x => x.toFixed(1)).join(" ")}`)
  // the settings rows and the readout
  // expectations per display rate: headless Edge follows the monitor, which has run at 240 Hz and, at times, at 60 Hz
  const hzNow = await pg.evaluate(() => r3Pace.hz)
  const want = { 240: [80, 'Auto,Display (240),120,80,60'], 165: [82, 'Auto,Display (165),82,55,41'], 144: [72, 'Auto,Display (144),72,48'], 120: [60, 'Auto,Display (120),60,40,30'], 60: [30, 'Auto,Display (60),30'] }[hzNow] || [0, 'no expectation for a ' + hzNow + ' Hz display']
  console.log('flow: display ' + hzNow + ' Hz, readout cap ' + want[0])
  const s = await pg.evaluate(async (fps) => {
    r3SetGfx({ fpsShow: true }); r3PaceOpts.pin = -1; r3SetGfx({ fps })
    await new Promise(r => setTimeout(r, 1300))
    const el = document.getElementById('r3fps'), txt = el && !el.hidden ? el.textContent : null
    const cap = r3PaceCapFps()
    r3SetGfx({ fpsShow: false, fps: 'auto' })
    await new Promise(r => setTimeout(r, 200))
    const saved = JSON.parse(localStorage.getItem(r3Key))
    pauseGame()
    const row = document.querySelector('[data-set-row="fpsCap"]'), labels = row ? [...row.querySelectorAll('button')].map(b => b.textContent) : []
    resume()
    return { txt, cap, hidden: el.hidden, saved: [saved.fps, saved.fpsShow], labels }
  }, want[0])
  check(new RegExp('^\\d+ fps · worst \\d+ ms · cap ' + want[0] + '$').test(s.txt || '') && Math.floor(s.cap + .01) === want[0] && s.hidden, `flow: readout "${s.txt}", cap ${s.cap}, hidden again ${s.hidden}`)
  check(s.saved[0] === 'auto' && s.saved[1] === false && s.labels.join(',') === want[1], 'flow: saved ' + JSON.stringify(s.saved) + ', pause row ' + s.labels.join(','))
  // Classic 2D
  await pg.evaluate(() => { r3PaceOpts.pin = 60; r3SetGfx({ mode: '2d' }) })
  await sleep(500)
  r = await record(pg, 1500)
  check(!r.hz || hist(r.iv, 16.667, 4.1667).near > .97, `flow: Classic 2D cap 60 paced ${(hist(r.iv, 16.667, 4.1667).near * 100).toFixed(1)}%, run clock ${(r.sim / (r.span / 1000)).toFixed(3)} s/s`)
  check(pg.errs.length === 0, 'flow: no page errors ' + pg.errs.slice(0, 2).join(' | '))
  await pg.close()
}

;(async () => {
  const b = await launch()
  try {
    for (const p of parts) { const t = Date.now(); await ({ unit, real, auto, fight, flow })[p](b); console.log('-- ' + p + ' ' + Math.round((Date.now() - t) / 1000) + ' s') }
  } catch (e) { fails.push('crash: ' + (e && e.stack || e)); console.log('FAIL crash', e && e.stack || e) }
  await b.close()
  console.log(fails.length ? fails.length + ' PACE CHECKS FAILED:\n ' + fails.join('\n ') : 'ALL PACE CHECKS PASSED')
  process.exitCode = fails.length ? 1 : 0
})()
