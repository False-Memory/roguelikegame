// FightSoaGrid: FightSoa with the shots' broad phase of ../proj/fight_o3.gd (grid of living foes, hits sorted back
// into index order), so the same algorithm can be compared in both languages. Same results (hashes) as FightSoa.
'use strict'
const { FightSoa, bench, hashState } = require('./twin.js')
const DT = 1 / 60, NF = 220
class FightSoaGrid extends FightSoa {
  constructor(nh, seed) { super(nh, seed); this.gHead = new Int32Array(4096); this.gNext = new Int32Array(NF); this.gHits = new Int32Array(NF) }
  stepShots() {
    const X = this.fx_, Y = this.fy, Rr = this.fr, dead = this.fdead, GH = this.gHead, GN = this.gNext, HIT = this.gHits
    GH.fill(-1)
    let maxr = 0
    for (let i = NF - 1; i >= 0; i--) if (dead[i] === 0) {
      const c = (Math.floor(X[i] / 64) & 63) * 64 + (Math.floor(Y[i] / 64) & 63)
      GN[i] = GH[c]; GH[c] = i
      if (Rr[i] > maxr) maxr = Rr[i]
    }
    for (let s = 0; s < this.ns; s++) {
      this.slife[s] -= DT
      if (this.slife[s] <= 0) continue
      this.sx[s] += this.svx[s] * DT; this.sy[s] += this.svy[s] * DT
      const px = this.sx[s], py = this.sy[s], pr = this.sr[s], q = pr + maxr
      const cx0 = Math.floor((px - q) / 64), cx1 = Math.floor((px + q) / 64), cy0 = Math.floor((py - q) / 64), cy1 = Math.floor((py + q) / 64)
      let nh = 0
      for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
        for (let e = GH[(cx & 63) * 64 + (cy & 63)]; e >= 0; e = GN[e]) {
          if (dead[e] !== 0) continue
          const dx = X[e] - px, dy = Y[e] - py, reach = Rr[e] + pr
          if (dx * dx + dy * dy < reach * reach) { let k = nh++; while (k > 0 && HIT[k - 1] > e) { HIT[k] = HIT[k - 1]; k-- } HIT[k] = e }
        }
      }
      for (let k = 0; k < nh; k++) {
        const e = HIT[k]
        if (this.slast[s] === e) continue
        this.slast[s] = e
        this.damage(e, this.sdmg[s], this.sowner[s])
        this.spierce[s]--
        if (this.spierce[s] < 0) { this.slife[s] = 0; break }
      }
    }
    let n = 0
    for (let s = 0; s < this.ns; s++) {
      if (this.slife[s] > 0) {
        this.sx[n] = this.sx[s]; this.sy[n] = this.sy[s]; this.svx[n] = this.svx[s]; this.svy[n] = this.svy[s]
        this.slife[n] = this.slife[s]; this.sr[n] = this.sr[s]; this.sdmg[n] = this.sdmg[s]
        this.spierce[n] = this.spierce[s]; this.slast[n] = this.slast[s]; this.sowner[n] = this.sowner[s]
        n++
      }
    }
    this.ns = n
  }
}
module.exports = { FightSoaGrid }
if (require.main === module) {
  const reps = +(process.argv[2] || 2)
  for (let r = 0; r < reps; r++) for (const nh of [1, 4]) for (const [name, K] of [['soa', FightSoa], ['soa_grid', FightSoaGrid]]) {
    const b = bench(K, nh, 12345, 1000, 10000, () => performance.now())
    console.log(`NODE rep=${r} kind=${name} heroes=${nh} mean_ms=${b.mean.toFixed(4)} median=${b.median.toFixed(4)} p95=${b.p95.toFixed(4)} hashes=${b.hashOfHashes.toString(16)}`)
  }
}
