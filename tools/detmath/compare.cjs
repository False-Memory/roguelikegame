// Compares Godot's out.txt with Node's expect.txt line by line (bit patterns). Reports per function.
// node compare.cjs [folder holding in.txt, expect.txt and out.txt; default tests/out/detmath/]
// Also prints the SHA-256 of all detmath results (one 16-digit hex pattern per line, joined by newlines) for Node
// and for Godot: the web build (web/main.gd) prints the same kind of hash as WEBHASH.
'use strict'
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'tests', 'out', 'detmath'))
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8')
const inp = rd('in.txt').trim().split('\n'), exp = rd('expect.txt').trim().split('\n'), got = rd('out.txt').trim().split('\n')
if (inp.length !== exp.length || exp.length !== got.length) throw new Error('length mismatch ' + inp.length + ' ' + exp.length + ' ' + got.length)
const isNaNBits = h => { const v = BigInt('0x' + h); return ((v >> 52n) & 0x7ffn) === 0x7ffn && (v & ((1n << 52n) - 1n)) !== 0n }
const eq = (a, b) => a === b || (isNaNBits(a) && isNaNBits(b))
const st = {}
for (let i = 0; i < inp.length; i++) {
  const fn = inp[i].split(' ')[0], [jsDet, jsMath] = exp[i].split(' '), [gdDet, gdBuiltin] = got[i].split(' ')
  const s = st[fn] || (st[fn] = { n: 0, detJsVsGd: 0, detGdVsV8: 0, godotBuiltinVsV8: 0, exactNaNPayloadDiff: 0, ex: [] })
  s.n++
  if (!eq(jsDet, gdDet)) { s.detJsVsGd++; if (s.ex.length < 3) s.ex.push(inp[i] + ' js=' + jsDet + ' gd=' + gdDet) }
  if (jsDet !== gdDet && eq(jsDet, gdDet)) s.exactNaNPayloadDiff++
  if (!eq(gdDet, jsMath)) s.detGdVsV8++
  if (!eq(gdBuiltin, jsMath)) s.godotBuiltinVsV8++
}
let tot = 0, bad = 0
for (const [fn, s] of Object.entries(st)) { tot += s.n; bad += s.detJsVsGd; console.log(fn.padEnd(6), JSON.stringify(s)) }
console.log(`TOTAL ${tot} cases: detmath JavaScript vs detmath GDScript bit differences = ${bad}`)
const sha = col => (lines => crypto.createHash('sha256').update(lines.map(l => l.split(' ')[col]).join('\n')).digest('hex'))
console.log('SHA-256 of detmath results: Node ' + sha(0)(exp) + '  Godot ' + sha(0)(got))
console.log('SHA-256 of built-in results: V8 ' + sha(1)(exp) + '  Godot built-ins ' + sha(1)(got))
process.exitCode = bad === 0 && inp.length > 0 ? 0 : 1
