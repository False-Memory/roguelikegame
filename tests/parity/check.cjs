// Do the recorded fights still play the same? One command, for people and for the pull-request check.
//   node tests/parity/check.cjs [--jobs N] [--record]
// 1. Plays every fight that golden/ holds again, with the game as it is now, into tests/out/parity/check/
//    (batch.cjs). The folder is emptied first, so an old recording cannot stand in for a new one.
// 2. Every new recording must equal its golden file byte for byte. A fight that was not recorded fails too.
//    For the first files that differ, read.cjs says where the two fights part.
// 3. The check of the check: one fight is played with foes 10% tougher and must differ from its golden file.
//    That shows that the recorder plays the rules of this folder and that the comparison notices a changed rule.
// --record   for a change to the rules that is meant: writes the new recordings over golden/. Commit them with the
//            change, and say in the pull request which rule changed, because the Godot port has to follow it.
// Last line: "GOLDEN CHECK PASSED (...)", "GOLDEN CHECK FAILED (...)" or "GOLDEN RECORDED (...)".
// The exit code is 1 after a failure.
'use strict'
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process')
const P = require('../lib/paths.cjs')
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const RECORD = process.argv.includes('--record')
const cpus = os.cpus().length, JOBS = +arg('jobs', cpus > 8 ? cpus - 6 : cpus)
const GOLDEN = path.join(__dirname, 'golden'), NEW = P.out('parity', 'check'), TUNED = P.out('parity', 'check-tuned')
const NAME = /^h(\d+)-s(\d+)-seed(\d+)\.jsonl$/
const node = (script, args) => cp.spawnSync(process.execPath, [path.join(__dirname, script), ...args.map(String)], { encoding: 'utf8', maxBuffer: 1 << 26 })
const text = r => String(r.stdout || '') + String(r.stderr || '') + (r.error ? '\n' + r.error.message : '')
const t0 = Date.now(), problems = []

// Keep the required coverage independent of the files left in golden/.
const heroes = [0, 1, 2, 3, 4, 5, 6], stages = [0, 1], seeds = [1, 2, 3]
const names = []
for (const h of heroes) for (const s of stages) for (const n of seeds) names.push(`h${h}-s${s}-seed${n}.jsonl`)
const files = fs.readdirSync(GOLDEN).filter(f => f.endsWith('.jsonl'))
const absent = names.filter(f => !files.includes(f))
const extra = files.filter(f => !names.includes(f))
if (absent.length) problems.push('missing golden recordings: ' + absent.join(', '))
if (extra.length) problems.push('unexpected golden recordings: ' + extra.join(', '))
const header = f => JSON.parse(fs.readFileSync(f, 'utf8').split('\n')[0])
if (!problems.length) {
  const secs = header(path.join(GOLDEN, names[0])).secs
  for (const dir of [NEW, TUNED]) for (const f of fs.readdirSync(dir)) if (f.endsWith('.jsonl')) fs.unlinkSync(path.join(dir, f))

  // 1. play every golden fight again
  const b = node('batch.cjs', ['--out', NEW, '--heroes', heroes.join(','), '--stages', stages.join(','), '--seeds', seeds.join(','), '--secs', secs, '--jobs', JOBS])
  const said = text(b).trim()
  console.log(said)
  const m = said.match(/done (\d+) fights, (\d+) failed/)
  if (b.status !== 0 || !m) problems.push('the recorder did not finish')
  else if (+m[2]) problems.push(m[2] + ' fights stopped with an error')

  // 2. byte for byte against golden/
  const differ = [], missing = []
  for (const f of names) {
    const made = path.join(NEW, f)
    if (!fs.existsSync(made)) missing.push(f)
    else if (!fs.readFileSync(path.join(GOLDEN, f)).equals(fs.readFileSync(made))) differ.push(f)
  }
  const same = names.length - differ.length - missing.length
  if (missing.length) problems.push(`${missing.length} fights were not recorded (${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ', ...' : ''})`)
  for (const f of differ.slice(0, 3)) {
    const d = text(node('read.cjs', ['--diff', path.join(GOLDEN, f), path.join(NEW, f)])).trim().split('\n').slice(0, 8).map(l => l.length > 300 ? l.slice(0, 300) + ' ...' : l)
    console.log(d.some(l => /^\s+\S/.test(l)) ? d.join('\n') : f + ':\n  the bytes differ, the recorded fields do not (header or layout of the file)\n' + d.join('\n'))
  }
  if (differ.length > 3) console.log(`... and ${differ.length - 3} more: ${differ.slice(3).join(' ')}`)

  if (RECORD) {
    if (problems.length) problems.push('nothing was written to golden/')
    else {
      for (const f of differ) fs.copyFileSync(path.join(NEW, f), path.join(GOLDEN, f))
      console.log(`GOLDEN RECORDED (${differ.length} of ${names.length} recordings changed${differ.length ? '; commit tests/parity/golden with the change to the rules' : ''})`)
      return
    }
  } else {
    if (differ.length) problems.push(`${differ.length} of ${names.length} recorded fights play differently`)

    // 3. a changed rule must be noticed
    const probe = names[0], p = probe.match(NAME), tuned = path.join(TUNED, probe)
    const r = node('rec.cjs', ['--hero', p[1], '--stage', p[2], '--seed', p[3], '--secs', secs, '--tune', 'foeHp=1.1', '--out', tuned])
    const d = fs.existsSync(tuned) ? node('read.cjs', ['--diff', path.join(GOLDEN, probe), tuned]) : null
    if (r.status !== 0 || !d) problems.push('the check of the check could not play its fight: ' + (text(r).split('\n').find(l => /Error/.test(l)) || 'no recording was written').trim())
    else if (d.status !== 1 || !/first difference at tick \d+/.test(text(d))) problems.push('the check of the check failed: a fight with foes 10% tougher was not told apart from its golden file')
    else console.log('check of the check: foes 10% tougher, ' + (text(d).match(/first difference at tick \d+ \(t=[\d.]+\)/) || [''])[0])
    if (!problems.length) {
      console.log(`GOLDEN CHECK PASSED (${same} of ${names.length} recorded fights identical byte for byte; ${((Date.now() - t0) / 1000).toFixed(0)} s, ${JOBS} at a time)`)
      return
    }
  }
}
if (!RECORD && /play differently/.test(problems.join())) console.log('If the rules were changed on purpose: node tests/parity/check.cjs --record, then commit tests/parity/golden with the change.')
console.log(`GOLDEN CHECK FAILED (${problems.join('; ')})`)
process.exitCode = 1
