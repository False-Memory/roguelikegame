'use strict'
// What Node computes for the CHECK lines of the suite "core". Keep SEEDS, SHOW, N, XS and UNIT equal to
// godot/tests/core/test_rng_stream.gd and test_det_math.gd.
const dm = require('../../../tools/detmath/detmath.cjs')

// Copy of tests/parity/rec.cjs:22 (mulberry32): same statements, with the state in a local.
function mulberry32(seed) {
  let rs = seed
  return {
    u32() {
      rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
      return (t ^ t >>> 14) >>> 0
    },
  }
}

const bitsHex = x => { const dv = new DataView(new ArrayBuffer(8)); dv.setFloat64(0, x); return dv.getBigUint64(0).toString(16).padStart(16, '0') }

const SEEDS = [0, 1, 2, 12345, 2147483647, 2147483648, 4294967295, 305419896]
const SHOW = [1, 2, 3, 1000, 1000000], N = 1000000
const XS = [0.0, -0.0, 1e-300, -1e-10, 1e-5, 0.1, 0.5, 1.0, -1.0, 1.5707963267948966, 3.141592653589793,
  -3.141592653589793, 2.0, 10.0, -7.25, 100.0, 12345.678, -99999.5, 700000.0, 1e22]
const UNIT = [0.0, -0.0, 1e-300, 1e-10, -1e-5, 0.1, -0.25, 0.5, -0.5, 0.7071067811865476, 0.9, -0.9, 0.99,
  1.0, -1.0, 0.3, 0.6, -0.75, 0.123456789, 0.999999]

exports.expect = () => {
  const out = {}
  for (const seed of SEEDS) {
    const r = mulberry32(seed)
    let h = 0
    for (let i = 1; i <= N; i++) {
      const u = r.u32()
      h = (h * 31 + u) % 4294967296
      if (SHOW.includes(i)) out[`seed${seed}.bits${i}`] = bitsHex(u / 4294967296)
    }
    out[`seed${seed}.checksum`] = String(h)
  }
  XS.forEach((x, i) => {
    out[`sin.${i}`] = bitsHex(dm.sin(x)); out[`cos.${i}`] = bitsHex(dm.cos(x))
    out[`atan.${i}`] = bitsHex(dm.atan(x)); out[`exp.${i}`] = bitsHex(dm.exp(x))
    const y = x, x2 = XS[(i * 7 + 3) % XS.length]
    out[`atan2.${i}`] = bitsHex(dm.atan2(y, x2)); out[`hypot.${i}`] = bitsHex(dm.hypot(y, x2))
  })
  UNIT.forEach((x, i) => { out[`asin.${i}`] = bitsHex(dm.asin(x)) })
  return out
}
