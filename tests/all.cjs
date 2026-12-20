// Runs every test suite of the JavaScript game, one after another, and prints one line per suite.
// usage: node tests/all.cjs            run everything
//        node tests/all.cjs <part>     run the suites whose name contains <part>, e.g. "terrain"
// A suite passes when it exits with 0, prints its pass line (if it has one) and prints no FAIL line.
// The full output of each suite is written to tests/out/all-<name>.log.
const { spawnSync } = require('child_process')
const fs = require('fs'), path = require('path')
const T = require('./lib/paths.cjs')
const S = (...p) => path.join(__dirname, ...p)
// [name, script, arguments, pass line (null: exit code and no FAIL line are enough)]
const suites = [
  ['progression', S('suites/progression/selftest.cjs'), [], /ALL \d+ CHECKS PASSED/],
  ['arsenal', S('suites/arsenal/test.cjs'), [], /ALL PASSED|ALL .*PASSED/i],
  ['golden', S('parity/check.cjs'), [], /GOLDEN CHECK PASSED/],
  ['hud', S('suites/hud/test.cjs'), ['real'], /ALL OK/i],
  ['flows', S('suites/flows/flows.cjs'), [], /ALL FLOW CHECKS PASSED/],
  ['quick3d', S('suites/quick3d/quick.cjs'), [], /errors \[\]/],
  ['settings', S('suites/settings/settings.cjs'), [], /ALL SETTINGS CHECKS PASSED/],
  ['ranks', S('suites/ranks/test.cjs'), [], /, 0 failed/],
  ['vows', S('suites/vows/test.cjs'), [], /ALL VOW CHECKS PASSED/],
  ['ascent', S('suites/ascent/asc-fix.cjs'), [], /ALL ASCENT CHECKS PASSED/],
  ['unlock', S('suites/unlock/unlock.cjs'), [], /ALL UNLOCK CHECKS PASSED/],
  ['saves', S('saves/test.cjs'), [], /ALL SAVE CHECKS PASSED/],
  ['ver', S('saves/ver.cjs'), [], /ALL VERSION CHECKS PASSED/],
  ['terrain-breaks', S('suites/terrain/breaks.cjs'), [], null],
  ['terrain-bots', S('suites/terrain/bots.cjs'), [], null],
  ['sound', S('suites/sound/audio.cjs'), [], null],
  ['music', S('suites/music/flow.cjs'), [], null],
  ['fullcheck', S('suites/fullcheck/fullcheck.cjs'), [], null],
  ['weapons3d', S('suites/fullcheck/weapons.cjs'), [], null],
  ['smoke', S('suites/smoke/smoke.cjs'), [], /ALL CHECKS PASSED/],
]
const filter = process.argv[2]
let bad = 0
for (const [name, file, args, re] of suites) {
  if (filter && !name.includes(filter)) continue
  const t0 = Date.now()
  const r = spawnSync(process.execPath, [file, ...args], { encoding: 'utf8', maxBuffer: 1 << 27, cwd: path.dirname(file), timeout: 20 * 60 * 1000 })
  const out = String(r.stdout || '') + String(r.stderr || '') + (r.error ? '\nRUNNER: ' + r.error.message : '')
  fs.writeFileSync(T.out('all-' + name + '.log'), out)
  const lines = out.trim().split('\n')
  const fails = lines.filter(l => /\bFAIL\b/.test(l) && !/0 FAIL|FAILED 0|, 0 failed/i.test(l)).length
  const matched = re ? re.test(out) : null
  const ok = r.status === 0 && (re ? matched : true) && fails === 0
  if (!ok) bad++
  console.log((ok ? 'PASS ' : 'FAIL ') + name.padEnd(15), 'exit', String(r.status).padStart(4), String(Math.round((Date.now() - t0) / 1000) + 's').padStart(5), 'FAIL-lines', String(fails).padStart(3), '|', (lines[lines.length - 1] || '').slice(0, 110))
}
console.log(bad ? bad + ' SUITES FAILED' : 'ALL SUITES PASSED')
process.exitCode = bad ? 1 : 0
