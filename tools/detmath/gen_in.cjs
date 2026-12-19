// Writes in.txt (inputs as exact bit patterns) and expect.txt (detmath.cjs and Math.* results as bit patterns)
// into the folder given as the first argument (default: tests/out/detmath/ of the repository).
'use strict'
const fs = require('fs'), path = require('path'), D = require('./detmath.cjs')
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'tests', 'out', 'detmath'))
fs.mkdirSync(OUT, { recursive: true })
const f = new Float64Array(1), u = new BigUint64Array(f.buffer)
const hx = x => { f[0] = x; return u[0].toString(16).padStart(16, '0') }
let seed = 777
const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const U = (a, b) => a + (b - a) * rnd(), L = (lo, hi) => (rnd() < .5 ? -1 : 1) * Math.pow(10, U(lo, hi))
const SP = [0, -0, NaN, Infinity, -Infinity, 1, -1, 5e-324, -5e-324, 1e-310, 2.2250738585072014e-308, 1.7976931348623157e308, -1.7976931348623157e308, Math.PI, -Math.PI, Math.PI / 2, Math.PI / 4, 0.5, -0.5, 0.975, 2 ** -27, 2 ** -29, 1e-300, 709.78, -745.13, 823549, 1e6]
const cases = []
const add = (fn, a, b) => cases.push([fn, a, b])
for (const a of SP) { add('sin', a); add('cos', a); add('asin', a); add('exp', a); for (const b of SP) { add('atan2', a, b); add('hypot', a, b) } }
for (let i = 0; i < 60000; i++) { const x = U(-800, 800); add('sin', x); add('cos', x) }
for (let i = 0; i < 30000; i++) { const x = U(-7, 7); add('sin', x); add('cos', x) }
for (let i = 0; i < 30000; i++) { const x = L(-12, 5.9); add('sin', x); add('cos', x) }
for (let i = 0; i < 20000; i++) { const k = Math.floor(U(-3e5, 3e5)); const x = k * Math.PI / 2 * (rnd() < .5 ? 1 : 1 + 2.2e-16 * Math.floor(U(-4, 5))); add('sin', x); add('cos', x) }
for (let i = 0; i < 60000; i++) add('atan2', U(-2500, 2500), U(-2500, 2500))
for (let i = 0; i < 30000; i++) { const a = U(-4, 4); add('atan2', Math.sin(a), Math.cos(a)) }
for (let i = 0; i < 20000; i++) add('atan2', L(-300, 300), L(-300, 300))
for (let i = 0; i < 40000; i++) add('asin', U(-1, 1))
for (let i = 0; i < 10000; i++) add('asin', (rnd() < .5 ? -1 : 1) * (1 - Math.pow(10, U(-16, -1))))
for (let i = 0; i < 40000; i++) add('exp', U(-745.2, 709.8))
for (let i = 0; i < 10000; i++) add('exp', U(-3, 3))
for (let i = 0; i < 60000; i++) add('hypot', U(-2500, 2500), U(-2500, 2500))
for (let i = 0; i < 20000; i++) add('hypot', L(-200, 200), L(-200, 200))
for (let i = 0; i < 30000; i++) add('len', U(-2500, 2500), U(-2500, 2500))
const M = { sin: Math.sin, cos: Math.cos, atan2: Math.atan2, asin: Math.asin, exp: Math.exp, hypot: Math.hypot, len: D.len }
const DM = { sin: D.sin, cos: D.cos, atan2: D.atan2, asin: D.asin, exp: D.exp, hypot: D.hypot, len: D.len }
fs.writeFileSync(path.join(OUT, 'in.txt'), cases.map(([fn, a, b]) => fn + ' ' + hx(a) + (b === undefined ? '' : ' ' + hx(b))).join('\n') + '\n')
fs.writeFileSync(path.join(OUT, 'expect.txt'), cases.map(([fn, a, b]) => { const args = b === undefined ? [a] : [a, b]; return hx(DM[fn](...args)) + ' ' + hx(M[fn](...args)) }).join('\n') + '\n')
console.log('cases', cases.length)
