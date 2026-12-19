// Mistbound parity acceptance test: "does this implementation still play the same game, statistically?"
// Works on folders of mistbound-parity/1 recordings from ANY implementation (same bot, same choice rule).
//
//   node accept.cjs --make-ref OUT.json DIR [DIR...]   build the reference from recordings of the original game
//   node accept.cjs --ref REF.json DIR                 test a candidate folder: prints PASS, or every number outside
//   node accept.cjs --table DIR                        spread table (mean, sd, 5th-95th percentile) per hero and stage
//   node accept.cjs --selftest DIR [--trials 2000] [--nc 30]
//                                                      false-alarm rate: split the original's own runs into a reference
//                                                      and a disjoint candidate of nc runs per group, many times
// Pass rule (see README.md): for every hero/stage group in the candidate (at least 30 runs each), every metric's mean
// must lie within Z standard errors of the reference mean (Welch), and every rate within Z standard errors (pooled).
// Z: the reference file's own value (4 in ref-17dec.json, the band the study in docs/studies/parity.md measured) unless
// --z is given; 3.6 where there is no reference file. --selftest prints the measured false-alarm rate of the whole test.
'use strict'
const fs = require('fs'), path = require('path')
const { load } = require('./read.cjs')
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
let Z = +arg('z', 3.6)
const MIN_N = +arg('min-n', 30)
const MARKS = [60, 120, 180]   // each minute up to the master's arrival (3:00)

// ---- metrics of one recorded fight. Means: numbers. Rates: 0/1. null = not defined for this run (skipped). ----
function metrics(r) {
  const S = r.secs, last = S[S.length - 1], endT = last.t
  const at = t => { let v = null; for (const s of S) { if (s.t <= t + 1e-9) v = s; else break } return v || S[0] }
  const m = { mean: {}, rate: {} }
  for (const t of MARKS) {
    const s = at(t)
    m.mean[`kills@${t}s`] = s.kills            // kills by t, or at the fall if the hero fell before t
    m.mean[`dealt@${t}s`] = s.dealt
    m.mean[`taken@${t}s`] = s.taken
    m.rate[`alive@${t}s`] = endT >= t || !r.end.summary ? 1 : 0
  }
  for (let L = 2; L <= 6; L++) { const p = r.picks.find(p => p.level === L && /art/i.test(p.title)); m.mean[`timeToLevel${L}`] = p ? p.t : null; m.rate[`reachedLevel${L}`] = p ? 1 : 0 }
  m.rate.masterArrived = r.boss.arrived != null ? 1 : 0
  m.rate.won = r.end.summary && r.end.summary.won ? 1 : 0
  m.mean.masterTimeToKill = r.boss.ttk          // wins only
  m.mean.masterArrivalTime = r.boss.arrived
  m.mean.endTime = endT
  m.mean.endKills = last.kills
  m.mean.endLevel = last.level
  m.mean.endTaken = last.taken
  const sm = r.end.summary
  if (sm) { m.mean.bankFame = sm.fame; m.mean.bankHeroXp = sm.xp }
  return m
}
const groupKey = r => `hero${r.header.hero}-stage${r.header.stage}`
function collect(dirs) {
  const G = {}
  for (const d of dirs) for (const f of fs.readdirSync(d).filter(f => f.endsWith('.jsonl')).sort()) {
    const r = load(path.join(d, f)), k = groupKey(r)
    if (r.header.bot !== 'flee-v1' || r.header.choice !== 'first-card') throw new Error(f + ': recorded with another bot')
    ;(G[k] = G[k] || []).push(metrics(r))
  }
  return G
}
function summarize(list) {
  const out = { n: list.length, mean: {}, rate: {} }
  for (const kind of ['mean', 'rate']) {
    const keys = new Set(list.flatMap(m => Object.keys(m[kind])))
    for (const k of keys) {
      const v = list.map(m => m[kind][k]).filter(x => x != null)
      const n = v.length, mu = n ? v.reduce((a, b) => a + b, 0) / n : NaN
      const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / (n - 1)) : 0
      const s = v.slice().sort((a, b) => a - b), q = p => s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN
      out[kind][k] = { n, mean: mu, sd, p5: q(.05), p95: q(.95) }
    }
  }
  return out
}
// A metric is tested only where the reference has it in at least 80% of runs and the sd is not zero
// (e.g. kills@30s for a hero that never dies before 30 s is still tested; masterArrivalTime is always 180 → skipped).
function compare(ref, cand) {
  const fails = [], checked = [], zs = []
  for (const k of Object.keys(ref)) {
    const R = ref[k], C = cand[k]
    if (!C) continue
    if (C.n < MIN_N) { fails.push(`${k}: only ${C.n} candidate runs (need ${MIN_N})`); continue }
    for (const [name, a] of Object.entries(R.mean)) {
      const b = C.mean[name]
      const conditional = name === 'masterTimeToKill'   // wins only: tested when both sides have enough wins
      if (a.sd === 0 || (conditional ? a.n < 15 || !b || b.n < 10 : a.n < .8 * R.n)) continue
      if (!b || b.n < 5) { fails.push(`${k} ${name}: reference has it in ${a.n}/${R.n} runs, candidate in ${b ? b.n : 0}`); continue }
      const se = Math.sqrt(a.sd ** 2 / a.n + b.sd ** 2 / b.n), z = (b.mean - a.mean) / (se || 1e-9)
      checked.push(name); zs.push(z)
      if (Math.abs(z) > Z) fails.push(`${k} ${name}: candidate mean ${b.mean.toFixed(2)} vs original ${a.mean.toFixed(2)} (sd ${a.sd.toFixed(2)}), z=${z.toFixed(2)}, allowed band ${(a.mean - Z * se).toFixed(2)} .. ${(a.mean + Z * se).toFixed(2)}`)
    }
    for (const [name, a] of Object.entries(R.rate)) {
      const b = C.rate[name]
      if (!b) continue
      const pa = a.mean, pb = b.mean, pp = (pa * a.n + pb * b.n) / (a.n + b.n)
      if (pp <= 0 || pp >= 1) continue
      const se = Math.sqrt(pp * (1 - pp) * (1 / a.n + 1 / b.n)), z = (pb - pa) / se
      checked.push(name); zs.push(z)
      if (Math.abs(z) > Z) fails.push(`${k} ${name}: candidate ${(100 * pb).toFixed(0)}% vs original ${(100 * pa).toFixed(0)}%, z=${z.toFixed(2)}`)
    }
  }
  const D = zs.length ? zs.reduce((a, z) => a + z * z, 0) / zs.length : 0   // overall drift: mean squared z
  return { fails, checked: checked.length, D }
}
module.exports = { metrics, summarize, compare, collect }

if (require.main === module) {
  const a = process.argv.slice(2)
  if (a[0] === '--make-ref') {
    const dirs = a.slice(2).filter((x, i, l) => !x.startsWith('--') && !(l[i - 1] || '').startsWith('--')), G = collect(dirs), ref = { format: 'mistbound-parity-ref/1', z: Z, dmax: +arg('dmax', 0) || null, groups: {} }
    for (const k of Object.keys(G).sort()) ref.groups[k] = summarize(G[k])
    fs.writeFileSync(a[1], JSON.stringify(ref, null, 1)); console.log('reference written:', Object.entries(G).map(([k, v]) => k + ' n=' + v.length).join(', '))
  } else if (a[0] === '--ref') {
    const ref = JSON.parse(fs.readFileSync(a[1], 'utf8')), G = collect([a[2]]), cand = {}
    if (arg('z', null) == null && ref.z > 0) Z = ref.z
    for (const k of Object.keys(G)) cand[k] = summarize(G[k])
    const missing = Object.keys(cand).filter(k => !ref.groups[k]); if (missing.length) console.log('no reference for', missing.join(', '))
    const { fails, checked, D } = compare(ref.groups, cand)
    if (ref.dmax && D > ref.dmax) fails.push(`overall drift D=${D.toFixed(2)} (mean squared z over all checks) is above ${ref.dmax} (the 95th percentile when the original is tested against itself)`)
    console.log(`overall drift D=${D.toFixed(2)}` + (ref.dmax ? ` (limit ${ref.dmax})` : ''))
    if (!fails.length && checked) console.log(`PASS  (${checked} checks over ${Object.keys(cand).length} groups, Z=${Z})`)
    else { console.log(`FAIL  ${fails.length} of ${checked} checks outside the band (Z=${Z}):`); for (const f of fails) console.log('  ' + f) }
    process.exitCode = fails.length || !checked ? 1 : 0
  } else if (a[0] === '--table') {
    const G = collect([a[1]])
    for (const k of Object.keys(G).sort()) {
      const s = summarize(G[k]); console.log(`\n${k}  (${s.n} runs)`)
      for (const [n, v] of Object.entries(s.mean)) console.log(`  ${n.padEnd(20)} n=${String(v.n).padStart(3)} mean ${v.mean.toFixed(1).padStart(8)} sd ${v.sd.toFixed(1).padStart(7)}  5%-95% ${v.p5.toFixed(1)} .. ${v.p95.toFixed(1)}`)
      for (const [n, v] of Object.entries(s.rate)) console.log(`  ${n.padEnd(20)} ${(100 * v.mean).toFixed(0).padStart(4)}%`)
    }
  } else if (a[0] === '--selftest') {
    const G = collect([a[1]]), T = +arg('trials', 2000), NC = +arg('nc', 30)
    let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648
    let alarms = 0, byMetric = {}; const Ds = []
    for (let t = 0; t < T; t++) {
      const ref = {}, cand = {}
      for (const [k, list] of Object.entries(G)) {
        const idx = list.map((_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[idx[i], idx[j]] = [idx[j], idx[i]] }
        cand[k] = summarize(idx.slice(0, NC).map(i => list[i])); ref[k] = summarize(idx.slice(NC).map(i => list[i]))
      }
      const { fails, D } = compare(ref, cand); Ds.push(D); if (+arg('dmax', 0) && D > +arg('dmax', 0)) fails.push('drift D')
      if (fails.length) { alarms++; for (const f of fails) { const m = f.split(':')[0]; byMetric[m] = (byMetric[m] || 0) + 1 } }
    }
    console.log(`false-alarm rate at Z=${Z}: ${alarms}/${T} = ${(100 * alarms / T).toFixed(1)}%  (reference ${Object.values(G).map(l => l.length - NC).join('/')} runs, candidate ${NC} per group)`)
    Ds.sort((x, y) => x - y); console.log(`drift D under no change: median ${Ds[T >> 1].toFixed(2)}, 95th percentile ${Ds[Math.floor(T * .95)].toFixed(2)}, 99th ${Ds[Math.floor(T * .99)].toFixed(2)}`)
    console.log('most frequent false alarms:', Object.entries(byMetric).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([m, n]) => m + ' ' + n).join('; '))
  } else console.log('usage: see the top of accept.cjs')
}
