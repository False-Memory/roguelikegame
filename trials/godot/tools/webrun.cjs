// Serves a Godot web export from a folder on 127.0.0.1 and opens it in headless Edge (no window appears).
//   node webrun.cjs <folder with index.html> [seconds=8] [screenshot.png] [width=1920] [height=1080]
// Prints every console line of the page, the bytes served per file (raw size and what a gzip / brotli server would
// send), the time to the first console line, and page errors. The server and the browser are closed at the end.
// Env: WEBRUN_URLQUERY="?a=b" is appended to the address; WEBRUN_UNTIL="text" ends the run early when a console line
// contains that text; WEBRUN_EVAL="js expression" is evaluated in the page at the end and printed;
// WEBRUN_ARGS="--flag ..." are extra browser arguments. The page's frame timing (rAF) is recorded as well.
// The browser is the one tests/lib/browser.cjs picks: Edge on Windows, else Chrome; TEST_BROWSER overrides it.
// It needs playwright-core in tests/node_modules (see tests/README.md).
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib')
const { launch } = require(path.join(__dirname, '..', '..', '..', 'tests', 'lib', 'browser.cjs'))
const [dir, secs = '8', shot = '', w = '1920', h = '1080'] = process.argv.slice(2)
if (!dir || !fs.existsSync(path.join(dir, 'index.html'))) { console.error('usage: node webrun.cjs <folder with index.html> [seconds] [screenshot.png] [w] [h]'); process.exit(2) }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.pck': 'application/octet-stream', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon' }
const served = {}
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html'
  const file = path.join(dir, rel)
  if (!file.startsWith(path.resolve(dir)) && !path.resolve(file).startsWith(path.resolve(dir))) { res.writeHead(403); res.end(); return }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('not found'); return }
    served[rel] = buf.length
    // Cross-origin isolation headers: harmless for a no-threads export, needed for a threads export.
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store' })
    res.end(buf)
  })
})
server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port
  const url = 'http://127.0.0.1:' + port + '/index.html' + (process.env.WEBRUN_URLQUERY || '')
  const browser = await launch({ args: (process.env.WEBRUN_ARGS || '').split(' ').filter(Boolean) })
  const page = await browser.newPage({ viewport: { width: +w, height: +h } })
  // Frame timing in the page: rAF deltas, and how long each rAF callback (Godot's frame on the main thread) ran.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.__fr = { ts: [], busy: [] }
    window.requestAnimationFrame = cb => raf(ts => { const a = performance.now(); cb(ts); const b = performance.now(); window.__fr.ts.push(ts); window.__fr.busy.push(b - a) })
  })
  const t0 = Date.now()
  let first = null, done = null
  const until = process.env.WEBRUN_UNTIL
  const ended = new Promise(r => { done = r })
  page.on('console', m => { const t = m.text(); if (first === null) first = Date.now() - t0; console.log('[page ' + ((Date.now() - t0) / 1000).toFixed(2) + 's] ' + t); if (until && t.includes(until)) done() })
  page.on('pageerror', e => console.log('[pageerror] ' + e.message))
  await page.goto(url)
  await Promise.race([ended, new Promise(r => setTimeout(r, +secs * 1000))])
  if (shot) { await page.screenshot({ path: shot }); console.log('screenshot ' + shot) }
  if (process.env.WEBRUN_EVAL) { try { console.log('[eval] ' + JSON.stringify(await page.evaluate(process.env.WEBRUN_EVAL))) } catch (e) { console.log('[eval error] ' + e.message) } }
  await browser.close()
  server.close()
  let raw = 0, gz = 0, br = 0
  for (const f of Object.keys(served)) {
    const buf = fs.readFileSync(path.join(dir, f))
    const g = zlib.gzipSync(buf, { level: 9 }).length
    const b = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9 } }).length
    raw += buf.length; gz += g; br += b
    console.log('served ' + f.padEnd(34) + (buf.length / 1048576).toFixed(2).padStart(7) + ' MB raw ' + (g / 1048576).toFixed(2).padStart(6) + ' gzip ' + (b / 1048576).toFixed(2).padStart(6) + ' brotli')
  }
  console.log('TOTAL served ' + (raw / 1048576).toFixed(2) + ' MB raw, ' + (gz / 1048576).toFixed(2) + ' MB gzip, ' + (br / 1048576).toFixed(2) + ' MB brotli(q9); first console line after ' + first + ' ms')
})
