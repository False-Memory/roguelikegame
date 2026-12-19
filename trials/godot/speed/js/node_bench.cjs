// node node_bench.cjs [warm=1000] [n=10000] [reps=2] [dump]
const { FightObj, FightSoa, bench } = require('./twin.js')
const { performance } = require('perf_hooks')
const [warm = 1000, n = 10000, reps = 2, dump = ''] = process.argv.slice(2)
const now = () => performance.now()
for (let r = 0; r < +reps; r++) for (const nh of [1, 4]) for (const [name, K] of [['obj', FightObj], ['soa', FightSoa]]) {
  const b = bench(K, nh, 12345, +warm, +n, now)
  console.log(`NODE rep=${r} kind=${name} heroes=${nh} mean_ms=${b.mean.toFixed(4)} median=${b.median.toFixed(4)} p95=${b.p95.toFixed(4)} worst=${b.worst.toFixed(3)} hashes=${b.hashOfHashes.toString(16)} last=${b.last.toString(16)} kills=${b.kills} shots=${b.shots.toFixed(1)} drops=${b.drops.toFixed(1)} fx=${b.fxAlive.toFixed(1)} level=${b.level}`)
  if (dump && r === 0) console.log(`HASHES ${name} ${nh} ` + b.hashes.map(h => h.toString(16)).join(','))
}
console.log('NODE memory rss_mb=' + (process.memoryUsage().rss / 1048576).toFixed(1))
