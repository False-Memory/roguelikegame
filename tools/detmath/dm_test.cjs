// Bit-compare detmath.cjs with Node's Math over many inputs; worst error; speed.
'use strict'
const D = require('./detmath.cjs')
let seed = 12345
const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const f64 = new Float64Array(1), u64 = new BigUint64Array(f64.buffer)
const bits = x => { f64[0] = x; return u64[0] }
const same = (a, b) => (a !== a && b !== b) || bits(a) === bits(b)
const ulps = (a, b) => { const d = bits(a) - bits(b); return Number(d < 0n ? -d : d) }
function check(name, f, g, gen, N) {
  let diff = 0, worstAbs = 0, worstUlp = 0, ex = null
  for (let i = 0; i < N; i++) {
    const a = gen(i)
    const r = f(...a), s = g(...a)
    if (!same(r, s)) { diff++; if (!ex) ex = a.concat([r, s]); const u = ulps(r, s); if (u > worstUlp) worstUlp = u }
    const e = Math.abs(r - s); if (e > worstAbs) worstAbs = e
  }
  console.log(`${name.padEnd(44)} N=${N}  bit-differences=${diff}  worst |d|=${worstAbs}  worst ulps=${worstUlp}` + (ex ? '  e.g. ' + ex.join(', ') : ''))
}
const N = 1e6
const U = (a, b) => a + (b - a) * rnd()
const logU = (lo, hi) => Math.sign(rnd() - .5) * Math.pow(10, U(lo, hi))
// angle ranges the game uses (measured in angles.json): |x| up to a few thousand; plus wide ranges to show the limits
check('sin |x|<=pi/4', D.sin, Math.sin, () => [U(-.7854, .7854)], N)
check('sin |x|<=10', D.sin, Math.sin, () => [U(-10, 10)], N)
check('sin |x|<=4000', D.sin, Math.sin, () => [U(-4000, 4000)], N)
check('sin log-uniform 1e-12..8e5', D.sin, Math.sin, () => [logU(-12, 5.9)], N)
check('sin near k*pi/2, k<=200000', D.sin, Math.sin, () => { const k = Math.floor(U(-2e5, 2e5)); return [k * Math.PI / 2 + U(-1e-9, 1e-9) * (rnd() < .5 ? 0 : 1)] }, N)
check('cos |x|<=10', D.cos, Math.cos, () => [U(-10, 10)], N)
check('cos |x|<=4000', D.cos, Math.cos, () => [U(-4000, 4000)], N)
check('cos log-uniform 1e-12..8e5', D.cos, Math.cos, () => [logU(-12, 5.9)], N)
check('cos near k*pi/2, k<=200000', D.cos, Math.cos, () => { const k = Math.floor(U(-2e5, 2e5)); return [k * Math.PI / 2 + U(-1e-9, 1e-9) * (rnd() < .5 ? 0 : 1)] }, N)
check('cos k*pi/4 + j*ulp exact multiples', D.cos, Math.cos, i => [Math.floor(i / 64) * Math.PI / 4 * (1 + (i % 64 - 32) * 2.2e-16)], 2e5)
check('sin beyond 2^19*pi/2 (1e6..1e9): expected to differ', D.sin, Math.sin, () => [U(1e6, 1e9)], 1e5)
check('atan2 game-like y,x in +-2000', D.atan2, Math.atan2, () => [U(-2000, 2000), U(-2000, 2000)], N)
check('atan2 unit vectors (dy,dx of facing)', D.atan2, Math.atan2, () => { const a = U(-4, 4); return [Math.sin(a), Math.cos(a)] }, N)
check('atan2 log-uniform 1e-8..1e8 each', D.atan2, Math.atan2, () => [logU(-8, 8), logU(-8, 8)], N)
check('atan2 extreme ratios 1e-300..1e300', D.atan2, Math.atan2, () => [logU(-300, 300), logU(-300, 300)], 2e5)
check('atan2 small integers -3..3', D.atan2, Math.atan2, () => [Math.floor(U(-3, 4)), Math.floor(U(-3, 4))], 1e4)
check('asin [-1,1]', D.asin, Math.asin, () => [U(-1, 1)], N)
check('asin near +-1 and +-0.5', D.asin, Math.asin, () => [(rnd() < .5 ? -1 : 1) * (rnd() < .5 ? 1 - logU(-16, -1) * Math.sign(1) : .5 + U(-1e-6, 1e-6))], N)
check('hypot game-like +-2000', D.hypot, Math.hypot, () => [U(-2000, 2000), U(-2000, 2000)], N)
check('hypot log-uniform 1e-200..1e200', D.hypot, Math.hypot, () => [logU(-200, 200), logU(-200, 200)], N)
check('len=sqrt(x*x+y*y) vs Math.hypot +-1000', D.len, Math.hypot, () => [U(-1000, 1000), U(-1000, 1000)], N)
// special values
const sp = [0, -0, NaN, Infinity, -Infinity, 1, -1, 1e-310, -1e-310, 5e-324, Number.MAX_VALUE, -Number.MAX_VALUE, Math.PI, -Math.PI, Math.PI / 2, Math.PI / 4]
let spd = []
for (const a of sp) {
  for (const [n, f, g] of [['sin', D.sin, Math.sin], ['cos', D.cos, Math.cos], ['asin', D.asin, Math.asin], ['atan', D.atan, Math.atan]])
    if (!same(f(a), g(a)) && !(n !== 'asin' && n !== 'atan' && Math.abs(a) > 8e5 && isFinite(a))) spd.push(`${n}(${Object.is(a, -0) ? '-0' : a})=${f(a)} vs ${g(a)}`)
  for (const b of sp) {
    if (!same(D.atan2(a, b), Math.atan2(a, b))) spd.push(`atan2(${Object.is(a, -0) ? '-0' : a},${Object.is(b, -0) ? '-0' : b})=${D.atan2(a, b)} vs ${Math.atan2(a, b)}`)
    if (!same(D.hypot(a, b), Math.hypot(a, b))) spd.push(`hypot(${a},${b})`)
  }
}
console.log('special values (0, -0, NaN, +-Inf, subnormal, MAX, pi...):', spd.length ? spd.join(' | ') : 'all bit-identical (sin/cos of |x|>8e5 excluded)')
// speed
function time(name, f, args) {
  let s = 0; const t0 = process.hrtime.bigint()
  for (let r = 0; r < 5; r++) for (let i = 0; i < args.length; i++) s += f(args[i], args[(i + 1) % args.length])
  const ns = Number(process.hrtime.bigint() - t0) / (5 * args.length)
  return [name, ns.toFixed(1), s]
}
const xs = Array.from({ length: 1e6 }, () => U(-3000, 3000)), ys = Array.from({ length: 1e6 }, () => U(-1, 1))
const T = [time('Math.sin', Math.sin, xs), time('detmath sin', D.sin, xs), time('Math.cos', Math.cos, xs), time('detmath cos', D.cos, xs),
  time('Math.sin |x|<pi', Math.sin, xs.map(x => x / 1000)), time('detmath sin |x|<pi', D.sin, xs.map(x => x / 1000)),
  time('Math.atan2', (a, b) => Math.atan2(a, b), xs), time('detmath atan2', D.atan2, xs), time('Math.asin', Math.asin, ys), time('detmath asin', D.asin, ys),
  time('Math.hypot', (a, b) => Math.hypot(a, b), xs), time('detmath hypot (V8 copy)', D.hypot, xs), time('sqrt(x*x+y*y)', D.len, xs)]
console.log('time per call (ns, Node 24, 5x1e6 calls):'); for (const t of T) console.log('  ' + t[0].padEnd(26) + t[1])
