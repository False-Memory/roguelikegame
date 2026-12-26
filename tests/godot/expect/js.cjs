'use strict'
// Node side of the suite "js" (milestone H1: JavaScript's numbers and JSON, reproduced in Godot).
//   prepare(genDir)  writes num_in.txt, parse_in.txt and json_in.txt for godot/tests/js/test_js_core.gd
//   expect()         the CHECK values: how many cases, and md5 digests of what V8 answers
//   verify(genDir)   reads what Godot wrote (*_out.txt) and names the first cases that differ, in words
//   node tests/godot/expect/js.cjs --selfcheck   proves tests/godot/ref/js_ref.cjs equal to V8 on every case
// Every expected answer comes from V8's own functions, never from the reference file.
// Keep radixStream() and WRITER equal to godot/tests/js/test_js_core.gd.
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const ref = require('../ref/js_ref.cjs')
const ROOT = path.resolve(__dirname, '..', '..', '..')
// JS_CASES_SEED=<whole number> draws other random cases, the same on both sides: a check on numbers nobody has seen.
const SHIFT = Number(process.env.JS_CASES_SEED) || 0

// mulberry32, the game's generator (tests/parity/rec.cjs:22), giving the 32-bit value
function rng(seed) {
  let rs = seed
  return () => { rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 0 }
}
const dv = new DataView(new ArrayBuffer(8))
const bitsHex = x => { dv.setFloat64(0, x); return dv.getBigUint64(0).toString(16).padStart(16, '0') }
const fromWords = (hi, lo) => { dv.setUint32(0, hi); dv.setUint32(4, lo); return dv.getFloat64(0) }
const outBits = x => (x !== x ? 'nan' : bitsHex(x))   // how a float answer is written: NaN has many bit patterns
const md5 = lines => crypto.createHash('md5').update(lines.join('\n'), 'utf8').digest('hex')
const hex = s => Buffer.from(s, 'utf8').toString('hex')
const MAX = Number.MAX_VALUE

// The helpers every family of cases draws from.
function draws(seed) {
  const u = rng(seed)
  const d = {
    u,
    unit: () => ((u() >>> 5) * 67108864 + (u() >>> 6)) / 9007199254740992,   // 53 random bits in [0, 1)
    anyBits: () => { for (;;) { const x = fromWords(u(), u()); if (x === x) return x } },   // any double but NaN
    finite: () => { for (;;) { const x = d.anyBits(); if (x - x === 0) return x } },
    pick: a => a[u() % a.length],
    int: (lo, hi) => lo + u() % (hi - lo + 1),
    chance: p => u() / 4294967296 < p,
    gamey: () => {                             // numbers of the kinds the game holds
      switch (u() % 10) {
        case 0: return d.int(-1000, 100000)
        case 1: return d.int(-10000, 100000) / 10
        case 2: return d.int(-100000, 1000000) / 100
        case 3: return d.int(0, 1000000) / 1000
        case 4: return d.int(-2000, 2000) + 0.5
        case 5: return d.unit()
        case 6: return d.unit() * 100
        case 7: return d.unit() * 1e6
        case 8: return d.int(0, 500) * 0.1
        default: return (d.int(1, 999) / 10) * (d.int(1, 999) / 100)
      }
    },
    whole: () => { const w = Math.floor(d.unit() * 2 ** (u() % 71)); return u() & 1 ? -w : w },   // up to 2^70
  }
  return d
}

const SPECIAL = [NaN, Infinity, -Infinity, 0, -0, 5e-324, -5e-324, 2.2250738585072014e-308, -2.2250738585072014e-308,
  2.225073858507201e-308, MAX, -MAX, 1, -1, 0.5, -0.5, 1.5, -1.5, 2.5, -2.5, 3.5, -3.5, 0.49999999999999994,
  -0.49999999999999994, 0.5000000000000001, -0.5000000000000001, 2147483647, -2147483647, 2147483648, -2147483648,
  2147483648.5, -2147483648.5, 2147483647.5, 4294967295, 4294967296, -4294967296, 4294967296.5, 4294967295.5,
  4503599627370495.5, -4503599627370495.5, 4503599627370496, 4503599627370497, -4503599627370497, 9007199254740991,
  9007199254740992, -9007199254740992, 9007199254740994, 2 ** 63, -(2 ** 63), 2 ** 64, 2 ** 70, 2 ** 89, 1e20, -1e20,
  1e21, -1e21, 999999999999999900000, 1e22, 1e-7, 9.999999999999999e-8, 1e-6, -1e-7, 123456789012345680000, 0.1, 0.2,
  0.30000000000000004, 1 / 3, 2 / 3, 1.005, 8.345, 1.45, 2.675, 4.35, 0.615, 10.235, 1.0000000000000002,
  0.9999999999999999, 1e300, 1e-300, 1e100, 123.456, -123.456, 0.000001234, 1234567.891, 99.995, 0.05, 0.005, 0.0005,
  0.045, 1e-10, 255, 256, 65535, 65536, 35, 36, 1295, 1296, 0.7, -0.7, 1e15, 1e16, 1e17, 35.99999999999999]

// ---- 1. number functions: one case per line, "op<TAB>argument<TAB>argument" ----
function numCases() {
  const d = draws(101 + SHIFT), cases = []
  const one = (op, x, v8, mine) => cases.push({ line: op + '\t' + bitsHex(x), show: `${op}(${String(x)})`, want: v8(x), mine: mine && (() => mine(x)) })
  const two = (op, a, b, v8, mine) => cases.push({ line: op + '\t' + bitsHex(a) + '\t' + bitsHex(b), show: `${op}(${String(a)}, ${String(b)})`, want: v8(a, b), mine: mine && (() => mine(a, b)) })
  const O = {   // op: [what V8 answers, what the reference answers]
    round: [x => outBits(Math.round(x)), x => outBits(ref.mathRound(x))],
    floor: [x => outBits(Math.floor(x)), null], ceil: [x => outBits(Math.ceil(x)), null],
    trunc: [x => outBits(Math.trunc(x)), x => outBits(ref.mathTrunc(x))],
    sign: [x => outBits(Math.sign(x)), x => outBits(ref.mathSign(x))],
    i32: [x => String(x | 0), x => String(ref.i32(x))], u32: [x => String(x >>> 0), x => String(ref.u32(x))],
    text: [x => String(x), x => ref.numText(x)],
    radix36: [x => x.toString(36), x => ref.toRadix36(x)],
    max: [(a, b) => outBits(Math.max(a, b)), (a, b) => outBits(ref.mathMax(a, b))],
    min: [(a, b) => outBits(Math.min(a, b)), (a, b) => outBits(ref.mathMin(a, b))],
    mod: [(a, b) => outBits(a % b), null],
  }
  const f1 = (op, x) => one(op, x, O[op][0], O[op][1]), f2 = (op, a, b) => two(op, a, b, O[op][0], O[op][1])
  const fixed = (x, n) => cases.push({ line: 'fixed\t' + bitsHex(x) + '\t' + n, show: `(${String(x)}).toFixed(${n})`, want: x.toFixed(n), mine: () => ref.toFixed(x, n) })

  for (const x of SPECIAL) for (const op of ['round', 'floor', 'ceil', 'trunc', 'sign', 'i32', 'u32', 'text', 'radix36']) f1(op, x)
  // Math.round: every half from -1000.5 to 1000.5, halves with their two neighbours, and ordinary values
  for (let n = -1001; n <= 1000; n++) f1('round', n + 0.5)
  for (let i = 0; i < 500; i++) {
    const h = d.int(-1000000, 1000000) + 0.5, p = ref.parts(h < 0 ? -h : h), s = h < 0 ? 1 : 0
    f1('round', h); f1('round', ref.fromParts(s, p.exp, p.man + 1)); f1('round', ref.fromParts(s, p.exp, p.man - 1))
  }
  for (let i = 0; i < 1000; i++) f1('round', d.gamey())
  for (let i = 0; i < 500; i++) f1('round', d.anyBits())
  for (let i = 0; i < 500; i++) f1('round', (d.unit() - 0.5) * 2 ** d.int(40, 54))
  for (const op of ['floor', 'ceil', 'trunc', 'sign']) {
    for (let i = 0; i < 300; i++) f1(op, d.gamey())
    for (let i = 0; i < 200; i++) f1(op, d.anyBits())
  }
  const PAIR = [NaN, 0, -0, 1, -1, Infinity, -Infinity, 2.5, -2.5, 5e-324, 0.1, 3]
  for (const op of ['max', 'min', 'mod']) {
    for (const a of PAIR) for (const b of PAIR) f2(op, a, b)
    for (let i = 0; i < 300; i++) f2(op, d.gamey(), d.gamey())
    for (let i = 0; i < 100; i++) f2(op, d.anyBits(), d.anyBits())
    for (let i = 0; i < 100; i++) f2(op, d.gamey(), d.pick(PAIR))
  }
  for (const op of ['i32', 'u32']) {
    for (let i = 0; i < 400; i++) f1(op, d.gamey())
    for (let i = 0; i < 400; i++) f1(op, d.anyBits())
    for (let i = 0; i < 400; i++) f1(op, d.whole())
    for (let i = 0; i < 300; i++) f1(op, d.whole() + 0.5)
  }
  // Math.imul on whole numbers, written in decimal
  const EDGE = [0, 1, -1, 2, 0x7fffffff, 0x80000000, 0xffffffff, -0x80000000, 0x10000, 0xffff, 9007199254740991, -9007199254740991, 4294967296, 4294967297, 123456789]
  const imul = (a, b) => cases.push({ line: `imul\t${a}\t${b}`, show: `Math.imul(${a}, ${b})`, want: String(Math.imul(a, b)), mine: () => String(ref.imul32(a, b)) })
  for (const a of EDGE) for (const b of EDGE) imul(a, b)
  for (let i = 0; i < 500; i++) imul(d.u(), d.u())
  for (let i = 0; i < 400; i++) imul(d.u() | 0, d.u() | 0)
  for (let i = 0; i < 300; i++) imul(Math.floor((d.unit() - 0.5) * 2 ** 54), Math.floor((d.unit() - 0.5) * 2 ** 54))
  // String(x): every power of two with the double on each side of it, and many others
  for (let k = -1074; k <= 1023; k++) {
    const x = 2 ** k
    f1('text', x); f1('text', ref.nextUp(x)); f1('text', ref.nextDown(x))
  }
  for (let k = -30; k <= 30; k++) { const x = Number('1e' + k); f1('text', x); f1('text', ref.nextUp(x)); f1('text', ref.nextDown(x)) }
  for (let i = 0; i < 3000; i++) f1('text', d.finite())
  for (let i = 0; i < 2000; i++) f1('text', d.gamey())
  for (let i = 0; i < 1000; i++) f1('text', d.whole())
  for (let i = 0; i < 500; i++) f1('text', Math.floor(d.unit() * 10 ** d.int(15, 23)))
  // toFixed
  for (const x of SPECIAL) for (const n of [0, 1, 2, 3]) fixed(x, n)
  for (let i = 0; i < 3000; i++) fixed(d.gamey(), d.pick([0, 1, 2, 3]))
  for (let i = 0; i < 1000; i++) { const n = d.int(1, 3); fixed((d.int(-5000, 5000) + 0.5) / 10 ** n, n) }
  for (let i = 0; i < 1500; i++) fixed((d.unit() - 0.3) * 10 ** d.int(-8, 22), d.int(0, 20))
  for (let i = 0; i < 300; i++) fixed(d.finite(), d.pick([0, 2, 20, 100]))
  for (const x of [0.1, 1 / 3, 5e-324, 123.456, 1e-100, 0.5, 2 ** -60]) for (const n of [50, 100]) fixed(x, n)
  // toString(36)
  for (let k = -1074; k <= 1023; k++) f1('radix36', 2 ** k)
  for (let i = 0; i < 2000; i++) f1('radix36', d.unit())
  for (let i = 0; i < 500; i++) f1('radix36', (d.chance(0.5) ? -1 : 1) * d.unit() * 2 ** d.int(-60, 60))
  for (let i = 0; i < 500; i++) f1('radix36', d.whole())
  for (let i = 0; i < 300; i++) f1('radix36', d.finite())
  // digits and a power of ten read as a number: the quick way, and the slow way that needs no guess
  const digits = () => { let s = ''; const n = d.pick([1, 2, 5, 15, 16, 17, 18, 19, 20, 25, 40]); for (let i = 0; i < n; i++) s += d.u() % 10; return d.chance(0.2) ? '00' + s + '00' : s }
  const e10 = () => (d.chance(0.6) ? d.int(-30, 30) : d.int(-350, 330))
  const read = (op, s, e, mine) => cases.push({ line: `${op}\t${s}\t${e}`, show: `${s} x 10^${e}`, want: outBits(Number(s + 'e' + e)), mine: () => outBits(mine(s, e)) })
  for (const s of ['0', '000', '1', '10', '0010', '17976931348623157', '17976931348623158', '17976931348623159', '5', '49', '24703282292062327', '24703282292062328', '9007199254740993', '22250738585072011']) {
    for (const e of [0, -324, -340, 292, 293, -16, 308, -325, -323, 1, 22, 23, -22, -23]) { read('read', s, e, ref.readDecimal); read('search', s, e, ref.readDecimalSearch) }
  }
  for (let i = 0; i < 1500; i++) read('read', digits(), e10(), ref.readDecimal)
  for (let i = 0; i < 150; i++) read('search', digits(), e10(), ref.readDecimalSearch)
  // more digits than can decide the answer (MAX_DIGITS in the reference), behind the longest halfway point there is
  // (768 digits, between the two numbers just below 2^-1021): at the cut, one past it and far past it
  const half = (2n ** 54n - 1n) * 5n ** 1075n, hs = half.toString(), hb = (half - 1n).toString(), M = ref.MAX_DIGITS
  const both = (s, e) => { read('read', s, e, ref.readDecimal); read('search', s, e, ref.readDecimalSearch) }
  for (const len of [M, M + 1, M + 2, 2300]) {
    const k = len - hs.length
    read('read', hs + '0'.repeat(k), -1075 - k, ref.readDecimal)      // exactly halfway: to the even neighbour
    both(hs + '0'.repeat(k - 1) + '1', -1075 - k)                     // above it by one digit far out
    both(hb + '9'.repeat(k), -1075 - k)                               // below it, as closely
  }
  return cases
}

// ---- 2. number texts, each read through the JSON reader ----
function parseCases() {
  const d = draws(202 + SHIFT), texts = []
  const mid = (x, how) => {   // the point halfway between x and the next double above: exactly, a hair above, a hair below
    const p = ref.parts(x), m = BigInt(ref.sig(p)), e2 = ref.exp2(p) - 1
    let D = 2n * m + 1n, e = 0
    if (e2 >= 0) D <<= BigInt(e2); else { D *= 5n ** BigInt(-e2); e = e2 }
    if (how > 0) { D = D * 10n + 1n; e-- } else if (how < 0) { D = D * 10n - 1n; e-- }
    return e === 0 ? D.toString() : D.toString() + 'e' + e
  }
  const top = (2n ** 54n - 1n) * 2n ** 970n    // halfway between the largest double and 2^1024
  texts.push('0', '-0', '0.0', '-0.0', '0e0', '0E+5', '-0e-5', '1', '-1', '1E5', '1e+5', '1e-5', '1.0', '1.50', '100e-2',
    '1e007', '1e-007', '12345678901234567890', '0.1000000000000000055511151231257827021181583404541015625',
    '1.7976931348623157e308', '1.7976931348623158e308', '1.7976931348623159e308', BigInt(MAX).toString(), top.toString(),
    (top - 1n).toString(), (top + 1n).toString(), top.toString() + '.0000000000000000000000001', '1e308', '1e309', '2e308',
    '1e400', '-1e400', '1e99999999999999999999', '1e-99999999999999999999', '0e99999999999999999999',
    '-1e99999999999999999999', '5e-324', '4.9e-324', '4.94065645841246544e-324', '2.4703282292062327e-324',
    '2.4703282292062328e-324', '2.47032822920623272e-324', '1e-323', '1e-324', '1e-325', '1e-400',
    (5n ** 1075n).toString() + 'e-1075', (5n ** 1075n).toString() + '1e-1076', (5n ** 1075n * 10n - 1n).toString() + 'e-1076',
    (3n * 5n ** 1075n).toString() + 'e-1075', '2.2250738585072014e-308', '2.2250738585072011e-308',
    '2.2250738585072012e-308', '2.225073858507201e-308', '9007199254740992', '9007199254740993', '9007199254740994',
    '9007199254740995', '9007199254740993.0000000000000000000000000001', '9007199254740992.9999999999999999999',
    '0.000001', '0.0000001', '123456789012345678901234567890', '0.3', '0.30000000000000004', '4.35', '1.005', '0.1e1',
    '0.00000000000000000000000000000000000000000000001e47', '1' + '0'.repeat(400) + 'e-400',
    '0.' + '0'.repeat(400) + '1e401', '9'.repeat(800) + 'e-500', '1.' + '0'.repeat(800) + '1', '8.98846567431158e307',
    '17976931348623157' + '0'.repeat(292), '-17976931348623159' + '0'.repeat(292), '0.5', '0.25', '1e22', '1e23', '1e-22',
    '1e-23', '123456789012345e22', '123456789012345e23', '1234567890123456e22', '999999999999999e-22', '4503599627370496.5',
    '4503599627370497.5', '0.000000000000000000000000000000000000000000000000000000000000000000000000001')
  for (let i = 0; i < 3000; i++) texts.push(String(d.finite()))
  for (let i = 0; i < 2000; i++) { const x = d.finite(); texts.push(d.chance(0.5) ? x.toPrecision(17) : x.toExponential(16)) }
  for (let i = 0; i < 1000; i++) texts.push(d.finite().toPrecision(21))
  for (let i = 0; i < 2500; i++) { const x = d.gamey(); texts.push(d.chance(0.7) ? String(x) : x.toFixed(d.int(0, 6))) }
  for (let i = 0; i < 100; i++) { let x = d.finite(); if (x < 0) x = -x; if (x === MAX) x = 1; for (const how of [0, 1, -1]) texts.push(mid(x, how)) }
  for (let i = 0; i < 1400; i++) { const x = (d.unit() + 2 ** -53) * 2 ** d.int(-60, 60); for (const how of [0, 1, -1]) texts.push(mid(x, how)) }
  for (let i = 0; i < 2000; i++) { let s = String(d.int(1, 9)); const n = d.int(15, 19); for (let j = 0; j < n; j++) s += d.u() % 10; texts.push((d.chance(0.2) ? '-' : '') + s) }
  for (let i = 0; i < 2000; i++) {
    let s = String(d.int(1, 9))
    const n = d.int(15, 18)
    for (let j = 0; j < n; j++) s += d.u() % 10
    if (d.chance(0.5)) { const at = d.int(1, s.length - 1); s = s.slice(0, at) + '.' + s.slice(at) }
    texts.push(s + d.pick(['e', 'E']) + d.pick(['', '+', '-']) + d.int(0, 30))
  }
  // ---- texts with more digits than any number needs. The reader stops at the digits that can still decide the
  // answer (MAX_DIGITS in the reference), and a digit far behind them has to count all the same.
  const M = ref.MAX_DIGITS
  const tails = (D, e, lengths) => {    // D * 10^e is a point halfway between two doubles
    const s = D.toString(), below = (D - 1n).toString()
    for (const len of lengths) {
      const k = len - s.length          // the digits added behind it
      if (k < 1) continue
      texts.push(s + '0'.repeat(k) + 'e' + (e - k))                                      // still exactly halfway
      texts.push(s + '0'.repeat(k - 1) + '1e' + (e - k))                                 // above, by one digit far out
      if (below.length === s.length) texts.push(below + '9'.repeat(k) + 'e' + (e - k))   // below, as closely
    }
  }
  const midParts = x => {
    const p = ref.parts(x), m = BigInt(ref.sig(p)), e2 = ref.exp2(p) - 1
    return e2 >= 0 ? [(2n * m + 1n) << BigInt(e2), 0] : [(2n * m + 1n) * 5n ** BigInt(-e2), e2]
  }
  // the lowest numbers have the longest halfway points of all: 752 digits above zero, 768 just below 2^-1021
  for (const m of [0n, 1n, 2n, 2n ** 52n - 1n, 2n ** 52n, 2n ** 53n - 1n]) tails((2n * m + 1n) * 5n ** 1075n, -1075, [M - 1, M, M + 1, M + 2, M + 3, 2000, 20000])
  for (let i = 0; i < 60; i++) {
    let x = i % 2 ? d.finite() : (d.unit() + 2 ** -53) * 2 ** d.int(-60, 60)
    if (x < 0) x = -x
    if (x === MAX || x === 0) x = 1
    tails(...midParts(x), [M + 1, M + 3, 1500])
  }
  const run = n => { let s = ''; for (let j = 0; j < n; j++) s += d.u() % 10; return s }
  texts.push('1' + run(20000) + 'e-20000', '0.' + run(20000), '7' + run(20000), '-0.' + '0'.repeat(20000) + '4' + run(30) + 'e20000',
    '1' + '0'.repeat(20000) + 'e-20000', '1' + '0'.repeat(20000) + '1e-20001', '9'.repeat(200000) + 'e-200000',
    '0.' + '3'.repeat(200000), '0.' + '0'.repeat(200000) + '1', '1' + '0'.repeat(200000))
  return texts.map(t => ({ line: t, show: t, want: outBits(JSON.parse(t)) }))
}

// ---- 3. JSON documents: "bad", or "ok" with the document written back compactly and with one space of indent ----
// Two refusals are the port's own (godot/core/js/js_json.gd says why): text that holds U+0000 or half of a
// surrogate pair, and more than 100 containers inside one another. V8 accepts both.
const MAX_DEPTH = 100
// What the Godot reader refuses although JavaScript reads it: U+0000 or half of a surrogate pair in any string of the
// text, and more than MAX_DEPTH containers inside one another. The rule is about the text, not about the value that
// comes out of it: where a key stands twice JavaScript drops the first value, but the reader has met it by then.
function refused(text) {      // text: a document that V8 has read
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '[' || ch === '{') { if (++depth > MAX_DEPTH) return true } else if (ch === ']' || ch === '}') depth--
    else if (ch === '"') {
      let j = i + 1
      while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1
      const s = JSON.parse(text.slice(i, j + 1))
      if (!s.isWellFormed() || s.includes('\u0000')) return true
      i = j
    }
  }
  return false
}
function jsonAnswer(text) {
  let v
  try { v = JSON.parse(text) } catch (e) { return 'bad' }
  if (refused(text)) return 'bad'
  return 'ok\t' + hex(JSON.stringify(v)) + '\t' + hex(JSON.stringify(v, null, 1))
}
function jsonCases() {
  const d = draws(303 + SHIFT), docs = []
  const add = s => docs.push(Buffer.from(s, 'utf8'))
  // real saves of every version
  for (const dir of ['tests/saves/fix', 'trials/godot/saves/fixtures']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir)).sort()) if (f.endsWith('.json')) docs.push(fs.readFileSync(path.join(ROOT, dir, f)))
  }
  // made-up documents, written as text so that spelling, spacing and repeated keys vary
  const KEYS = ['a', 'b', 'jade', 'v', 'id', 'hp', 'x', '0', '1', '2', '10', '9', '007', '01', '-1', '1.0', '1e3', '4294967294',
    '4294967295', '4294967296', '9007199254740991', '', ' ', 'é', '生', '😀', '__proto__', 'constructor', 'toString', 'a b',
    'A', 'length', '\\u0041', '\\n', '\\u0031', '3', '4', '5', '100', '99']
  const PIECES = ['a', 'Z', '0', ' ', 'hello', 'Jade', '生死与共', 'é', 'ü', '😀', '𝒳', '\u2028', '\u2029', '\u007f', '\u00a0',
    '\ufffd', '\\"', '\\\\', '\\/', '\\b', '\\f', '\\n', '\\r', '\\t', '\\u0041', '\\u00e9', '\\u00E9', '\\u001f', '\\u0001',
    '\\u007f', '\\u2028', '\\ud83d\\ude00', '\\uD834\\uDD1E', '\\uffff', '\\ufeff', '\ufeff', '/', "'", '<', '&', '{', ']', ':', ',']
  const NUMS = ['0', '-0', '1', '-1', '42', '3.14', '1e3', '1E-3', '0.1', '1.5e+300', '1e400', '-1e400', '5e-324',
    '123456789012345678', '0.30000000000000004', '1e21', '1e-7', '100', '2.50', '9007199254740993', '-0.0', '0e0',
    '1.7976931348623157e308', '999999999999999999999', '0.000001', '1e-400']
  const ws = () => d.pick(['', '', '', ' ', '\n', '\t', '\r', '  ', '\r\n'])
  const str = () => { let s = ''; const n = d.u() % 6; for (let i = 0; i < n; i++) s += d.pick(PIECES); return '"' + s + '"' }
  const num = () => (d.chance(0.5) ? d.pick(NUMS) : String(d.gamey()))
  const val = depth => {
    const k = d.u() % (depth > 4 ? 6 : 10)
    if (k < 2 || k === 5) return num()
    if (k < 4) return str()
    if (k === 4) return d.pick(['true', 'false', 'null'])
    const items = [], n = d.u() % 6
    if (k < 8) { for (let i = 0; i < n; i++) items.push(ws() + val(depth + 1) + ws()); return '[' + (n ? items.join(',') : ws()) + ']' }
    for (let i = 0; i < n; i++) items.push(ws() + '"' + d.pick(KEYS) + '"' + ws() + ':' + ws() + val(depth + 1) + ws())
    return '{' + (n ? items.join(',') : ws()) + '}'
  }
  const firstMade = docs.length
  for (let i = 0; i < 700; i++) add(ws() + val(0) + ws())
  for (let i = 0; i < 30; i++) {               // many keys that look like numbers, in no order
    const items = [], n = d.int(15, 40)
    for (let j = 0; j < n; j++) items.push('"' + (d.chance(0.7) ? String(d.int(0, 60)) : d.pick(KEYS)) + '":' + num())
    add('{' + items.join(',') + '}')
  }
  const lastMade = docs.length
  const deepArr = n => '['.repeat(n) + ']'.repeat(n), deepObj = n => '{"a":'.repeat(n) + '1' + '}'.repeat(n)
  // wrong documents, written by hand
  for (const s of ['', ' ', '{', '}', '[', ']', '[1,]', '{"a":1,}', "{'a':1}", '{a:1}', '01', '-01', '+1', '.5', '5.', '1e', '1e+',
    '0x10', 'NaN', 'Infinity', '-Infinity', '-', '--1', '1 2', '{} {}', '[] []', 'nul', 'TRUE', 'True', 'tru', 'undefined',
    '"abc', '"a\nb"', '"a\tb"', '"\\x41"', '"\\u12"', '"\\u12G4"', '"\\"', '"\\a"', '// c\n1', '/* c */ 1', '1 // c', '[1 2]',
    '{"a" 1}', '{"a":}', '{"a"}', '{:1}', '[,1]', '[1,,2]', '{,}', '{"a":1 "b":2}', '{"a":1,,"b":2}', '[1}', '{"a":1]',
    '\u00a01', '1\u00a0', '\u20281', '\v1', '\f1', '1\f', '1e5.5', '1.e5', '1.2.3', '0.', '-.5', '00', '0 0', '1,', ',', ':',
    '"a":1', '[true false]', '[nulll]', 'null x', '{"a":1}x', '{"a":1}}', '[[]', '{"a":{}', '"\\u+123"', '"\\u 123"',
    '"\\U0041"', '[1e]', '[-]', '[- 1]', '[1 .5]', '{"a":01}', '{1:1}', "['a']", '\\n', '"\\\n"', 'falsee', 'f', '-a', '1a',
    '"a"b', '\u30001', '1\u0085', '\u00011', '[1,2', '{"a":1', '"\\ud83d', '1.0e', '1.0e-', '-0x', '2.e3', 'e5',
    '{"a":1,"a"}', '[{]}', '{[}]', '[]]', '{}}', ' \n\t\r', '\ufffd', 'é', '😀', deepArr(120).slice(1), deepObj(101).slice(0, -1)]) add(s)
  // right documents next to them
  for (const s of ['1', ' 1 ', '"x"', 'null', 'true', 'false', '[]', '{}', '\t\n\r [ ] \r\n', '{ }', '-0', '[-0]', '"\\ud83d\\ude00"',
    '"\\u0001"', '"\\ufffd"', '"\\uffff"', '"\\/"', '"/"', '{"":1}', '{"a":{"a":{"a":1}}}', '[[[[1]]]]', '1e5', '1E5', '0.5',
    '{"b":1,"a":2,"b":3}', '{"1":1,"0":2,"b":3,"a":4,"1":5}', '{"__proto__":1,"a":2}', '{"__proto__":{"x":1}}', '"\u2028\u2029"',
    '"\u007f"', '[1,"a",null,true,false,{"k":[]}]', deepArr(100), deepObj(100), deepArr(99), deepObj(50)]) add(s)
  // documents V8 accepts and the port refuses on purpose
  for (const s of ['"\\ud83d"', '"\\ude00"', '"\\ude00\\ud83d"', '"a\\ud83dz"', '"\\u0000"', '"a\\u0000b"', '{"\\u0000":1}',
    '{"a\\ud800":1}', '["ok","\\udfff"]', '{"k":"\\ud83d\\u0041"}', '"\\ud83d\\ud83d\\ude00"', '{"a":1,"\\udc00":2}',
    deepArr(101), deepObj(101), deepArr(150), '[' + deepObj(100) + ']', '{"a":' + deepArr(100) + '}']) add(s)
  // the same inside a value that JavaScript drops, because its key stands a second time: refused all the same
  for (const s of ['{"a":"\\ud83d","a":1}', '{"a":"\\u0000","a":1}', '{"a":{"\\udc00":1},"a":2}', '{"a":["x",{"b":"\\ude00z"}],"b":1,"a":null}',
    '{"a":' + deepArr(100) + ',"a":1}', '[{"k":' + deepObj(99) + ',"k":0}]']) add(s)
  // and what is still read: the dropped value is as deep as allowed, or holds a whole pair
  for (const s of ['{"a":' + deepArr(99) + ',"a":1}', '{"a":"\\ud83d\\ude00","a":1}', '{"a":"\\\\ud83d","a":1}', '{"a":"\\\\u0000"}']) add(s)
  // damaged copies of the made-up documents: one character removed, added, replaced, or the end cut off
  const INS = ['"', '\\', ',', ':', '{', '}', '[', ']', '0', '-', '.', 'e', ' ', '\n', 'n', 't', 'é', '1', 'u', '/']
  for (let i = 0; i < 600; i++) {
    const cps = Array.from(docs[d.int(firstMade, lastMade - 1)].toString('utf8'))
    if (cps.length === 0 || cps.length > 300) continue
    const at = d.u() % cps.length, how = d.u() % 4
    if (how === 0) cps.splice(at, 1); else if (how === 1) cps.splice(at, 0, d.pick(INS)); else if (how === 2) cps[at] = d.pick(INS); else cps.length = at
    add(cps.join(''))
  }
  const out = []
  for (const b of docs) {
    if (b.length >= 3 && b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) continue   // a byte-order mark is the file reader's business
    if (b.includes(0)) continue                                                      // a raw zero byte cannot stand in a Godot String
    const text = b.toString('utf8')
    out.push({ line: b.toString('hex'), show: text, want: jsonAnswer(text) })
  }
  return out
}

// ---- 4. 1,000,000 numbers written in base 36 (the save stamp is made this way) ----
// 100 batches of 10,000 from one stream: 40 of Math.random's kind (32 random bits), 30 with all 53 bits in [0, 1),
// 30 of those scaled by 2^-40..2^60 with either sign. each(batch, values).
function radixStream(each) {
  const u = rng(36 + SHIFT)
  for (let b = 0; b < 100; b++) {
    const xs = []
    for (let i = 0; i < 10000; i++) {
      if (b < 40) { xs.push(u() / 4294967296); continue }
      const hi = u(), lo = u()
      let x = ((hi >>> 5) * 67108864 + (lo >>> 6)) / 9007199254740992
      if (b >= 70) { const k = u() % 101 - 40, s = u() & 1; x = x * 2 ** k; if (s) x = -x }
      xs.push(x)
    }
    each(b, xs)
  }
}

// ---- 5. values built by hand on both sides, written by the JSON writer ----
// name: [value, indent or -1 for the compact form]. godot/tests/js/test_js_core.gd builds the same values.
const DEEP = { deep: { k: [1, { z: [] }, 'two'], e: {} }, n: null }
const WRITER = {
  list: [[1, 'x', true, false, null], -1],
  order: [{ b: 1, a: 2, 10: 3, 2: 4, '01': 5, 0: 6 }, -1],
  floats: [[0, -0, 0.5, -0.5, 1e21, 1e-7, 123456789012345680000, 0.30000000000000004, 5e-324, MAX, 1.5, 100, 2 ** 53], -1],
  nonfinite: [[NaN, Infinity, -Infinity], -1],
  ints: [[5, 5, 9007199254740992, -7, 0], -1],
  escapes: [{ s: 'q"b\\s/\b\f\n\r\t\u0001\u001f\u007f\u2028é😀' }, -1],
  empties: [[[], {}, [[]], [{}], { a: [], b: {} }], -1],
  top_text: ['top', -1], top_number: [12.5, -1], top_null: [null, -1], top_true: [true, -1],
  deep_0: [DEEP, 0], deep_1: [DEEP, 1], deep_3: [DEEP, 3], deep_10: [DEEP, 10],
  empties_2: [[[], {}, [[]], { a: [], b: {} }], 2], top_text_2: ['top', 2], list_1: [[1, 'x', true, false, null], 1],
}

let cache = null
function all() {
  if (!cache) cache = { num: numCases(), parse: parseCases(), json: jsonCases() }
  return cache
}
const FILES = ['num', 'parse', 'json']

exports.prepare = genDir => {
  const c = all()
  fs.mkdirSync(genDir, { recursive: true })
  for (const name of FILES) {
    fs.writeFileSync(path.join(genDir, name + '_in.txt'), c[name].map(x => x.line).join('\n'))
    fs.rmSync(path.join(genDir, name + '_out.txt'), { force: true })   // an answer file of an earlier run must not be read
  }
  fs.rmSync(path.join(genDir, 'radix36_out.txt'), { force: true })
  fs.writeFileSync(path.join(genDir, 'radix36_seed.txt'), String(36 + SHIFT))   // the seed of radixStream(), for Godot
}

exports.expect = () => {
  const c = all(), out = {}
  for (const name of FILES) { out[name + '_n'] = String(c[name].length); out[name + '_md5'] = md5(c[name].map(x => x.want)) }
  radixStream((b, xs) => { out['radix36_' + String(b).padStart(3, '0')] = md5(xs.map(x => x.toString(36))) })
  for (const [name, [v, indent]] of Object.entries(WRITER)) out['write_' + name] = hex(indent < 0 ? JSON.stringify(v) : JSON.stringify(v, null, indent))
  return out
}

const short = s => { s = JSON.stringify(String(s)); return s.length > 140 ? s.slice(0, 100) + '…' + s.slice(-30) + ` (${s.length} characters)` : s }
const unhex = s => s.split('\t').map(p => (/^([0-9a-f]{2})+$/.test(p) && p.length > 16 ? Buffer.from(p, 'hex').toString('utf8') : p)).join(' | ')
exports.verify = genDir => {
  const c = all(), reasons = []
  const compare = (name, got, want, show) => {
    if (got.length !== want.length) reasons.push(`${name}: Godot wrote ${got.length} lines for ${want.length} cases`)
    let bad = 0
    for (let i = 0; i < want.length; i++) {
      if (got[i] === want[i]) continue
      if (bad < 4) reasons.push(`${name} case ${i + 1}, ${short(show(i))}: Godot ${short(unhex(got[i] === undefined ? '(nothing)' : got[i]))}, JavaScript ${short(unhex(want[i]))}`)
      bad++
    }
    if (bad) reasons.push(`${name}: ${bad} of ${want.length} cases differ`)
  }
  const read = name => {
    const f = path.join(genDir, name + '_out.txt')
    if (!fs.existsSync(f)) { reasons.push(`Godot wrote no ${name}_out.txt (the test stopped before it)`); return null }
    return fs.readFileSync(f, 'utf8').split(/\r?\n/)
  }
  for (const name of FILES) { const got = read(name); if (got) compare(name, got, c[name].map(x => x.want), i => c[name][i].show) }
  const got = read('radix36')
  if (got) {
    const xs = []
    radixStream((b, v) => { for (const x of v) xs.push(x) })
    compare('radix36', got, xs.map(x => x.toString(36)), i => `(${xs[i]}).toString(36), bits ${bitsHex(xs[i])}`)
  }
  return reasons
}

// ---- the reference file against V8 ----
function selfcheck() {
  let bad = 0
  const fail = what => { if (bad < 25) console.log('DIFFERS ' + what); bad++ }
  const c = all()
  let n = 0
  for (const k of c.num) { if (!k.mine) continue; n++; const m = k.mine(); if (m !== k.want) fail(`${k.show}: reference ${short(m)}, V8 ${short(k.want)}`) }
  console.log(`num: ${c.num.length} cases, ${n} of them answered by the reference (floor, ceil and % are the same operation in both languages)`)
  const token = t => {
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(t), frac = m[3] || ''
    let e = m[4] ? Number(m[4]) : 0
    if (e > 999999999) e = 999999999
    if (e < -999999999) e = -999999999
    return { neg: m[1] === '-', digits: m[2] + frac, e10: e - frac.length }
  }
  let slow = 0
  c.parse.forEach((k, i) => {
    const t = token(k.line)
    const x = ref.readDecimal(t.digits, t.e10)
    if (outBits(t.neg ? -x : x) !== k.want) fail(`read ${short(k.line)}: reference ${x}, V8 ${k.want}`)
    if (i % 20 === 0 || (k.line.length > 700 && i % 5 === 0)) { slow++; const y = ref.readDecimalSearch(t.digits, t.e10); if (outBits(t.neg ? -y : y) !== k.want) fail(`search ${short(k.line)}: reference ${y}, V8 ${k.want}`) }
  })
  console.log(`parse: ${c.parse.length} number texts read, ${slow} of them also by the slow way (every 20th, and every 5th of the long ones)`)
  console.log(`json: ${c.json.length} documents, ${c.json.filter(k => k.want === 'bad').length} of them wrong or refused (V8 is the only judge of these)`)
  let r = 0
  radixStream((b, xs) => { for (const x of xs) { r++; if (ref.toRadix36(x) !== x.toString(36)) fail(`(${x}).toString(36): reference ${ref.toRadix36(x)}, V8 ${x.toString(36)}`) } })
  console.log(`radix36: ${r} numbers of the stream`)
  // more of the same, beyond what is given to Godot
  const d = draws(909), EXTRA = 300000
  for (let i = 0; i < EXTRA; i++) {
    const x = i % 3 === 0 ? d.gamey() : i % 3 === 1 ? d.finite() : (d.unit() - 0.5) * 2 ** d.int(-80, 80)
    const s = String(x)
    if (ref.numText(x) !== s) fail(`String(${s}): reference ${ref.numText(x)}`)
    const t = token(x.toExponential(d.int(0, 20)).replace('+', ''))
    const y = ref.readDecimal(t.digits, t.e10), want = Number(t.digits + 'e' + t.e10)
    if (!Object.is(y, want)) fail(`read ${t.digits}e${t.e10}: reference ${y}, V8 ${want}`)
    const f = d.int(0, 20)
    if (Math.abs(x) < 1e30 && ref.toFixed(x, f) !== x.toFixed(f)) fail(`(${s}).toFixed(${f}): reference ${ref.toFixed(x, f)}, V8 ${x.toFixed(f)}`)
    if (ref.toRadix36(x) !== x.toString(36)) fail(`(${s}).toString(36): reference ${ref.toRadix36(x)}, V8 ${x.toString(36)}`)
    if (!Object.is(ref.mathRound(x), Math.round(x))) fail(`Math.round(${s})`)
    if (ref.i32(x) !== (x | 0) || ref.u32(x) !== (x >>> 0)) fail(`${s} | 0`)
  }
  console.log(`extra: ${EXTRA} more numbers through String, read, toFixed, toString(36), Math.round and | 0`)
  console.log(`reading a number: at most ${ref.stats.maxSteps} corrections after the first guess; the slow way was needed ${ref.stats.searches} times`)
  console.log(bad ? `JS REFERENCE SELFCHECK FAILED: ${bad} differences` : 'JS REFERENCE SELFCHECK PASSED')
  process.exit(bad ? 1 : 0)
}

exports.radixStream = radixStream
exports.WRITER = WRITER
if (require.main === module) {
  if (process.argv.includes('--selfcheck')) selfcheck()
  else console.log('usage: node tests/godot/expect/js.cjs --selfcheck')
}
