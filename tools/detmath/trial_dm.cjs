// JS copy of the trial's DetMath (godot/trial/slice/sim/det_math.gd): accuracy, speed, edge cases.
'use strict'
const PI = 3.141592653589793, TAU = 6.283185307179586, HP = 1.5707963267948966
function sin_d(x) {
  let r = x - Math.floor((x + PI) / TAU) * TAU
  if (r > HP) r = PI - r; else if (r < -HP) r = -PI - r
  const r2 = r * r
  let p = -1.0 / 1307674368000.0
  p = p * r2 + 1.0 / 6227020800.0; p = p * r2 - 1.0 / 39916800.0; p = p * r2 + 1.0 / 362880.0
  p = p * r2 - 1.0 / 5040.0; p = p * r2 + 1.0 / 120.0; p = p * r2 - 1.0 / 6.0; p = p * r2 + 1.0
  return r * p
}
const cos_d = x => sin_d(x + HP)
let worstS = 0, worstC = 0, diffS = 0, diffC = 0, wx = 0
for (let i = 0; i < 1e6; i++) {
  const x = (Math.random() * 2 - 1) * 800
  const a = Math.abs(sin_d(x) - Math.sin(x)), b = Math.abs(cos_d(x) - Math.cos(x))
  if (a > worstS) { worstS = a; wx = x } if (b > worstC) worstC = b
  if (sin_d(x) !== Math.sin(x)) diffS++; if (cos_d(x) !== Math.cos(x)) diffC++
}
console.log('trial DetMath |x|<=800, 1e6: worst |sin err|', worstS, 'at', wx, ' worst |cos err|', worstC, ' != Math.sin:', diffS, ' != Math.cos:', diffC)
let w2 = 0; for (let i = 0; i < 1e6; i++) { const x = (Math.random() * 2 - 1) * 3; w2 = Math.max(w2, Math.abs(sin_d(x) - Math.sin(x))) } console.log('trial |x|<=3 worst', w2)
console.log('edge: sin_d(-0)', Object.is(sin_d(-0), -0) ? '-0' : sin_d(-0), ' sin_d(NaN)', sin_d(NaN), ' sin_d(Inf)', sin_d(Infinity), ' sin_d(1e300)', sin_d(1e300), ' sin_d(1e22)', sin_d(1e22), 'Math.sin(1e22)', Math.sin(1e22), ' cos_d(0)', cos_d(0), ' sin_d(pi)', sin_d(Math.PI), ' Math.sin(pi)', Math.sin(Math.PI))
const xs = Array.from({ length: 1e6 }, () => (Math.random() * 2 - 1) * 3000)
let s = 0, t0 = process.hrtime.bigint(); for (let r = 0; r < 5; r++) for (const x of xs) s += sin_d(x)
console.log('trial sin_d ns/call', (Number(process.hrtime.bigint() - t0) / 5e6).toFixed(1), s > 1e99 ? '' : '')
