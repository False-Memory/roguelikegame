#!/usr/bin/env node
// Takes the stages' scenery out of the browser game, whose models are built in code as a fight starts
// (src/view3d/world/): the solids and breakables of every stage, the plants, rocks and boards one walks through, the
// paved ground of the last three stages' start and the ground's glowing cracks and glitter. It writes
//   <out>/models.json                 the shapes, for tools/world_models.gd, which makes art/world/*.res of them
//   godot/art/world/*.webp            the paved starts and the ground's glow
//   godot/data/view/scenery.json      the numbers that go with them (StageScenery)
//   godot/tests/view/scenery_tiles.json   where the plants and stones of some tiles stand, for the test of StageDress
// Run it, then the other, after a model of the browser game has changed:
//   node godot/tools/world_models.cjs --out=<folder>
//   Godot --headless --path godot --script res://tools/world_models.gd -- --from=<folder>
// It needs what the browser tests need (tests/README.md). The game is served to this computer alone.
'use strict'
const fs = require('fs'), path = require('path'), http = require('http')
const ROOT = path.resolve(__dirname, '..', '..')
const { launch } = require(path.join(ROOT, 'tests', 'lib', 'browser.cjs'))
const OUT = (process.argv.find(a => a.startsWith('--out=')) || '').slice(6)
if (!OUT) { console.log('needs --out=<folder>'); process.exit(1) }
const ART = path.join(ROOT, 'godot', 'art', 'world'), DATA = path.join(ROOT, 'godot', 'data', 'view', 'scenery.json')
const TILES = path.join(ROOT, 'godot', 'tests', 'view', 'scenery_tiles.json')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.json': 'application/json' }
const server = http.createServer((q, r) => {
  const p = path.normalize(path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')))
  if (!p.startsWith(ROOT + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { r.writeHead(404); return r.end() }
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' })
  fs.createReadStream(p).pipe(r)
})

// In the page, with the stage's fight running: everything of its scenery.
const TAKE = st => {
  const r = (x, k) => Math.round(x * k) / k
  const srgb = x => { x = Math.max(0, Math.min(1, x)); return Math.round(255 * (x <= .0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - .055)) }
  // One list of welded points: x y z, normal, colour (sRGB bytes), glow (-1 a fluttering leaf, over 1 a flame, 9 the
  // ink outline, which the browser game draws as a second mesh turned inside out and swollen by def.ink).
  const shape = (geo, ink, inkCol) => {
    const a = geo.attributes, P = a.position, N = a.normal, C = a.color, G = a.glow, I = a.inkN, ix = geo.index.array
    const at = new Map(), v = [], idx = []
    const point = (i, out) => {
      const g = out ? 9 : r(G.getX(i), 100)
      const p = out ? [r(P.getX(i) + I.getX(i) * ink, 500), r(P.getY(i) + I.getY(i) * ink, 500), r(P.getZ(i) + I.getZ(i) * ink, 500), 0, 1, 0, ...inkCol, g]
        : [r(P.getX(i), 500), r(P.getY(i), 500), r(P.getZ(i), 500), r(N.getX(i), 250), r(N.getY(i), 250), r(N.getZ(i), 250),
          srgb(C.getX(i)), srgb(C.getY(i)), srgb(C.getZ(i)), g]
      const k = p.join()
      let n = at.get(k)
      if (n === undefined) { n = v.length / 10; at.set(k, n); v.push(...p) }
      return n
    }
    const tri = (a, b, c) => { if (a !== b && b !== c && a !== c) idx.push(a, b, c) }
    // three.js draws triangles that run counter-clockwise, Godot clockwise ones.
    for (let i = 0; i < ix.length; i += 3) tri(point(ix[i]), point(ix[i + 2]), point(ix[i + 1]))
    if (ink) for (let i = 0; i < ix.length; i += 3) if (G.getX(ix[i]) >= 0) tri(point(ix[i], 1), point(ix[i + 1], 1), point(ix[i + 2], 1))
    return { v, idx }
  }
  const W = r3w.W, L = r3kLookNow, hex = c => '#' + c.getHexString(), num = (a, k) => a.map(x => r(x, k || 100))
  const dir = r3wRng, out = { shapes: {}, types: {}, dress: {} }
  r3terBuild(st)
  const T = terTypes[st], tab = r3terTable[st]
  for (const t of r3ter.list) {
    const d = [...T.solids, ...T.breaks].find(q => q.type === t.type), src = tab[t.type][0]
    const w = r3terCustom[src] ? null : (W.defs && W.defs[src]) || r3wDefs[src]
    const o = { fade: t.solid ? (w && w.fade ? w.fade : num([Math.min(90, d.h * .5), Math.min(220, d.h + 60)])) : [0, 1], h: w ? w.h : d.h }
    if (w && w.sway) o.sway = Math.min(w.sway, 6)
    if (t.mesh.castShadow) o.shadow = 1
    if (t.light) o.light = num(t.light)
    if (t.glows.length) o.glows = t.glows.map(g => num(g))
    o.bits = t.cols.map(hex)
    out.types[t.type] = o
    out.shapes[t.type] = shape(t.mesh.geometry, 0)
  }
  const ink = new THREE.Color(r3w.ink), inkCol = [srgb(ink.r), srgb(ink.g), srgb(ink.b)]
  for (const t of r3w.types) {
    if (!r3terKeepSet.has(t.name) && t.name !== 'rocks') continue
    const d = t.def, o = { fade: d.fade, h: d.h }
    if (d.sway) o.sway = d.sway
    if (d.shadow) o.shadow = 1
    out.dress[t.name] = o
    out.shapes[t.name] = shape(t.mesh.geometry, d.ink, inkCol)
  }
  out.lamp = { col: W.lantern, light: W.lightI, pool: W.poolK }
  out.dust = [terLooks[st].debris, terLooks[st].glow]
  const url = (cv, q) => cv.toDataURL('image/webp', q)
  if (r3w.groundEm) { out.glow = { col: W.emCol }; out.glowPic = url(r3w.groundEm.image, .8) }
  const pc = r3w.piece && r3w.piece.group.children.find(m => m.material && m.material.map)
  if (pc) {
    const c = pc.material.color
    out.paved = { size: pc.geometry.parameters.width || pc.geometry.parameters.radius * 2, tint: num([c.r, c.g, c.b], 1000) }
    // The ferry's platform is a disc cut from its square picture.
    const src = pc.material.map.image, cv = document.createElement('canvas'), n = cv.width = cv.height = src.width, g = cv.getContext('2d')
    if (pc.geometry.parameters.radius) { g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 1, 0, 7); g.clip() }
    g.drawImage(src, 0, 0)
    out.pavedPic = url(cv, .82)
  }
  out.sky = { sun: L.sunCol, sun_at: L.sunN, sun_a: L.sunOp != null ? L.sunOp : L.sunR > .1 ? 1 : .95, mist: L.mist, mist_a: L.mistA, tall: L.hk,
    ridges: L.mount.map(m => [m.f, m.g, m.n]) }
  out.motes = r3wStageLook(st, 'parts', r3kParts).map(c => ({ shape: ['leaf', 'petal', 'glow', 'disc'][c.shape], n: c.n, vel: c.vel, sway: c.sway,
    size: c.size, cols: c.cols, a: c.op, box: c.box, ...(c.blink ? { blink: 1 } : {}) }))
  return out
}

// Of each of 64 tiles round the start: [tile x, z, then for each type its name, how many, the sums of their six numbers].
const LAID = st => {
  const out = []
  for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) {
    const a = r3wFill(st, i, j), by = {}
    for (let k = 0; k < a.length; k += 7) {
      const q = by[r3w.types[a[k]].name] ||= [0, 0, 0, 0, 0, 0, 0]
      q[0]++
      for (let n = 1; n < 7; n++) q[n] += a[k + n]
    }
    out.push([i, j, ...Object.keys(by).sort().map(n => [n, ...by[n].map(x => Math.round(x * 100) / 100)])])
  }
  return out
}

;(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(ART, { recursive: true })
  const b = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio', '--use-angle=swiftshader'] })
  const pg = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage()
  pg.on('pageerror', e => { console.log('PAGE ERROR', e.message); process.exitCode = 1 })
  await pg.addInitScript(() => localStorage.setItem('mistbound.gfx.v1', JSON.stringify({ mode: '3d', quality: 'high', shadows: true, post: false, cine: false, v: 2 })))
  const shapes = {}, stages = [], tiles = []
  for (let st = 0; st < 6; st++) {
    await pg.goto('http://127.0.0.1:' + server.address().port + '/index.html')
    await pg.waitForFunction(() => typeof r3Layer === 'function' && typeof terTypes !== 'undefined' && document.readyState === 'complete')
    await pg.waitForTimeout(1500)
    await pg.evaluate(st => { isUnlocked = () => true; hurt = () => {}; if (state !== 'ready') ready(); stage = st; chosen = 0; start() }, st)
    await pg.waitForFunction(() => r3w.built && r3ter.built, null, { timeout: 60000 })
    const s = await pg.evaluate(TAKE, st)
    tiles.push(await pg.evaluate(LAID, st))
    for (const k in s.shapes) shapes['s' + (st + 1) + '-' + k] = s.shapes[k]
    for (const [pic, name, on] of [['glowPic', 'glow', 'glow'], ['pavedPic', 'paved', 'paved']]) if (s[pic]) {
      const f = `s${st + 1}-${name}.webp`
      fs.writeFileSync(path.join(ART, f), Buffer.from(s[pic].split(',')[1], 'base64'))
      s[on].file = 'res://art/world/' + f
    }
    for (const k of ['shapes', 'glowPic', 'pavedPic']) delete s[k]
    if (st === 3) s.water = 1
    stages.push(s)
    console.log('stage', st + 1, Object.keys(s.types).join(' '), '|', Object.keys(s.dress).join(' '))
  }
  await b.close(); server.close()
  fs.writeFileSync(path.join(OUT, 'models.json'), JSON.stringify(shapes))
  const about = 'Written by tools/world_models.cjs from the browser game (src/view3d/world/): the numbers that go with the scenery\'s models in art/world ' +
    '(StageScenery). Each stage: types, its solids and breakables, and dress, what one walks through; for each h (its height), sway (how far its top ' +
    'moves), fade (it thins out when the hero is nearer than these two distances), shadow, light (x, y, z of its lamp, strength), glows (x, y, z, size, ' +
    'strength), bits (the colours of its debris). lamp: the lamps\' colour, how strongly they light the ground, and their warm pool on it. dust: the ' +
    'colours of the dust and of the flash when something breaks. glow: the ' +
    'ground\'s own glow. paved: the paved ground where the fight starts. water: 1 when the ground is water. sky: the low sun or moon, the mist and the ' +
    'ridges at the far edge of the ground. motes: what drifts in the air.'
  const line = o => JSON.stringify(o)
  const text = '{\n  "about": ' + line(about) + ',\n  "stages": [\n' + stages.map(s => '    {\n' + Object.keys(s).map(k => {
    if (k !== 'types' && k !== 'dress') return '      ' + line(k) + ': ' + line(s[k])
    return '      ' + line(k) + ': {\n' + Object.keys(s[k]).map(t => '        ' + line(t) + ': ' + line(s[k][t])).join(',\n') + '\n      }'
  }).join(',\n') + '\n    }').join(',\n') + '\n  ]\n}\n'
  fs.writeFileSync(DATA, text)
  fs.writeFileSync(TILES, '[\n' + tiles.map(t => '[' + t.map(line).join(',\n') + ']').join(',\n') + '\n]\n')
  console.log('points', Object.values(shapes).reduce((n, s) => n + s.v.length / 10, 0), 'triangles', Object.values(shapes).reduce((n, s) => n + s.idx.length / 3, 0))
})().catch(e => { console.error(e); process.exit(1) })
