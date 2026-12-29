'use strict'
// Reference versions of the JavaScript number rules that the Godot port has to reproduce (milestone H1).
//
// Written with nothing that GDScript lacks: 64-bit floats, whole numbers below 2^53, text, and arrays of small whole
// numbers ("limbs") for big integers. No BigInt, and no built-in conversion between numbers and text except on whole
// numbers below 10^17. godot/core/js/js_num.gd is a translation of this file, function by function.
// `node tests/godot/expect/js.cjs --selfcheck` proves every function here equal to V8's own on every test case.

const TWO32 = 4294967296, TWO52 = 4503599627370496, TWO53 = 9007199254740992

// ---- the three fields of a double ----
const F = new Float64Array(1), U = new Uint32Array(F.buffer)   // U[0] low word, U[1] high word
// neg: 0 or 1. exp: the stored exponent, 0..2047. man: the stored mantissa, 0..2^52-1.
function parts(x) { F[0] = x; return { neg: U[1] >>> 31, exp: (U[1] >>> 20) & 0x7FF, man: (U[1] & 0xFFFFF) * TWO32 + U[0] } }
function fromParts(neg, exp, man) {
  const hi = Math.floor(man / TWO32)
  U[1] = neg * 2147483648 + exp * 1048576 + hi
  U[0] = man - hi * TWO32
  return F[0]
}
// A finite x >= 0 is sig(p) * 2^exp2(p); sig is a whole number below 2^53.
const sig = p => (p.exp === 0 ? p.man : p.man + TWO52)
const exp2 = p => (p.exp === 0 ? -1074 : p.exp - 1075)
const MAX = fromParts(0, 2046, TWO52 - 1)   // the largest double
const TINY = fromParts(0, 0, 1)             // the smallest double above zero
// The next double above a finite x >= 0 (Infinity after the largest), and the next below a finite x > 0.
function nextUp(x) { const p = parts(x); return p.man === TWO52 - 1 ? fromParts(0, p.exp + 1, 0) : fromParts(0, p.exp, p.man + 1) }
function nextDown(x) { const p = parts(x); return p.man === 0 ? fromParts(0, p.exp - 1, TWO52 - 1) : fromParts(0, p.exp, p.man - 1) }

// ---- big whole numbers: arrays of limbs below 10^7, lowest first, no zero limb at the top; zero is [] ----
// No function changes an array it was given.
const LIMB = 10000000
const POW2 = [1]; for (let i = 1; i <= 22; i++) POW2.push(POW2[i - 1] * 2)
const POW5 = [1]; for (let i = 1; i <= 9; i++) POW5.push(POW5[i - 1] * 5)
const ONE = [1]
function bigFromNum(n) {             // a whole number, 0 <= n < 2^53
  const a = []
  while (n > 0) { const q = Math.floor(n / LIMB); a.push(n - q * LIMB); n = q }
  return a
}
function bigFromDigits(s) {          // decimal digits
  const a = []
  let end = s.length
  while (end > 0) { const start = end > 7 ? end - 7 : 0; a.push(Number(s.slice(start, end))); end = start }
  while (a.length > 0 && a[a.length - 1] === 0) a.pop()
  return a
}
function bigToDigits(a) {
  if (a.length === 0) return '0'
  let s = String(a[a.length - 1])
  for (let i = a.length - 2; i >= 0; i--) s += String(a[i] + LIMB).slice(1)   // seven digits, zeros kept
  return s
}
function bigMulSmall(a, k) {         // 0 <= k <= 10^7
  if (k === 0 || a.length === 0) return []
  const r = []
  let carry = 0
  for (let i = 0; i < a.length; i++) { const v = a[i] * k + carry, q = Math.floor(v / LIMB); r.push(v - q * LIMB); carry = q }
  while (carry > 0) { const q = Math.floor(carry / LIMB); r.push(carry - q * LIMB); carry = q }
  return r
}
function bigAdd(a, b) {
  const r = [], n = a.length > b.length ? a.length : b.length
  let carry = 0
  for (let i = 0; i < n; i++) {
    let v = carry + (i < a.length ? a[i] : 0) + (i < b.length ? b[i] : 0)
    if (v >= LIMB) { v -= LIMB; carry = 1 } else carry = 0
    r.push(v)
  }
  if (carry > 0) r.push(carry)
  return r
}
function bigSub(a, b) {              // a >= b
  const r = []
  let borrow = 0
  for (let i = 0; i < a.length; i++) {
    let v = a[i] - borrow - (i < b.length ? b[i] : 0)
    if (v < 0) { v += LIMB; borrow = 1 } else borrow = 0
    r.push(v)
  }
  while (r.length > 0 && r[r.length - 1] === 0) r.pop()
  return r
}
function bigCmp(a, b) {              // -1, 0 or 1
  if (a.length !== b.length) return a.length < b.length ? -1 : 1
  for (let i = a.length - 1; i >= 0; i--) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1
  return 0
}
function bigMulPow2(a, n) { while (n >= 23) { a = bigMulSmall(a, 8388608); n -= 23 } return n > 0 ? bigMulSmall(a, POW2[n]) : a }
function bigMulPow5(a, n) { while (n >= 10) { a = bigMulSmall(a, 9765625); n -= 10 } return n > 0 ? bigMulSmall(a, POW5[n]) : a }

// The sign of D * 10^e10 - M * 2^e2 for big whole numbers D and M: -1, 0 or 1. Exact.
function cmpDecBin(D, e10, M, e2) {
  let L = D, R = M
  if (e10 >= 0) L = bigMulPow5(L, e10); else R = bigMulPow5(R, -e10)
  const p2 = e10 - e2
  if (p2 >= 0) L = bigMulPow2(L, p2); else R = bigMulPow2(R, -p2)
  return bigCmp(L, R)
}

// ---- text to number ----
const P10 = [1]; for (let i = 1; i <= 22; i++) P10.push(P10[i - 1] * 10)   // exact up to 10^22
const P16 = P10[16], P32 = P16 * P16, P64 = P32 * P32, P128 = P64 * P64, P256 = P128 * P128   // from 10^64 on: close, not exact
const stats = { maxSteps: 0, searches: 0 }

// Without the zeros at both ends: { d, e10 } with d * 10^e10 the same value; d is '' for zero.
// Written out in full, no double has more than 767 digits and no point halfway between two doubles more than 768.
// So of a longer run the first MAX_DIGITS decide the answer, with one fact about the rest: it is not all zeros. A
// single 1 stands for the rest. Without this cut the work grows with the square of the length of the text.
const MAX_DIGITS = 780
function trimDigits(digits, e10) {
  let s = 0, e = digits.length
  while (s < e && digits[s] === '0') s++
  while (e > s && digits[e - 1] === '0') { e--; e10++ }
  let d = digits.slice(s, e)
  if (d.length > MAX_DIGITS) { e10 += d.length - MAX_DIGITS - 1; d = d.slice(0, MAX_DIGITS) + '1' }   // d ends in a digit above 0
  return { d, e10 }
}
// A double within a few steps of d * 10^e10 (d without zeros at its ends, and -342 <= e10 + extra digits <= 308).
function guess(d, e10) {
  let head = d, e = e10
  if (d.length > 17) { head = d.slice(0, 17); e += d.length - 17 }
  let g = Number(head)               // a whole number below 10^17: one correctly rounded conversion
  if (e >= 0) {
    if (e >= 256) { g *= P256; e -= 256 }
    if (e >= 128) { g *= P128; e -= 128 }
    if (e >= 64) { g *= P64; e -= 64 }
    if (e >= 32) { g *= P32; e -= 32 }
    if (e >= 16) { g *= P16; e -= 16 }
    g *= P10[e]
  } else {
    e = -e
    if (e >= 256) { g /= P256; e -= 256 }
    if (e >= 128) { g /= P128; e -= 128 }
    if (e >= 64) { g /= P64; e -= 64 }
    if (e >= 32) { g /= P32; e -= 32 }
    if (e >= 16) { g /= P16; e -= 16 }
    g /= P10[e]
  }
  return g === Infinity ? MAX : g
}
// The sign of D * 10^e10 - (the point halfway between c and the next double above it), for a finite c >= 0.
function cmpUpperHalf(D, e10, c) {
  const p = parts(c)
  return cmpDecBin(D, e10, bigAdd(bigMulSmall(bigFromNum(sig(p)), 2), ONE), exp2(p) - 1)
}
// The same for the point halfway between c and the next double below it, for a finite c > 0.
// Below a power of two the doubles lie twice as close, except at the smallest normal number.
function cmpLowerHalf(D, e10, c) {
  const p = parts(c)
  if (p.man === 0 && p.exp > 1) return cmpDecBin(D, e10, bigSub(bigMulSmall(bigFromNum(sig(p)), 4), ONE), exp2(p) - 2)
  return cmpDecBin(D, e10, bigSub(bigMulSmall(bigFromNum(sig(p)), 2), ONE), exp2(p) - 1)
}
// From a nearby double c to the double nearest to D * 10^e10 (a half goes to the even neighbour).
function settle(D, e10, c) {
  for (let step = 0; step < 16; step++) {
    if (step > stats.maxSteps) stats.maxSteps = step
    const even = sig(parts(c)) % 2 === 0
    const up = cmpUpperHalf(D, e10, c)
    if (up > 0) { c = nextUp(c); if (c === Infinity) return c; continue }
    if (up === 0) return even ? c : nextUp(c)
    if (c === 0) return c
    const down = cmpLowerHalf(D, e10, c)
    if (down < 0) { c = nextDown(c); continue }
    if (down === 0) return even ? c : nextDown(c)
    return c
  }
  stats.searches++
  return searchBig(D, e10)
}
// The same answer with no guess at all: the largest double not above the value, found by halving, then one
// comparison with the halfway point above it. 64 exact comparisons: slow, and always right.
function searchBig(D, e10) {
  const top = bigFromNum(TWO52)
  let lo = 0, hi = 2046              // the stored exponent
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2)
    if (cmpDecBin(D, e10, top, mid - 1075) >= 0) lo = mid; else hi = mid - 1
  }
  let a = 0, b = TWO52 - 1           // the stored mantissa
  while (a < b) {
    const mid = a + Math.floor((b - a + 1) / 2), p = parts(fromParts(0, lo, mid))
    if (cmpDecBin(D, e10, bigFromNum(sig(p)), exp2(p)) >= 0) a = mid; else b = mid - 1
  }
  const c = fromParts(0, lo, a), up = cmpUpperHalf(D, e10, c)
  if (up > 0) return nextUp(c)
  if (up === 0) return sig(parts(c)) % 2 === 0 ? c : nextUp(c)
  return c
}
// The double nearest to digits * 10^e10, as JavaScript reads a number. digits: decimal digits only, at least one;
// the sign is the caller's business.
function readDecimal(digits, e10) {
  const t = trimDigits(digits, e10), d = t.d, n = d.length
  e10 = t.e10
  if (n === 0) return 0
  if (n + e10 > 309) return Infinity           // 10^309 or more
  if (n + e10 < -324) return 0                 // below 10^-324: less than half the smallest double
  if (n <= 15 && e10 >= -22 && e10 <= 22) {    // both operands exact: one correctly rounded operation
    const w = Number(d)
    return e10 >= 0 ? w * P10[e10] : w / P10[-e10]
  }
  return settle(bigFromDigits(d), e10, guess(d, e10))
}
function readDecimalSearch(digits, e10) {
  const t = trimDigits(digits, e10), d = t.d, n = d.length
  e10 = t.e10
  if (n === 0) return 0
  if (n + e10 > 309) return Infinity
  if (n + e10 < -324) return 0
  return searchBig(bigFromDigits(d), e10)
}

// ---- number to text ----
// The shortest digits that read back as x, and of those the nearest to x (a tie: the even last digit), for a finite
// x > 0. Returns { digits, n }: the value is 0.digits * 10^n. Steele and White's method with exact numbers, as V8's
// bignum-dtoa does it: v = R / S, the room above is Mp / S and the room below is Mm / S.
function shortest(x) {
  const p = parts(x), m = sig(p), e2 = exp2(p)
  const even = m % 2 === 0                     // the ends of the room belong to it when the mantissa is even
  const closer = p.man === 0 && p.exp > 1      // the doubles below x lie twice as close
  let R, S, Mp, Mm
  if (e2 >= 0) {
    if (!closer) { R = bigMulPow2(bigFromNum(m), e2 + 1); S = [2]; Mp = bigMulPow2(ONE, e2); Mm = Mp }
    else { R = bigMulPow2(bigFromNum(m), e2 + 2); S = [4]; Mp = bigMulPow2(ONE, e2 + 1); Mm = bigMulPow2(ONE, e2) }
  } else {
    if (!closer) { R = bigMulSmall(bigFromNum(m), 2); S = bigMulPow2(ONE, 1 - e2); Mp = ONE; Mm = ONE }
    else { R = bigMulSmall(bigFromNum(m), 4); S = bigMulPow2(ONE, 2 - e2); Mp = [2]; Mm = ONE }
  }
  // a first idea of the decimal exponent from the number of bits; the two loops below make it exact
  let bitsLen = 0
  for (let t = m; t >= 1; t = Math.floor(t / 2)) bitsLen++
  let k = Math.floor((e2 + bitsLen - 1) * 1233 / 4096)
  if (k >= 0) S = bigMulPow2(bigMulPow5(S, k), k)
  else { R = bigMulPow2(bigMulPow5(R, -k), -k); Mp = bigMulPow2(bigMulPow5(Mp, -k), -k); Mm = bigMulPow2(bigMulPow5(Mm, -k), -k) }
  const above = (r, mp) => { const c = bigCmp(bigAdd(r, mp), S); return even ? c >= 0 : c > 0 }   // the top of the room reaches 1
  while (above(R, Mp)) { S = bigMulSmall(S, 10); k++ }
  for (;;) {
    const r10 = bigMulSmall(R, 10), mp10 = bigMulSmall(Mp, 10)
    if (above(r10, mp10)) break
    R = r10; Mp = mp10; Mm = bigMulSmall(Mm, 10); k--
  }
  let digits = ''
  for (;;) {
    R = bigMulSmall(R, 10); Mp = bigMulSmall(Mp, 10); Mm = bigMulSmall(Mm, 10)
    let d = 0
    while (bigCmp(R, S) >= 0) { R = bigSub(R, S); d++ }
    const cl = bigCmp(R, Mm), ch = bigCmp(bigAdd(R, Mp), S)
    const low = even ? cl <= 0 : cl < 0        // stopping here, digit d, still reads back as x
    const high = even ? ch >= 0 : ch > 0       // stopping here, digit d + 1, still reads back as x
    if (!low && !high) { digits += String(d); continue }
    if (low && high) {
      const half = bigCmp(bigMulSmall(R, 2), S)
      if (half > 0 || (half === 0 && d % 2 === 1)) d++
    } else if (high) d++
    digits += String(d)
    break
  }
  return { digits, n: k }
}
// String(x)
function numText(x) {
  if (x !== x) return 'NaN'
  if (x === 0) return '0'
  if (x < 0) return '-' + numText(-x)
  if (x === Infinity) return 'Infinity'
  if (x < TWO53 && Math.floor(x) === x) return bigToDigits(bigFromNum(x))   // a whole number below 2^53: its digits
  const s = shortest(x), d = s.digits, k = d.length, n = s.n
  if (k <= n && n <= 21) return d + '0'.repeat(n - k)
  if (0 < n && n <= 21) return d.slice(0, n) + '.' + d.slice(n)
  if (-6 < n && n <= 0) return '0.' + '0'.repeat(-n) + d
  const e = n - 1, es = (e < 0 ? '-' : '+') + bigToDigits(bigFromNum(e < 0 ? -e : e))
  return k === 1 ? d + 'e' + es : d[0] + '.' + d.slice(1) + 'e' + es
}
// One more than a whole number written in decimal digits.
function decIncrement(s) {
  let i = s.length - 1, out = ''
  while (i >= 0 && s[i] === '9') { out = '0' + out; i-- }
  if (i < 0) return '1' + out
  return s.slice(0, i) + String(Number(s[i]) + 1) + out
}
// x.toFixed(f), 0 <= f <= 100. The exact value of x is rounded; a half goes away from zero.
function toFixed(x, f) {
  if (x !== x) return 'NaN'
  const ax = x < 0 ? -x : x
  if (ax >= P10[21]) return numText(x)         // 10^21 and above, and the infinities
  let digits = '0', e10 = 0                    // ax = digits * 10^e10, exactly
  if (ax !== 0) {
    const p = parts(ax), m = sig(p), e2 = exp2(p)
    if (e2 >= 0) digits = bigToDigits(bigMulPow2(bigFromNum(m), e2))
    else { digits = bigToDigits(bigMulPow5(bigFromNum(m), -e2)); e10 = e2 }
  }
  const shift = e10 + f                        // the whole number nearest to digits * 10^shift
  let n = '0'
  if (shift >= 0) n = digits + '0'.repeat(shift)
  else {
    const cut = digits.length + shift
    if (cut >= 0) {
      if (cut > 0) n = digits.slice(0, cut)
      if (digits.charCodeAt(cut) >= 53) n = decIncrement(n)   // the first dropped digit is 5 or more
    }
  }
  let z = 0
  while (z < n.length - 1 && n[z] === '0') z++
  n = n.slice(z)
  if (f > 0) {
    if (n.length <= f) n = '0'.repeat(f + 1 - n.length) + n
    n = n.slice(0, n.length - f) + '.' + n.slice(n.length - f)
  }
  return (x < 0 ? '-' : '') + n
}
// x.toString(36). It follows V8's DoubleToRadixStringView (src/numbers/conversions.cc, V8 13.6) statement by statement,
// because the digits V8 writes depend on its exact order of operations. V8's notice: godot/THIRD_PARTY_NOTICES.md.
const CH36 = '0123456789abcdefghijklmnopqrstuvwxyz'
function toRadix36(x) {
  if (x !== x) return 'NaN'
  if (x === 0) return '0'
  if (x === Infinity) return 'Infinity'
  if (x === -Infinity) return '-Infinity'
  const value = x < 0 ? -x : x
  let integer = Math.floor(value), fraction = value - integer
  let delta = 0.5 * (nextUp(value) - value)    // digits are written only as far as the double is precise
  if (delta < TINY) delta = TINY
  const frac = []                              // the digits after the point, as numbers
  if (fraction >= delta) {
    do {
      fraction *= 36; delta *= 36
      const digit = Math.floor(fraction)
      frac.push(digit)
      fraction -= digit
      if (fraction > 0.5 || (fraction === 0.5 && digit % 2 === 1)) {
        if (fraction + delta > 1) {
          // round up: a digit that is already 35 is dropped and the carry moves left, in the end into the whole part
          for (;;) {
            if (frac.length === 0) { integer += 1; break }
            const last = frac.pop()
            if (last + 1 < 36) { frac.push(last + 1); break }
          }
          break
        }
      }
    } while (fraction >= delta)
  }
  let s = ''
  // while a 36th of it is still 2^53 or more, the lowest digit is beyond the precision: it is written as a zero
  while (parts(integer / 36).exp > 1075) { integer /= 36; s = '0' + s }
  do { const rem = integer % 36; s = CH36[Math.floor(rem)] + s; integer = (integer - rem) / 36 } while (integer > 0)
  if (frac.length > 0) { s += '.'; for (const d of frac) s += CH36[d] }
  return (x < 0 ? '-' : '') + s
}

// ---- Math.* and the 32-bit conversions ----
function mathRound(x) {
  if (x !== x || x === 0) return x             // NaN, 0 and -0 as they are
  if (x >= TWO52 || x <= -TWO52) return x      // whole already (and the infinities)
  const r = Math.floor(x), res = x - r >= 0.5 ? r + 1 : r   // a half goes up, towards +Infinity
  return res === 0 && x < 0 ? x * 0 : res      // -0.5 <= x < 0 gives -0
}
function mathTrunc(x) { return x < 0 ? Math.ceil(x) : Math.floor(x) }
function mathSign(x) { return x > 0 ? 1 : x < 0 ? -1 : x }
function mathMax(a, b) {
  if (a !== a || b !== b) return NaN
  if (a === 0 && b === 0) return a + b                       // +0 is the larger zero: -0 only when both are -0
  return a > b ? a : b
}
function mathMin(a, b) {
  if (a !== a || b !== b) return NaN
  if (a === 0 && b === 0) return -(-a + -b)                  // -0 is the smaller zero: -0 when either is -0
  return a < b ? a : b
}
function u32(x) {                              // x >>> 0
  if (x !== x || x === Infinity || x === -Infinity) return 0
  let r = mathTrunc(x) % TWO32                 // exact; the sign of x
  if (r < 0) r += TWO32
  return r === 0 ? 0 : r
}
function i32(x) { const u = u32(x); return u >= 2147483648 ? u - TWO32 : u }   // x | 0
function imul32(a, b) {                        // Math.imul for whole numbers
  const ua = u32(a), ub = u32(b)
  const al = ua % 65536, ah = (ua - al) / 65536, bl = ub % 65536, bh = (ub - bl) / 65536
  const r = (al * bl + ((ah * bl + al * bh) % 65536) * 65536) % TWO32
  return r >= 2147483648 ? r - TWO32 : r
}

module.exports = {
  parts, fromParts, sig, exp2, nextUp, nextDown, MAX, TINY, MAX_DIGITS,
  bigFromNum, bigFromDigits, bigToDigits, bigMulSmall, bigAdd, bigSub, bigCmp, bigMulPow2, bigMulPow5, cmpDecBin,
  trimDigits, guess, settle, searchBig, readDecimal, readDecimalSearch, stats,
  shortest, numText, toFixed, toRadix36,
  mathRound, mathTrunc, mathSign, mathMax, mathMin, u32, i32, imul32,
}
