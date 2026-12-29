'use strict'
// Does this V8's Math.pow (std::pow of the C library it was built with) equal V8's own older fdlibm pow?
// Measured for milestone H1 (godot/status/H1.md): they differ in the last digit in about 1 call in 10, so the port has no
// pow of its own and the one place that needs it gets a formula that is the same everywhere (plan, step P13).
//   node pow_compare.cjs write a.bin ; node --no-use-std-math-pow pow_compare.cjs write b.bin ; node pow_compare.cjs diff a.bin b.bin
// (run it in a scratch folder: a.bin and b.bin are 16 MB each)
const fs = require('fs')
const N = 1000000
function mulberry32(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
function cases() {
  const r = mulberry32(20261219), xs = new Float64Array(2 * N), ys = new Float64Array(2 * N)
  for (let i = 0; i < N; i++) { xs[i] = r(); ys[i] = 1 / (1 + 3 * r()) }                 // the game's own shape: random()**(1/(1+luck))
  for (let i = N; i < 2 * N; i++) { xs[i] = r() * 100; ys[i] = (r() - 0.5) * 10 }       // general fractional powers
  return { xs, ys }
}
const [mode, a, b] = process.argv.slice(2)
if (mode === 'write') {
  const { xs, ys } = cases(), out = new Float64Array(2 * N)
  for (let i = 0; i < 2 * N; i++) out[i] = Math.pow(xs[i], ys[i])
  fs.writeFileSync(a, Buffer.from(out.buffer))
  console.log('wrote', a, 'flags', process.execArgv.join(' ') || '(none)')
} else {
  const A = new BigInt64Array(new Uint8Array(fs.readFileSync(a)).buffer), B = new BigInt64Array(new Uint8Array(fs.readFileSync(b)).buffer)
  for (const [name, from, to] of [['game shape  x in [0,1), y = 1/(1+luck), luck in [0,3)', 0, N], ['general     x in [0,100), y in [-5,5)', N, 2 * N]]) {
    let diff = 0, max = 0n
    for (let i = from; i < to; i++) if (A[i] !== B[i]) { diff++; const d = A[i] > B[i] ? A[i] - B[i] : B[i] - A[i]; if (d > max) max = d }
    console.log(`${name}: ${diff} of ${to - from} differ (${(100 * diff / (to - from)).toFixed(3)}%), largest gap ${max} step(s)`)
  }
}
