#!/usr/bin/env node
// The Swarm event's frame time in the Godot web build, in a headless browser (no window appears): stage 1 is played
// for BASE_S seconds, then 180 ordinary foes are added (the probe's "crowd:180") and played for CROWD_S seconds, for
// comparison, then the Swarm begins (the probe's "swarm" command, its warning first) and is played for SWARM_S
// seconds, the hero's health put back to full every few seconds ("mend") so the crowd stays up. Frame times are
// measured in the page (rAF) for both parts and printed as INFO lines with the most foes standing (the probe's
// WEBSTAT lines); SWARM CHECK PASSED, or FAILED on a script error in the page. The numbers depend on this computer
// and are reported, not judged.
//   node tests/godot/swarm-check.cjs              build the web export first (the "Web checks" preset)
//   node tests/godot/swarm-check.cjs --no-build   use the build made last
//   SWARM_S=50 BASE_S=15 CROWD_S=20 ...           the parts' lengths (defaults 50, 15 and 20; CROWD_S=0 skips it)
// Needs tests/node_modules (playwright-core, tests/README.md). Not part of tests/all.cjs.
const { build, start, WEB } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')

const SWARM_S = Number(process.env.SWARM_S || 50), BASE_S = Number(process.env.BASE_S || 15), CROWD_S = Number(process.env.CROWD_S || 20)
const sleep = ms => new Promise(r => setTimeout(r, ms))
const quant = (ft, f) => ft.length ? ft[Math.min(ft.length - 1, Math.floor(f * ft.length))].toFixed(1) : 'NaN'
const line = ft => `raf_frames=${ft.length} frame_avg_ms=${ft.length ? (ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(2) : 'NaN'} frame_p50_ms=${quant(ft, 0.5)} frame_p95_ms=${quant(ft, 0.95)} frame_p99_ms=${quant(ft, 0.99)} frame_max_ms=${quant(ft, 1)} over_20ms=${ft.filter(t => t > 20).length}`

async function main() {
  if (!process.argv.includes('--no-build')) {
    const err = build()
    if (err) { console.log('FAIL the web build: ' + err); return false }
  }
  const { server, base } = await start(WEB, 0)
  const browser = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio'] })
  const bad = []
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
    const page = await context.newPage()
    const log = []
    page.on('console', m => { log.push(m.text()); if (/SCRIPT ERROR|^ERROR|USER ERROR/.test(m.text())) bad.push(m.text()) })
    page.on('pageerror', e => bad.push('page error: ' + e.message))
    await page.goto(base + '?probe')
    const end = Date.now() + 90000
    // The world's shaders too: what is measured here is the fight.
    while (Date.now() < end && !log.some(l => /^WEBWARM/.test(l))) await sleep(100)
    if (!log.some(l => /^WEBWARM/.test(l))) throw new Error('the world was not ready')
    await page.focus('canvas')
    await page.keyboard.press('Escape'); await sleep(300)
    const call = c => page.evaluate(x => window.swornProbe(x), c)
    const pick = async () => {
      const states = log.filter(l => /^WEBSTATE/.test(l))
      if (states.length && /CHOOSING/.test(states[states.length - 1])) { await page.keyboard.press('Digit1'); await sleep(150) }
    }
    // Plays for s seconds (moving in a square, answering hands, mending), returns the sorted frame times and the
    // most foes a WEBSTAT line saw.
    const play = async s => {
      await page.evaluate(() => { window.__ft = []; let last = performance.now(); const f = t => { window.__ft.push(t - last); last = t; if (window.__ft.length < 100000) requestAnimationFrame(f) }; requestAnimationFrame(f) })
      const from = log.length, stop = Date.now() + s * 1000, keys = ['KeyD', 'KeyS', 'KeyA', 'KeyW']
      for (let i = 0; Date.now() < stop; i++) {
        await pick(); await call('mend')
        const k = keys[i % 4]
        await page.keyboard.down(k); await sleep(700); await page.keyboard.up(k)
      }
      const ft = (await page.evaluate(() => window.__ft)).slice(5).sort((a, b) => a - b)
      const stats = log.slice(from).filter(l => /^WEBSTAT /.test(l))
      const foes = Math.max(0, ...stats.map(l => +((l.match(/foes=(\d+)/) || [0, 0])[1])))
      return { ft, foes, stats }
    }
    await call('look:0')
    await sleep(2000)
    const b = await play(BASE_S)
    console.log(`INFO swarm-check before ${line(b.ft)} foes_max=${b.foes}`)
    // The same number of ordinary foes first (every kind, some elites), for comparison, and so that the swarm's
    // kinds have been drawn once before it comes.
    if (CROWD_S > 0) {
      await call('crowd:180')
      const c = await play(CROWD_S)
      for (const l of c.stats) console.log('INFO swarm-check ' + l)
      console.log(`INFO swarm-check crowd ${line(c.ft)} foes_max=${c.foes}`)
    }
    await call('swarm')
    const s = await play(SWARM_S)
    for (const l of log.slice(-40).filter(l => /draws=/.test(l))) console.log('INFO swarm-check ' + l)
    for (const l of s.stats) console.log('INFO swarm-check ' + l)
    console.log(`INFO swarm-check swarm ${line(s.ft)} foes_max=${s.foes}`)
    const slow = log.filter(l => /^WEBSLOW/.test(l))
    if (slow.length) console.log('INFO swarm-check slow frames: ' + slow.slice(0, 10).join(' | '))
    if (!log.some(l => /swarm/i.test(l) && /^WEBCALL swarm/.test(l))) bad.push('the swarm command was not answered')
    await context.close()
  } catch (e) {
    bad.push(String(e && e.stack || e))
  } finally {
    await browser.close()
    server.close()
  }
  for (const b of bad) console.log('FAIL ' + b)
  return bad.length === 0
}

main().then(ok => { console.log(ok ? 'SWARM CHECK PASSED' : 'SWARM CHECK FAILED'); process.exit(ok ? 0 : 1) })
