// Phase profile of the JavaScript twin (FightSoa) with the V8 sampling profiler (no timers in the code).
//   node jsprof.cjs node|edge [heroes=1] [warm=1000] [n=10000]
// Each sample goes to the nearest enclosing phase function on its stack (rnd/key/put/pair/move go to their caller's phase).
const path = require('path')
const [where = 'node', NH = '1', WARM = '1000', NT = '10000'] = process.argv.slice(2)
const PH = { moveHeroes: 'heroes', moveFoes: 'foes chase+contact', separate: 'push apart', weapons: 'weapons scan+spawn+aura scan',
  damage: 'damage', stepShots: 'shots step+hit tests', collect: 'drops collect', ageFx: 'effects age', levels: 'levels+respawn+refill',
  respawn: 'levels+respawn+refill', refill: 'levels+respawn+refill' }
function analyse(profile, n) {
  const nodes = new Map(profile.nodes.map(x => [x.id, x])), parent = new Map()
  for (const x of profile.nodes) for (const c of x.children || []) parent.set(c, x.id)
  const cache = new Map(), out = new Map()
  let inTick = 0
  for (let i = 0; i < profile.samples.length; i++) {
    const id = profile.samples[i], ms = profile.timeDeltas[i] / 1000
    if (!cache.has(id)) {
      let ph = null, k = id, sawTick = false
      for (; k !== undefined; k = parent.get(k)) {
        const f = nodes.get(k).callFrame
        if (!/twin\.js/.test(f.url)) continue
        if (!ph && PH[f.functionName]) ph = PH[f.functionName]
        if (f.functionName === 'tick') { sawTick = true; if (!ph) ph = 'tick self'; break }
      }
      cache.set(id, sawTick ? ph : null)
    }
    const ph = cache.get(id)
    if (!ph) continue
    inTick += ms; out.set(ph, (out.get(ph) || 0) + ms)
  }
  console.log(`JSPROF ${where} heroes=${NH} sampled_in_tick_ms_per_step=${(inTick / n).toFixed(4)}`)
  for (const [k, v] of [...out].sort((a, b) => b[1] - a[1])) console.log(`  ${(v / n).toFixed(5).padStart(9)} ms ${(100 * v / inTick).toFixed(1).padStart(5)}%  ${k}`)
}
function runTicks(K, nh, warm, n) {
  const f = new K(nh, 12345)
  for (let t = 0; t < warm; t++) f.tick()
  const t0 = performance.now()
  for (let t = 0; t < n; t++) f.tick()
  return performance.now() - t0
}
;(async () => {
  if (where === 'node') {
    const { FightSoa } = require('./twin.js')
    const inspector = require('inspector'), ses = new inspector.Session(); ses.connect()
    const post = (m, p) => { let r; ses.post(m, p || {}, (e, v) => { if (e) throw e; r = v }); return r }
    const f = new FightSoa(+NH, 12345)
    for (let t = 0; t < +WARM; t++) f.tick()
    post('Profiler.enable'); post('Profiler.setSamplingInterval', { interval: 25 }); post('Profiler.start')
    const t0 = performance.now()
    for (let t = 0; t < +NT; t++) f.tick()
    const el = performance.now() - t0
    const { profile } = post('Profiler.stop')
    console.log(`wall ms/step while profiled ${(el / +NT).toFixed(4)}`)
    analyse(profile, +NT)
  } else {
    // the browser tests/lib/browser.cjs picks (Edge on Windows, else Chrome; TEST_BROWSER overrides)
    const { launch } = require(path.join(__dirname, '..', '..', '..', '..', 'tests', 'lib', 'browser.cjs'))
    const b = await launch()
    const pg = await b.newPage()
    await pg.goto('file:///' + path.join(__dirname, '..', 'jsweb', 'index.html').replace(/\\/g, '/').replace(/ /g, '%20') + '?reps=0')
    await pg.waitForTimeout(300)
    const cdp = await pg.context().newCDPSession(pg)
    await pg.evaluate(([nh, warm]) => { window.__f = new FightSoa(nh, 12345); for (let t = 0; t < warm; t++) __f.tick() }, [+NH, +WARM])
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 25 }); await cdp.send('Profiler.start')
    const el = await pg.evaluate(n => { const t0 = performance.now(); for (let t = 0; t < n; t++) __f.tick(); return performance.now() - t0 }, +NT)
    const { profile } = await cdp.send('Profiler.stop')
    console.log(`wall ms/step while profiled ${(el / +NT).toFixed(4)}`)
    analyse(profile, +NT)
    await b.close()
  }
})()
