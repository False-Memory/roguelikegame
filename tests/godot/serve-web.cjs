#!/usr/bin/env node
// Plays the Godot build in the browser: serves godot/build/web/ (the "Web checks" export preset) on this computer only.
//   node tests/godot/serve-web.cjs            serve the build made last, at http://127.0.0.1:8060/
//   node tests/godot/serve-web.cjs --build    make the web build first (Godot, headless), then serve it
//   node tests/godot/serve-web.cjs --build-only   make it and stop
//   PORT=9000 node tests/godot/serve-web.cjs  another port
// Stop it with Ctrl+C. Only Node's own modules; it serves the files of that one folder, read-only, to this
// computer (127.0.0.1) only. The build is the no-threads web export, so no special server headers are needed.
// It must never be put on a sub-path of the live site (docs/port/blueprint.md, convention 22): the address here
// is its own origin, so the browser keeps this build's saves apart from the live game's.
// The recorded music is not in the build (it would make the download about 89 MB bigger): the game fetches a
// track from music/<name>.mp3 beside the page when it first wants it, and this server answers that address from
// the repository's assets/music/. The heroes' animated models (the lobby's turning figure, about 32 MB) are the same:
// fetched from heroes/<name>.glb beside the page when first shown, answered here from assets/heroes/; and the
// masters' models (about 41 MB) from bosses/models/<name>.glb, answered from assets/bosses/.
// /api/config answers as the cloud server does when no sign-in key is set ({"key":null,...}: guest play only), so
// the build's cloud sign-in stays off here; tests/godot/cloud-check.cjs hands start() a stand-in for /api/*.
const http = require('http'), fs = require('fs'), path = require('path'), { spawnSync } = require('child_process')

const REPO = path.resolve(__dirname, '..', '..')
const WEB = path.join(REPO, 'godot', 'build', 'web')
const MUSIC = path.join(REPO, 'assets', 'music')
const HEROES = path.join(REPO, 'assets', 'heroes')
const BOSSES = path.join(REPO, 'assets', 'bosses')
const GODOT = process.env.GODOT || 'C:/Users/Daniel Tian/godot/engine/Godot_v4.8-stable_win64_console.exe'
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm',
  '.pck': 'application/octet-stream', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.json': 'application/json', '.css': 'text/css; charset=utf-8', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary',
}

// Pre-bakes data/sound/sounds.json into godot/art/sfx/baked.sfx (QOA) if missing or stale (and Python is present).
function bakeSfx() {
  const inputs = [
    path.join(REPO, 'godot', 'data', 'sound', 'sounds.json'),
    path.join(REPO, 'godot', 'view', 'audio', 'sound_synth.gd'),
    path.join(REPO, 'godot', 'tools', 'bake_sfx.gd'),
    path.join(REPO, 'tools', 'qoa_pack.py'),
  ]
  const newest = Math.max(...inputs.filter(f => fs.existsSync(f)).map(f => fs.statSync(f).mtimeMs))
  const baked = path.join(REPO, 'godot', 'art', 'sfx', 'baked.sfx')
  if (fs.existsSync(baked) && fs.statSync(baked).mtimeMs >= newest) return ''
  const py = process.platform === 'win32' ? 'python' : 'python3'
  const chk = spawnSync(py, ['--version'], { encoding: 'utf8' })
  if (chk.error || chk.status !== 0) {
    // Do not pack a stale baked.sfx if Python isn't available to refresh it.
    try { fs.unlinkSync(baked) } catch {}
    return ''
  }
  const godotDir = path.join(REPO, 'godot')
  const buildDir = path.join(godotDir, 'build')
  fs.mkdirSync(buildDir, { recursive: true })
  fs.writeFileSync(path.join(buildDir, '.gdignore'), '')
  if (!fs.existsSync(path.join(godotDir, '.godot', 'global_script_class_cache.cfg'))) {
    const imp = spawnSync(GODOT, ['--headless', '--path', godotDir, '--import'],
      { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 5 * 60 * 1000 })
    if (imp.error) return 'Godot --import failed: ' + imp.error.message
  }
  const tmp = path.join(buildDir, 'sfx-pcm.tmp')
  try { fs.unlinkSync(tmp) } catch {}
  const r1 = spawnSync(GODOT, ['--headless', '--path', godotDir, '-s', 'res://tools/bake_sfx.gd', '--', tmp],
    { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 5 * 60 * 1000 })
  const out1 = (r1.stdout || '') + (r1.stderr || '')
  const bad1 = out1.split(/\r?\n/).filter(l => /ERROR|SCRIPT ERROR|Parse Error|Failed to load|Cannot/.test(l))
  if (r1.error || r1.status !== 0 || bad1.length || !fs.existsSync(tmp))
    return 'bake_sfx failed: ' + (bad1.slice(0, 10).join('\n') || out1)
  const r2 = spawnSync(py, [path.join(REPO, 'tools', 'qoa_pack.py'), tmp, baked], { encoding: 'utf8', maxBuffer: 64 << 20 })
  try { fs.unlinkSync(tmp) } catch {}
  if (r2.error || r2.status !== 0 || !fs.existsSync(baked)) return 'qoa_pack failed: ' + (r2.stderr || r2.stdout || '')
  return ''
}

// Makes the web build with the "Web checks" preset (godot/export_presets.cfg): the players' "Web" preset with the
// feature look_probe, which lets the look check's commands work (WebProbe). Returns '' when done, else why not.
function build() {
  fs.mkdirSync(WEB, { recursive: true })
  const sfxErr = bakeSfx()
  if (sfxErr) return sfxErr
  const r = spawnSync(GODOT, ['--headless', '--path', path.join(REPO, 'godot'), '--export-release', 'Web checks', 'build/web/index.html'],
    { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 15 * 60 * 1000 })
  const out = (r.stdout || '') + (r.stderr || '')
  const bad = out.split(/\r?\n/).filter(l => /ERROR|SCRIPT ERROR|Parse Error|Failed to load|Cannot/.test(l))
  if (r.error) return 'Godot could not be started: ' + r.error.message
  if (bad.length) return 'the export printed errors:\n' + bad.slice(0, 20).join('\n')
  for (const f of ['index.html', 'index.js', 'index.wasm', 'index.pck'])
    if (!fs.existsSync(path.join(WEB, f))) return 'the export did not write ' + f + '\n' + out.slice(-2000)
  return ''
}

// Serves root on 127.0.0.1:port, /music/ from music (the recordings; '' for none), /heroes/ from heroes (the
// models; '' for none) and /bosses/ from bosses (the masters' models; '' for none). Resolves to { server, base }. served counts the answers by first folder ('heroes', ...) and
// status, for the checks.
// api: (req, res, path) for every /api/ address (cloud-check's stand-in server), else /api/config says "no key".
function start(root, port, music = MUSIC, heroes = HEROES, bosses = BOSSES, api = null) {
  root = path.resolve(root)
  const server = http.createServer((req, res) => {
    let rel
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch { rel = null }
    // The same build at a path of the site, as the developers' test copy is served (docs/godot/launch.md, step 4).
    if (rel && rel.startsWith('/beta/')) rel = rel.slice('/beta'.length)
    let base = root
    const top = rel ? rel.split('/')[1] || '' : ''
    if (rel && rel.startsWith('/api/')) {
      if (api) return api(req, res, rel)
      res.writeHead(rel === '/api/config' ? 200 : 404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(rel === '/api/config' ? JSON.stringify({ key: null, issuer: null, legacyBridge: null }) : '{}')
      return
    }
    const count = (code, n) => { const k = top + ' ' + code; served[k] = served[k] || { n: 0, bytes: 0 }; served[k].n++; served[k].bytes += n }
    if (rel && music && rel.startsWith('/music/')) { base = path.resolve(music); rel = rel.slice('/music'.length) }
    else if (rel && heroes && rel.startsWith('/heroes/')) { base = path.resolve(heroes); rel = rel.slice('/heroes'.length) }
    else if (rel && bosses && rel.startsWith('/bosses/')) { base = path.resolve(bosses); rel = rel.slice('/bosses'.length) }
    const file = rel && path.resolve(base, '.' + rel)
    if (!file || (file !== base && !file.startsWith(base + path.sep))) { count(404, 0); res.writeHead(404); res.end(); return }
    fs.stat(file, (err, st) => {
      const f = !err && st.isDirectory() ? path.join(file, 'index.html') : file
      fs.readFile(f, (err2, body) => {
        if (err2) { count(404, 0); res.writeHead(404); res.end(); return }
        count(200, body.length)
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' })
        res.end(body)
      })
    })
  })
  const served = {}
  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', () => resolve({ server, served, base: 'http://127.0.0.1:' + server.address().port + '/' }))
  })
}

module.exports = { build, start, WEB, REPO, GODOT, MUSIC, HEROES, BOSSES }

if (require.main === module) {
  const args = process.argv.slice(2)
  if (args.includes('--build') || args.includes('--build-only')) {
    console.log('Making the web build (Godot, headless; about a minute)...')
    const err = build()
    if (err) { console.error('The web build failed: ' + err); process.exit(1) }
    console.log('Web build made in ' + WEB)
    if (args.includes('--build-only')) process.exit(0)
  }
  if (!fs.existsSync(path.join(WEB, 'index.html'))) {
    console.error('There is no web build yet in ' + WEB + '. Run: node tests/godot/serve-web.cjs --build')
    process.exit(1)
  }
  start(WEB, +(process.env.PORT || 8060)).then(({ base }) => {
    console.log('The Godot build is at ' + base + '  (open it in Edge or Chrome; Ctrl+C here stops it)')
  }, e => { console.error('Could not serve: ' + e.message); process.exit(1) })
}
