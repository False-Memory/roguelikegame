// detmath.cjs - sin, cos, atan2, atan, asin, hypot that give the SAME bits in JavaScript and GDScript.
// Algorithm: fdlibm 5.3 (the code V8 itself uses for Math.sin/cos/atan2/asin) and V8's own Math.hypot, rewritten
// WITHOUT bit access: every "high word" test of the C code becomes a comparison against an exact constant, and the two
// places that truncate a mantissa (kernel cos qx, asin SET_LOW_WORD) use floor on an exactly scaled value.
// Only + - * / sqrt floor and comparisons are used, all on IEEE doubles, so any IEEE-754 machine gives the same bits.
// Equal to V8 for |x| < 2^19*pi/2 (about 823550) in sin/cos; above that it stays deterministic (medium-size
// reduction) but no longer equals V8 (V8 switches to __kernel_rem_pio2 there).
// The notices of fdlibm (Sun Microsystems) and of V8, which this code has to carry: THIRD_PARTY_NOTICES.md here.
'use strict'
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11
const INVPIO2 = 6.36619772367581382433e-01, PIO2_1 = 1.57079632673412561417e+00, PIO2_1T = 6.07710050650619224932e-11,
  PIO2_2 = 6.07710050630396597660e-11, PIO2_2T = 2.02226624879595063154e-21, PIO2_3 = 2.02226624871116645580e-21,
  PIO2_3T = 8.47842766036889956997e-32
const ATANHI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00]
const ATANLO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17]
const AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02]
const PI = 3.14159265358979311600e+00, PI_LO = 1.2246467991473531772e-16, PI_O_2 = 1.57079632679489655800e+00,
  PI_O_4 = 7.8539816339744827900e-01
const PS0 = 1.66666666666666657415e-01, PS1 = -3.25565818622400915405e-01, PS2 = 2.01212532134862925881e-01,
  PS3 = -4.00555345006794114027e-02, PS4 = 7.91534994289814532176e-04, PS5 = 3.47933107596021167570e-05,
  QS1 = -2.40339491173441421878e+00, QS2 = 2.02094576023350569471e+00, QS3 = -6.88283971605453293030e-01,
  QS4 = 7.70381505559019352791e-02, PIO2_HI = 1.57079632679489655800e+00, PIO2_LO = 6.12323399573676603587e-17,
  PIO4_HI = 7.85398163397448278999e-01
const TINY = 1e-300

// 2^k for integer k by repeated squaring of exact powers of two (exact for -1074 <= k <= 1023)
function pow2(k) {
  let r = 1, b = k < 0 ? 0.5 : 2, n = k < 0 ? -k : k
  while (n > 0) { if (n % 2 === 1) r *= b; b *= b; n = Math.floor(n / 2) }
  return r
}
// value whose C "high word" is h (positive, normal exponent) and low word 0: (2^20 + frac) * 2^(e-1043)
function hiToDouble(h) {
  const e = Math.floor(h / 1048576), frac = h - e * 1048576
  return (1048576 + frac) * pow2(e - 1043)
}
const T_2M27 = hiToDouble(0x3e400000), T_2M29 = hiToDouble(0x3e200000)
const T_3FD33333 = hiToDouble(0x3FD33333), T_3FE90001 = hiToDouble(0x3fe90001)
const T_3FE921FC = hiToDouble(0x3fe921fc), T_4002D97C = hiToDouble(0x4002d97c)
const T_3FF921FB = hiToDouble(0x3ff921fb), T_3FF921FC = hiToDouble(0x3ff921fc)
const T_3FEF3333 = hiToDouble(0x3FEF3333), T_44100000 = hiToDouble(0x44100000)
const T_3FDC0000 = hiToDouble(0x3fdc0000), T_3FF30000 = hiToDouble(0x3ff30000)
const T_3FE60000 = hiToDouble(0x3fe60000), T_40038000 = hiToDouble(0x40038000)
const T_3FE00000 = hiToDouble(0x3fe00000), T_3FF00000 = hiToDouble(0x3ff00000)
const NPIO2_HW = [0x3FF921FB, 0x400921FB, 0x4012D97C, 0x401921FB, 0x401F6A7A, 0x4022D97C, 0x4025FDBB, 0x402921FB,
  0x402C463A, 0x402F6A7A, 0x4031475C, 0x4032D97C, 0x40346B9C, 0x4035FDBB, 0x40378FDB, 0x403921FB, 0x403AB41B,
  0x403C463A, 0x403DD85A, 0x403F6A7A, 0x40407E4C, 0x4041475C, 0x4042106C, 0x4042D97C, 0x4043A28C, 0x40446B9C,
  0x404534AC, 0x4045FDBB, 0x4046C6CB, 0x40478FDB, 0x404858EB, 0x404921FB]
const NP_LO = NPIO2_HW.map(hiToDouble), NP_HI = NPIO2_HW.map(h => hiToDouble(h + 1))
// floor(log2(a)) for a positive normal finite double, binary search over exact powers of two
const POW2 = []; for (let k = -1022; k <= 1023; k++) POW2.push(pow2(k))
function ilog2(a) {
  let lo = 0, hi = POW2.length - 1
  if (a >= POW2[hi]) return 1023
  while (hi - lo > 1) { const mid = Math.floor((lo + hi) / 2); if (POW2[mid] <= a) lo = mid; else hi = mid }
  return lo - 1022
}
// C high word of a positive finite double, as an integer
function hiWord(a) {
  if (a === 0) return 0
  if (a < POW2[0]) return Math.floor(a * pow2(1022) * 1048576)   // subnormal: exponent field 0
  const e = ilog2(a), m = a / pow2(e)
  return (e + 1023) * 1048576 + Math.floor((m - 1) * 1048576)
}

function ksin(x, y, iy) {
  const ax = x < 0 ? -x : x
  if (ax < T_2M27) return x
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)))
  if (iy === 0) return x + v * (S1 + z * r)
  return x - ((z * (0.5 * y - v * r) - y) - v * S1)
}
function kcos(x, y) {
  const ax = x < 0 ? -x : x
  if (ax < T_2M27) return 1
  const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))))
  if (ax < T_3FD33333) return 1 - (0.5 * z - (z * r - x * y))
  let qx
  if (ax >= T_3FE90001) qx = 0.28125
  else {
    // high word minus 0x00200000 = ax/4 with its low 32 mantissa bits cleared (ax/4 lies in [0.075, 0.1953125])
    const q = ax * 0.25
    qx = q >= 0.125 ? Math.floor(q * 8388608) / 8388608 : Math.floor(q * 16777216) / 16777216
  }
  const hz = 0.5 * z - qx, a = 1 - qx
  return a - (hz - (z * r - x * y))
}
// fdlibm __ieee754_rem_pio2 for |x| > pi/4 (medium path also used beyond 2^19*pi/2); y0, y1 go to out
function remPio2(x, out) {
  const ax = x < 0 ? -x : x
  const nearPio2 = ax >= T_3FF921FB && ax < T_3FF921FC
  if (ax < T_4002D97C) {
    if (x > 0) {
      let z = x - PIO2_1
      if (!nearPio2) { out[0] = z - PIO2_1T; out[1] = (z - out[0]) - PIO2_1T }
      else { z -= PIO2_2; out[0] = z - PIO2_2T; out[1] = (z - out[0]) - PIO2_2T }
      return 1
    }
    let z = x + PIO2_1
    if (!nearPio2) { out[0] = z + PIO2_1T; out[1] = (z - out[0]) + PIO2_1T }
    else { z += PIO2_2; out[0] = z + PIO2_2T; out[1] = (z - out[0]) + PIO2_2T }
    return -1
  }
  const n = Math.floor(ax * INVPIO2 + 0.5)     // C: (int32_t)(t*invpio2+half), positive here
  const fn = n
  let r = ax - fn * PIO2_1, w = fn * PIO2_1T, y0
  if (n < 32 && !(ax >= NP_LO[n - 1] && ax < NP_HI[n - 1])) y0 = r - w
  else {
    // i = j - exponent(y0) > 16  <=>  |y0| < 2^(E(|x|) - 16)   (E = unbiased exponent; y0 = 0 also counts)
    let ex = 1                               // 2^floor(log2 |x|); |x| < 2^21 here in the game
    if (ax < 2097152) { while (ex * 2 <= ax) ex *= 2 } else ex = pow2(ilog2(ax))
    y0 = r - w
    if ((y0 < 0 ? -y0 : y0) < ex * 1.52587890625e-05) {
      let t = r; w = fn * PIO2_2; r = t - w; w = fn * PIO2_2T - ((t - r) - w); y0 = r - w
      if ((y0 < 0 ? -y0 : y0) < ex * 1.7763568394002505e-15) {
        t = r; w = fn * PIO2_3; r = t - w; w = fn * PIO2_3T - ((t - r) - w); y0 = r - w
      }
    }
  }
  const y1 = (r - y0) - w
  if (x < 0) { out[0] = -y0; out[1] = -y1; return -n }
  out[0] = y0; out[1] = y1; return n
}
const Y = [0, 0]
function sin(x) {
  if (x !== x || x >= 1073741824 || x <= -1073741824) return NaN   // NaN, +-Inf, |x| >= 2^30 -> NaN (game max about 750)
  if ((x < 0 ? -x : x) < T_3FE921FC) return ksin(x, 0, 0)
  const n = remPio2(x, Y), q = n - Math.floor(n / 4) * 4
  if (q === 0) return ksin(Y[0], Y[1], 1)
  if (q === 1) return kcos(Y[0], Y[1])
  if (q === 2) return -ksin(Y[0], Y[1], 1)
  return -kcos(Y[0], Y[1])
}
function cos(x) {
  if (x !== x || x >= 1073741824 || x <= -1073741824) return NaN   // NaN, +-Inf, |x| >= 2^30 -> NaN (game max about 750)
  if ((x < 0 ? -x : x) < T_3FE921FC) return kcos(x, 0)
  const n = remPio2(x, Y), q = n - Math.floor(n / 4) * 4
  if (q === 0) return kcos(Y[0], Y[1])
  if (q === 1) return -ksin(Y[0], Y[1], 1)
  if (q === 2) return -kcos(Y[0], Y[1])
  return ksin(Y[0], Y[1], 1)
}
function atan(x) {
  if (x !== x) return x + x
  const neg = x < 0, ax = neg ? -x : x
  if (ax >= T_44100000) return neg ? -ATANHI[3] - ATANLO[3] : ATANHI[3] + ATANLO[3]
  let id
  if (ax < T_3FDC0000) {
    if (ax < T_2M29) return x
    id = -1
  } else {
    x = ax
    if (ax < T_3FF30000) {
      if (ax < T_3FE60000) { id = 0; x = (2.0 * x - 1) / (2.0 + x) }
      else { id = 1; x = (x - 1) / (x + 1) }
    } else if (ax < T_40038000) { id = 2; x = (x - 1.5) / (1 + 1.5 * x) }
    else { id = 3; x = -1.0 / x }
  }
  const z = x * x, w = z * z
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))))
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))))
  if (id < 0) return x - x * (s1 + s2)
  const zz = ATANHI[id] - ((x * (s1 + s2) - ATANLO[id]) - x)
  return neg ? -zz : zz
}
const signBit = v => v < 0 || (v === 0 && 1 / v < 0)
function atan2(y, x) {
  if (x !== x || y !== y) return x + y
  if (x === 1) return atan(y)
  let m = (signBit(y) ? 1 : 0) + (signBit(x) ? 2 : 0)
  if (y === 0) { if (m < 2) return y; return m === 2 ? PI + TINY : -PI - TINY }
  if (x === 0) return m % 2 === 1 ? -PI_O_2 - TINY : PI_O_2 + TINY
  const xInf = x === Infinity || x === -Infinity, yInf = y === Infinity || y === -Infinity
  if (xInf) {
    if (yInf) { if (m === 0) return PI_O_4 + TINY; if (m === 1) return -PI_O_4 - TINY; if (m === 2) return 3.0 * PI_O_4 + TINY; return -3.0 * PI_O_4 - TINY }
    if (m === 0) return 0; if (m === 1) return -0; if (m === 2) return PI + TINY; return -PI - TINY
  }
  if (yInf) return m % 2 === 1 ? -PI_O_2 - TINY : PI_O_2 + TINY
  const ax = x < 0 ? -x : x, ay = y < 0 ? -y : y
  // C: k = (iy-ix)>>20. Fast path: both in [1e-200, 1e200] and within 2^50 of each other => |k| <= 51, no need for k.
  const k = (ax >= 1e-200 && ay >= 1e-200 && ax <= 1e200 && ay <= 1e200 && ay < ax * 1125899906842624 && ax < ay * 1125899906842624)
    ? 0 : Math.floor((hiWord(ay) - hiWord(ax)) / 1048576)
  let z
  let mm = m
  if (k > 60) { z = PI_O_2 + 0.5 * PI_LO; mm = m % 2 }     // V8 (msun) adds "m &= 1" here; fdlibm 5.3 does not
  else if (x < 0 && k < -60) z = 0.0
  else { const q = y / x; z = atan(q <= 0 ? 0 - q : q) }   // fabs: 0 - q also turns -0 into +0
  m = mm
  if (m === 0) return z
  if (m === 1) return -z
  if (m === 2) return PI - (z - PI_LO)
  return (z - PI_LO) - PI
}
function asin(x) {
  if (x !== x) return NaN
  const ax = x < 0 ? -x : x
  if (ax >= T_3FF00000) { if (ax === 1) return x * PIO2_HI + x * PIO2_LO; return NaN }
  let t, w, p, q
  if (ax < T_3FE00000) {
    if (ax < T_2M27) return x
    t = x * x
    p = t * (PS0 + t * (PS1 + t * (PS2 + t * (PS3 + t * (PS4 + t * PS5)))))
    q = 1 + t * (QS1 + t * (QS2 + t * (QS3 + t * QS4)))
    w = p / q
    return x + x * w
  }
  w = 1 - ax
  t = w * 0.5
  p = t * (PS0 + t * (PS1 + t * (PS2 + t * (PS3 + t * (PS4 + t * PS5)))))
  q = 1 + t * (QS1 + t * (QS2 + t * (QS3 + t * QS4)))
  const s = Math.sqrt(t)
  if (ax >= T_3FEF3333) {
    w = p / q
    t = PIO2_HI - (2.0 * (s + s * w) - PIO2_LO)
  } else {
    // SET_LOW_WORD(w,0): s in [0.11, 0.5) keeps 20 mantissa bits after the leading one
    const sc = s >= 0.25 ? 4194304 : s >= 0.125 ? 8388608 : 16777216
    w = Math.floor(s * sc) / sc
    const c = (t - w * w) / (s + w)
    const r = p / q
    p = 2.0 * s * r - (PIO2_LO - 2.0 * c)
    q = PIO4_HI - 2.0 * w
    t = PIO4_HI - (p - q)
  }
  return x > 0 ? t : -t
}
// V8's Math.hypot with two arguments (src/builtins/math.tq MathHypot): scale by the larger, Kahan-sum the squares
function hypot(a, b) {
  const x = a < 0 ? -a : a, y = b < 0 ? -b : b
  if (x === Infinity || y === Infinity) return Infinity
  if (x !== x || y !== y) return NaN
  const max = x > y ? x : y
  if (max === 0) return 0
  let sum = 0, comp = 0
  let n = x / max, summand = n * n - comp, pre = sum + summand
  comp = (pre - sum) - summand; sum = pre
  n = y / max; summand = n * n - comp; pre = sum + summand
  comp = (pre - sum) - summand; sum = pre
  return Math.sqrt(sum) * max
}
const len = (x, y) => Math.sqrt(x * x + y * y)
// fdlibm e_exp.c (V8 Math.exp). Thresholds are the C high-word tests as exact doubles.
const E_O = 7.09782712893383973096e+02, E_U = -7.45133219101941108420e+02, LN2HI = 6.93147180369123816490e-01,
  LN2LO = 1.90821492927058770002e-10, INVLN2 = 1.44269504088896338700e+00, P1 = 1.66666666666666019037e-01,
  P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05, P4 = -1.65339022054652515390e-06,
  P5 = 4.13813679705723846039e-08, TWOM1000 = 9.33263618503218878990e-302
const T_40862E42 = hiToDouble(0x40862E42), T_3FD62E43 = hiToDouble(0x3fd62e43), T_3FF0A2B2 = hiToDouble(0x3FF0A2B2),
  T_3E300000 = hiToDouble(0x3e300000)
function exp(x) {
  if (x === 1) return 2.718281828459045   // V8 special-cases exp(1) = Math.E; fdlibm alone gives 1 ulp more (measured)
  if (x !== x) return x + x
  if (x === Infinity) return x
  if (x === -Infinity) return 0
  const neg = x < 0, ax = neg ? -x : x
  if (ax >= T_40862E42) {
    if (x > E_O) return Infinity
    if (x < E_U) return 0
  }
  let hi = 0, lo = 0, k = 0
  if (ax >= T_3FD62E43) {
    if (ax < T_3FF0A2B2) { hi = neg ? x + LN2HI : x - LN2HI; lo = neg ? -LN2LO : LN2LO; k = neg ? -1 : 1 }
    else {
      const v = INVLN2 * x + (neg ? -0.5 : 0.5)
      k = v < 0 ? -Math.floor(-v) : Math.floor(v)      // C (int) truncates toward zero
      const t = k
      hi = x - t * LN2HI
      lo = t * LN2LO
    }
    x = hi - lo
  } else if (ax < T_3E300000) return 1 + x
  const t = x * x
  const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))))
  if (k === 0) return 1 - ((x * c) / (c - 2.0) - x)
  const y = 1 - ((lo - (x * c) / (2.0 - c)) - hi)
  if (k >= -1021) return k > 1000 ? y * pow2(k - 1) * 2 : y * pow2(k)   // __HI(y) += k<<20
  return y * pow2(k + 1000) * TWOM1000
}
module.exports = { sin, cos, atan, atan2, asin, hypot, len, exp, pow2, ilog2, hiWord, hiToDouble }
