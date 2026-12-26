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
//   - Prices: each branch's points, from cheap to dear, fill the rings of a disc (ring i holds i + 1 points); a point's
//     price rises with its ring, and a rare point costs twice its ring's price. The places and links are drawn
//     afresh inside one hexagon (the owner, 21 December 2026), each branch's shape filled with new smaller points,
//     six points shared by two neighbouring branches and a few links across: see "The layout" below. The chart
//     before it is frozen as chart_v2.json for the save step 4->5 that pays it back.
//   - The balance of 21 December 2026 (MINOR_RULES, MAJOR_STATS below) and the prestige layers (PRESTIGE_RULES).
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
  'startLevel', 'rerolls', 'banishes', 'ward', 'atk', 'enemyHp', 'sigStart', 'wardStart', 'ascLife'])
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
  // The slot, and stats in place of the Jade Bell it held from the start: no run begins with a second weapon (the
  // owner, 24 December 2026).
  { rank: 6, branch: 0, at: 1500, id: 'rank_bell', name: 'Fourth Scabbard', stats: { weaponSlots: 1, crit: 2, armorPen: 5 } },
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
  dmg: v => `${v < 0 ? '' : '+'}${v}% damage`, atk: v => `+${v} base damage`, crit: v => `+${v}% crit chance`,
  critDmg: v => `+${v}% crit damage`, haste: v => `+${v}% attack speed`, speed: v => `+${v} move speed`,
  dash: v => `Wind Step recharges ${v}% faster`, pickup: v => `+${v} pickup range`, jade: v => `+${v}% Jade`,
  luck: v => `+${v}% Fortune`, heroXp: v => `+${v}% Bone-Tempering Pills found`, xp: v => `+${v}% qi gained`,
  hp: v => `+${v} max health`, armor: v => `+${v}% damage reduction`,
  regen: v => `Regenerate ${v} health every 5 seconds`, area: v => `+${v}% area for every weapon`,
  count: () => 'Projectile weapons fire 1 more projectile', pierce: () => 'Projectiles pierce 1 more foe',
  rerolls: () => '+1 reroll of your art choices each run',
  banishes: () => '+1 banish each run: strike an art from your choices for good',
  startLevel: () => 'Begin every run with 1 more free level-up',
  weaponSlots: () => '+1 weapon slot',
  sigStart: () => 'your starting weapon deals 8% more damage and attacks 5% faster',
  wardStart: () => 'every run starts under a qi ward, even without a ward of your own',
  runJade: v => `+${v}% Jade from every run`, runFame: v => `+${v}% Renown from every run`,
  runHeroXp: v => `+${v}% Bone-Tempering Pills from every run`, runLoot: v => `+${v}% loot chance`,
  // From what the Ascent gives without them (ascent.js ascPerk's defaults, account.json ranks.defaults: a rest heals
  // 25% of max health, a fall keeps 50% of the purse; test_chart.gd checks the numbers against those).
  restHeal: v => `Ascent rests heal +${v}% of max health (${ASC_REST}% → ${ASC_REST + v}%)`,
  fallKeep: v => `a fall in the Ascent keeps +${v}% of the purse (${ASC_FALL}% → ${ASC_FALL + v}%)`,
  ascLife: () => 'the first Ascent rest of a run grants a revive',
  armorFlat: v => `+${v} Armor`,
  armorPen: v => `+${v}% armor penetration`,
}
function describe(stats) {
  const parts = Object.entries(stats).map(([k, v]) => {
    if (!PHRASE[k]) throw new Error('no words for the stat ' + k)
    return PHRASE[k](v)
  })
  const s = parts.length === 1 ? parts[0] : parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1]
  return s.charAt(0).toUpperCase() + s.slice(1) + '.'
}

// ---- The balance (the owner, 21 December 2026) ----
// Minor points: each stat below is set to one value a point (or scaled); crit chance leaves the minor points (a point
// that gave only crit chance gives crit damage instead), and the minor points' Jade find becomes Jade from every run
// (the find is capped at 60% in all, build.jade_cap, which the whole chart reached already). Attack speed comes in
// small steps (the owner, 22 December 2026: capped before a run, "no character should attack like a machine gun"):
// a minor point gives at most 1.5% (Storm Tempo's four points of 2% give 1.5%), and Wind's new points (FILL) carry
// what that took, so the whole chart still gives about 35% of the 75% allowed before a run (gear.json
// haste_start_cap). Move speed, damage reduction and regeneration stay as they were.
const MINOR_RULES = {
  dmg: () => 5, critDmg: () => 15, dash: () => 3, pickup: v => v * 2, luck: () => 5, heroXp: () => 6,
  hp: v => Math.round(v * 1.5), xp: (v, b) => b === 5 ? 4 : 3, area: () => 3,
  haste: v => Math.min(v, 1.5),
}
const MINOR_RENAME = { jade: ['runJade', 3] }
const MINOR_DROP = new Set(['crit'])
// Major points whose stats change, so that each stays worth at least two minor points of its branch: +1 base damage
// becomes +2, a splittable stat is at least twice its branch's largest minor point of it, and crit chance (scarce:
// +9% in all) is on five Blade majors only. Armor penetration (the owner, 21 December 2026: from Blade's major points
// and attack gear only, never from prestige layers) is on three of them, 22% in all; with a charm's 25% at most it
// stays below the fight's cap of 50% (data/fight/rules.json hero_pen_cap).
const MAJOR_STATS = {
  blade_t1: { atk: 2, crit: 1 }, blade_a1: { atk: 2, crit: 2, armorPen: 5 }, blade_t3_w: { atk: 2, crit: 2, armorPen: 7 },
  blade_t5_w: { pierce: 1, atk: 2, crit: 2, armorPen: 10 }, blade_a3: { count: 1, dmg: -10, crit: 2 }, sect_t2: { atk: 2 },
  rank_vessel: { hp: 22, dmg: 10 }, rank_jade: { runJade: 6 },
}
function rebalance(n, b) {
  if (n.kind === 'minor') {
    const out = {}
    for (const [k, v] of Object.entries(n.stats)) {
      if (MINOR_DROP.has(k)) continue
      if (MINOR_RENAME[k]) out[MINOR_RENAME[k][0]] = MINOR_RENAME[k][1]
      else out[k] = MINOR_RULES[k] ? MINOR_RULES[k](v, b) : v
    }
    if (!Object.keys(out).length) out.critDmg = MINOR_RULES.critDmg()
    n.stats = out
    n.desc = describe(out)
  } else if (MAJOR_STATS[n.id]) {
    n.stats = Object.assign({}, MAJOR_STATS[n.id])
    n.desc = describe(n.stats)
  }
}

// ---- The layout (the owner, 21 December 2026) ----
// "keep the unique pathing of each branch similar but have it all fit within a certain large arbitrary hexagonal
// region", filled "with out much gaps" like the Path of Exile's passive tree: tools/chart/shapes.cjs draws each
// branch on a lattice inside one hexagon. Here its places get their points: the branch's points from the old chart
// (above) in price order, nearest the origin first, and the places left over become new, smaller points (FILL).
const SHAPES = require('./shapes.cjs')
// The hexagon drawn faintly round the chart (the view's frame): its centre, its corner's distance, its first corner.
const FRAME = { x: CX, y: CY, r: SHAPES.N * SHAPES.S + 34, corner: -90 }
// Depth (fewest links from the root) of every point.
function depths(nodes, byId) {
  const d = { root: 0 }, todo = ['root']
  while (todo.length) {
    const id = todo.shift()
    for (const o of byId[id].links) if (!(o in d)) { d[o] = d[id] + 1; todo.push(o) }
  }
  return d
}
// test_chart.gd test_d: prices never fall on the way out. Each minor point's nearest minor point on its shortest
// way back to the root (its first minor ancestor, the rare points between left out) costs no more than it. The
// points that break it.
function priceBreaks(nodes, byId) {
  const d = depths(nodes, byId), bad = []
  for (const n of nodes) {
    if (n.kind !== 'minor') continue
    let p = n
    for (;;) {
      // The parent: the linked point one step nearer the root that comes first in its list of links.
      p = byId[p.links.find(o => d[o] === d[p.id] - 1)]
      if (!p || p.kind === 'root' || p.kind === 'minor') break
    }
    if (p && p.kind === 'minor' && p.cost > n.cost) bad.push(n.id)
  }
  return bad
}
function leastGap(nodes) {
  let least = Infinity, pair = ''
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y)
    if (d < least) { least = d; pair = nodes[i].id + ' and ' + nodes[j].id }
  }
  return { least, pair }
}
// The least distance between two points (test_chart.gd MIN_GAP).
const MIN_GAP = 48

// ---- The new points (the owner, 21 December 2026: "you may increase the number of nodes ... with additional nodes
// that can raise the player's stats", the whole chart no more than about a fifth stronger) ----
// The places a branch's shape has beyond its old points become new points: minor points that give one `unit` of one
// of the branch's stats (in turn), and major points (a wheel's centre without an old major point) that give two units
// of two of them. They cost what the old minor point before them (nearer the origin) costs, a major point twice that,
// so prices still rise on the way out. Names: the stat's, numbered; the majors' in turn.
const FILL = [
  { unit: { dmg: 1, critDmg: 3.5 }, names: { dmg: 'Keen Edge', critDmg: 'Vital Strike' },
    majors: ['Twin Tassels', 'Crossed Guard', 'Singing Steel', 'Edge of Dawn'] },
  { unit: { speed: 1, haste: 0.8, dash: 1 }, names: { speed: 'Light Foot', haste: 'Quick Wrist', dash: 'Gust Step' },
    majors: ['Eye of the Gale', 'Rising Draft', 'Whirling Leaf', 'Swallow’s Turn', 'Kite on the Wind'] },
  { unit: { luck: 1.5, runJade: 1 }, names: { luck: 'Lucky Coin', runJade: 'Jade Thread' },
    majors: ['Coin of Plenty', 'Red Envelope', 'Golden Carp', 'Lantern of Luck'] },
  { unit: { heroXp: 2, hp: 2 }, names: { heroXp: 'Hall Lesson', hp: 'Courtyard Drill' },
    majors: ['Scripture Hall', 'Elder’s Word', 'Lineage Scroll', 'Gate Guardian'] },
  { unit: { hp: 2.5, armor: 0.2, regen: 0.1 }, names: { hp: 'Iron Flesh', armor: 'Bronze Hide', regen: 'Steady Pulse' },
    majors: ['Bull’s Frame', 'Stone Root', 'Mountain Back', 'Iron Lung'] },
  { unit: { xp: 2, area: 1.5, pickup: 5 }, names: { xp: 'Clear Breath', area: 'Wide Aura', pickup: 'Drawing Qi' },
    majors: ['Still Lake', 'Cloud Gate', 'Lotus Heart', 'Mist Vein'] },
]
// Points shared by two neighbouring branches (the owner, 21 December 2026: "major nodes that may fall under multiple
// branch pathes"): each stands on the line between branch `b` and the next, `row` rows out, linked to a point of each,
// so either branch reaches it. Its branch is -1 (it belongs to neither branch's prestige layers: owning a branch whole
// never needs it) and `between` names the two. It costs twice the dearer of the two points it is linked to.
const SHARED_GLYPH = '合'
const SHARED = [
  { b: 0, row: 4, id: 'shared_blade_wind', name: 'Wind-Cut Edge', stats: { haste: 1.5, dmg: 2 } },
  { b: 1, row: 4, id: 'shared_wind_fortune', name: 'Fortune’s Breeze', stats: { speed: 3, luck: 3 } },
  { b: 2, row: 4, id: 'shared_fortune_sect', name: 'Patron’s Favour', stats: { runJade: 3, heroXp: 4 } },
  { b: 3, row: 4, id: 'shared_sect_body', name: 'Disciple’s Vigour', stats: { heroXp: 4, hp: 8 } },
  { b: 4, row: 4, id: 'shared_body_spirit', name: 'Breath of Iron', stats: { hp: 8, xp: 4 } },
  { b: 5, row: 4, id: 'shared_spirit_blade', name: 'Qi-Edged Blade', stats: { area: 2, dmg: 2 } },
]
// Cross links: where two branches' points face each other across the line between them, a few are linked (the rows
// out, in lattice steps from the origin, where a link is looked for; the nearest pair of minor points there, if
// prices still rise with depth).
const CROSS_AT = [3, 7.5]

const roman = n => { let s = ''; for (const [v, r] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v } return s }

// Places every point on its branch's shape and makes the new ones. nodes: the root, then the old chart's points;
// branchItems: each branch's points in price order (the keystone last). Returns the new points (also pushed to nodes).
function place(nodes, byId, branchItems) {
  const root = nodes[0]
  for (const n of nodes) n.links = []
  const link = (p, q) => { if (!p.links.includes(q.id)) { p.links.push(q.id); q.links.push(p.id) } }
  const made = []
  SHAPES.shapes(CX, CY).forEach((sh, b) => {
    const at = Object.fromEntries(sh.cells.map(c => [c.id, c]))
    const nb = {}
    for (const [p, q] of sh.links) { (nb[p] = nb[p] || []).push(q); (nb[q] = nb[q] || []).push(p) }
    // Depth from the origin through the shape; the places in order: nearest first, then out along the axis.
    const depth = { [sh.entry]: 1 }, todo = [sh.entry]
    while (todo.length) { const id = todo.shift(); for (const o of nb[id] || []) if (!(o in depth)) { depth[o] = depth[id] + 1; todo.push(o) } }
    for (const c of sh.cells) if (!(c.id in depth)) throw new Error('branch ' + b + ': ' + c.id + ' is not joined to the rest')
    const order = sh.cells.slice().sort((p, q) => depth[p.id] - depth[q.id] || p.x - q.x || Math.abs(p.l) - Math.abs(q.l) || p.l - q.l)
    const items = branchItems[b].map(it => it.node)
    const minors = items.filter(n => n.kind === 'minor'), majors = items.filter(n => n.kind === 'major'), key = items.find(n => n.kind === 'keystone')
    const slots = k => order.filter(c => c.kind === k)
    const so = slots('o'), sm = slots('M'), sk = slots('K')
    if (sk.length !== 1) throw new Error('branch ' + b + ': ' + sk.length + ' keystone places')
    if (so.length < minors.length || sm.length < majors.length) throw new Error('branch ' + b + ': ' + so.length + ' minor places for ' + minors.length + ' points, ' + sm.length + ' major places for ' + majors.length)
    const spread = (n, k) => { const out = []; for (let i = 0; i < n; i++) out.push(Math.floor((i + 1) * k / n) > Math.floor(i * k / n)); return out }
    const fill = FILL[b], stats = Object.keys(fill.unit), count = {}
    let fm = 0, fo = 0, lastCost = minors[0].cost
    const node = {}   // place id -> point
    const newPoint = (c, kind) => {
      const st = {}
      if (kind === 'minor') {
        const k = stats[fo % stats.length]
        st[k] = fill.unit[k]
        count[k] = (count[k] || 0) + 1
        fo++
        return { id: SHAPE_IDS[b] + '_f' + fo, branch: b, kind, name: fill.names[k] + ' ' + roman(count[k]), stats: st, cost: lastCost }
      }
      const k1 = stats[fm % stats.length], k2 = stats[(fm + 1) % stats.length]
      st[k1] = +(fill.unit[k1] * 2).toFixed(1); st[k2] = +(fill.unit[k2] * 2).toFixed(1)
      return { id: SHAPE_IDS[b] + '_fm' + (fm + 1), branch: b, kind, name: fill.majors[fm++], stats: st, cost: lastCost * 2 }
    }
    // Minor and major places in one walk, so a new point's price is the old minor point's before it.
    const isNewO = spread(so.length, so.length - minors.length), isNewM = spread(sm.length, sm.length - majors.length)
    let io = 0, im = 0, iO = 0, iM = 0
    for (const c of order) {
      let n
      if (c.kind === 'K') n = key
      else if (c.kind === 'o') { n = isNewO[io++] ? newPoint(c, 'minor') : minors[iO++]; if (n.kind === 'minor' && !n.id.includes('_f')) lastCost = n.cost }
      else n = isNewM[im++] ? newPoint(c, 'major') : majors[iM++]
      n.x = c.px; n.y = c.py; n.links = n.links || []
      node[c.id] = n
      if (!byId[n.id]) { n.desc = describe(n.stats); made.push(n); byId[n.id] = n }
    }
    for (const [p, q] of sh.links) link(node[p], node[q])
    link(root, node[sh.entry])
    sh.node = node
  })
  nodes.push(...made)
  return { link, made }
}
const SHAPE_IDS = ['blade', 'wind', 'fortune', 'sect', 'body', 'spirit']

// The shared points and the cross links between neighbouring branches.
function joins(nodes, byId, link) {
  const unlink = (p, q) => { p.links.splice(p.links.indexOf(q.id), 1); q.links.splice(q.links.indexOf(p.id), 1) }
  const near = (p, x, y) => Math.abs(Math.hypot(p.x - x, p.y - y) - SHAPES.S) < 3
  const d0 = depths(nodes, byId)
  const shared = [], cross = []
  for (const sp of SHARED) {
    const c = (sp.b + 1) % 6, at = SHAPES.shared(CX, CY, sp.b, sp.row)
    const n = { id: sp.id, branch: -1, between: [sp.b, c], glyph: SHARED_GLYPH, kind: 'major', name: sp.name,
      stats: Object.assign({}, sp.stats), x: at.px, y: at.py, links: [] }
    n.desc = describe(n.stats)
    // The nearest-to-the-origin minor point of each branch beside it.
    const pick = b => nodes.filter(p => p.branch === b && p.kind === 'minor' && near(p, n.x, n.y)).sort((p, q) => d0[p.id] - d0[q.id] || (p.id < q.id ? -1 : 1))[0]
    const p = pick(sp.b), q = pick(c)
    if (!p || !q) throw new Error(sp.id + ': no minor point of ' + (p ? 'branch ' + c : 'branch ' + sp.b) + ' beside it')
    n.cost = 2 * Math.max(p.cost, q.cost)
    nodes.push(n); byId[n.id] = n
    link(n, p); link(n, q)
    if (priceBreaks(nodes, byId).length) throw new Error(sp.id + ': prices no longer rise with depth')
    shared.push(n)
  }
  for (let b = 0; b < 6; b++) {
    const c = (b + 1) % 6
    for (const row of CROSS_AT) {
      const r = row * Math.sqrt(3) * SHAPES.S
      const cand = []
      for (const p of nodes) {
        if (p.branch !== b || p.kind !== 'minor') continue
        for (const q of nodes) if (q.branch === c && q.kind === 'minor' && near(p, q.x, q.y))
          cand.push([Math.abs(Math.hypot((p.x + q.x) / 2 - CX, (p.y + q.y) / 2 - CY) - r), p, q])
      }
      cand.sort((u, v) => u[0] - v[0] || (u[1].id + u[2].id < v[1].id + v[2].id ? -1 : 1))
      for (const [dist, p, q] of cand) {
        if (dist > SHAPES.S * 1.5) break
        if (p.links.includes(q.id)) continue
        link(p, q)
        if (!priceBreaks(nodes, byId).length) { cross.push(p.id + '-' + q.id); break }
        unlink(p, q)
      }
    }
  }
  return { shared, cross }
}

// ---- Prestige (the owner, 21 December 2026) ----
// Owning every point of a branch opens its first prestige layer, owning every point of a layer the next, without end.
// A layer is a small tree of its own (no links to other branches) that gives combat and progression stats only:
// the stats in `grow` give the same every layer (share x the branch's own total of that stat, so a layer gives what
// the branch gives), those in `fade` give share x the branch's total on the layer's heart in layer 1 and half as much
// each layer after (floored to tenths: they add up to at most twice the first layer's, never more). Wind has none:
// its stats are speed and Wind Step, which stay on the base chart. Armor (armorFlat) is new: the base chart has none,
// so a layer gives a fixed amount of it.
const PRESTIGE_RULES = {
  blade: { grow: { dmg: 1, critDmg: 1, atk: 1 }, names: ['Whetstone Gate', 'Honed Edge', 'Tempered Spine', 'Heart of the Blade'] },
  fortune: { grow: { runJade: 1 }, fade: { luck: 0.5 }, names: ['Gate of Plenty', 'Copper Thread', 'Golden Knot', 'Heart of Fortune'] },
  sect: { grow: { heroXp: 1 }, names: ['Hall Gate', 'Sect Lesson', 'Elder Teaching', 'Heart of the Sect'] },
  body: { grow: { hp: 0.5 }, fixed: { armorFlat: 20 }, names: ['Iron Gate', 'Bone Forging', 'Bronze Skin', 'Heart of the Body'] },
  spirit: { grow: { xp: 1 }, names: ['Gate of Breath', 'Qi Current', 'Spirit Well', 'Heart of the Spirit'] },
}
// Prices: a layer's points cost first x growth^tier (two significant figures; tiers: the gate 0, the ring 1, the
// pillars 2, the heart 3); layer 1's first is start x the branch's dearest point, layer N + 1's is step x layer N's
// first (the owner asked for a gentler rise, 21 December 2026). Two significant figures of a price of 10 or more is a
// whole number, so Jade sums stay exact. tools and the game work them out from these numbers (ChartPrestige.cost).
const PRESTIGE_COST = { start: 0.5, growth: 1.8, step: 1.8 }
const PRESTIGE_FADE = 0.5
// Flat stats that give more in every higher layer: v x rise^(layer - 1), floored to tenths (the owner, 21 December
// 2026: "they should give more per node in the higher prestiges", so the time a player puts in keeps paying off).
const PRESTIGE_RISE = { atk: 1.25, hp: 1.25, armorFlat: 1.25 }
// The layer's shape: the gate below, a ring of eight around four pillars around the heart. Weights: each point's
// share of a stat that grows (whole stats such as base damage only on the pillars).
const RING = 8, PILLARS = 4, R_RING = 150, R_PILLAR = 75, GATE = 225
const WEIGHT = { gate: 1, ring: 1, pillar: 2, heart: 3 }
// Splits total into whole units (tenths, or whole numbers) by weight, largest remainders first; parts of 0 are left out.
function splitBy(total, weights, whole) {
  const unit = whole ? 1 : 10, u = Math.round(total * unit), w = weights.reduce((a, b) => a + b, 0)
  const parts = weights.map(x => Math.floor(u * x / w)), rem = weights.map((x, i) => [u * x / w - parts[i], i])
  let left = u - parts.reduce((a, b) => a + b, 0)
  rem.sort((p, q) => q[0] - p[0] || q[1] - p[1])
  for (const [, i] of rem) if (left-- > 0) parts[i]++
  return parts.map(p => p / unit)
}
function prestige(nodes, branches) {
  const out = []
  branches.forEach((br, b) => {
    const rule = PRESTIGE_RULES[br.id]
    if (!rule) return
    const own = nodes.filter(n => n.branch === b)
    const base = {}
    for (const n of own) for (const [k, v] of Object.entries(n.stats)) if (v > 0) base[k] = +((base[k] || 0) + v).toFixed(2)
    const pts = []
    const id = i => br.id + '_p' + (i + 1)
    pts.push({ role: 'gate', tier: 0, kind: 'minor', name: rule.names[0], x: 0, y: GATE })
    for (let i = 0; i < RING; i++) {
      const a = Math.PI / 2 + i * 2 * Math.PI / RING
      pts.push({ role: 'ring', tier: 1, kind: 'minor', name: rule.names[1] + ' ' + ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'][i], x: R_RING * Math.cos(a), y: R_RING * Math.sin(a), ring: i })
    }
    for (let i = 0; i < PILLARS; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2
      pts.push({ role: 'pillar', tier: 2, kind: 'major', name: rule.names[2] + ' ' + ['I', 'II', 'III', 'IV'][i], x: R_PILLAR * Math.cos(a), y: R_PILLAR * Math.sin(a), ring: (2 * i + 7) % RING })
    }
    pts.push({ role: 'heart', tier: 3, kind: 'keystone', name: rule.names[3], x: 0, y: 0 })
    pts.forEach((p, i) => { p.id = id(i); p.stats = {}; p.links = [] })
    const L = (p, q) => { p.links.push(q.id); q.links.push(p.id) }
    const ring = pts.filter(p => p.role === 'ring'), pillars = pts.filter(p => p.role === 'pillar'), heart = pts[pts.length - 1]
    L(pts[0], ring[0])
    for (let i = 0; i < RING; i++) L(ring[i], ring[(i + 1) % RING])
    for (const p of pillars) { L(p, ring[p.ring]); L(p, heart) }
    // The growing stats, split by weight.
    const amounts = {}
    for (const [k, share] of Object.entries(rule.grow)) {
      if (!base[k]) throw new Error('prestige: ' + br.id + ' has no ' + k + ' to grow')
      amounts[k] = WHOLE.has(k) || INTEGER.has(k) ? Math.round(base[k] * share) : +(base[k] * share).toFixed(1)
    }
    Object.assign(amounts, rule.fixed || {})
    for (const [k, total] of Object.entries(amounts)) {
      const whole = WHOLE.has(k) || INTEGER.has(k) || k === 'armorFlat'
      const holders = WHOLE.has(k) ? pillars : pts
      const parts = splitBy(total, holders.map(p => WEIGHT[p.role]), whole)
      holders.forEach((p, i) => { if (parts[i] > 0) p.stats[k] = parts[i] })
    }
    const fade = {}
    for (const [k, share] of Object.entries(rule.fade || {})) fade[k] = +(base[k] * share).toFixed(1)
    if (Object.keys(fade).length) heart.fade = fade
    for (const p of pts) {
      p.cost_tier = p.tier
      p.desc = describe(p.stats)
    }
    out.push({ id: br.id, branch: b, grow: rule.grow, fixed: rule.fixed || {}, fade_share: rule.fade || {},
      base: Object.fromEntries(Object.keys(rule.grow).concat(Object.keys(rule.fade || {})).map(k => [k, base[k]])),
      points: pts.map(p => Object.assign({ id: p.id, kind: p.kind, tier: p.tier, name: p.name, desc: p.desc, stats: p.stats },
        p.fade ? { fade: p.fade } : {}, { x: Math.round(p.x), y: Math.round(p.y), links: p.links })) })
  })
  return { about: 'Prestige layers: see tools/chart/make_chart.cjs PRESTIGE_RULES. The game works out the prices (cost), the fading stats (fade) and the rising stats (rise) per layer.',
    cost: PRESTIGE_COST, fade: PRESTIGE_FADE, rise: PRESTIGE_RISE,
    words: { luck: '+{v}% Fortune' }, branches: out }
}

function make() {
  const old = JSON.parse(fs.readFileSync(OLD, 'utf8'))
  const rad = Math.PI / 180
  const nodes = [Object.assign({}, old.nodes.find(n => n.kind === 'root'), { x: CX, y: CY, links: [] })]
  const byId = { root: nodes[0] }
  const rings = []   // per branch: rings of nodes
  const branchItems = []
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
          items.push({ key: o.cost, order: order * 10 + i, grp: o.id, node: { id: o.id + '_' + (i + 1), branch: b, kind: 'minor',
            name: o.name + ' ' + ROMAN[i], desc: describe(stats), stats, links: [] } })
        }
      }
      if (Object.keys(whole).length) {
        const keep = !softKeys.length
        if (!keep && !WHOLE_NAMES[o.id]) throw new Error('no name for the rare point split off ' + o.id)
        items.push({ key: Math.max(o.cost * 4, 600), order: order * 10 + 9, grp: o.id, node: { id: keep ? o.id : o.id + '_w', branch: b,
          kind: 'major', name: keep ? o.name : WHOLE_NAMES[o.id], desc: keep ? o.desc : describe(whole), stats: whole, rare: true, links: [] } })
      }
    })
    RANK_POINTS.filter(r => r.branch === b).forEach((r, j) => {
      items.push({ key: r.at, order: 1000 + j, grp: r.id, node: { id: r.id, branch: b, kind: 'major', name: r.name,
        desc: describe(r.stats), stats: Object.assign({}, r.stats), rare: true, links: [] } })
    })
    items.sort((p, q) => p.key - q.key || p.order - q.order)
    const key = olds.find(n => n.kind === 'keystone')
    // Ring by ring (the old disc's layout, which sets the prices): ring i holds i + 1 points.
    const rs = []
    let at = 0
    for (let i = 0; at < items.length; i++) {
      const m = i + 1, k = Math.min(m, items.length - at)
      rs.push(items.slice(at, at + k).map(it => Object.assign(it.node, { ring: i })))
      at += k
    }
    const kn = Object.assign({}, key, { links: [], ring: rs.length })
    rs.push([kn])
    rings.push(rs)
    branchItems.push(items.concat([{ grp: kn.id, node: kn }]))
  })
  // Prices, then the balance.
  rings.forEach((rs, b) => rs.forEach((ring, i) => ring.forEach(n => {
    if (n.kind === 'keystone') n.cost = nice(n.cost * KEY_MUL)
    else n.cost = nice(PRICE_A * Math.pow(PRICE_G, i)) * (n.rare ? RARE_MUL : 1)
    rebalance(n, b)
    nodes.push(n); byId[n.id] = n
  })))
  // The prestige layers come from the old chart's points of each branch (the new points leave them as they were).
  const prest = prestige(nodes, old.branches)
  const core = nodes.slice()
  const { link, made } = place(nodes, byId, branchItems)
  const { shared, cross } = joins(nodes, byId, link)
  const out = nodes.map(n => Object.assign({ id: n.id, branch: n.branch }, n.between ? { between: n.between, glyph: n.glyph } : {},
    { kind: n.kind, name: n.name, desc: n.desc, cost: n.cost, stats: n.stats, x: n.x, y: n.y, links: n.links }))
  return { old, core, made, shared, cross, gap: leastGap(nodes), breaks: priceBreaks(nodes, byId), chart: {
    about: 'Written by tools/chart/make_chart.cjs from chart_v1.json. Do not edit by hand: change the script and run it again.',
    branches: old.branches, frame: FRAME, nodes: out, prestige: prest } }
}

function totals(nodes) {
  const t = {}
  for (const n of nodes) for (const [k, v] of Object.entries(n.stats)) t[k] = +((t[k] || 0) + v).toFixed(2)
  return t
}

const { old, chart, made, shared, cross, gap, breaks } = make()
if (breaks.length) { console.log('prices do not rise with depth in', breaks.join(' ')); process.exit(1) }
if (gap.least < MIN_GAP) { console.log('points too close:', gap.pair, gap.least.toFixed(1)); if (!process.argv.includes('--force')) process.exit(1) }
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
  console.log('closest points', gap.pair, gap.least.toFixed(1), '; cross links', cross.join(' '))
  // Against the chart before this one (chart_v2.json, frozen for the refund of the save step 4 -> 5).
  const before = JSON.parse(fs.readFileSync(path.join(path.dirname(OUT), 'chart_v2.json'), 'utf8'))
  console.log('the chart before:', before.nodes.length, 'points, cost', cost(before.nodes), '; new filler points', made.length, ', shared', shared.length)
  const a = totals(before.nodes), b = totals(chart.nodes)
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) console.log(' ', k.padEnd(18), String(a[k]).padStart(6), '->', String(b[k]).padStart(6), WHOLE.has(k) ? 'whole' : '')
}
