// Reruns the whole proof that detmath gives the same bits in JavaScript (V8) and in GDScript (Godot 4.8):
//   GODOT=<the Godot 4.8 console program> node tools/detmath/proof.cjs [--quick]
// 1. godot/det_math_v8.gd is what gen_gd.cjs writes today (the committed class is not hand-edited).
// 2. dm_test.cjs: detmath.cjs against this Node's Math, about 20 million inputs (skipped with --quick).
// 3. v8sort.cjs: the written-out V8 short-array sort against Array.prototype.sort.
// 4. gen_in.cjs writes 601,566 cases; Godot runs godot/cross.gd on them; compare.cjs counts bit differences and
//    prints the SHA-256 of all results in Node and in Godot.
// 5. The literal test: Godot runs godot/lit.gd; lit_check.cjs compares with lit_cases.json.
// Every generated file goes to tests/out/detmath/ (not committed). Godot creates godot/.godot/ (ignored by git).
// Godot exits with code 0 even after a script error, so every step is judged by the text it prints.
// Last line: "DETMATH PROOF PASSED" or "DETMATH PROOF FAILED (...)".
'use strict'
const fs = require('fs'), path = require('path'), cp = require('child_process')
const HERE = __dirname, OUT = path.join(HERE, '..', '..', 'tests', 'out', 'detmath')
const quick = process.argv.includes('--quick')
const G = process.env.GODOT
fs.mkdirSync(OUT, { recursive: true })
const failed = []
function step(name, cmd, args, need) {
  console.log(`\n=== ${name}`)
  const r = cp.spawnSync(cmd, args, { cwd: HERE, encoding: 'utf8', maxBuffer: 1 << 28 })
  const text = (r.stdout || '') + (r.stderr || '')
  console.log(text.trim().split('\n').filter(l => !/^Godot Engine v/.test(l)).join('\n'))
  if (r.error) failed.push(`${name}: ${r.error.message}`)
  else if (r.status !== 0) failed.push(`${name}: exit code ${r.status}`)
  if (need && !need.test(text)) failed.push(`${name}: missing ${need}`)
  if (/SCRIPT ERROR|Parse Error|^ERROR:/m.test(text)) failed.push(`${name}: Godot printed an error`)
  return text
}

// 1
const regen = path.join(OUT, 'det_math_v8.gd')
step('det_math_v8.gd is current', process.execPath, ['gen_gd.cjs', regen], /wrote /)
const same = fs.existsSync(regen) && fs.readFileSync(regen, 'utf8') === fs.readFileSync(path.join(HERE, 'godot', 'det_math_v8.gd'), 'utf8')
console.log(same ? 'godot/det_math_v8.gd is byte-identical to what gen_gd.cjs writes' : 'godot/det_math_v8.gd DIFFERS from what gen_gd.cjs writes')
if (!same) failed.push('det_math_v8.gd is not what gen_gd.cjs writes: run node tools/detmath/gen_gd.cjs')
// 2
if (!quick) {
  const t = step('detmath.cjs against V8 (dm_test.cjs)', process.execPath, ['dm_test.cjs'], /special values/)
  // Rows that are not detmath against its V8 twin: sin beyond 2^19*pi/2 (outside the promised range) and the plain
  // sqrt(x*x+y*y) form against Math.hypot (shown for comparison). Both are expected to differ.
  const diffs = [...t.matchAll(/^(.*?)\s+N=\d+\s+bit-differences=(\d+)/gm)].filter(m => +m[2] > 0 && !/expected to differ|^len=/.test(m[1]))
  if (diffs.length) failed.push('dm_test: bit differences in ' + diffs.map(m => m[1].trim()).join(', '))
  if (!/all bit-identical/.test(t)) failed.push('dm_test: special values differ')
  // The inputs are seeded, so every accuracy line must equal the recorded run of 17 Dec 2026 (timings excluded).
  const acc = x => x.replace(/\r/g, '').split('\n').filter(l => /bit-differences=|^special values/.test(l))
  const rec = acc(fs.readFileSync(path.join(HERE, 'dm_test.recorded.txt'), 'utf8')), now = acc(t)
  const sameRec = rec.length > 0 && rec.length === now.length && rec.every((l, i) => l === now[i])
  console.log(sameRec ? `all ${rec.length} accuracy lines equal dm_test.recorded.txt` : 'accuracy lines DIFFER from dm_test.recorded.txt')
  if (!sameRec) failed.push('dm_test: accuracy lines differ from dm_test.recorded.txt')
} else console.log('\n=== dm_test.cjs skipped (--quick)')
// 3
const vs = step('V8 short sort (v8sort.cjs)', process.execPath, ['v8sort.cjs'], /order differences 0 , draw-count differences 0/)
// 4
step('write the 601,566 cases (gen_in.cjs)', process.execPath, ['gen_in.cjs', OUT], /cases 601566/)
if (!G) failed.push('GODOT is not set: set it to the Godot 4.8 console program to run the Godot half')
else {
  const inTxt = path.join(OUT, 'in.txt'), outTxt = path.join(OUT, 'out.txt')
  try { fs.unlinkSync(outTxt) } catch {}
  // a first import registers the class_name DetMathV8 (a fresh checkout has no .godot/ cache yet)
  step('Godot: import the project', G, ['--headless', '--path', path.join(HERE, 'godot'), '--import'])
  step('Godot: DetMathV8 on every case (godot/cross.gd)', G, ['--headless', '--path', path.join(HERE, 'godot'), '--script', 'res://cross.gd', '--', inTxt, outTxt], /CROSS DONE 601566 cases/)
  if (fs.existsSync(outTxt)) step('compare bits (compare.cjs)', process.execPath, ['compare.cjs', OUT], /bit differences = 0$/m)
  else failed.push('Godot wrote no out.txt')
  // 5
  const litOut = path.join(OUT, 'lit_out.txt')
  try { fs.unlinkSync(litOut) } catch {}
  step('Godot: float literals (godot/lit.gd)', G, ['--headless', '--path', path.join(HERE, 'godot'), '--script', 'res://lit.gd', '--', litOut], /LIT DONE 374/)
  if (fs.existsSync(litOut)) step('compare literals (lit_check.cjs)', process.execPath, ['lit_check.cjs', litOut], /LIT OK/)
  else failed.push('Godot wrote no lit_out.txt')
}
console.log('\n' + (failed.length ? 'DETMATH PROOF FAILED (' + failed.join('; ') + ')' : 'DETMATH PROOF PASSED'))
process.exitCode = failed.length ? 1 : 0
