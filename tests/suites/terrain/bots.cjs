// Terrain bot checks: determinism, walk-anywhere, dash tunnelling, foes reach the hero, arrows blocked, master shatter,
// and survival of a circling bot with vs without terrain. Usage: node bots.cjs [part] (part: all|walk|reach|surv)
const path = require('path')
const T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const P = T.pageUrl()
const part = process.argv[2] || 'all'
;(async () => {
  const b = await launch()
  const pg = await b.newPage({ viewport: { width: 1280, height: 760 } })
  const errs = []; pg.on('pageerror', e => errs.push(String(e))); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()) })
  await pg.goto(P); await pg.waitForFunction(() => typeof start === 'function' && typeof terRefresh === 'function'); await pg.waitForTimeout(500)
  await pg.evaluate(() => {
    r3SetGfx({ mode: '2d' })
    window.T = {
      begin(st, seed, on = true) {
        if (state !== 'ready') { end(false); hallShow?.(); state = 'ready' }
        stage = st; chosen = 0; ter.on = on; ter.testSeed = seed
        start()
      },
      calm() { run.spawnIn = 1e9; run.nextElite = 1e9; run.nextStorm = 1e9; run.bossAt = Infinity; run.slots = []; p.goal = 1e9 },
      inside() { return terBlocked(p.x, p.y, 13.5) },
      find(type) {
        const T = terTypes[ter.stage]
        for (let rr = 2; rr < 40; rr++) for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== rr) continue
          if (terHash(i, j, ter.seed) >= T.share) continue
          const s = terMakeSolid(i, j, T, ter.seed)
          if (s && s.type === type) return s
        }
      }
    }
  })
  const out = {}
  if (part === 'all' || part === 'walk') {
    out.determinism = await pg.evaluate(() => {
      const sig = () => ter.solids.map(s => s.type + Math.round(s.x) + ',' + Math.round(s.y)).sort().join(';') + '|' + ter.breaks.map(s => s.type + Math.round(s.x)).sort().join(';')
      T.begin(2, 777); tick(1 / 60); const a = sig(); T.begin(2, 777); tick(1 / 60); const b2 = sig(); T.begin(2, 778); tick(1 / 60); const c2 = sig()
      return { same: a === b2, differs: a !== c2, solids: ter.solids.length, breaks: ter.breaks.length,
        clear: ter.solids.every(s => Math.hypot(s.x, s.y) >= 400) && ter.breaks.every(s => Math.hypot(s.x, s.y) >= 400) }
    })
    // walk 60 s in 8 directions in every trial, dashing every 0.6 s; never inside a solid after runSolids
    out.walk = await pg.evaluate(() => {
      const res = []
      const dirs = [0, 45, 90, 135, 180, 225, 270, 315]
      const offs = [0, 50, -50, 85, -85]
      for (let st = 0; st < 6; st++) for (let seed = 1; seed <= 2; seed++) {
        let inside = 0, minProg = 1
        for (const deg of dirs) {
          T.begin(st, seed * 1000 + st); T.calm(); foes = []
          const ox = p.x, oy = p.y, ux = Math.cos(deg * Math.PI / 180), uy = Math.sin(deg * Math.PI / 180)
          let dashT = 0, oi = 0, hold = 0, lx = p.x, ly = p.y, chk = 0
          for (let t = 0; t < 3600; t++) {
            p.hp = p.max; T.calm(); if (state !== 'running') break
            const a = (deg + offs[oi]) * Math.PI / 180; stick = { dx: Math.cos(a) * 50, dy: Math.sin(a) * 50 }
            if ((dashT -= 1 / 60) <= 0) { dashT = .6; p.charges = p.dashCharges; dash() }
            tick(1 / 60)
            if (T.inside()) inside++
            if ((hold -= 1 / 60) <= 0 && oi) oi = 0
            if (++chk >= 15) {
              const moved = Math.hypot(p.x - lx, p.y - ly); chk = 0; lx = p.x; ly = p.y
              if (moved < p.speed * .25 * .3) { oi = (oi % (offs.length - 1)) + 1; hold = .8 }
            }
          }
          stick = null
          const prog = ((p.x - ox) * ux + (p.y - oy) * uy) / (p.speed * runTune.heroSpeed * 60)
          minProg = Math.min(minProg, prog)
        }
        keys.clear()
        res.push({ st, seed, minProg: +minProg.toFixed(3), inside })
      }
      return res
    })
    out.arrow = await pg.evaluate(() => {
      const res = []
      for (const st of [0, 4, 5]) {
        T.begin(st, 55); T.calm(); foes = []
        const type = terTypes[st].solids.find(s => s.shape === 1).type, s = T.find(type)
        p.x = s.x; p.y = s.y + s.hh + 30; ter.ci = NaN; tick(1 / 60)
        let hurts = 0; const off = gameOn('hurt', () => hurts++)
        runShoot(s.x, s.y - s.hh - 120, Math.PI / 2, 310, 8, 'arrow')
        for (let t = 0; t < 120; t++) { T.calm(); p.inv = 0; p.hp = p.max; tick(1 / 60) }
        off()
        // control: same arrow from the side with nothing in between
        let hurts2 = 0; const off2 = gameOn('hurt', () => hurts2++)
        runShoot(p.x - 60, p.y, 0, 310, 8, 'arrow')
        for (let t = 0; t < 120; t++) { T.calm(); p.inv = 0; p.hp = p.max; tick(1 / 60) }
        off2()
        res.push({ st, type, blockedHurts: hurts, openHurts: hurts2 })
      }
      return res
    })
    out.master = await pg.evaluate(() => {
      T.begin(0, 91); T.calm(); foes = []
      let s = T.find('wall') || T.find('boulder'); p.x = s.x; p.y = s.y + 200; ter.ci = NaN; tick(1 / 60); s = terLive.get(s.id)
      runSummonBoss(); boss.x = s.x; boss.y = s.y - s.hh - boss.r - 20; boss.charge = 0.001
      let ticks = 0; for (; ticks < 120 && !s.shatterT; ticks++) { T.calm(); p.hp = p.max; tick(1 / 60) }
      return { shattered: !!s.shatterT, ticks, gone: ter.gone.has(s.id) }
    })
  }
  if (part === 'all' || part === 'reach') {
    out.reach = await pg.evaluate(() => {
      const res = [], process_on = d => d.shape ? [true, false] : [true]
      for (let st = 0; st < 6; st++) for (const def of terTypes[st].solids) for (const on of (process_on(def))) {
        T.begin(st, 321); T.calm(); foes = []
        const s = T.find(def.type); if (!on) { ter.on = false; terClearAll() } if (!s) { res.push({ st, type: def.type, missing: true }); continue }
        p.x = s.x; p.y = s.y + s.hh + 16; ter.ci = NaN; keys.clear(); tick(1 / 60)
        for (let k = 0; k < 200; k++) {
          const a = -Math.PI / 2 + (Math.random() - .5) * 2, d = 300 + Math.random() * 200
          const e = spawn('bandit', { x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d }); if (e) { e.hp = e.max = 1e9 }
        }
        const F = foes.slice(); const minD = F.map(() => 1e9), hist = F.map(() => [])
        for (let t = 0; t < 360; t++) {
          T.calm(); p.hp = p.max; p.inv = 1; tick(1 / 60)
          F.forEach((e, i) => { const d = Math.hypot(e.x - p.x, e.y - p.y) - e.r - 14; if (d < minD[i]) minD[i] = d; if (t % 30 === 0) hist[i].push([e.x, e.y]) })
        }
        // stuck: touching a solid and moved < 5 over the last 3 s
        let stuck = 0
        F.forEach((e, i) => { const h = hist[i], a = h[h.length - 7], z = h[h.length - 1]; if (a && Math.hypot(z[0] - a[0], z[1] - a[1]) < 5 && terBlocked(e.x, e.y, e.r + 1) && minD[i] > 60) stuck++ })
        const reached = minD.filter(d => d < 70).length, near = minD.filter(d => d < 200).length
        res.push({ st, type: def.type, on, near, alive: F.filter(e => !e.dead).length, reached, stuck })
      }
      return res
    })
  }
  if (part === 'all' || part === 'surv') {
    out.surv = await pg.evaluate(() => {
      const runOne = (st, seed, on) => {
        let s = seed; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647
        T.begin(st, 4242 + seed, on); p.goal = 5
        const w = .22
        for (let t = 0; t < 60 * 420; t++) {
          if (state === 'choosing') { document.querySelector('#overlay button.choice')?.click(); if (state === 'choosing') state = 'running' }
          if (state !== 'running') break
          run.bossAt = Infinity
          const a = time * w; stick = { dx: Math.cos(a) * 50, dy: Math.sin(a) * 50 }
          tick(1 / 60)
        }
        stick = null
        return Math.round(time)
      }
      const R = Math.random, res = { on: [], off: [] }
      for (const st of [0, 5]) for (let seed = 1; seed <= 3; seed++) { res.on.push(runOne(st, seed * 7919, true)); res.off.push(runOne(st, seed * 7919, false)) }
      Math.random = R
      const avg = a => a.reduce((x, y) => x + y, 0) / a.length
      res.avgOn = avg(res.on); res.avgOff = avg(res.off); res.ratio = +(res.avgOn / res.avgOff).toFixed(3)
      return res
    })
  }
  console.log(JSON.stringify(out))
  console.log('errors', errs.slice(0, 5))
  await b.close()
})()
