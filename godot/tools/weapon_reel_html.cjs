#!/usr/bin/env node
// The browser game's side of tools/weapon_reel.gd: the same scenes (tools/weapon_reel.json) played in the browser
// game itself, frame by frame, and saved as <out>/<scene>/0001.jpg and on, 30 for each second of the fight.
//   node godot/tools/weapon_reel_html.cjs --out=<folder> [--only=hush,echo] [--every=2]
// CHROME_ARGS="--use-angle=gl-egl" draws on a Linux graphics card with no window, faster; but with an NVIDIA card
// the browser game's flying waves and crescents then show as white blots, so compare with the software renderer.
// It needs Google Chrome (CHROME names another) and Node 22; it installs nothing. The game is served to this computer
// alone and the browser is given no other address, so nothing leaves it.
'use strict'
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os')
const { spawn } = require('child_process')
const ROOT = path.resolve(__dirname, '..', '..')
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1]
const OUT = arg('out'), ONLY = arg('only') ? arg('only').split(',') : null, EVERY = +(arg('every') || 1)
if (!OUT) { console.log('needs --out=<folder>'); process.exit(1) }
const scenes = JSON.parse(fs.readFileSync(path.join(__dirname, 'weapon_reel.json'), 'utf8')).filter(s => !s.new && (!ONLY || ONLY.includes(s.id)))
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.json': 'application/json', '.svg': 'image/svg+xml' }
const sleep = ms => new Promise(r => setTimeout(r, ms))

const server = http.createServer((q, r) => {
  const p = path.normalize(path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')))
  if (!p.startsWith(ROOT + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' })
  fs.createReadStream(p).pipe(r)
})

// Runs in the page before its scripts: frames by hand once __hand is set, and the same random numbers every time.
const EARLY = () => {
  localStorage.setItem('mistbound.gfx.v1', JSON.stringify({ mode: '3d', quality: 'high' }))
  const raf = window.requestAnimationFrame.bind(window), real = performance.now.bind(performance)
  let q = [], now = 0
  window.requestAnimationFrame = f => window.__hand ? q.push(f) : raf(f)
  performance.now = () => window.__hand ? now : real()
  window.__take = () => { now = real(); window.__hand = true }
  window.__frame = ms => { now += ms; const run = q; q = []; for (const f of run) f(now) }
  let s = 7
  Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
// Starts a scene's fight.
const BEGIN = d => {
  r3PaceGate = () => true
  isUnlocked = () => true
  hudTryAutoChoice = () => true
  const real = window.__hurt || (window.__hurt = hurt)
  hurt = d.hurt ? real : () => {}
  if (state !== 'ready') ready()
  stage = 0; chosen = d.hero
  start()
  p.stars = 5
  p.x = 420; p.y = 330
  for (const k of ['weapons', 'awake', 'fused']) for (const id of Object.keys(p[k])) delete p[k][id]
  Object.assign(p.weapons, d.weapons)
  for (const id of d.awake) p.awake[id] = true
  for (const id of d.fused) p.fused[id] = true
  artRun.ws = {}
  foes.length = 0
  r3Cam.x = p.x; r3Cam.y = p.y
  const fit = window.__fit || (window.__fit = r3CamFit)
  r3CamFit = () => { r3Cam.zoom = r3Cam.zoomT = 0; fit(); r3Cam.dist *= d.zoom || .72 }
  return state
}
// One frame of the scene: two steps of the fight and its picture.
const FRAME = (d, shoot) => {
  p.hp = p.max; run.queue.length = 0
  if (state !== 'running') state = 'running'
  const t = time, leg = t % 4
  let mx = 0, my = 0
  if (d.move === 'walk') { if (leg < 1.2) { mx = 1; my = .25 } else if (leg >= 2 && leg < 3.2) { mx = -1; my = -.25 } }
  else if (d.move === 'circle') { mx = Math.cos(t * 1.9); my = Math.sin(t * 1.9) }
  else if (d.move === 'run') mx = t % 6 < 3 ? 1 : -1
  stick = mx || my ? { id: -1, x: 0, y: 0, dx: mx * 90, dy: my * 90 } : null
  let n = foes.filter(e => e.hp > 0 && !e.dead).length
  const kinds = ['bandit', 'scout', 'guard']
  while (n < 14) {
    const a = n * 2.4 + t * .6, r = 130 + (n % 5) * 38
    const e = spawn(kinds[n % 3], { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * .8 })
    if (!e) break
    if (!d.soft) e.hp = e.max = 1e6
    e.speed *= d.stay ? 0 : .35
    n++
  }
  if (d.shells) for (const at of [4.5, 8.6667]) if (t < at && t + 1 / 30 >= at) runStorm()
  // A frame that is not kept is played but not drawn.
  const draw3 = r3Renderer.render, hook = r3Hooks.render
  if (!shoot) { r3Renderer.render = () => {}; r3Hooks.render = null }
  __frame(1000 / 30)
  if (!shoot) { r3Renderer.render = draw3; r3Hooks.render = hook; return '' }
  const c = window.__c || (window.__c = Object.assign(document.createElement('canvas'), { width: 960, height: 540 })), g = c.getContext('2d')
  g.fillRect(0, 0, 960, 540)
  for (const v of document.querySelectorAll('canvas')) if (v.width > 400 && getComputedStyle(v).display !== 'none' && v.getBoundingClientRect().width > 900) g.drawImage(v, 0, 0, 960, 540)
  return c.toDataURL('image/jpeg', .93)
}

;(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const port = server.address().port, prof = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-'))
  const chrome = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof,
    '--no-first-run', '--mute-audio', '--window-size=960,540', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', ...(process.env.CHROME_ARGS || '').split(' ').filter(Boolean), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] })
  const ws = await new Promise((ok, no) => { let s = ''; chrome.stderr.on('data', b => { s += b; const m = s.match(/ws:\/\/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]) }); chrome.on('exit', () => no(new Error('Chrome stopped: ' + s.slice(-400)))) })
  const tab = (await (await fetch(`http://127.0.0.1:${ws}/json`)).json()).find(t => t.type === 'page')
  const sock = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => { sock.onopen = r })
  let id = 0; const wait = new Map()
  sock.onmessage = m => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id) }
    if (d.method === 'Runtime.exceptionThrown') console.log('PAGE ' + (d.params.exceptionDetails.exception?.description || '').slice(0, 300)) }
  const send = (method, params = {}) => new Promise(r => { wait.set(++id, r); sock.send(JSON.stringify({ id, method, params })) })
  const run = async (f, ...a) => { const r = await send('Runtime.evaluate', { expression: `(${f})(${a.map(x => JSON.stringify(x)).join(',')})`, returnByValue: true, awaitPromise: true })
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'page error'); return r.result.result.value }
  await send('Runtime.enable'); await send('Page.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 960, height: 540, deviceScaleFactor: 1, mobile: false })
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${EARLY})()` })
  try {
    for (const d of scenes) {
      await send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html` })
      for (let i = 0; i < 60 && !(await run(() => typeof ready === 'function' && document.readyState === 'complete')); i++) await sleep(500)
      await sleep(1500)
      await run(BEGIN, d)
      // The hero's, the foes' and the weapons' models come over http.
      await sleep(+(process.env.LOAD_MS || 6000))
      await run(BEGIN, d)
      await run(() => { __take(); __frame(16) ; return 0 })
      await sleep(100)
      const dir = path.join(OUT, d.id); fs.mkdirSync(dir, { recursive: true })
      const pre = Math.round(d.pre * 30), n = Math.round(d.secs * 30)
      for (let i = 1; i <= pre + n; i++) {
        const shoot = i > pre && (i - pre) % EVERY === 0
        const u = await run(FRAME, d, shoot)
        if (shoot) fs.writeFileSync(path.join(dir, String((i - pre) / EVERY).padStart(4, '0') + '.jpg'), Buffer.from(u.split(',')[1], 'base64'))
      }
      console.log('REEL', d.id, await run(() => r3Renderer.getContext().getParameter(r3Renderer.getContext().getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL || 7937) + ' r3On=' + r3On + ' state=' + state))
    }
  } finally { sock.close(); chrome.removeAllListeners('exit'); chrome.kill(); server.close(); await sleep(500); fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }) }
})().catch(e => { console.error(e); process.exit(1) })
