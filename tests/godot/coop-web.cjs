#!/usr/bin/env node
// Two to four browsers play one co-op fight over the online test server: the pages are pressed as a player would, and
// the frame and fight-step times are the web build's own (WEBSTAT). Pictures go to tests/out/coop-web.
//   node tests/godot/coop-web.cjs [--no-build] [--players=2] [--secs=25] [--swarm]
// --swarm: the Swarm comes 10 seconds into the fight, for its crowd and frame times (measured on this one computer).
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')
const OUT = path.join(REPO, 'tests/out/coop-web')
const sleep = ms => new Promise(r => setTimeout(r, ms))
const arg = (k, d) => +(process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=')[1] || d
const N = arg('players', 2), SECS = arg('secs', 25), SWARM = process.argv.includes('--swarm')

async function open(browser, base, ws, i) {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  // A save with some progress, so that the first journey's questions do not come up.
  await page.addInitScript(v => localStorage.setItem('mistbound.survival.v1', v), fs.readFileSync(path.join(REPO, 'tests/saves/fix/now.json'), 'utf8'))
  const g = { page, log: [], errors: [] }
  page.on('pageerror', e => g.errors.push(e.message))
  page.on('console', m => { const t = m.text(); g.log.push(t); if (/SCRIPT ERROR|Parse Error|COOP refused/.test(t)) g.errors.push(t) })
  const warm = page.waitForEvent('console', { predicate: m => /^WEBWARM/.test(m.text()), timeout: 60000 })
  await page.goto(`${base}?probe&online=${encodeURIComponent(ws)}&token=${encodeURIComponent('player ' + (11 + i))}`)
  await warm
  g.call = c => page.evaluate(x => window.swornProbe(x), c)
  g.state = async () => {
    const line = page.waitForEvent('console', { predicate: m => m.text().startsWith('WEBCOOP '), timeout: 10000 })
    await g.call('coop')
    return (await line).text()
  }
  g.until = async (re, what, ms = 20000) => {
    const end = Date.now() + ms
    for (let s = ''; ; await sleep(200)) { s = await g.state(); if (re.test(s)) return s; assert(Date.now() < end, `player ${i}: ${what}: ${s}`) }
  }
  g.shot = name => page.screenshot({ path: path.join(OUT, name + '.png') })
  return g
}

;(async () => {
  if (!process.argv.includes('--no-build')) assert.equal(build(), '')
  fs.mkdirSync(OUT, { recursive: true })
  const { devServer } = await import('../../cloud/dev-online.js')
  const online = devServer()
  await new Promise(r => online.listen(0, '127.0.0.1', r))
  const ws = `ws://127.0.0.1:${online.address().port}/api/online`
  const { server, base } = await start(WEB, 0)
  const browser = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio'] })
  let games = []
  try {
    games = await Promise.all(Array.from({ length: N }, (_, i) => open(browser, base, ws, i)))
    const [a, ...rest] = games
    await a.until(/on=true/, 'connects')
    for (let i = 0; i < 6; i++) await a.call('confirm')
    await a.call('page:party')
    await sleep(700); await a.shot('page-name'); await a.call('confirm')   // the name rolled for a new player
    await sleep(700); await a.shot('page-no-party')
    await a.call('press:Gather a party')
    const code = /room=([A-Z]{6})/.exec(await a.until(/room=[A-Z]{6}/, 'has a party'))[1]
    for (const g of rest) {
      await g.until(/on=true/, 'connects'); for (let i = 0; i < 6; i++) await g.call('confirm')
      await g.call('join:' + code)
      await g.until(/room=[A-Z]{6}/, 'joins'); await g.call('page:party'); await sleep(500); await g.call('confirm'); await sleep(300)
      if (g !== rest[1]) { await g.call('press:›'); await sleep(500) }  // another hero than the host's (the third keeps the same)
      await g.call('press:Ready')
    }
    await a.until(new RegExp('players=' + N), 'sees them all')
    await sleep(700); await a.shot('page-party')
    await a.call('press:Begin together')
    await Promise.all(games.map(g => g.until(/fight: steps=[1-9]/, 'fights')))
    if (SWARM) await Promise.all(games.map(g => g.call('swarm_at:10')))
    const t0 = Date.now()
    let n = 0, worst = 0
    while (Date.now() - t0 < SECS * 1000) {
      const t = (Date.now() - t0) / 1000
      // Side by side in a slow circle; the last player walks off for a while near the end.
      await Promise.all(games.map((g, i) => {
        if (SWARM) g.page.keyboard.press('1').catch(() => {})  // the first card, so that the fight goes on
        const off = !SWARM && i === N - 1 && t > SECS - 9
        return g.call(off ? 'walk:1,0' : `walk:${Math.cos(t / 3).toFixed(2)},${Math.sin(t / 3).toFixed(2)}`)
      }))
      const s = await a.state()
      worst = Math.max(worst, +/waiting=(\d+)/.exec(s)?.[1] || 0)
      if (++n % 12 === 0) await games[n % 24 ? 0 : N - 1].shot('fight-' + String(Math.round(t)).padStart(2, '0'))
      await sleep(350)
    }
    await Promise.all(games.map((g, i) => g.shot('end-' + i)))
    const states = await Promise.all(games.map(g => g.state()))
    states.forEach(s => console.log(s))
    games.forEach((g, i) => console.log(`player ${i}: ` + g.log.filter(l => /^WEBSTAT/.test(l)).slice(SWARM ? -12 : -3).join('\n          ')))
    console.log('most steps waiting to be played:', worst)
    assert.equal(new Set(states.map(s => /build=(\w+)/.exec(s)[1])).size, 1)
    for (const s of states) assert.match(s, /on=true room=[A-Z]{6} players=/)
    games.forEach(g => assert.deepEqual(g.errors, []))
    console.log('COOP WEB PASSED')
  } catch (e) {
    await Promise.all(games.map((g, i) => g.shot('failure-' + i).catch(() => {})))
    games.forEach((g, i) => console.log(i, g.errors, g.log.slice(-12)))
    console.log('COOP WEB FAILED', e.message); process.exitCode = 1
  } finally { await browser.close(); server.close(); online.close(); online.closeAllConnections?.(); setTimeout(() => process.exit(), 200) }
})()
