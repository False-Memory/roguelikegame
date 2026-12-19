// Mistbound speed trial: a reduced fight, written line for line the same as godot/fight_obj.gd and fight_soa.gd.
// Shape follows game.js tick(): runPlayer -> runMoveFoes (chase nearest hero + runSeparate grid + touch) ->
// artTick (kit timers, artNearest scan, artEach aura, artStepShot distance-first) -> runCollect -> runAgeFx -> level.
// Rules use only + - * / sqrt (plus floor/abs/min, which are exact), so all engines can give the same state.
// Two forms: FightObj (one object per foe, like the game) and FightSoa (structure of arrays, Float64Array).
'use strict'
const DT = 1 / 60
const NF = 220, SHOTS_PER_HERO = 64, DROP_CAP = 600, DROP_FILL = 380, NFX = 400
const CELL = 48, MARGIN = 12

// ---------------- one object per foe ----------------
class FightObj {
  constructor(nh, seed) {
    this.nh = nh; this.seed = seed >>> 0; this.kills = 0; this.downs = 0; this.ticks = 0
    this.heroes = []
    for (let i = 0; i < nh; i++) this.heroes.push({ x: i * 40, y: 0, tx: i * 40, ty: 0, hp: 100, grace: 0, cd: 0, auraT: 0, xp: 0, level: 1, goal: 5, pickup: 120 })
    this.foes = []
    for (let i = 0; i < NF; i++) this.foes.push({ x: 0, y: 0, r: 0, hp: 0, speed: 0, dmg: 0, dead: 1, sepK: 0, sepN: 0 })
    this.shots = []
    this.drops = []
    this.fx = []
    for (let i = 0; i < NFX; i++) this.fx.push({ x: 0, y: 0, vx: 0, vy: 0, life: this.rnd() * 6 })
    this.fxNext = 0
    this.head = new Int32Array(4096); this.next = new Int32Array(256); this.items = new Int32Array(256); this.near = new Int32Array(256)
    this.sepBase = 0; this.sepN = 0; this.sepCount = 0; this.sepMaxR = 0
    this.respawn()
    this.refill()
  }
  rnd() {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296
    return this.seed / 4294967296
  }
  tick() {
    this.ticks++
    this.moveHeroes()
    this.moveFoes()
    this.weapons()
    this.stepShots()
    this.collect()
    this.ageFx()
    this.levels()
    this.respawn()
    this.refill()
  }
  moveHeroes() {
    for (let i = 0; i < this.nh; i++) {
      const h = this.heroes[i]
      const dx = h.tx - h.x, dy = h.ty - h.y, d = Math.sqrt(dx * dx + dy * dy)
      if (d < 5) { h.tx = h.x + (this.rnd() * 2 - 1) * 600; h.ty = h.y + (this.rnd() * 2 - 1) * 600 }
      else { const s = Math.min(d, 220 * DT); h.x += dx / d * s; h.y += dy / d * s }
      h.grace -= DT; h.cd -= DT; h.auraT -= DT
    }
  }
  key(x, y) { return (Math.floor(x / CELL) & 63) * 64 + (Math.floor(y / CELL) & 63) }
  put(slot, k) { this.next[slot] = this.head[k]; this.head[k] = slot; this.foes[this.items[slot]].sepK = k }
  move(oi, k) {
    const o = this.foes[oi], slot = o.sepN - this.sepBase
    let j = this.head[o.sepK]
    if (j === slot) this.head[o.sepK] = this.next[slot]
    else { while (j >= 0 && this.next[j] !== slot) j = this.next[j]; if (j >= 0) this.next[j] = this.next[slot] }
    this.put(slot, k)
  }
  pair(ei, oi) {
    const e = this.foes[ei], o = this.foes[oi]
    const gap = e.r + o.r, ax = e.x - o.x, ay = e.y - o.y
    if (Math.abs(ax) >= gap || Math.abs(ay) >= gap) return
    let len = Math.sqrt(ax * ax + ay * ay)
    if (len === 0) len = 1
    if (len < gap) {
      const force = (gap - len) * 0.3 / len
      e.x += ax * force; e.y += ay * force; o.x -= ax * force; o.y -= ay * force
      const k = this.key(o.x, o.y)
      if (k !== o.sepK) this.move(oi, k)
    }
  }
  separate(ei) {
    const e = this.foes[ei]
    const R = e.r + this.sepMaxR + MARGIN, x0 = e.x, y0 = e.y
    const cx0 = Math.floor((x0 - R) / CELL), cx1 = Math.floor((x0 + R) / CELL)
    const cy0 = Math.floor((y0 - R) / CELL), cy1 = Math.floor((y0 + R) / CELL)
    const reach = e.r + MARGIN + 1
    let nn = 0
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      let i = this.head[(cx & 63) * 64 + (cy & 63)]
      while (i >= 0) {
        const o = this.foes[this.items[i]]
        if (!(Math.abs(o.x - x0) >= reach + o.r || Math.abs(o.y - y0) >= reach + o.r)) {
          let j = nn
          nn++
          while (j > 0 && this.near[j - 1] > i) { this.near[j] = this.near[j - 1]; j-- }
          this.near[j] = i
        }
        i = this.next[i]
      }
    }
    for (let k = 0; k < nn; k++) {
      this.pair(ei, this.items[this.near[k]])
      if (Math.abs(e.x - x0) > MARGIN || Math.abs(e.y - y0) > MARGIN) break
    }
    if (e.r > this.sepMaxR) this.sepMaxR = e.r
    this.sepN++
    e.sepN = this.sepN
    const slot = this.sepCount
    this.sepCount++
    this.items[slot] = ei
    this.put(slot, this.key(e.x, e.y))
  }
  moveFoes() {
    this.head.fill(-1)
    this.sepBase = this.sepN + 1; this.sepCount = 0; this.sepMaxR = 0
    for (let i = 0; i < NF; i++) {
      const e = this.foes[i]
      if (e.dead === 1) continue
      let best = 0, bd = 1e18
      for (let k = 0; k < this.nh; k++) {
        const h = this.heroes[k], dx = h.x - e.x, dy = h.y - e.y, dd = dx * dx + dy * dy
        if (dd < bd) { bd = dd; best = k }
      }
      const h = this.heroes[best]
      const d = Math.sqrt(bd)
      if (d > 1600 && i !== 0) { e.dead = 1; continue }
      if (d >= 0.001) {
        const s = Math.min(d, e.speed * DT)
        e.x += (h.x - e.x) / d * s; e.y += (h.y - e.y) / d * s
      }
      this.separate(i)
      const tx = h.x - e.x, ty = h.y - e.y, touch = e.r + 14
      if (tx * tx + ty * ty < touch * touch && h.grace <= 0) {
        h.hp -= e.dmg; h.grace = 0.4
        if (h.hp <= 0) { h.hp = 100; this.downs++ }
      }
    }
  }
  damage(i, n, hi) {
    const e = this.foes[i]
    const crit = this.rnd() < 0.2
    e.hp -= crit ? n * 2 : n
    const f = this.fx[this.fxNext]
    f.x = e.x; f.y = e.y; f.vx = (this.rnd() - 0.5) * 40; f.vy = -30; f.life = 6
    this.fxNext++
    if (this.fxNext === NFX) this.fxNext = 0
    if (e.hp <= 0) {
      e.dead = 1; this.kills++
      if (this.drops.length < DROP_CAP) this.drops.push({ x: e.x, y: e.y, value: i === 0 ? 50 : 1 })
    }
  }
  weapons() {
    for (let hi = 0; hi < this.nh; hi++) {
      const h = this.heroes[hi]
      if (h.cd <= 0) {
        h.cd += 0.1
        let best = -1, bd = 600 * 600
        for (let i = 0; i < NF; i++) {
          const e = this.foes[i]
          if (e.dead === 1) continue
          const dx = e.x - h.x, dy = e.y - h.y, dd = dx * dx + dy * dy
          if (dd < bd) { bd = dd; best = i }
        }
        if (best >= 0) {
          const e = this.foes[best], dx = e.x - h.x, dy = e.y - h.y
          let d = Math.sqrt(dx * dx + dy * dy)
          if (d === 0) d = 1
          for (let v = 0; v < 8; v++) {
            if (this.shots.length >= SHOTS_PER_HERO * this.nh) break
            const vx = dx / d * 500 + (this.rnd() - 0.5) * 120, vy = dy / d * 500 + (this.rnd() - 0.5) * 120
            this.shots.push({ x: h.x, y: h.y, vx: vx, vy: vy, life: 0.75, r: 10, dmg: 12, pierce: 1, last: -1, owner: hi })
          }
        }
      }
      if (h.auraT <= 0) {
        h.auraT += 0.5
        for (let i = 0; i < NF; i++) {
          const e = this.foes[i]
          if (e.dead === 1) continue
          const dx = e.x - h.x, dy = e.y - h.y, reach = 90 + e.r
          if (dx * dx + dy * dy < reach * reach) this.damage(i, 8, hi)
        }
      }
    }
  }
  stepShots() {
    const shots = this.shots
    for (let si = 0; si < shots.length; si++) {
      const s = shots[si]
      s.life -= DT
      if (s.life <= 0) continue
      s.x += s.vx * DT; s.y += s.vy * DT
      for (let i = 0; i < NF; i++) {
        const e = this.foes[i]
        if (e.dead === 1) continue
        const dx = e.x - s.x, dy = e.y - s.y, reach = e.r + s.r
        if (dx * dx + dy * dy >= reach * reach || s.last === i) continue
        s.last = i
        this.damage(i, s.dmg, s.owner)
        s.pierce--
        if (s.pierce < 0) { s.life = 0; break }
      }
    }
    let n = 0
    for (let si = 0; si < shots.length; si++) { const s = shots[si]; if (s.life > 0) { shots[n] = s; n++ } }
    shots.length = n
  }
  collect() {
    const drops = this.drops
    let n = 0
    for (let i = 0; i < drops.length; i++) {
      const o = drops[i]
      let best = 0, bd = 1e18
      for (let k = 0; k < this.nh; k++) {
        const h = this.heroes[k], dx = h.x - o.x, dy = h.y - o.y, dd = dx * dx + dy * dy
        if (dd < bd) { bd = dd; best = k }
      }
      const h = this.heroes[best], d = Math.sqrt(bd)
      if (d < 24) { h.xp += o.value; continue }
      if (d < h.pickup) { const s = Math.min(d, 460 * DT); o.x += (h.x - o.x) / d * s; o.y += (h.y - o.y) / d * s }
      if (d < 2100) { drops[n] = o; n++ }
    }
    drops.length = n
  }
  ageFx() {
    for (let i = 0; i < NFX; i++) {
      const f = this.fx[i]
      if (f.life > 0) { f.life -= DT; f.x += f.vx * DT; f.y += f.vy * DT }
    }
  }
  levels() {
    for (let k = 0; k < this.nh; k++) {
      const h = this.heroes[k]
      while (h.xp >= h.goal) { h.xp -= h.goal; h.level++; h.goal += 5 }
    }
  }
  respawn() {
    for (let i = 0; i < NF; i++) {
      const e = this.foes[i]
      if (e.dead === 0) continue
      const h = this.heroes[Math.floor(this.rnd() * this.nh)]
      const ax = this.rnd() * 2 - 1, ay = this.rnd() * 2 - 1
      let d = Math.sqrt(ax * ax + ay * ay)
      if (d < 0.000001) d = 1
      e.x = h.x + ax / d * 700; e.y = h.y + ay / d * 700
      if (i === 0) { e.r = 40; e.hp = 4000; e.speed = 70; e.dmg = 20 }
      else { e.r = 12 + this.rnd() * 8; e.hp = 30 + this.heroes[0].level * 2; e.speed = 60 + this.rnd() * 50; e.dmg = 6 }
      e.dead = 0
    }
  }
  refill() {
    while (this.drops.length < DROP_FILL) {
      const h = this.heroes[Math.floor(this.rnd() * this.nh)]
      this.drops.push({ x: h.x + (this.rnd() * 2 - 1) * 900, y: h.y + (this.rnd() * 2 - 1) * 900, value: 1 })
    }
  }
  // The state as a list of numbers, in a fixed order (hashed by fnv over the 64-bit float words).
  state() {
    const a = []
    for (const h of this.heroes) a.push(h.x, h.y, h.hp, h.xp, h.level)
    for (const e of this.foes) a.push(e.x, e.y, e.hp)
    a.push(this.shots.length)
    for (const s of this.shots) a.push(s.x, s.y)
    a.push(this.drops.length)
    for (const o of this.drops) a.push(o.x, o.y)
    for (const f of this.fx) a.push(f.x, f.y, f.life)
    a.push(this.kills, this.downs, this.seed)
    return a
  }
  counts() { return [this.shots.length, this.drops.length, this.fx.filter(f => f.life > 0).length] }
}

// ---------------- structure of arrays (Float64Array) ----------------
class FightSoa {
  constructor(nh, seed) {
    this.nh = nh; this.seed = seed >>> 0; this.kills = 0; this.downs = 0; this.ticks = 0
    this.hx = new Float64Array(nh); this.hy = new Float64Array(nh); this.htx = new Float64Array(nh); this.hty = new Float64Array(nh)
    this.hhp = new Float64Array(nh); this.hgrace = new Float64Array(nh); this.hcd = new Float64Array(nh); this.haura = new Float64Array(nh)
    this.hxp = new Float64Array(nh); this.hlevel = new Int32Array(nh); this.hgoal = new Float64Array(nh); this.hpick = new Float64Array(nh)
    for (let i = 0; i < nh; i++) { this.hx[i] = i * 40; this.htx[i] = i * 40; this.hhp[i] = 100; this.hlevel[i] = 1; this.hgoal[i] = 5; this.hpick[i] = 120 }
    this.fx_ = new Float64Array(NF); this.fy = new Float64Array(NF); this.fr = new Float64Array(NF); this.fhp = new Float64Array(NF)
    this.fspeed = new Float64Array(NF); this.fdmg = new Float64Array(NF); this.fdead = new Int32Array(NF).fill(1)
    this.fsepK = new Int32Array(NF); this.fsepN = new Int32Array(NF)
    const SC = SHOTS_PER_HERO * nh
    this.sx = new Float64Array(SC); this.sy = new Float64Array(SC); this.svx = new Float64Array(SC); this.svy = new Float64Array(SC)
    this.slife = new Float64Array(SC); this.sr = new Float64Array(SC); this.sdmg = new Float64Array(SC)
    this.spierce = new Int32Array(SC); this.slast = new Int32Array(SC); this.sowner = new Int32Array(SC); this.ns = 0
    this.dx = new Float64Array(DROP_CAP); this.dy = new Float64Array(DROP_CAP); this.dval = new Float64Array(DROP_CAP); this.nd = 0
    this.ex = new Float64Array(NFX); this.ey = new Float64Array(NFX); this.evx = new Float64Array(NFX); this.evy = new Float64Array(NFX); this.elife = new Float64Array(NFX)
    for (let i = 0; i < NFX; i++) this.elife[i] = this.rnd() * 6
    this.fxNext = 0
    this.head = new Int32Array(4096); this.next = new Int32Array(256); this.items = new Int32Array(256); this.near = new Int32Array(256)
    this.sepBase = 0; this.sepN = 0; this.sepCount = 0; this.sepMaxR = 0
    this.respawn()
    this.refill()
  }
  rnd() {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296
    return this.seed / 4294967296
  }
  tick() {
    this.ticks++
    this.moveHeroes()
    this.moveFoes()
    this.weapons()
    this.stepShots()
    this.collect()
    this.ageFx()
    this.levels()
    this.respawn()
    this.refill()
  }
  moveHeroes() {
    for (let i = 0; i < this.nh; i++) {
      const dx = this.htx[i] - this.hx[i], dy = this.hty[i] - this.hy[i], d = Math.sqrt(dx * dx + dy * dy)
      if (d < 5) { this.htx[i] = this.hx[i] + (this.rnd() * 2 - 1) * 600; this.hty[i] = this.hy[i] + (this.rnd() * 2 - 1) * 600 }
      else { const s = Math.min(d, 220 * DT); this.hx[i] += dx / d * s; this.hy[i] += dy / d * s }
      this.hgrace[i] -= DT; this.hcd[i] -= DT; this.haura[i] -= DT
    }
  }
  key(x, y) { return (Math.floor(x / CELL) & 63) * 64 + (Math.floor(y / CELL) & 63) }
  put(slot, k) { this.next[slot] = this.head[k]; this.head[k] = slot; this.fsepK[this.items[slot]] = k }
  move(oi, k) {
    const slot = this.fsepN[oi] - this.sepBase
    let j = this.head[this.fsepK[oi]]
    if (j === slot) this.head[this.fsepK[oi]] = this.next[slot]
    else { while (j >= 0 && this.next[j] !== slot) j = this.next[j]; if (j >= 0) this.next[j] = this.next[slot] }
    this.put(slot, k)
  }
  pair(ei, oi) {
    const X = this.fx_, Y = this.fy
    const gap = this.fr[ei] + this.fr[oi], ax = X[ei] - X[oi], ay = Y[ei] - Y[oi]
    if (Math.abs(ax) >= gap || Math.abs(ay) >= gap) return
    let len = Math.sqrt(ax * ax + ay * ay)
    if (len === 0) len = 1
    if (len < gap) {
      const force = (gap - len) * 0.3 / len
      X[ei] += ax * force; Y[ei] += ay * force; X[oi] -= ax * force; Y[oi] -= ay * force
      const k = this.key(X[oi], Y[oi])
      if (k !== this.fsepK[oi]) this.move(oi, k)
    }
  }
  separate(ei) {
    const X = this.fx_, Y = this.fy, Rr = this.fr
    const R = Rr[ei] + this.sepMaxR + MARGIN, x0 = X[ei], y0 = Y[ei]
    const cx0 = Math.floor((x0 - R) / CELL), cx1 = Math.floor((x0 + R) / CELL)
    const cy0 = Math.floor((y0 - R) / CELL), cy1 = Math.floor((y0 + R) / CELL)
    const reach = Rr[ei] + MARGIN + 1
    let nn = 0
    for (let cx = cx0; cx <= cx1; cx++) for (let cy = cy0; cy <= cy1; cy++) {
      let i = this.head[(cx & 63) * 64 + (cy & 63)]
      while (i >= 0) {
        const o = this.items[i]
        if (!(Math.abs(X[o] - x0) >= reach + Rr[o] || Math.abs(Y[o] - y0) >= reach + Rr[o])) {
          let j = nn
          nn++
          while (j > 0 && this.near[j - 1] > i) { this.near[j] = this.near[j - 1]; j-- }
          this.near[j] = i
        }
        i = this.next[i]
      }
    }
    for (let k = 0; k < nn; k++) {
      this.pair(ei, this.items[this.near[k]])
      if (Math.abs(X[ei] - x0) > MARGIN || Math.abs(Y[ei] - y0) > MARGIN) break
    }
    if (Rr[ei] > this.sepMaxR) this.sepMaxR = Rr[ei]
    this.sepN++
    this.fsepN[ei] = this.sepN
    const slot = this.sepCount
    this.sepCount++
    this.items[slot] = ei
    this.put(slot, this.key(X[ei], Y[ei]))
  }
  moveFoes() {
    const X = this.fx_, Y = this.fy
    this.head.fill(-1)
    this.sepBase = this.sepN + 1; this.sepCount = 0; this.sepMaxR = 0
    for (let i = 0; i < NF; i++) {
      if (this.fdead[i] === 1) continue
      let best = 0, bd = 1e18
      for (let k = 0; k < this.nh; k++) {
        const dx = this.hx[k] - X[i], dy = this.hy[k] - Y[i], dd = dx * dx + dy * dy
        if (dd < bd) { bd = dd; best = k }
      }
      const d = Math.sqrt(bd)
      if (d > 1600 && i !== 0) { this.fdead[i] = 1; continue }
      if (d >= 0.001) {
        const s = Math.min(d, this.fspeed[i] * DT)
        X[i] += (this.hx[best] - X[i]) / d * s; Y[i] += (this.hy[best] - Y[i]) / d * s
      }
      this.separate(i)
      const tx = this.hx[best] - X[i], ty = this.hy[best] - Y[i], touch = this.fr[i] + 14
      if (tx * tx + ty * ty < touch * touch && this.hgrace[best] <= 0) {
        this.hhp[best] -= this.fdmg[i]; this.hgrace[best] = 0.4
        if (this.hhp[best] <= 0) { this.hhp[best] = 100; this.downs++ }
      }
    }
  }
  damage(i, n, hi) {
    const crit = this.rnd() < 0.2
    this.fhp[i] -= crit ? n * 2 : n
    const f = this.fxNext
    this.ex[f] = this.fx_[i]; this.ey[f] = this.fy[i]; this.evx[f] = (this.rnd() - 0.5) * 40; this.evy[f] = -30; this.elife[f] = 6
    this.fxNext++
    if (this.fxNext === NFX) this.fxNext = 0
    if (this.fhp[i] <= 0) {
      this.fdead[i] = 1; this.kills++
      if (this.nd < DROP_CAP) { this.dx[this.nd] = this.fx_[i]; this.dy[this.nd] = this.fy[i]; this.dval[this.nd] = i === 0 ? 50 : 1; this.nd++ }
    }
  }
  weapons() {
    const X = this.fx_, Y = this.fy
    for (let hi = 0; hi < this.nh; hi++) {
      const hx = this.hx[hi], hy = this.hy[hi]
      if (this.hcd[hi] <= 0) {
        this.hcd[hi] += 0.1
        let best = -1, bd = 600 * 600
        for (let i = 0; i < NF; i++) {
          if (this.fdead[i] === 1) continue
          const dx = X[i] - hx, dy = Y[i] - hy, dd = dx * dx + dy * dy
          if (dd < bd) { bd = dd; best = i }
        }
        if (best >= 0) {
          const dx = X[best] - hx, dy = Y[best] - hy
          let d = Math.sqrt(dx * dx + dy * dy)
          if (d === 0) d = 1
          for (let v = 0; v < 8; v++) {
            if (this.ns >= SHOTS_PER_HERO * this.nh) break
            const vx = dx / d * 500 + (this.rnd() - 0.5) * 120, vy = dy / d * 500 + (this.rnd() - 0.5) * 120
            const s = this.ns
            this.sx[s] = hx; this.sy[s] = hy; this.svx[s] = vx; this.svy[s] = vy; this.slife[s] = 0.75; this.sr[s] = 10
            this.sdmg[s] = 12; this.spierce[s] = 1; this.slast[s] = -1; this.sowner[s] = hi
            this.ns++
          }
        }
      }
      if (this.haura[hi] <= 0) {
        this.haura[hi] += 0.5
        for (let i = 0; i < NF; i++) {
          if (this.fdead[i] === 1) continue
          const dx = X[i] - hx, dy = Y[i] - hy, reach = 90 + this.fr[i]
          if (dx * dx + dy * dy < reach * reach) this.damage(i, 8, hi)
        }
      }
    }
  }
  stepShots() {
    const X = this.fx_, Y = this.fy, Rr = this.fr, dead = this.fdead
    for (let s = 0; s < this.ns; s++) {
      this.slife[s] -= DT
      if (this.slife[s] <= 0) continue
      this.sx[s] += this.svx[s] * DT; this.sy[s] += this.svy[s] * DT
      const px = this.sx[s], py = this.sy[s], pr = this.sr[s]
      for (let i = 0; i < NF; i++) {
        if (dead[i] === 1) continue
        const dx = X[i] - px, dy = Y[i] - py, reach = Rr[i] + pr
        if (dx * dx + dy * dy >= reach * reach || this.slast[s] === i) continue
        this.slast[s] = i
        this.damage(i, this.sdmg[s], this.sowner[s])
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
  collect() {
    let n = 0
    for (let i = 0; i < this.nd; i++) {
      const ox = this.dx[i], oy = this.dy[i]
      let best = 0, bd = 1e18
      for (let k = 0; k < this.nh; k++) {
        const dx = this.hx[k] - ox, dy = this.hy[k] - oy, dd = dx * dx + dy * dy
        if (dd < bd) { bd = dd; best = k }
      }
      const d = Math.sqrt(bd)
      if (d < 24) { this.hxp[best] += this.dval[i]; continue }
      let nx = ox, ny = oy
      if (d < this.hpick[best]) { const s = Math.min(d, 460 * DT); nx = ox + (this.hx[best] - ox) / d * s; ny = oy + (this.hy[best] - oy) / d * s }
      if (d < 2100) { this.dx[n] = nx; this.dy[n] = ny; this.dval[n] = this.dval[i]; n++ }
    }
    this.nd = n
  }
  ageFx() {
    for (let i = 0; i < NFX; i++) {
      if (this.elife[i] > 0) { this.elife[i] -= DT; this.ex[i] += this.evx[i] * DT; this.ey[i] += this.evy[i] * DT }
    }
  }
  levels() {
    for (let k = 0; k < this.nh; k++) {
      while (this.hxp[k] >= this.hgoal[k]) { this.hxp[k] -= this.hgoal[k]; this.hlevel[k]++; this.hgoal[k] += 5 }
    }
  }
  respawn() {
    for (let i = 0; i < NF; i++) {
      if (this.fdead[i] === 0) continue
      const h = Math.floor(this.rnd() * this.nh)
      const ax = this.rnd() * 2 - 1, ay = this.rnd() * 2 - 1
      let d = Math.sqrt(ax * ax + ay * ay)
      if (d < 0.000001) d = 1
      this.fx_[i] = this.hx[h] + ax / d * 700; this.fy[i] = this.hy[h] + ay / d * 700
      if (i === 0) { this.fr[i] = 40; this.fhp[i] = 4000; this.fspeed[i] = 70; this.fdmg[i] = 20 }
      else { this.fr[i] = 12 + this.rnd() * 8; this.fhp[i] = 30 + this.hlevel[0] * 2; this.fspeed[i] = 60 + this.rnd() * 50; this.fdmg[i] = 6 }
      this.fdead[i] = 0
    }
  }
  refill() {
    while (this.nd < DROP_FILL) {
      const h = Math.floor(this.rnd() * this.nh)
      this.dx[this.nd] = this.hx[h] + (this.rnd() * 2 - 1) * 900; this.dy[this.nd] = this.hy[h] + (this.rnd() * 2 - 1) * 900; this.dval[this.nd] = 1
      this.nd++
    }
  }
  state() {
    const a = []
    for (let i = 0; i < this.nh; i++) a.push(this.hx[i], this.hy[i], this.hhp[i], this.hxp[i], this.hlevel[i])
    for (let i = 0; i < NF; i++) a.push(this.fx_[i], this.fy[i], this.fhp[i])
    a.push(this.ns)
    for (let i = 0; i < this.ns; i++) a.push(this.sx[i], this.sy[i])
    a.push(this.nd)
    for (let i = 0; i < this.nd; i++) a.push(this.dx[i], this.dy[i])
    for (let i = 0; i < NFX; i++) a.push(this.ex[i], this.ey[i], this.elife[i])
    a.push(this.kills, this.downs, this.seed)
    return a
  }
  counts() { let f = 0; for (let i = 0; i < NFX; i++) if (this.elife[i] > 0) f++; return [this.ns, this.nd, f] }
}

// FNV-1a over the 32-bit little-endian words of the 64-bit floats.
function hashState(a) {
  const f = new Float64Array(a), u = new Uint32Array(f.buffer)
  let h = 2166136261
  for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619) >>> 0
  return h
}

// Runs warm ticks, then n timed ticks; a hash every 60 ticks (outside the timing). Returns the numbers.
function bench(Kind, nh, seed, warm, n, now) {
  const f = new Kind(nh, seed)
  const hashes = []
  let total = 0
  const per = new Float64Array(n)
  const cnt = [0, 0, 0]
  for (let t = 1; t <= warm + n; t++) {
    const t0 = now()
    f.tick()
    const t1 = now()
    if (t > warm) { per[t - warm - 1] = t1 - t0; total += t1 - t0; const c = f.counts(); cnt[0] += c[0]; cnt[1] += c[1]; cnt[2] += c[2] }
    if (t % 60 === 0) hashes.push(hashState(f.state()))
  }
  const s = Array.from(per).sort((a, b) => a - b)
  let hh = 2166136261
  for (const h of hashes) hh = Math.imul(hh ^ h, 16777619) >>> 0
  return { mean: total / n, median: s[n >> 1], p95: s[Math.floor(n * 0.95)], worst: s[n - 1], hashOfHashes: hh >>> 0, last: hashes[hashes.length - 1], hashes, kills: f.kills, shots: cnt[0] / n, drops: cnt[1] / n, fxAlive: cnt[2] / n, level: f.heroes ? f.heroes[0].level : f.hlevel[0] }
}

if (typeof module !== 'undefined') module.exports = { FightObj, FightSoa, bench, hashState }
