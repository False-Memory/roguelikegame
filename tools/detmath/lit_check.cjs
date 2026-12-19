// The literal test, second half: compares what Godot read (lit.gd's output, one hex bit pattern per line) with
// lit_cases.json ([group, literal text, the bits V8 gives]).
//   node lit_check.cjs <lit_out.txt>
// Groups:
//   game          every non-integer or large float literal of the 16 rules files: Godot must read them all exactly.
//   -z, z*-1, 0.1+0.2, 1/3   computed values: must be exact.
//   short, p17, fdlibm21     fdlibm constants in their shortest, 17-digit and 21-digit spellings: Godot 4.8 reads some
//                            of them wrongly (the trap). Measured on 17 Dec 2026: 22, 25 and 28 of 64.
//   negzero literal -0.0     Godot reads the literal -0.0 as +0.0 (the trap). Measured: 1 of 1.
// Passes when the must-be-exact groups have 0 differences. The trap counts are printed and compared with the counts
// measured on 17 Dec 2026; a change there is reported (it would mean Godot's number reading changed) but is not a failure.
'use strict'
const fs = require('fs'), path = require('path')
const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'lit_cases.json'), 'utf8'))
const file = process.argv[2]
if (!file) { console.error('usage: node lit_check.cjs <lit_out.txt>'); process.exit(2) }
const got = fs.readFileSync(file, 'utf8').trim().split('\n').map(s => s.trim())
const f = new Float64Array(1), u = new BigUint64Array(f.buffer)
const hx = x => { f[0] = x; return u[0].toString(16).padStart(16, '0') }
const MUST = new Set(['game', '-z', 'z*-1', '0.1+0.2', '1/3'])
const TRAP_1712 = { short: 22, p17: 25, fdlibm21: 28, 'negzero literal -0.0': 1 }
let bad = 0, v8bad = 0
if (got.length !== cases.length) { console.log(`LIT FAILED: ${got.length} results for ${cases.length} literals`); process.exit(1) }
const st = {}
cases.forEach(([g, text, bits], i) => {
  const s = st[g] || (st[g] = { n: 0, differ: 0 })
  s.n++
  if (got[i] !== bits) s.differ++
  // the recorded bits must be what V8 (this Node) reads from the same text
  if (/^-?[0-9.]+(e[-+]?[0-9]+)?$/i.test(text) && hx(Number(text)) !== bits) v8bad++
})
for (const [g, s] of Object.entries(st)) {
  const must = MUST.has(g)
  if (must) bad += s.differ
  const was = TRAP_1712[g]
  console.log(`${g.padEnd(22)} ${String(s.n).padStart(4)} literals, ${String(s.differ).padStart(3)} read differently from V8` +
    (must ? (s.differ ? '  FAIL (must be exact)' : '  ok (must be exact)') : `  trap; measured on 17 Dec 2026: ${was}` + (was === s.differ ? '' : '  CHANGED')))
}
console.log(`recorded V8 bits that this Node reads differently: ${v8bad}`)
console.log(bad === 0 && v8bad === 0 ? 'LIT OK: every game literal and computed value is exact' : 'LIT FAILED')
process.exitCode = bad === 0 && v8bad === 0 ? 0 : 1
