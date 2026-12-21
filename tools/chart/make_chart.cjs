'use strict'
// Writes godot/data/account/chart.json, the port's Meridian Chart, from the frozen old chart
// (godot/data/account/chart_v1.json, 79 points) and the rules below. The JSON is what the game reads; this script is
// how it was made, so run it again after changing a rule here, never edit the JSON by hand.
//
//   node tools/chart/make_chart.cjs           writes the file and prints its numbers
//   node tools/chart/make_chart.cjs --check   writes nothing; fails when the file differs from what this makes
//
// The rules (the owner, 20 December 2026: about three times as many points, each weaker, the whole chart about as
// strong as before and three to four times as dear; the points that were rank bonuses come on top of both):
//   - Every old point that gives stats that can be split becomes a run of smaller points: a minor point three, a
//     major point four. Their stats add up to exactly the old point's: whole numbers for health, move speed and
//     pickup range, tenths for the rest.
//   - Stats that cannot be split (WHOLE below) stay whole on one rare point (kind "major"), placed deeper and
//     costing more. A point that gives only such stats keeps its id, name and text; a point that also gave splittable
//     stats hands them to its run and its whole stats to a new rare point (id + "_w").
//   - The six keystones stay as they were, at the end of their branch.
//   - Each branch fills its sixth of a disc ring by ring (ring i holds i + 1 points), from cheap to dear; a point
//     links to the points of the ring inside it that lie within three quarters of a step of its angle (at least the
//     nearest one), so every point is reachable from the root. Neighbouring branches meet on rings 3 and 6.
//   - A point's price rises with its ring; a rare point costs twice its ring's price.
//   - The Renown ranks' stat bonuses are rare points too (the owner, 20 December 2026: ranks give unlocks, their
//     stat bonuses move into the chart, onto major points of the branches): RANK_POINTS below, one point per rank
//     bonus, whole, in the branch whose theme fits, placed as deep as an old point of the price in `at`. Rank 26's
//     "+15 health and +3% damage" and its dash, which changed the built hero after the stars' multiplier, are chart
//     health, damage and Wind Step stats here, added before it like every chart stat.
const fs = require('fs'), path = require('path')
const ROOT = path.resolve(__dirname, '..', '..')
const OLD = path.join(ROOT, 'godot', 'data', 'account', 'chart_v1.json')
const OUT = path.join(ROOT, 'godot', 'data', 'account', 'chart.json')
const check = process.argv.includes('--check')

const WHOLE = new Set(['count', 'pierce', 'weaponSlots', 'dashCharges', 'lives', 'passiveSlots', 'inscriptionSlots',
  'startLevel', 'rerolls', 'banishes', 'ward', 'atk', 'enemyHp', 'sigStart', 'bell', 'wardStart', 'ascLife'])
// Split into whole numbers; every other splittable stat is split into tenths.
const INTEGER = new Set(['hp', 'speed', 'pickup'])
// The names of the rare points split off from a point that also gave splittable stats.
const WHOLE_NAMES = {
  blade_t3: 'Tempered Core', blade_t5: 'Piercing Line', fortune_a3: 'Banishing Seal', fortune_b3: 'Second Draw',
  sect_a3: 'Forbidden Index', sect_t5: 'Inner Gate',
}
const ROMAN = ['I', 'II', 'III', 'IV']
// The ranks' stat bonuses as rare points (rank: the rank number that gave it). Branches: 0 Blade, 1 Wind, 2 Fortune,
// 3 Sect, 4 Body, 5 Spirit. at: the old price whose depth the point takes. The stats the chart did not have are read
// by the account code (account.json "ranks" "chart", tests/godot/ref/account_ref.cjs PORT_CHART).
const RANK_POINTS = [
  { rank: 6, branch: 0, at: 1500, id: 'rank_bell', name: 'Bell of the Monastery', stats: { weaponSlots: 1, bell: 1 } },
  { rank: 27, branch: 1, at: 2500, id: 'rank_dash', name: 'Unhurried Step', stats: { dash: 8 } },
  { rank: 10, branch: 2, at: 600, id: 'rank_reroll', name: 'Third Glance', stats: { rerolls: 1 } },
  { rank: 13, branch: 2, at: 1500, id: 'rank_jade', name: 'Jade Tribute', stats: { runJade: 5 } },
  { rank: 22, branch: 2, at: 2500, id: 'rank_banish', name: 'Sealed Fate', stats: { banishes: 1 } },
  { rank: 24, branch: 2, at: 2500, id: 'rank_loot', name: 'Keen Plunder', stats: { runLoot: 8 } },
  { rank: 30, branch: 2, at: 3700, id: 'rank_crown', name: 'Paragon’s Due', stats: { runJade: 10, runFame: 10, runHeroXp: 10 } },
  { rank: 5, branch: 3, at: 600, id: 'rank_sig', name: 'Signature Drills', stats: { sigStart: 1 } },
  { rank: 7, branch: 3, at: 1500, id: 'rank_elder', name: 'Elder’s Stipend', stats: { runJade: 10 } },
  { rank: 18, branch: 3, at: 1500, id: 'rank_tutor', name: 'Sect Tutelage', stats: { runHeroXp: 10 } },
  { rank: 19, branch: 3, at: 2500, id: 'rank_start', name: 'Head Disciple', stats: { startLevel: 1 } },
  { rank: 20, branch: 3, at: 2500, id: 'rank_banner', name: 'Sect Banner', stats: { runFame: 5 } },
  { rank: 15, branch: 4, at: 1500, id: 'rank_ward', name: 'Standing Ward', stats: { wardStart: 1 } },
  { rank: 26, branch: 4, at: 3700, id: 'rank_vessel', name: 'Tempered Vessel', stats: { hp: 15, dmg: 3 } },
  { rank: 12, branch: 5, at: 1500, id: 'rank_rest', name: 'Restful Summit', stats: { restHeal: 15 } },
  { rank: 25, branch: 5, at: 2500, id: 'rank_fall', name: 'Sure Footing', stats: { fallKeep: 10 } },
  { rank: 28, branch: 5, at: 3700, id: 'rank_revive', name: 'Peak Revival', stats: { ascLife: 1 } },
]
// Layout, in chart units: the root's place, the first ring's radius, the step between rings.
const CX = 600, CY = 600, R0 = 80, DR = 52
// Prices: ring i costs PRICE_A * PRICE_G^i (two significant figures), a rare point RARE_MUL times that, a keystone
// KEY_MUL times its old price.
const PRICE_A = 27, PRICE_G = 1.8, RARE_MUL = 2, KEY_MUL = 3.5

const nice = x => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1)); return Math.round(x / p) * p }

// Splits v into n parts that add up to v exactly: whole numbers or tenths, the later (deeper) parts the larger.
function split(v, n, whole) {
  const unit = whole ? 1 : 10
  const u = Math.round(v * unit)
  if (Math.abs(u / unit - v) > 1e-9) throw new Error('cannot split ' + v + ' into ' + (whole ? 'whole numbers' : 'tenths'))
  const base = Math.floor(u / n), rem = u - base * n
  const parts = []
  for (let i = 0; i < n; i++) parts.push((base + (i >= n - rem ? 1 : 0)) / unit)
  if (parts.some(p => p <= 0)) throw new Error('a part of ' + v + ' split ' + n + ' ways is not above 0')
  return parts
}

// The text of a point's stats, in the old chart's words.
const ASC_REST = 25, ASC_FALL = 50
const PHRASE = {
  dmg: v => `+${v}% damage`, atk: v => `+${v} base damage`, crit: v => `+${v}% crit chance`,
  critDmg: v => `+${v}% crit damage`, haste: v => `+${v}% attack speed`, speed: v => `+${v} move speed`,
  dash: v => `Wind Step recharges ${v}% faster`, pickup: v => `+${v} pickup range`, jade: v => `+${v}% Jade`,
  luck: v => `+${v}% Fortune`, heroXp: v => `+${v}% hero experience`, xp: v => `+${v}% qi gained`,
  hp: v => `+${v} max health`, armor: v => `+${v}% damage reduction`,
  regen: v => `Regenerate ${v} health every 5 seconds`, area: v => `+${v}% area for every weapon`,
  count: () => 'Projectile weapons fire 1 more projectile', pierce: () => 'Projectiles pierce 1 more foe',
  rerolls: () => '+1 reroll of your art choices each run',
  banishes: () => '+1 banish each run: strike an art from your choices for good',
  startLevel: () => 'Begin every run with 1 more free level-up',
  weaponSlots: () => '+1 weapon slot', bell: () => 'every run begins with the Jade Bell',
  sigStart: () => 'your signature art starts one level higher',
  wardStart: () => 'every run starts under a qi ward, even without a ward of your own',
  runJade: v => `+${v}% Jade from every run`, runFame: v => `+${v}% Renown from every run`,
  runHeroXp: v => `+${v}% hero experience from every run`, runLoot: v => `+${v}% loot chance`,
  // From what the Ascent gives without them (ascent.js ascPerk's defaults, account.json ranks.defaults: a rest heals
  // 25% of max health, a fall keeps 50% of the purse; test_chart.gd checks the numbers against those).
  restHeal: v => `Ascent rests heal +${v}% of max health (${ASC_REST}% → ${ASC_REST + v}%)`,
  fallKeep: v => `a fall in the Ascent keeps +${v}% of the purse (${ASC_FALL}% → ${ASC_FALL + v}%)`,
  ascLife: () => 'the first Ascent rest of a run grants a revive',
}
function describe(stats) {
  const parts = Object.entries(stats).map(([k, v]) => {
    if (!PHRASE[k]) throw new Error('no words for the stat ' + k)
    return PHRASE[k](v)
  })
  const s = parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]
  return s.charAt(0).toUpperCase() + s.slice(1) + '.'
}

function make() {
  const old = JSON.parse(fs.readFileSync(OLD, 'utf8'))
  const rad = Math.PI / 180
  const nodes = [Object.assign({}, old.nodes.find(n => n.kind === 'root'), { x: CX, y: CY, links: [] })]
  const byId = { root: nodes[0] }
  const rings = []   // per branch: rings of nodes
  old.branches.forEach((br, b) => {
    const items = []   // {key, node}
    const olds = old.nodes.filter(n => n.branch === b)
    olds.forEach((o, order) => {
      if (o.kind === 'keystone') return
      const whole = {}, soft = {}
      for (const [k, v] of Object.entries(o.stats)) (WHOLE.has(k) ? whole : soft)[k] = v
      // A trade-off (a negative stat) stays with the whole stat it pays for.
      if (Object.keys(whole).length) for (const [k, v] of Object.entries(soft)) if (v < 0) { whole[k] = v; delete soft[k] }
      const softKeys = Object.keys(soft)
      if (softKeys.length) {
        const n = o.kind === 'major' ? 4 : 3
        const per = softKeys.map(k => split(soft[k], n, INTEGER.has(k)))
        for (let i = 0; i < n; i++) {
          const stats = {}
          softKeys.forEach((k, j) => { stats[k] = per[j][i] })
          items.push({ key: o.cost, order: order * 10 + i, node: { id: o.id + '_' + (i + 1), branch: b, kind: 'minor',
            name: o.name + ' ' + ROMAN[i], desc: describe(stats), stats, links: [] } })
        }
      }
      if (Object.keys(whole).length) {
        const keep = !softKeys.length
        if (!keep && !WHOLE_NAMES[o.id]) throw new Error('no name for the rare point split off ' + o.id)
        items.push({ key: Math.max(o.cost * 4, 600), order: order * 10 + 9, node: { id: keep ? o.id : o.id + '_w', branch: b,
          kind: 'major', name: keep ? o.name : WHOLE_NAMES[o.id], desc: keep ? o.desc : describe(whole), stats: whole, rare: true, links: [] } })
      }
    })
    RANK_POINTS.filter(r => r.branch === b).forEach((r, j) => {
      items.push({ key: r.at, order: 1000 + j, node: { id: r.id, branch: b, kind: 'major', name: r.name,
        desc: describe(r.stats), stats: Object.assign({}, r.stats), rare: true, links: [] } })
    })
    items.sort((p, q) => p.key - q.key || p.order - q.order)
    const key = olds.find(n => n.kind === 'keystone')
    // Ring by ring: ring i holds i + 1 points; the last ring may be short and is centred.
    const rs = []
    let at = 0
    for (let i = 0; at < items.length; i++) {
      const m = i + 1, k = Math.min(m, items.length - at), off = (m - k) / 2
      const ring = []
      for (let j = 0; j < k; j++) {
        const a = (b * 60 - 120 + (j + off + 0.5) * 60 / m) * rad
        const n = items[at + j].node
        const r = R0 + i * DR
        Object.assign(n, { ring: i, slot: j + off, slots: m, angle: (j + off + 0.5) / m, x: Math.round(CX + r * Math.cos(a)), y: Math.round(CY + r * Math.sin(a)) })
        ring.push(n)
      }
      rs.push(ring)
      at += k
    }
    const ki = rs.length, kr = R0 + ki * DR, ka = (b * 60 - 90) * rad
    const kn = Object.assign({}, key, { links: [], ring: ki, slot: 0, slots: 1, angle: 0.5, x: Math.round(CX + kr * Math.cos(ka)), y: Math.round(CY + kr * Math.sin(ka)) })
    rs.push([kn])
    rings.push(rs)
  })
  // Prices and links.
  const link = (p, q) => { if (!p.links.includes(q.id)) { p.links.push(q.id); q.links.push(p.id) } }
  rings.forEach((rs, b) => rs.forEach((ring, i) => ring.forEach(n => {
    if (n.kind === 'keystone') n.cost = nice(n.cost * KEY_MUL)
    else n.cost = nice(PRICE_A * Math.pow(PRICE_G, i)) * (n.rare ? RARE_MUL : 1)
    nodes.push(n); byId[n.id] = n
    if (i === 0) { link(n, nodes[0]); return }
    const prev = rs[i - 1], step = 1 / prev.length
    let near = prev[0]
    for (const p of prev) if (Math.abs(p.angle - n.angle) < Math.abs(near.angle - n.angle)) near = p
    link(n, near)
    for (const p of prev) if (Math.abs(p.angle - n.angle) < 0.75 * step) link(n, p)
  })))
  // Neighbouring branches meet on rings 3 and 6: the last point of one and the first of the next.
  for (const i of [3, 6]) rings.forEach((rs, b) => {
    const next = rings[(b + 1) % rings.length]
    if (rs[i] && next[i] && rs[i].length === i + 1 && next[i].length === i + 1) link(rs[i][i], next[i][0])
  })
  const out = nodes.map(n => ({ id: n.id, branch: n.branch, kind: n.kind, name: n.name, desc: n.desc, cost: n.cost,
    stats: n.stats, x: n.x, y: n.y, links: n.links }))
  return { old, chart: {
    about: 'Written by tools/chart/make_chart.cjs from chart_v1.json. Do not edit by hand: change the script and run it again.',
    branches: old.branches, nodes: out } }
}

function totals(nodes) {
  const t = {}
  for (const n of nodes) for (const [k, v] of Object.entries(n.stats)) t[k] = +((t[k] || 0) + v).toFixed(2)
  return t
}

const { old, chart } = make()
const text = JSON.stringify(chart, null, 1) + '\n'
if (check) {
  const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : ''
  if (now !== text) { console.log('chart.json differs from what tools/chart/make_chart.cjs makes: run it'); process.exit(1) }
  console.log('chart.json is up to date')
} else {
  fs.writeFileSync(OUT, text)
  const kinds = {}
  for (const n of chart.nodes) kinds[n.kind] = (kinds[n.kind] || 0) + 1
  const cost = ns => ns.reduce((s, n) => s + n.cost, 0)
  console.log('wrote', OUT)
  console.log('points', chart.nodes.length, JSON.stringify(kinds), '(old', old.nodes.length + ')')
  console.log('cost', cost(chart.nodes), '(old', cost(old.nodes) + ')')
  const a = totals(old.nodes), b = totals(chart.nodes)
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) console.log(' ', k.padEnd(18), String(a[k]).padStart(6), '->', String(b[k]).padStart(6), WHOLE.has(k) ? 'whole' : '')
}
