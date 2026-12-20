// A small static web server for the browser tests, so that the game is opened over http the way players get it.
// Over file:// the browser blocks the animated hero, master and enemy models, and since the hand-built models were
// removed (December 2026) nothing would be drawn for heroes and masters. Read-only: it serves files of one folder,
// answers 404 for anything outside it and for /api/*. The cloud-save server is not part of the tests: /api/config gets
// an empty answer, which the game reads as "no sign-in here" (cloud.js, cloudStart), so it plays as a guest.
// serve(root) starts it at most once per root and process and returns its base address, e.g. http://127.0.0.1:53111/
// It is unref'd, so it never keeps a test process alive.
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process')
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
}
const started = new Map()
// A free port, found synchronously (pageUrl() is synchronous): a child process binds port 0 and reports it.
function freePort() {
  const code = "const s=require('net').createServer().listen(0,'127.0.0.1',()=>{process.stdout.write(String(s.address().port));s.close()})"
  return +execFileSync(process.execPath, ['-e', code], { encoding: 'utf8' }).trim()
}
function serve(root) {
  root = path.resolve(root)
  if (started.has(root)) return started.get(root)
  const port = freePort()
  const server = http.createServer((req, res) => {
    let rel
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { rel = null }
    const file = rel && path.resolve(root, '.' + rel)
    if (rel === '/api/config') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{}'); return }
    if (!file || rel.startsWith('/api/') || (file !== root && !file.startsWith(root + path.sep))) { res.writeHead(404); res.end(); return }
    fs.stat(file, (err, st) => {
      const f = !err && st.isDirectory() ? path.join(file, 'index.html') : file
      fs.readFile(f, (err2, body) => {
        if (err2) { res.writeHead(404); res.end(); return }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' })
        res.end(body)
      })
    })
  })
  server.on('error', err => { console.error('serve.cjs: test web server failed: ' + err.message); process.exitCode = 1 })
  server.listen(port, '127.0.0.1')
  server.unref()
  const base = 'http://127.0.0.1:' + port + '/'
  started.set(root, base)
  return base
}
module.exports = { serve }
