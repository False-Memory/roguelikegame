// Full 3D check: stages x heroes, events, bosses, rival, maxed build, 3d<->2d switch, 5-run memory.
// Usage: node fullcheck.cjs [--only matrix|events|bosses|maxed|switch|memory] [--secs 40]
'use strict'
const fs = require('fs'), path = require('path')
const L = require('./lib.cjs')
const OUT = require('../../lib/paths.cjs').out('fullcheck')
const args = process.argv.slice(2)
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null }
const only = opt('only'), SECS = +(opt('secs') || 40)
const want = n => !only || only === n
const results = []
let browser

async function scenario(name, stage, hero, fn, o = {}) {
  const rec = { name, stage, hero, errors: [], notes: [] }
  const t0 = Date.now()
  let pg
  try {
    pg = await L.newPage(browser, [1280, 760])
    const st = await L.startRun(pg, stage, hero)
    if (st !== 'running') rec.notes.push('start() left state=' + st)
    await pg.waitForTimeout(500)
    rec.start = await pg.evaluate(() => ({ r3On, state }))
    if (!rec.start.r3On) rec.notes.push('r3On false after start')
    await fn(pg, rec)
    rec.native = await L.nativeFlags(pg)
  } catch (e) { rec.errors.push('HARNESS: ' + String(e).slice(0, 300)) }
  if (pg) {
    rec.errors.push(...pg.__errors)
    if (o.shot) { try { await pg.screenshot({ path: path.join(OUT, o.shot) }) } catch {} }
    await pg.__ctx.close()
  }
  rec.errors = [...new Set(rec.errors)]
  rec.secs = +((Date.now() - t0) / 1000).toFixed(1)
  const bad = (rec.frames || []).flatMap(f => f.bad || [])
  rec.double = [...new Set(bad)]
  results.push(rec)
  console.log(`${rec.errors.length || rec.double.length ? 'FAIL' : 'ok  '} ${name} err=${rec.errors.length} double=${rec.double.length} ${rec.secs}s`)
}
const grabFrames = async (pg, rec, n = 3) => {
  rec.frames = rec.frames || []
  for (let i = 0; i < n; i++) { rec.frames.push(await L.frames(pg, 500)); await pg.evaluate(() => { if (state === 'running') for (let i = 0; i < 20; i++) tick(1 / 60) }) }
}
const summarize = async (pg, rec) => { rec.end = await pg.evaluate(() => ({ time: Math.round(time), level: p?.level, foes: foes.length, state, hp: p?.hp })) }

;(async () => {
  browser = await L.launch()
  if (want('matrix')) for (let s = 0; s < 6; s++) for (let h = 0; h < 7; h++)
    await scenario(`matrix s${s} h${h}`, s, h, async (pg, rec) => {
      rec.ff = await L.ff(pg, SECS); await summarize(pg, rec); await grabFrames(pg, rec)
    }, { shot: `matrix_s${s}_h${h}.png` })

  if (want('events')) {
    const ids = await (async () => { const pg = await L.newPage(browser); const r = await pg.evaluate(() => Object.keys(evDefs)); await pg.__ctx.close(); return r })()
    for (const id of ids) await scenario(`event ${id}`, id === 'moon' || id === 'shrine' ? 2 : 0, 0, async (pg, rec) => {
      rec.ff = await L.ff(pg, 10)
      rec.ev = await pg.evaluate(id => { try { evBegin(id); return run.ev ? run.ev.id : 'none' } catch (e) { return 'ERR ' + e } }, id)
      for (const secs of [3, 6, 8]) { await L.ff(pg, secs); await grabFrames(pg, rec, 1) }
      rec.evAfter = await pg.evaluate(() => run.ev ? run.ev.phase : 'ended')
    }, { shot: `event_${id}.png` })
  }

  if (want('bosses')) {
    for (let s = 0; s < 6; s++) await scenario(`boss stage${s}`, s, s % 4, async (pg, rec) => {
      await L.ff(pg, 20)
      rec.boss = await pg.evaluate(() => { runSummonBoss(); return boss ? { name: boss.name, kind: boss.kind } : null })
      for (let i = 0; i < 3; i++) { await L.ff(pg, 4); await grabFrames(pg, rec, 1) }
    }, { shot: `boss_s${s}.png` })
    await scenario('rival', 0, 0, async (pg, rec) => {
      await L.ff(pg, 20)
      rec.rival = await pg.evaluate(() => { evBegin('rival'); return run.ev?.id })
      for (let i = 0; i < 4; i++) { await L.ff(pg, 4); await grabFrames(pg, rec, 1) }
      rec.rivalFoe = await pg.evaluate(() => foes.some(e => e.kind === 'rival'))
    }, { shot: 'rival.png' })
    // wave 7: every hero as the rival (game.js evRivals may not list them yet, so the look is forced)
    for (let h = 0; h < 7; h++) await scenario(`rival h${h}`, (h + 2) % 6, (h + 1) % 7, async (pg, rec) => {
      await L.ff(pg, 12)
      rec.rival = await pg.evaluate(h => { evBegin('rival'); const s = run.ev; if (s && s.who) { s.who = { name: 'Test Rival ' + h, hero: h }; sprites.rivals[h] = sprites.rivals[h] || sprite(avatar(h)) } return run.ev?.id }, h)
      for (let i = 0; i < 3; i++) { await L.ff(pg, 4); await grabFrames(pg, rec, 1) }
      rec.rivalFoe = await pg.evaluate(() => { const e = foes.find(e => e.kind === 'rival'); return e ? e.look : null })
      if (rec.rivalFoe !== 'rival' + h) rec.notes.push('rival look ' + rec.rivalFoe)
    }, { shot: `rival_h${h}.png` })
  }

  if (want('maxed')) for (let h = 0; h < 7; h++)
    await scenario(`maxed h${h}`, h % 3, h, async (pg, rec) => {
      await L.ff(pg, 20)
      rec.build = await pg.evaluate(() => {
        p.weaponSlots = p.passiveSlots = p.inscriptionSlots = 99
        const ids = [...Object.keys(arts), ...fusions.map(f => f.id)]
        for (let pass = 0; pass < 3; pass++) for (const id of ids) for (let k = 0; k < 6; k++) { try { artGrant(id) } catch (e) { return 'ERR ' + id + ' ' + e } }
        const kinds = ['bandit', 'scout', 'archer', 'guard', 'warden', 'bandit']
        for (let i = 0; i < 120; i++) { const a = Math.random() * 6.28, d = 150 + Math.random() * 350; spawn(kinds[i % 6], { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, elite: i % 15 === 0 }) }
        return { w: Object.keys(p.weapons), awake: Object.keys(p.awake), fused: Object.keys(p.fused) }
      })
      for (let i = 0; i < 4; i++) { await L.ff(pg, 4); await grabFrames(pg, rec, 1) }
      await summarize(pg, rec)
    }, { shot: `maxed_h${h}.png` })

  if (want('switch')) await scenario('switch 3d->2d->3d', 0, 0, async (pg, rec) => {
    await L.ff(pg, 25); await grabFrames(pg, rec, 1)
    const a = await pg.evaluate(() => { r3SetGfx({ mode: '2d' }); return r3On })
    await pg.waitForTimeout(600); await L.ff(pg, 5)
    rec.in2d = await pg.evaluate(() => ({ r3On, bodyR3: document.body.classList.contains('r3'), state }))
    await pg.waitForTimeout(500)
    await pg.evaluate(() => r3SetGfx({ mode: '3d' }))
    await pg.waitForTimeout(900); await L.ff(pg, 5)
    rec.back3d = await pg.evaluate(() => ({ r3On, bodyR3: document.body.classList.contains('r3'), state }))
    await grabFrames(pg, rec, 2)
    if (rec.in2d.r3On) rec.errors.push('r3On still true after switching to 2d')
    if (!rec.back3d.r3On) rec.errors.push('r3On false after switching back to 3d')
    await pg.evaluate(() => { for (let i = 0; i < 3; i++) { r3SetGfx({ mode: '2d' }); r3SetGfx({ mode: '3d' }) } })
    await pg.waitForTimeout(800)
    rec.afterFlips = await pg.evaluate(() => ({ r3On, mem: Object.assign({}, r3Renderer.info.memory) }))
  }, { shot: 'switch.png' })

  if (want('memory')) {
    const rec = { name: 'memory 5 runs', errors: [], runs: [], notes: [] }
    const pg = await L.newPage(browser)
    // The models load while the game runs; on a busy PC they came in the middle of the measured runs and looked like a
    // leak. So each run is measured once none has been on its way for a second and a half (20 s at most).
    const loading = new Set(); let last = Date.now()
    pg.on('request', r => { if (/\/assets\/(heroes|enemies|bosses|weapons)\//.test(r.url())) { loading.add(r); last = Date.now() } })
    for (const over of ['requestfinished', 'requestfailed']) pg.on(over, r => { if (loading.delete(r)) last = Date.now() })
    const modelsIn = async () => { for (const t = Date.now(); (loading.size || Date.now() - last < 1500) && Date.now() - t < 20000;) await pg.waitForTimeout(100) }
    try {
      for (let i = 0; i < 5; i++) {
        const st = await L.startRun(pg, 0, 0)
        await pg.waitForTimeout(500)
        await modelsIn()
        await L.ff(pg, 25)
        await pg.evaluate(() => { for (let k = 0; k < 40; k++) spawn('bandit', { x: p.x + 200 + k * 4, y: p.y + 100 }) ; for (let j = 0; j < 8; j++) artGrant(['sword','fan','staff','daggers','bell','palm','talisman','hammer'][j]) })
        await L.ff(pg, 10)
        await modelsIn()
        const f = await L.frames(pg, 600)
        const js = await pg.evaluate(() => performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null)
        rec.runs.push({ run: i, start: st, mem: f.mem, programs: f.programs, jsHeapMB: js, r3On: f.r3On, bad: f.bad })
        if (f.bad.length) rec.notes.push(...f.bad)
        await pg.evaluate(() => { end(false); }); await pg.waitForTimeout(300)
        await pg.evaluate(() => { ready() }); await pg.waitForTimeout(500)
        rec.runs[i].afterLobby = await pg.evaluate(() => ({ r3On, mem: Object.assign({}, r3Renderer?.info.memory || {}) }))
      }
      const g = rec.runs.map(r => r.mem.geometries), t = rec.runs.map(r => r.mem.textures)
      rec.geomGrowth = g[4] - g[2]; rec.texGrowth = t[4] - t[2]; rec.warmupGeom = g[2] - g[0]  // runs 1-2 may lazily create shared resources; judge growth over runs 3-5
      if (rec.geomGrowth > 2 || rec.texGrowth > 1) rec.errors.push(`MEMORY LEAK? geometries ${g.join('>')} textures ${t.join('>')}`)
    } catch (e) { rec.errors.push('HARNESS: ' + String(e).slice(0, 300)) }
    rec.errors.push(...pg.__errors); rec.errors = [...new Set(rec.errors)]
    await pg.__ctx.close()
    results.push(rec)
    console.log(`${rec.errors.length ? 'FAIL' : 'ok  '} memory geom=${rec.runs.map(r => r.mem.geometries)} tex=${rec.runs.map(r => r.mem.textures)}`)
  }
  await browser.close()

  const tag = only || 'all'
  fs.writeFileSync(path.join(OUT, `fullcheck-${tag}.json`), JSON.stringify(results, null, 1))
  let md = `# fullcheck (${tag}) ${new Date().toISOString()}\n\n| scenario | errors | double renders | fps | frameMs | calls | tris | notes |\n|---|---|---|---|---|---|---|---|\n`
  for (const r of results) {
    const f = (r.frames || []).slice(-1)[0] || {}, s = Object.assign({}, f.stats, f.real)
    md += `| ${r.name} | ${r.errors.length} | ${r.double?.length || 0} | ${s.fps ?? ''} | ${s.frameMs?.toFixed?.(1) ?? ''} | ${s.calls ?? ''} | ${s.tris ?? ''} | ${(r.notes || []).join('; ')} |\n`
  }
  md += '\n## Details\n'
  const all = [...new Set(results.flatMap(r => r.errors.map(e => e)))]
  for (const r of results) if (r.errors.length || r.double?.length) md += `\n### ${r.name}\n${r.errors.map(e => '- ERR ' + e).join('\n')}\n${(r.double || []).map(e => '- ' + e).join('\n')}\n`
  fs.writeFileSync(path.join(OUT, `fullcheck-${tag}.md`), md)
  console.log('wrote', path.join(OUT, `fullcheck-${tag}.md`))
})().catch(e => { console.error(e); process.exit(1) })
