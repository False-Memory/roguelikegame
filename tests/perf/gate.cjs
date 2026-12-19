// Final frame-time gate: runs r3/stress.cjs over the worst scenes, one at a time, and prints one line per scene.
// usage: node gate.cjs [outFile.json]   (gate-b.json in this folder is a recorded result to compare with)
const { spawnSync } = require('child_process')
const fs = require('fs')
const stress = require('path').join(__dirname, 'stress.cjs')
const scenes = [
  ['crowd s0 1080p', '--stage 0 --hero 0 --foes 220 --maxed --size 1920x1080 --seconds 14'],
  ['crowd s3 1080p', '--stage 3 --hero 4 --foes 220 --maxed --size 1920x1080 --seconds 14'],
  ['crowd s5 1080p', '--stage 5 --hero 6 --foes 220 --maxed --size 1920x1080 --seconds 14'],
  ['boss s0 1080p', '--stage 0 --hero 1 --boss --foes 80 --maxed --size 1920x1080 --seconds 16'],
  ['boss s1 1080p', '--stage 1 --hero 2 --boss --foes 80 --maxed --size 1920x1080 --seconds 16'],
  ['boss s2 1080p', '--stage 2 --hero 3 --boss --foes 80 --maxed --size 1920x1080 --seconds 16'],
  ['boss s3 1080p', '--stage 3 --hero 4 --boss --foes 80 --maxed --size 1920x1080 --seconds 16'],
  ['boss s4 1080p', '--stage 4 --hero 5 --boss --foes 80 --maxed --size 1920x1080 --seconds 16'],
  ['boss s5 1080p', '--stage 5 --hero 6 --boss --foes 80 --maxed --size 1920x1080 --seconds 16'],
  ['crowd s5 1440p', '--stage 5 --hero 6 --foes 220 --maxed --size 2560x1440 --seconds 14'],
  ['boss s2 1440p', '--stage 2 --hero 0 --boss --foes 80 --maxed --size 2560x1440 --seconds 16'],
  ['light s0 1080p', '--stage 0 --hero 0 --size 1920x1080 --seconds 10'],
]
const out = []
const gpu = () => { try { return String(spawnSync('nvidia-smi', ['--query-gpu=utilization.gpu', '--format=csv,noheader']).stdout).trim() } catch (e) { return '?' } }
console.log('scene              fps   avg   p95    max  >20ms  >33ms  calls   tris  gov  errs  otherGPU')
for (const [name, args] of scenes) {
  const g = gpu()
  const r = spawnSync(process.execPath, [stress, ...args.split(' ')], { encoding: 'utf8', maxBuffer: 1 << 26 })
  let j = null
  try { j = JSON.parse(r.stdout) } catch (e) { console.log(name.padEnd(16), 'NO JSON', String(r.stdout).slice(0, 200), String(r.stderr).slice(0, 200)); continue }
  const f = j.frames || {}, e = j.engine || {}
  const last = (j.samples || []).slice(-1)[0] || {}
  out.push({ name, args, frames: f, engine: e, errors: j.errors, scene: j.scene, ok: j.ok })
  console.log(name.padEnd(16), String(f.fpsAvg).padStart(6), String(f.avgMs).padStart(5), String(f.p95Ms).padStart(5), String(f.maxMs).padStart(6),
    String(f.over20ms).padStart(6), String(f.over33ms).padStart(6), String(Math.round(e.callsAvg)).padStart(6), String(Math.round((e.trisAvg || 0) / 1000) + 'k').padStart(6),
    String(last.gov === undefined ? '-' : last.gov).padStart(4), String((j.errors || []).length).padStart(5), '  ' + g,
    (j.errors || []).length ? '\n    ' + JSON.stringify(j.errors).slice(0, 400) : '', j.ok ? '' : ' NOT-OK state=' + (j.scene && j.scene.state) + ' boss=' + (j.scene && j.scene.bossName))
}
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1))
