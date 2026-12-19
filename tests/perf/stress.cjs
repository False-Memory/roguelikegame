/*
 Mistbound 3D stress tool. Loads the game in headless Edge, starts a real run, builds a stress scene and
 measures it in REAL time (nothing is fast-forwarded; the game's own requestAnimationFrame loop drives it).

 Usage:
   node tests/perf/stress.cjs [options]

 Options (all optional):
   --stage N        0 Bamboo Court, 1 Ember Pass, 2 Moon Shrine, 3 Reedmist Ferry, 4 Frostbell Monastery,
                    5 Jade Gate Frontier (default 0)
   --hero N         hero index 0..6 (default 0). Locked heroes are unlocked for this test only
                    (isUnlocked is overridden in the page; nothing is saved).
   --foes N         keep about N live foes around the player: spawn() on a ring 160..500 units out,
                    topped up every 250 ms (default 0 = only the game's own director)
   --maxed          grant every weapon, passive, awakening and union (artGrant), as a late-run build
   --event id       start an event with evBegin(id). Use --event list to print the ids
   --boss           summon the stage boss now (runSummonBoss)
   --quality Q      high | medium | low (default high)
   --mode M         3d | 2d (default 3d). 2d is the classic renderer, handy as a baseline
   --size WxH       viewport in CSS px (default 1280x760), e.g. --size 390x844
   --seconds N      real-time measurement window after the scene is built (default 10)
   --shot out.png   screenshot at the end of the window (directory is created)
   --help           this text

 Test harness behaviour (so the run keeps going while being measured):
   - The player is kept alive: p.hp is reset to max before every tick (this is reported as keptAlive).
   - Level-up / choice cards are auto-picked (first enabled card).
   - Results overlays are not expected; if the run ends anyway, state is reported.

 Output: one JSON object on stdout:
   config, scene {foes, boss, event, build}, frames {count, nonRunning, avgMs, fpsAvg, p95Ms, maxMs,
   over20ms (share of frames over 20 ms), over33ms}, engine {fpsAvg, frameMsAvg, frameMsMax, callsAvg,
   callsMax, trisAvg, trisMax}, layers [{name, msPerFrame, shareOfFrame, calls, avgCallMs, maxCallMs}]
   (sorted by cost; includes layer:*, paint:* (2D paint planes), renderer.render (CPU submit only, not GPU
   time) and r3Frame total), memory {before, after} (renderer.info.memory geometries/textures),
   samples (fps / frameMs / calls / tris every 0.5 s), keptAlive, errors (page errors and console errors),
   screenshot.

 Notes:
   - Exit code is 1 when the page raised errors or the run could not start.
   - Browser: tests/lib/browser.cjs, headless (WebGL2 works headless). Override with env TEST_BROWSER.
   - Game dir: tests/lib/paths.cjs (env GAME_DIR overrides it).
   - Needs playwright-core: tests/node_modules (npm install inside tests/).
   - GPU time is not measured (no timer queries); frame time from rAF deltas includes it indirectly.

 Examples:
   node stress.cjs --foes 220 --maxed --event ambush --seconds 15 --shot out/a.png
   node stress.cjs --stage 2 --boss --quality low --size 390x844 --seconds 8
   node stress.cjs --mode 2d --foes 220 --maxed --seconds 10          (classic baseline)
*/
'use strict'
const path = require('path')
const fs = require('fs')
const T = require('../lib/paths.cjs'), { launch } = require('../lib/browser.cjs')

const PAGE = T.pageUrl()
const RING_KINDS = ['bandit', 'bandit', 'scout', 'archer', 'guard', 'bandit', 'warden']

function die(msg, code = 2) {
  console.error('stress.cjs: ' + msg)
  process.exit(code)
}

function usage() {
  const src = fs.readFileSync(__filename, 'utf8')
  console.log(src.slice(0, src.indexOf('*/') + 2).replace(/^\/\*|\*\/$/g, '').trim())
}

function parse(argv) {
  const o = { stage: 0, hero: 0, foes: 0, maxed: false, event: null, boss: false, quality: 'high', mode: '3d',
    size: [1280, 760], seconds: 10, shot: null }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const val = () => {
      if (i + 1 >= argv.length) die(a + ' needs a value')
      return argv[++i]
    }
    switch (a) {
      case '--help': case '-h': usage(); process.exit(0); break
      case '--stage': o.stage = Number(val()); break
      case '--hero': o.hero = Number(val()); break
      case '--foes': o.foes = Number(val()); break
      case '--maxed': o.maxed = true; break
      case '--event': o.event = val(); break
      case '--boss': o.boss = true; break
      case '--quality': o.quality = val(); break
      case '--mode': o.mode = val(); break
      case '--size': {
        const m = /^(\d+)x(\d+)$/.exec(val())
        if (!m) die('--size wants WxH, e.g. 1280x760')
        o.size = [Number(m[1]), Number(m[2])]
        break
      }
      case '--seconds': o.seconds = Number(val()); break
      case '--shot': o.shot = path.resolve(val()); break
      default: die('unknown option ' + a + ' (see --help)')
    }
  }
  if (![0, 1, 2, 3, 4, 5].includes(o.stage)) die('--stage must be 0..5')
  if (!(o.hero >= 0 && Number.isInteger(o.hero))) die('--hero must be 0..heroes.length-1')
  if (!(o.foes >= 0)) die('--foes must be >= 0')
  if (!['high', 'medium', 'low'].includes(o.quality)) die('--quality must be high, medium or low')
  if (!['3d', '2d'].includes(o.mode)) die('--mode must be 3d or 2d')
  if (!(o.seconds > 0)) die('--seconds must be > 0')
  return o
}

const sleep = ms => new Promise(r => setTimeout(r, ms))
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0)
const pct = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0)
const r2 = x => Math.round(x * 100) / 100

async function main() {
  const opt = parse(process.argv.slice(2))
  const errors = []
  const browser = await launch()
  const pg = await browser.newPage({ viewport: { width: opt.size[0], height: opt.size[1] } })
  pg.on('pageerror', e => errors.push('pageerror: ' + String(e) + (e && e.stack ? ' @ ' + String(e.stack).split('\n').slice(1, 3).join(' ').trim() : '')))
  pg.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()) })
  // Frame-rate cap (r3core.js r3Pace): Display (every refresh) so the tool measures raw work; env PACE=auto|N to test a cap.
  const pace = process.env.PACE ? (process.env.PACE === 'auto' ? 'auto' : +process.env.PACE) : 0
  await pg.addInitScript(v => { window.r3PacePin = v }, pace)
  const out = { config: opt, errors }
  try {
    await pg.goto(PAGE)
    await pg.waitForFunction(() => typeof r3Frame === 'function' && typeof start === 'function' && typeof artGrant === 'function', null, { timeout: 15000 })
    await sleep(400)

    if (opt.event === 'list') {
      const ids = await pg.evaluate(() => Object.keys(evDefs))
      console.log(ids.join('\n'))
      await browser.close()
      return
    }

    // Setup: stage, hero, graphics mode and quality, then start a real run.
    const setup = await pg.evaluate(o => {
      stage = o.stage
      chosen = o.hero
      if (!isUnlocked(chosen)) window.isUnlocked = () => true // test-only unlock, nothing is saved
      r3SetGfx({ mode: o.mode, quality: o.quality })
      start()
      return { state, webgl: r3Available(), heroes: heroes.length }
    }, opt)
    if (setup.state !== 'running') die('the run did not start (state ' + setup.state + ')')
    if (opt.hero >= setup.heroes) die('--hero out of range')

    // Let the first draw create the 3D view (r3Begin runs in draw()).
    await pg.waitForFunction(() => r3On || !r3Wanted(), null, { timeout: 5000 }).catch(() => {})
    await sleep(300)

    // Stress scene.
    const scene = await pg.evaluate(o => {
      const res = {}
      if (o.event) {
        if (!evDefs[o.event]) return { badEvent: Object.keys(evDefs) }
      }
      if (o.maxed) {
        const ids = [...Object.keys(arts), ...fusions.map(f => f.id)]
        // A few passes: awakenings and unions depend on earlier grants.
        for (let pass = 0; pass < 3; pass++) for (const id of ids) for (let k = 0; k < 6; k++) artGrant(id)
      }
      const kinds = ['bandit', 'bandit', 'scout', 'archer', 'guard', 'bandit', 'warden']
      if (o.foes > 0) {
        let guard = 0
        while (foes.length < o.foes && guard++ < o.foes * 2) {
          const a = Math.random() * Math.PI * 2, d = 160 + Math.random() * 340
          spawn(kinds[guard % kinds.length], { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, elite: guard % 20 === 0 })
        }
      }
      if (o.boss) runSummonBoss()
      if (o.event) evBegin(o.event)
      return res
    }, opt)
    if (scene.badEvent) {
      console.error('stress.cjs: unknown event "' + opt.event + '". Ids: ' + scene.badEvent.join(', '))
      await browser.close()
      process.exit(2)
    }

    // Install the timing wrappers (layers, paint planes, r3Frame, renderer.render) and the keep-alive.
    const installed = await pg.evaluate(() => {
      if (window.__stress) return 'already'
      const S = window.__stress = { keep: true, rec: false, frames: [], nonRunning: 0, last: 0, acc: {} }
      const add = (k, ms) => {
        if (!S.rec || state !== 'running') return
        const o = S.acc[k] || (S.acc[k] = { ms: 0, n: 0, max: 0 })
        o.ms += ms; o.n++; if (ms > o.max) o.max = ms
      }
      const ot = window.tick
      window.tick = function (dt) {
        if (S.keep && state === 'running' && p) p.hp = p.max
        const t0 = performance.now()
        try { return ot.call(this, dt) } finally { add('sim: tick()', performance.now() - t0) }
      }
      const wrapGlobal = (name, label) => {
        const f = window[name]
        if (typeof f !== 'function') return
        window[name] = function () {
          const t0 = performance.now()
          try { return f.apply(this, arguments) } finally { add(label, performance.now() - t0) }
        }
      }
      wrapGlobal('draw', 'draw() total (2D + 3D calls)')
      wrapGlobal('runDrawOverlay3d', 'overlay2d (screen HUD)')
      wrapGlobal('hud', 'hud() DOM update')
      let layers = 0
      for (const l of r3Layers) {
        if (!l.frame || l.__stress) continue
        l.__stress = true; layers++
        const f = l.frame, name = 'layer:' + (l.name || '?')
        l.frame = function (dt, t) {
          const t0 = performance.now()
          try { return f.call(this, dt, t) } finally { add(name, performance.now() - t0) }
        }
      }
      const pp = window.r3PaintPlane
      window.r3PaintPlane = function (w) {
        const t0 = performance.now()
        try { return pp.call(this, w) } finally { add('paint:' + w, performance.now() - t0) }
      }
      const rf = window.r3Frame
      window.r3Frame = function () {
        const t0 = performance.now()
        try { return rf.call(this) } finally { add('r3Frame total', performance.now() - t0) }
      }
      if (typeof r3Renderer !== 'undefined' && r3Renderer) {
        const R = r3Renderer, rr = R.render
        R.render = function (s, c) {
          const t0 = performance.now()
          try { return rr.call(this, s, c) } finally { add('renderer.render (CPU submit)', performance.now() - t0) }
        }
      }
      const loop = now => {
        if (S.rec) {
          if (S.last) { if (state === 'running') S.frames.push(now - S.last); else S.nonRunning++ }
          S.last = now
        } else S.last = 0
        requestAnimationFrame(loop)
      }
      requestAnimationFrame(loop)
      return { layers }
    })

    // Keep the scene full and the player alive while settling.
    const tops = async (N) => {
      await pg.evaluate(n => {
        if (state === 'choosing') {
          const b = document.querySelector('#overlay button.choice:not([disabled])')
          if (b) b.click()
        }
        if (n > 0 && state === 'running') {
          const kinds = ['bandit', 'bandit', 'scout', 'archer', 'guard', 'bandit', 'warden']
          let guard = 0
          while (foes.length < n && guard++ < 40) {
            const a = Math.random() * Math.PI * 2, d = 160 + Math.random() * 340
            spawn(kinds[guard % kinds.length], { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, elite: guard % 20 === 0 })
          }
        }
      }, N)
    }
    const sampleStats = () => pg.evaluate(() => ({
      fps: Math.round(r3Stats.fps * 100) / 100, frameMs: Math.round(r3Stats.frameMs * 100) / 100, calls: r3Stats.calls, tris: r3Stats.tris,
      foes: foes.length, state, t: Math.round(time * 100) / 100,
      mem: r3Renderer ? { geometries: r3Renderer.info.memory.geometries, textures: r3Renderer.info.memory.textures } : null
    }))
    const r2 = x => Math.round(x * 100) / 100

    for (let i = 0; i < 6; i++) { await tops(opt.foes); await sleep(250) }

    // Measurement window (real time).
    const memBefore = await pg.evaluate(() => r3Renderer ? { geometries: r3Renderer.info.memory.geometries, textures: r3Renderer.info.memory.textures } : null)
    await pg.evaluate(() => { const S = window.__stress; S.rec = true; S.frames = []; S.nonRunning = 0; S.acc = {}; S.last = 0 })
    const samples = []
    const endAt = Date.now() + opt.seconds * 1000
    let tick = 0
    while (Date.now() < endAt) {
      await tops(opt.foes)
      if (tick % 2 === 0) samples.push(await sampleStats())
      tick++
      await sleep(250)
    }
    const raw = await pg.evaluate(() => {
      const S = window.__stress
      S.rec = false
      return { frames: S.frames, nonRunning: S.nonRunning, acc: S.acc }
    })
    const memAfter = await pg.evaluate(() => r3Renderer ? { geometries: r3Renderer.info.memory.geometries, textures: r3Renderer.info.memory.textures } : null)
    const summary = await pg.evaluate(() => ({
      state, time: Math.round(time * 100) / 100, foesLive: foes.length, boss: !!boss, bossName: boss ? boss.name || null : null,
      event: run && run.ev ? run.ev.id : null, level: p ? p.level : null, kills: kills,
      build: p ? {
        weapons: Object.keys(p.weapons || {}).length, passives: Object.keys(p.passives || {}).length,
        awakened: Object.keys(p.awake || {}).length, unions: Object.keys(p.fused || {}).length,
        shots: artRun ? artRun.shots.length : 0, zones: artRun ? artRun.zones.length : 0
      } : null,
      r3On: r3On
    }))
    const sceneNote = await pg.evaluate(() => ({ keptAlive: !!window.__stress.keep }))
    if (opt.shot) {
      fs.mkdirSync(path.dirname(opt.shot), { recursive: true })
      await pg.screenshot({ path: opt.shot })
      out.screenshot = opt.shot
    }

    // Reduce.
    const d = raw.frames.slice().sort((a, b) => a - b)
    const frameAvg = mean(raw.frames)
    const frameCount = raw.frames.length
    const frameTotal = Math.max(1, frameCount)
    const layers = Object.entries(raw.acc).map(([name, o]) => ({
      name, msPerFrame: r2(o.ms / frameTotal), shareOfFrame: null, calls: o.n,
      avgCallMs: r2(o.ms / Math.max(1, o.n)), maxCallMs: r2(o.max)
    }))
    const total = layers.find(l => l.name === 'r3Frame total')
    if (total && total.msPerFrame > 0) for (const l of layers) l.shareOfFrame = r2(100 * l.msPerFrame / total.msPerFrame) + '%'
    layers.sort((a, b) => b.msPerFrame - a.msPerFrame)
    const engine = {
      fpsAvg: r2(mean(samples.map(s => s.fps))), frameMsAvg: r2(mean(samples.map(s => s.frameMs))),
      frameMsMax: r2(Math.max(0, ...samples.map(s => s.frameMs))),
      callsAvg: r2(mean(samples.map(s => s.calls))), callsMax: Math.max(0, ...samples.map(s => s.calls)),
      trisAvg: Math.round(mean(samples.map(s => s.tris))), trisMax: Math.max(0, ...samples.map(s => s.tris))
    }
    out.scene = Object.assign({ foesTarget: opt.foes, foesLiveAvg: r2(mean(samples.map(s => s.foes))), installed }, summary, sceneNote)
    out.frames = {
      count: frameCount, nonRunningSkipped: raw.nonRunning, avgMs: r2(frameAvg), fpsAvg: r2(frameAvg ? 1000 / frameAvg : 0),
      p95Ms: r2(pct(d, .95)), maxMs: r2(d.length ? d[d.length - 1] : 0),
      over20ms: r2(d.length ? d.filter(x => x > 20).length / d.length : 0),
      over33ms: r2(d.length ? d.filter(x => x > 33.4).length / d.length : 0)
    }
    const per = name => (layers.find(l => l.name === name) || { msPerFrame: 0 }).msPerFrame
    const drawMs = per('draw() total (2D + 3D calls)'), simMs = per('sim: tick()'), hudMs = per('hud() DOM update')
    out.frames.breakdownMs = { sim: simMs, draw: drawMs, hud: hudMs,
      untimedBetweenFrames: r2(Math.max(0, frameAvg - simMs - drawMs - hudMs)),
      note: 'untimed = rAF interval minus timed JS: GPU work, compositing and the browser itself' }
    out.engine = engine
    out.layers = layers
    out.memory = { before: memBefore, after: memAfter }
    out.samples = samples
    out.errors = errors.slice(0, 30)
    out.ok = errors.length === 0 && summary.state !== 'over'
    console.log(JSON.stringify(out, null, 1))
    await browser.close()
    process.exitCode = errors.length ? 1 : 0
  } catch (err) {
    out.fatal = String(err && err.stack || err)
    out.errors = errors.slice(0, 30)
    console.log(JSON.stringify(out, null, 1))
    await browser.close().catch(() => {})
    process.exitCode = 1
  }
}

main()
