'use strict'
const T = require('../../lib/paths.cjs'), B = require('../../lib/browser.cjs')
const GAME = T.GAME
const PAGE = T.pageUrl()
const sleep = ms => new Promise(r => setTimeout(r, ms))

async function launch() {
  return B.launch({ args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] })
}
// Fresh context = fresh localStorage, so unlocking heroes in-page never persists anything.
async function newPage(browser, size = [1280, 760], mode = '3d') {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] } })
  await ctx.addInitScript(m => { try { localStorage.setItem('mistbound.gfx.v1', JSON.stringify({ mode: m })) } catch {} }, mode)
  const pg = await ctx.newPage()
  const errors = []
  pg.on('pageerror', e => errors.push('pageerror: ' + String(e).slice(0, 300)))
  pg.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 300)) })
  pg.__errors = errors
  pg.__ctx = ctx
  await pg.goto(PAGE)
  await pg.waitForTimeout(700)
  await pg.evaluate(() => { for (let i = 0; i < account.heroes.length; i++) { try { account.heroes[i].recruited = true } catch {} } window.isUnlocked = () => true })
  return pg
}
// Start a run in the page (direct start(); heroes unlocked in-page only).
async function startRun(pg, stage, hero) {
  return pg.evaluate(([s, h]) => {
    if (state !== 'ready') { try { ready() } catch (e) { return 'ready failed ' + e } }
    stage = s; chosen = h
    start()
    return state
  }, [stage, hero])
}
// Fast-forward `secs` seconds of sim at 1/60, auto-picking cards, keeping the player alive.
async function ff(pg, secs, god = true) {
  return pg.evaluate(([n, god]) => {
    let picks = 0, over = false
    for (let i = 0; i < n * 60; i++) {
      if (state === 'choosing') {
        const b = document.querySelector('#overlay button.choice:not([disabled])') || document.querySelector('#overlay button.choice')
        if (b) { b.click(); picks++ }
        if (state === 'choosing') { try { resume() } catch {} }
      }
      if (state === 'over') { over = true; break }
      if (god && p) p.hp = p.max
      if (state === 'running') tick(1 / 60)
    }
    return { picks, over, state, time }
  }, [secs, god])
}
// Installs counters around every 2D painter that has a native 3D counterpart.
const INSTALL_WRAPS = () => {
  if (window.__w) return
  const C = window.__w = { hero: 0, foe: 0, boss: 0, drop: 0, held: 0, auras: 0, zones: 0, artfx: 0, status: 0, shots: 0,
    hz: {}, fx: {}, frames: 0 }
  const wrap = (obj, k, fn) => { const o = obj[k]; obj[k] = function () { fn.apply(this, arguments); return o.apply(this, arguments) } }
  const g = window
  g.runDrawHero = (o => function () { C.hero++; return o.apply(this, arguments) })(runDrawHero)
  g.runDrawFoe = (o => function (e) { (e && (e.boss || e.kind === 'rival')) ? C.boss++ : C.foe++; return o.apply(this, arguments) })(runDrawFoe)
  g.runDrawDrop = (o => function () { C.drop++; return o.apply(this, arguments) })(runDrawDrop)
  g.artDrawHeld = (o => function () { C.held++; return o.apply(this, arguments) })(artDrawHeld)
  g.artDrawAuras = (o => function () { C.auras++; return o.apply(this, arguments) })(artDrawAuras)
  g.artDrawStatus = (o => function () { C.status++; return o.apply(this, arguments) })(artDrawStatus)
  g.artDrawFx = (o => function () { C.artfx++; return o.apply(this, arguments) })(artDrawFx)
  g.artDrawLob = (o => function () { C.shots++; return o.apply(this, arguments) })(artDrawLob)
  for (const k of Object.keys(artShotLooks)) wrap(artShotLooks, k, () => { C.shots++ })
  for (const k of Object.keys(artZoneLooks)) wrap(artZoneLooks, k, () => { C.zones++ })
  for (const k of Object.keys(runDrawHazard)) wrap(runDrawHazard, k, () => { C.hz[k] = (C.hz[k] || 0) + 1 })
  g.runDrawEffects = (o => function (filter) {
    return o.call(this, filter && (f => { const r = filter(f); if (r) { const k = runFxKind(f); C.fx[k] = (C.fx[k] || 0) + 1 } return r }))
  })(runDrawEffects)
}
const RESET_WRAPS = () => { const C = window.__w; for (const k of Object.keys(C)) { if (typeof C[k] === 'number') C[k] = 0; else if (typeof C[k] === 'object') C[k] = {} } }
// Real frames: reset counters, wait, read; flags that are native while their painter ran = DOUBLE RENDER.
async function frames(pg, ms = 700) {
  await pg.evaluate(INSTALL_WRAPS)
  await pg.evaluate(RESET_WRAPS)
  await pg.evaluate(() => { const S = window.__s = { n: 0, ms: 0, t0: performance.now(), on: true }; const f = () => { if (!S.on) return; S.n++; S.ms += r3Stats.frameMs; requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await pg.waitForTimeout(ms)
  return pg.evaluate(() => {
    const C = window.__w, N = r3Native, bad = []
    const chk = (flag, n, what) => { if (flag && n > 0) bad.push('DOUBLE RENDER ' + what + ' x' + n) }
    chk(N.hero, C.hero, 'hero (runDrawHero)')
    chk(N.foes, C.foe, 'foes (runDrawFoe)')
    chk(N.bosses, C.boss, 'bosses/rival (runDrawFoe)')
    chk(N.drops, C.drop, 'drops')
    chk(N.held, C.held, 'held (artDrawHeld)')
    chk(N.auras, C.auras, 'auras')
    chk(N.zones, C.zones, 'zones')
    chk(N.artfx, C.artfx, 'artfx (artDrawFx)')
    chk(N.status, C.status, 'status')
    chk(N.shots, C.shots, 'shots')
    for (const k of Object.keys(C.hz)) if (N.hazards.has(k)) bad.push('DOUBLE RENDER hazard ' + k + ' x' + C.hz[k])
    for (const k of Object.keys(C.fx)) if (N.effects.has(k)) bad.push('DOUBLE RENDER effect ' + k + ' x' + C.fx[k])
    window.__s.on = false
    const S = window.__s, real = { fps: +(S.n * 1000 / (performance.now() - S.t0)).toFixed(1), frameMs: +(S.ms / Math.max(1, S.n)).toFixed(2) }
    return { r3On, state, real, painterCalls: JSON.parse(JSON.stringify(C)), bad,
      stats: Object.assign({}, r3Stats), mem: Object.assign({}, r3Renderer?.info.memory || {}),
      programs: r3Renderer?.info.programs?.length, foes: foes.length,
      drawCalls: r3Renderer?.info.render.calls, tris: r3Renderer?.info.render.triangles }
  })
}
const nativeFlags = pg => pg.evaluate(() => Object.assign({}, r3Native, { effects: [...r3Native.effects], hazards: [...r3Native.hazards] }))
module.exports = { launch, newPage, startRun, ff, frames, nativeFlags, sleep, PAGE, GAME }
