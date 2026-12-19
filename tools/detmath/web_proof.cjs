// The browser half of the proof: DetMathV8 in a Godot web build, run in a headless browser, must print the same
// SHA-256 as Node (compare.cjs prints Node's).
//   GODOT=<the Godot 4.8 console program> node tools/detmath/web_proof.cjs
// Needs: Godot 4.8 with its web export templates, playwright-core in tests/node_modules, Edge or Chrome.
// Run proof.cjs (or gen_in.cjs) first: it writes tests/out/detmath/in.txt and expect.txt.
// Steps, all under tests/out/detmath/ (not committed): copy web/ plus godot/det_math_v8.gd and in.txt into web-proj/,
// import it, export it to web-export/, open it through trials/godot/tools/webrun.cjs, compare the printed hash.
// Last line: "DETMATH WEB PASSED" or "DETMATH WEB FAILED (...)".
'use strict'
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto')
const HERE = __dirname, OUT = path.join(HERE, '..', '..', 'tests', 'out', 'detmath')
const PROJ = path.join(OUT, 'web-proj'), EXP = path.join(OUT, 'web-export')
const G = process.env.GODOT
const fail = m => { console.log('DETMATH WEB FAILED (' + m + ')'); process.exit(1) }
if (!G) fail('set GODOT to the Godot 4.8 console program')
if (!fs.existsSync(path.join(OUT, 'in.txt')) || !fs.existsSync(path.join(OUT, 'expect.txt'))) fail('run node tools/detmath/proof.cjs (or gen_in.cjs) first')
fs.rmSync(PROJ, { recursive: true, force: true }); fs.rmSync(EXP, { recursive: true, force: true })
fs.mkdirSync(PROJ, { recursive: true }); fs.mkdirSync(EXP, { recursive: true })
for (const f of fs.readdirSync(path.join(HERE, 'web'))) fs.copyFileSync(path.join(HERE, 'web', f), path.join(PROJ, f))
fs.copyFileSync(path.join(HERE, 'godot', 'det_math_v8.gd'), path.join(PROJ, 'det_math_v8.gd'))
fs.copyFileSync(path.join(OUT, 'in.txt'), path.join(PROJ, 'in.txt'))
const run = (args, opts = {}) => {
  const r = cp.spawnSync(args[0], args.slice(1), { encoding: 'utf8', maxBuffer: 1 << 26, ...opts })
  return (r.stdout || '') + (r.stderr || '')
}
const imp = run([G, '--headless', '--path', PROJ, '--import'])
if (/SCRIPT ERROR|Parse Error/.test(imp)) fail('import: ' + imp.split('\n').filter(l => /ERROR/.test(l)).join(' | '))
const ex = run([G, '--headless', '--path', PROJ, '--export-release', 'Web', path.join(EXP, 'index.html')])
if (!fs.existsSync(path.join(EXP, 'index.html'))) fail('export wrote no index.html: ' + ex.split('\n').filter(l => /ERROR/.test(l)).slice(0, 5).join(' | '))
console.log('exported ' + fs.readdirSync(EXP).join(', '))
const web = run([process.execPath, path.join(HERE, '..', '..', 'trials', 'godot', 'tools', 'webrun.cjs'), EXP, '180'],
  { env: { ...process.env, WEBRUN_UNTIL: 'CROSS DONE' } })
const lines = web.split('\n').filter(l => /WEBHASH|CROSS DONE|error/i.test(l))
console.log(lines.join('\n'))
const m = /WEBHASH det ([0-9a-f]{64}) builtin ([0-9a-f]{64}) n (\d+)/.exec(web)
if (!m) fail('the page printed no WEBHASH line')
const exp = fs.readFileSync(path.join(OUT, 'expect.txt'), 'utf8').trim().split('\n')
const node = crypto.createHash('sha256').update(exp.map(l => l.split(' ')[0]).join('\n')).digest('hex')
console.log('SHA-256 of detmath results: Node ' + node + '  Godot web ' + m[1] + '  (Godot web built-ins ' + m[2] + ')')
if (m[1] !== node || +m[3] !== exp.length) fail('the web hash differs from Node')
console.log('DETMATH WEB PASSED')
