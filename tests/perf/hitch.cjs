// Where do the 140-230 ms frames come from? Records long animation frames around level-up panels in 3D.
// usage: node hitch.cjs [WxH] [foes]
const T = require('../lib/paths.cjs'), { launch, launchPersistent } = require('../lib/browser.cjs')
const P = T.pageUrl()
;(async () => {
  const [size = '1920x1080', foesN = '120', mode = '3d'] = process.argv.slice(2)
  const [W, H] = size.split('x').map(Number)
  const UD=process.env.UD; const b = UD ? await launchPersistent(UD,{ args: ['--enable-precise-memory-info'], viewport:{width:W,height:H} }) : await launch({ args: ['--enable-precise-memory-info'] })
  const pg = UD ? (b.pages()[0]||await b.newPage()) : await b.newPage({ viewport: { width: W, height: H } })
  await pg.addInitScript(() => { window.r3PacePin = 0 }) // frame-rate cap off: gaps of raw work (r3core.js r3Pace)
  const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
  await pg.goto(P); if (process.env.NOWARM) await pg.evaluate(() => { hudWarmS.started = true }); await pg.waitForTimeout(1500)
  await pg.evaluate(() => {
    window.__loaf = []; window.__marks = []
    window.__mark = n => window.__marks.push({ n, t: +performance.now().toFixed(1) })
    try {
      new PerformanceObserver(l => { for (const e of l.getEntries()) window.__loaf.push({ t: +e.startTime.toFixed(1), dur: +e.duration.toFixed(1), render: e.renderStart ? +(e.renderStart - e.startTime).toFixed(1) : null, style: e.styleAndLayoutStart ? +(e.styleAndLayoutStart - e.startTime).toFixed(1) : null, block: e.blockingDuration, scripts: (e.scripts || []).map(s => ({ d: +s.duration.toFixed(1), inv: String(s.invoker).slice(0, 60), fn: s.sourceFunctionName, forced: +s.forcedStyleAndLayoutDuration.toFixed(1) })) }) }).observe({ type: 'long-animation-frame', buffered: false })
    } catch (e) { window.__loafErr = String(e) }
    // raw rAF intervals
    window.__gaps = []; let last = performance.now(), lastHeap = 0
    const loop = () => { const n = performance.now(); const hp = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : 0; if (n - last > 30) window.__gaps.push({ t: +n.toFixed(1), gap: +(n - last).toFixed(1), state, heapBefore: +lastHeap.toFixed(1), heapAfter: +hp.toFixed(1) }); lastHeap = hp; last = n; requestAnimationFrame(loop) }
    requestAnimationFrame(loop)
  })
  await pg.evaluate(m => { r3SetGfx({ mode: m, quality: 'high' }); window.__mark('click begin ' + m) }, mode)
  await pg.click('#begin')
  await pg.waitForFunction(() => state === 'running' && time > 0.5, null, { timeout: 30000 })
  await pg.evaluate(n => { window.__ev=[]; for (const n2 of ['picked','levelup','choice','toast','announce','awaken','union','chest','event','elite','storm','hazard','cast','revive','ward','ui','pause','resume']) gameOn(n2, (a, b) => window.__ev.push({ t: +performance.now().toFixed(1), n: n2, a: typeof a === 'string' ? a.slice(0, 40) : (a && (a.id || a.name || a.kind)) || '', b: typeof b === 'string' ? b.slice(0, 30) : '' })); window.__mark('running'); for (let i = 0; i < n; i++) { try { spawn() } catch (e) {} } p.max = p.hp = 99999 }, +foesN)
  await pg.waitForTimeout(2500)
  for (let k = 0; k < 4; k++) {
    await pg.evaluate(k => { window.__mark('levelup ' + k + ' trigger'); p.xp = p.goal }, k)
    await pg.waitForFunction(() => state === 'choosing', null, { timeout: 8000 }).catch(() => {})
    await pg.evaluate(k => window.__mark('levelup ' + k + ' panel up'), k)
    await pg.waitForTimeout(900)
    await pg.evaluate(k => { window.__mark('levelup ' + k + ' pick'); const c = document.querySelector('#overlay button.choice'); if (c) c.click() }, k)
    await pg.waitForTimeout(1500)
  }
  await pg.evaluate(() => { window.__mark('pause'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  await pg.waitForTimeout(900)
  await pg.evaluate(() => { window.__mark('resume'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  await pg.waitForTimeout(1200)
  const out = await pg.evaluate(() => ({ ev: window.__ev, marks: window.__marks, loaf: window.__loaf, gaps: window.__gaps, loafErr: window.__loafErr || null, stats: { warm: r3Stats.warm, gov: r3Stats.gov, fps: r3Stats.fps } }))
  console.log('marks'); for (const m of out.marks) console.log('  ', String(m.t).padStart(9), m.n)
  console.log('rAF gaps over 30 ms'); for (const g of out.gaps) console.log('  ', String(g.t).padStart(9), String(g.gap).padStart(7), g.state, 'heap MB', g.heapBefore, '->', g.heapAfter)
  console.log('events before each gap over 100 ms'); for (const g of out.gaps.filter(g => g.gap > 100 && g.t > 10000)) { console.log('  gap', g.t, g.gap, g.state); for (const e of out.ev.filter(e => e.t > g.t - g.gap - 700 && e.t <= g.t + 5)) console.log('      ', e.t, e.n, e.a, e.b); for (const m of out.marks.filter(m => m.t > g.t - g.gap - 900 && m.t <= g.t + 5)) console.log('       mark', m.t, m.n) }
  console.log('long animation frames', out.loafErr || '')
  for (const e of out.loaf) console.log('  ', String(e.t).padStart(9), 'dur', String(e.dur).padStart(6), 'render@', e.render, 'style@', e.style, 'block', e.block, JSON.stringify(e.scripts).slice(0, 260))
  console.log('stats', JSON.stringify(out.stats), 'errors', JSON.stringify(errs).slice(0, 300))
  await b.close()
})()
