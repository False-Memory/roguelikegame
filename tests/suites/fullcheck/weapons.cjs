// Contact sheet of every weapon, awakening and union in arts.js.
// Usage: node weapons.cjs [--only id,id] [--secs 4] [--sheets-only]
'use strict'
const fs = require('fs'), path = require('path')
const L = require('./lib.cjs')
const T = require('../../lib/paths.cjs')
const DIR = T.out('weapons3d', 'shots'), OUT = T.out('weapons3d')
fs.mkdirSync(DIR, { recursive: true })
const args = process.argv.slice(2)
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null }
const SECS = +(opt('secs') || 4), ONLY = opt('only') ? opt('only').split(',') : null

;(async () => {
  let list = []
  const browser = await L.launch()
  let pg = await L.newPage(browser)
  list = await pg.evaluate(() => [
    ...Object.values(arts).filter(a => a.kind === 'weapon').map(a => ({ key: a.id, type: 'weapon', hero: a.hero ?? 0 })),
    ...Object.values(arts).filter(a => a.kind === 'weapon' && a.awaken).map(a => ({ key: 'aw_' + a.id, id: a.id, type: 'awaken', hero: a.hero ?? 0 })),
    ...fusions.map(f => ({ key: 'union_' + f.id, id: f.id, type: 'union', hero: f.hero ?? 0 }))
  ])
  for (const x of list) if (!x.id) x.id = x.key
  if (ONLY) list = list.filter(x => ONLY.includes(x.key))
  console.log(list.length, 'arts')
  const report = []
  if (!args.includes('--sheets-only')) {
    let n = 0
    for (const x of list) {
      if (n++ % 8 === 7) { await pg.__ctx.close(); pg = await L.newPage(browser) }
      const rec = { key: x.key, type: x.type, errors: [], file: path.join(DIR, x.key + '.png') }
      const before = pg.__errors.length
      try {
        const st = await L.startRun(pg, n % 3, x.hero)
        await pg.waitForTimeout(400)
        rec.setup = await pg.evaluate(x => {
          p.weaponSlots = p.passiveSlots = p.inscriptionSlots = 99
          for (const k of Object.keys(p.weapons)) delete p.weapons[k]
          for (const k of Object.keys(p.awake)) delete p.awake[k]
          for (const k of Object.keys(p.fused || {})) delete p.fused[k]
          artRun.ws = {}
          const full = id => { for (let i = 0; i < 6; i++) artGrant(id) }
          if (x.type === 'weapon') { for (let i = 0; i < 3; i++) artGrant(x.id) }
          else if (x.type === 'awaken') { const a = arts[x.id]; full(a.awaken.needs); full(x.id) }
          else {
            const f = fusions.find(f => f.id === x.id)
            for (const w of f.needs) { full(arts[w].awaken.needs); full(w) }
            const ok = artGrant(x.id)
            if (!ok) return 'union not forged'
          }
          // keep alive, auto-pick cards, keep ~25 foes around
          clearInterval(window.__iv)
          window.__iv = setInterval(() => {
            p.hp = p.max
            if (state === 'choosing') { document.querySelector('#overlay button.choice')?.click() }
            if (state === 'running') {
              const kinds = ['bandit', 'scout', 'archer', 'guard', 'bandit', 'warden']
              let g = 0
              while (foes.length < 25 && g++ < 30) { const a = Math.random() * 6.28, d = 90 + Math.random() * 300; spawn(kinds[g % 6], { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d }) }
            }
          }, 120)
          return { weapons: Object.keys(p.weapons), awake: Object.keys(p.awake), fused: Object.keys(p.fused || {}) }
        }, x)
        if (rec.setup === 'union not forged') rec.errors.push('union not forged')
        await pg.waitForTimeout(SECS * 1000)
        rec.state = await pg.evaluate(() => ({ r3On, state, foes: foes.length, shots: artRun?.shots.length, zones: artRun?.zones.length, vfx: artRun?.vfx.length }))
        await pg.screenshot({ path: rec.file })
        await pg.evaluate(() => clearInterval(window.__iv))
      } catch (e) { rec.errors.push('HARNESS ' + String(e).slice(0, 200)) }
      rec.errors.push(...pg.__errors.slice(before))
      rec.errors = [...new Set(rec.errors)]
      report.push(rec)
      console.log(rec.errors.length ? 'FAIL' : 'ok  ', x.key, rec.state ? JSON.stringify(rec.state) : '', rec.errors.slice(0, 2).join(' | '))
    }
    fs.writeFileSync(path.join(OUT, 'weapons.json'), JSON.stringify(report, null, 1))
  }
  // contact sheets
  const files = list.filter(x => fs.existsSync(path.join(DIR, x.key + '.png')))
  const PER = 12
  const sheets = []
  const sp = await (await browser.newContext({ viewport: { width: 1920, height: 1520 } })).newPage()
  for (let s = 0; s * PER < files.length; s++) {
    const chunk = files.slice(s * PER, s * PER + PER)
    const html = `<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(3,640px);font:bold 22px sans-serif">` +
      chunk.map(x => `<div style="position:relative;width:640px;height:380px"><img src="${require('url').pathToFileURL(path.join(DIR, x.key + '.png')).href}" width=640 height=380>` +
        `<div style="position:absolute;left:6px;top:6px;color:#fff;background:#000a;padding:2px 8px;border-radius:4px">${x.key}</div></div>`).join('') + '</body>'
    const hp = path.join(OUT, `_sheet${s}.html`)
    fs.writeFileSync(hp, html)
    await sp.goto(require('url').pathToFileURL(hp).href)
    await sp.waitForTimeout(600)
    const out = path.join(DIR, `_contact_${s + 1}.png`)
    await sp.screenshot({ path: out, clip: { x: 0, y: 0, width: 1920, height: Math.ceil(chunk.length / 3) * 380 } })
    sheets.push(out)
  }
  console.log('sheets', sheets)
  await browser.close()
})().catch(e => { console.error(e); process.exit(1) })
