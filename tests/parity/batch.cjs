// Runs many recorder jobs in parallel child processes.
// Usage: node batch.cjs --out DIR --heroes 0,1,2 --stages 0 --seeds 1-30 [--jobs 12] [--tune foeHp=1.1] [--secs 600]
'use strict'
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os')
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const list = s => s.split(',').flatMap(x => { const [a, b] = x.split('-').map(Number); return b == null ? [a] : Array.from({ length: b - a + 1 }, (_, i) => a + i) })
const OUT = arg('out'), HEROES = list(arg('heroes', '0-6')), STAGES = list(arg('stages', '0,1')), SEEDS = list(arg('seeds', '1-3'))
const JOBS = +arg('jobs', Math.max(1, os.cpus().length - 6)), TUNE = arg('tune', ''), SECS = arg('secs', '600')
fs.mkdirSync(OUT, { recursive: true })
const queue = []
for (const h of HEROES) for (const s of STAGES) for (const n of SEEDS) queue.push([h, s, n])
const t0 = Date.now(); let done = 0, failed = 0, running = 0
function next() {
  if (!queue.length) { if (!running) console.log(`done ${done} fights, ${failed} failed, ${((Date.now() - t0) / 1000).toFixed(1)} s wall, ${JOBS} at a time`); return }
  const [h, s, n] = queue.shift(); running++
  const file = path.join(OUT, `h${h}-s${s}-seed${n}.jsonl`)
  const a = [path.join(__dirname, 'rec.cjs'), '--hero', h, '--stage', s, '--seed', n, '--secs', SECS, '--out', file]
  if (TUNE) a.push('--tune', TUNE)
  if (process.argv.includes('--f32x')) a.push('--f32')          // positions as 32-bit floats (experiment)
  if (arg('ulp', '')) a.push('--ulp', arg('ulp', ''))            // 1-ulp perturbation (experiment)
  const c = spawn(process.execPath, a.map(String), { stdio: ['ignore', 'ignore', 'pipe'] })
  let err = ''; c.stderr.on('data', d => err += d)
  c.on('exit', code => { running--; done++; if (code) { failed++; console.log('FAIL', file, err.split('\n').find(l => /Error/.test(l)) || err.slice(0, 120)) } next() })
}
for (let i = 0; i < JOBS; i++) next()
