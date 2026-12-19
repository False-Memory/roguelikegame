// Reader for Mistbound parity golden files (format mistbound-parity/1, JSON Lines).
//   node read.cjs FILE                 one-screen summary of a recorded fight
//   node read.cjs DIR                  one line per fight in a folder
//   node read.cjs --diff A B           compare two recordings of the same fight: first second where the state hash,
//                                      the random-call count or any recorded number differs, and what differed
//   node read.cjs --diff DIR_A DIR_B   the same for every file name the two folders share
'use strict'
const fs = require('fs'), path = require('path')
function load(file) {
  const recs = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const r = { file, header: recs.find(x => x.rec === 'header'), secs: recs.filter(x => x.rec === 's'), picks: recs.filter(x => x.rec === 'pick'),
    boss: recs.find(x => x.rec === 'boss'), end: recs.find(x => x.rec === 'end') }
  if (!r.header || r.header.format !== 'mistbound-parity/1') throw new Error(file + ': not a mistbound-parity/1 file')
  return r
}
module.exports = { load }
const oneLine = r => {
  const s = r.end.summary, last = r.secs[r.secs.length - 1] || {}
  return `${path.basename(r.file).padEnd(22)} ${(r.header.heroName || '').padEnd(13)} st${r.header.stage} ${s ? (s.won ? 'WON ' : 'DIED') : 'TIME'} t=${String(last.t).padStart(7)} kills=${String(last.kills).padStart(4)} lvl=${String(last.level).padStart(2)} dealt=${String(last.dealt).padStart(6)} taken=${String(last.taken).padStart(4)} master@${r.boss.arrived ?? '-'} ttk=${r.boss.ttk ?? '-'} hash=${r.end.finalHash}`
}
function summary(r) {
  console.log(oneLine(r))
  console.log('level-ups:'); for (const p of r.picks) console.log(`  ${String(p.t).padStart(9)}s  L${p.level}  offered ${p.offered.join(', ')}  took ${p.taken}`)
  console.log('each minute:'); for (const s of r.secs.filter(s => s.tick % 3600 === 0)) console.log(`  ${s.t}s kills ${s.kills} alive ${s.alive} hp ${s.hp}/${s.max} L${s.level} dealt ${s.dealt} taken ${s.taken} ${JSON.stringify(s.weapons)}`)
  console.log('end summary:', JSON.stringify(r.end.summary))
}
function diff(a, b) {
  const out = []
  const n = Math.min(a.secs.length, b.secs.length)
  for (let i = 0; i < n; i++) {
    const x = a.secs[i], y = b.secs[i]
    if (x.hash !== y.hash || x.rng !== y.rng) {
      const fields = Object.keys(x).filter(k => k !== 'hash' && JSON.stringify(x[k]) !== JSON.stringify(y[k]))
      out.push(`first difference at tick ${x.tick} (t=${x.t}): hash ${x.hash} vs ${y.hash}, random calls ${x.rng} vs ${y.rng}; ` +
        (fields.length ? 'differs: ' + fields.map(k => `${k} ${JSON.stringify(x[k])} vs ${JSON.stringify(y[k])}`).join('; ') : 'recorded numbers still equal (difference is inside the hashed state)'))
      break
    }
  }
  if (a.secs.length !== b.secs.length) out.push(`length differs: ${a.secs.length} vs ${b.secs.length} seconds recorded`)
  const pa = JSON.stringify(a.picks), pb = JSON.stringify(b.picks)
  if (pa !== pb) { const i = a.picks.findIndex((p, k) => JSON.stringify(p) !== JSON.stringify(b.picks[k])); out.push(`level-ups differ from pick ${i + 1}: ${JSON.stringify(a.picks[i])} vs ${JSON.stringify(b.picks[i])}`) }
  if (JSON.stringify(a.boss) !== JSON.stringify(b.boss)) out.push(`master: ${JSON.stringify(a.boss)} vs ${JSON.stringify(b.boss)}`)
  if (JSON.stringify(a.end) !== JSON.stringify(b.end)) out.push(`end differs: ${JSON.stringify(a.end.summary)} vs ${JSON.stringify(b.end.summary)}`)
  return out
}
if (require.main === module) {
  const args = process.argv.slice(2)
  if (args[0] === '--diff') {
    const [A, B] = args.slice(1)
    const pairs = fs.statSync(A).isDirectory() ? fs.readdirSync(A).filter(f => f.endsWith('.jsonl') && fs.existsSync(path.join(B, f))).map(f => [path.join(A, f), path.join(B, f)]) : [[A, B]]
    let same = 0
    for (const [x, y] of pairs) {
      const d = diff(load(x), load(y))
      if (!d.length) same++; else console.log(path.basename(x) + ':\n  ' + d.join('\n  '))
    }
    console.log(`${same} of ${pairs.length} recordings identical in every recorded field`)
    process.exitCode = same === pairs.length ? 0 : 1
  } else if (args[0] && fs.statSync(args[0]).isDirectory()) {
    for (const f of fs.readdirSync(args[0]).filter(f => f.endsWith('.jsonl')).sort()) console.log(oneLine(load(path.join(args[0], f))))
  } else if (args[0]) summary(load(args[0]))
  else console.log('usage: node read.cjs FILE | DIR | --diff A B')
}
