// Self-test for the Progression files (data.js, tree.js, meta.js) in a Node vm with stubs.
// Usage: node selftest.cjs
const fs = require('fs')
const vm = require('vm')
const path = require('path')

const PROJECT = require('../../lib/paths.cjs').GAME
const FILES = ['stats.js', 'data.js', 'tree.js', 'meta.js']
const SAVE_KEY = 'mistbound.survival.v1'

let failures = 0, passes = 0
function ok(cond, msg) {
  if (cond) passes++
  else { failures++; console.log('FAIL:', msg) }
}
function eq(a, b, msg) { ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')') }

// A fresh browser-like context whose localStorage holds `saved` (a raw string or undefined).
function load(saved, { throwingStorage = false } = {}) {
  const store = new Map()
  if (saved !== undefined) store.set(SAVE_KEY, saved)
  const localStorage = throwingStorage
    ? { getItem() { throw new Error('denied') }, setItem() { throw new Error('denied') } }
    : { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }
  const ctx = vm.createContext({
    console, Math, JSON, Date, Set, Map, Object, Array, Number, String, Symbol, Error,
    document: { querySelector: () => null },
    localStorage,
  })
  for (const f of FILES) {
    const src = fs.readFileSync(require('../../lib/paths.cjs').findIn(PROJECT, f), 'utf8')
    vm.runInContext(src, ctx, { filename: f })
  }
  // arts.js stub: the six manual ids from the contract.
  vm.runInContext("var manualIds=['iron','lotus','knives','palm','eye','shield']", ctx)
  const run = code => vm.runInContext(code, ctx)
  return { ctx, run, store }
}

const FRESH_KEYS = ['jade', 'best', 'fame', 'wins', 'stones', 'heroes', 'bag', 'equip', 'pages', 'nextId', 'peril', 'daily', 'totals', 'tree', 'seen', 'refund']

function checkShape(run, label) {
  const a = run('account')
  for (const k of FRESH_KEYS) ok(k in a, label + ': account.' + k + ' present')
  ok(!('ranks' in a), label + ': ranks removed')
  for (const k of ['jade', 'best', 'fame', 'wins', 'stones', 'nextId', 'refund']) ok(Number.isFinite(a[k]), label + ': ' + k + ' finite')
  ok(a.heroes.length >= run('heroes.length'), label + ': a record for every hero')
  for (const h of a.heroes) ok(h.level >= 1 && h.stars >= 1 && h.stars <= 5 && Number.isFinite(h.xp) && Number.isFinite(h.shards), label + ': hero record valid')
  ok(Array.isArray(a.bag), label + ': bag array')
  ok(Array.isArray(a.tree), label + ': tree array')
  ok(a.seen && typeof a.seen === 'object' && !Array.isArray(a.seen), label + ': seen object')
  eq(a.peril.length, 6, label + ': peril per stage')
  for (const s of ['charm', 'robe', 'boots', 'pendant']) ok(s in a.equip, label + ': equip.' + s)
  // Every contract function must run on the loaded account without throwing.
  try {
    run('for(let i=0;i<heroes.length;i++){const p=buildHero(i);power(p)};daily();bountyProgress(daily().list[0]);treeTotals();treeSpent();equippedItems()')
    ok(true, label + ': functions run')
  } catch (e) { ok(false, label + ': functions threw ' + e.message) }
}

// ---------- 1. Fresh account ----------
{
  const { run } = load(undefined)
  checkShape(run, 'fresh')
  const a = run('account')
  eq(a.jade, 0, 'fresh jade'); eq(a.refund, 0, 'fresh refund'); eq(a.tree.length, 0, 'fresh tree empty')
  eq(run('persistent'), true, 'fresh persistent')
}

// ---------- 2. Migration ----------
{
  // v1: {jade,best,ranks:[4 numbers]}; ranks [2,1,0,3] = (10+40) + 10 + 0 + (10+40+70) = 180
  const { run, store } = load(JSON.stringify({ jade: 100, best: 50, ranks: [2, 1, 0, 3] }))
  checkShape(run, 'v1')
  const a = run('account')
  eq(a.refund, 180, 'v1 refund'); eq(a.jade, 280, 'v1 jade after refund'); eq(a.best, 50, 'v1 best kept')
  const written = JSON.parse(store.get(SAVE_KEY))
  ok(!('ranks' in written) && written.jade === 280, 'v1 migration written back at once')
}
{
  const v2 = {
    jade: 40, ranks: [2, 1, 0, 1, 1, 0, 2], best: 177, fame: 300, wins: 2, stones: 33,
    heroes: [{ level: 7, xp: 20, stars: 2, shards: 5, recruited: false }, { level: 3, xp: 0, stars: 1, shards: 0, recruited: false }, { level: 1, xp: 0, stars: 1, shards: 2, recruited: false }, { level: 1, xp: 0, stars: 1, shards: 12, recruited: false }],
    bag: [{ id: 1, slot: 'charm', rarity: 2, tier: 3, plus: 2, spent: 24, affixes: [['crit', 1.1], ['haste', .9]], name: 'Red Tassel' },
      { id: 2, slot: 'robe', rarity: 4, tier: 5, plus: 0, spent: 0, affixes: [['regen', 1], ['dash', 1.2], ['jade', .8]], name: 'Phoenix Feather Robe', unique: 'phoenix' }],
    equip: { charm: 1, robe: 2, boots: 0, pendant: 0 }, pages: { iron: 2, knives: 3 }, nextId: 3, peril: [1, 0, 0],
    daily: null, totals: { runs: 9, kills: 2000, elites: 12, items: 6, bosses: 2 },
  }
  const { run } = load(JSON.stringify(v2))
  checkShape(run, 'v2')
  const a = run('account')
  eq(a.refund, 250, 'v2 refund of ranks [2,1,0,1,1,0,2]')
  eq(a.jade, 290, 'v2 jade after refund')
  eq(a.heroes[0].level, 7, 'v2 hero level kept'); eq(a.heroes[0].stars, 2, 'v2 stars kept')
  eq(a.heroes.length, run('heroes.length'), 'old 4-hero save gains a record for every hero'); eq(a.heroes[3].shards, 12, 'v2 Gu Feng shards kept')
  eq(a.bag.length, 2, 'v2 bag kept'); eq(a.equip.robe, 2, 'v2 equip kept'); eq(a.pages.knives, 3, 'v2 pages kept')
  eq(a.totals.kills, 2000, 'v2 totals kept'); eq(a.peril[0], 1, 'v2 peril kept')
  const p = run('buildHero(0)')
  eq(p.lives, 1, 'phoenix robe gives a life')
  ok(p.uniques.has('phoenix'), 'uniques set has phoenix')
  // A v3 save keeps its tree and refund, and loading again adds nothing.
  const again = load(JSON.stringify(a)).run('account')
  eq(again.refund, 250, 'reload keeps refund'); eq(again.jade, 290, 'reload does not refund twice')
}
{
  // Every old price: maxed v2 ranks [5,5,5,5,3,5,5].
  const { run } = load(JSON.stringify({ ranks: [5, 5, 5, 5, 3, 5, 5] }))
  const per = r => 10 + r * 30, sum = (n, f) => Array.from({ length: n }, (_, r) => f(r)).reduce((x, y) => x + y, 0)
  const want = 4 * sum(5, per) + sum(3, r => 80 + r * 90) + sum(5, r => 40 + r * 45) + sum(5, r => 30 + r * 40)
  eq(run('account').refund, want, 'maxed ranks refund')
}

// ---------- 3. Corrupted saves never throw ----------
const corrupt = [
  '{bad json', 'null', '[]', '42', '"text"', '{}', 'true',
  JSON.stringify({ heroes: 'x', bag: {}, equip: 5, ranks: 'abc', peril: null, daily: { day: 3 }, tree: {}, seen: [], pages: [1, 2], totals: 'no' }),
  JSON.stringify({ jade: -50, fame: 'lots', stones: NaN, heroes: [null, 5, { level: 99, stars: 9, xp: -3 }, { stars: 0 }], ranks: [99, -1, 'x', null, 2.7] }),
  JSON.stringify({ bag: [null, 7, { slot: 'hat' }, { slot: 'charm', rarity: 99, tier: -2, affixes: [['bogus', 1], ['crit', 'x'], 5, ['dmg', 50]] }, { id: 4, slot: 'boots', rarity: 1 }, { id: 4, slot: 'boots', rarity: 1, unique: 'dragon' }], equip: { charm: 999, boots: 4 }, nextId: 'q' }),
  JSON.stringify({ daily: { day: 'x', list: [{ type: 'nope', goal: 3 }], stats: {} }, tree: ['root', 'nonsense', 5, 'blade_t1', 'blade_t1'] }),
]
for (const raw of corrupt) {
  try {
    const { run } = load(raw)
    checkShape(run, 'corrupt ' + raw.slice(0, 30))
  } catch (e) { ok(false, 'corrupt save threw: ' + raw.slice(0, 40) + ' → ' + e.message) }
}
{
  const { run } = load(JSON.stringify({ bag: [{ id: 4, slot: 'boots', rarity: 1 }, { id: 4, slot: 'boots', rarity: 1, unique: 'dragon' }] }))
  const bag = run('account.bag')
  ok(bag[0].id !== bag[1].id, 'duplicate item ids repaired')
  ok(!('unique' in bag[1]), 'unique of the wrong slot dropped')
  ok(run('account.nextId') > Math.max(bag[0].id, bag[1].id), 'nextId above every item id')
}
{
  const { run, store } = load('{bad json')
  ok(store.get(SAVE_KEY + '.unreadable') === '{bad json', 'unreadable save set aside')
  eq(run('account.jade'), 0, 'unreadable save starts fresh')
}
{
  const { run } = load(undefined, { throwingStorage: true })
  eq(run('persistent'), false, 'storage denied → not persistent')
  try { run('save()'); ok(true, 'save with denied storage does not throw') } catch (e) { ok(false, 'save threw') }
}

// ---------- 4. Tree structure ----------
{
  const { run } = load(undefined)
  const nodes = run('treeNodes'), STATS = run('STATS'), branches = run('treeBranches')
  const byId = new Map(nodes.map(n => [n.id, n]))
  eq(byId.size, nodes.length, 'unique node ids')
  ok(nodes.length >= 70 && nodes.length <= 95, 'about 80 nodes (' + nodes.length + ')')
  eq(branches.length, 6, 'six branches')
  for (const b of branches) ok(b.name && b.glyph && /^#[0-9a-f]{6}$/i.test(b.color) && b.blurb, 'branch fields ' + b.name)
  const root = byId.get('root')
  ok(root && root.kind === 'root' && root.x === 500 && root.y === 500 && root.cost === 0, 'root at centre')
  eq(nodes.filter(n => n.kind === 'root').length, 1, 'exactly one root')
  for (const n of nodes) {
    ok(['root', 'minor', 'major', 'keystone'].includes(n.kind), n.id + ' kind')
    ok(typeof n.name === 'string' && n.name && typeof n.desc === 'string' && n.desc, n.id + ' name/desc')
    ok(Number.isInteger(n.cost) && n.cost >= 0, n.id + ' cost')
    ok(n.x >= 0 && n.x <= 1000 && n.y >= 0 && n.y <= 1000, n.id + ' inside box')
    ok(n.kind === 'root' || (Number.isInteger(n.branch) && n.branch >= 0 && n.branch < 6), n.id + ' branch index')
    for (const [k, v] of Object.entries(n.stats)) {
      ok(k in STATS, n.id + ' stat key ' + k + ' in STATS')
      ok(Number.isFinite(v) && v !== 0, n.id + ' stat ' + k + ' finite')
    }
    ok(n.kind === 'root' || Object.keys(n.stats).length > 0, n.id + ' grants something')
    for (const l of n.links) {
      ok(byId.has(l), n.id + ' links to existing ' + l)
      ok(byId.get(l) && byId.get(l).links.includes(n.id), 'symmetric link ' + n.id + '↔' + l)
      ok(l !== n.id, n.id + ' no self link')
    }
    eq(new Set(n.links).size, n.links.length, n.id + ' no duplicate links')
  }
  // Reachability
  const seen = new Set(['root']), queue = ['root']
  while (queue.length) for (const l of byId.get(queue.shift()).links) if (!seen.has(l)) { seen.add(l); queue.push(l) }
  eq(seen.size, nodes.length, 'every node reachable from the root')
  // Spacing
  let minD = Infinity, pair = ''
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y)
    if (d < minD) { minD = d; pair = nodes[i].id + '/' + nodes[j].id }
  }
  ok(minD >= 55, 'min spacing ' + minD.toFixed(1) + ' (' + pair + ')')
  console.log('  min spacing', minD.toFixed(1), pair)
  // Cross-links between neighbouring branches
  const cross = new Set()
  for (const n of nodes) for (const l of n.links) {
    const m = byId.get(l)
    if (n.kind !== 'root' && m.kind !== 'root' && n.branch !== m.branch) cross.add([n.branch, m.branch].sort().join('-'))
  }
  ok(cross.size >= 6, 'cross-links between neighbouring branches: ' + [...cross].join(' '))
  for (const pairKey of cross) {
    const [a, b] = pairKey.split('-').map(Number)
    ok((b - a) === 1 || (b - a) === 5, 'cross-link only between neighbours ' + pairKey)
  }
  // One keystone per branch, at the end (farthest from the root).
  for (let b = 0; b < 6; b++) {
    const own = nodes.filter(n => n.branch === b), keys = own.filter(n => n.kind === 'keystone')
    eq(keys.length, 1, 'branch ' + b + ' has one keystone')
    const r = n => Math.hypot(n.x - 500, n.y - 500)
    ok(keys[0] && own.every(n => r(n) <= r(keys[0])), 'branch ' + b + ' keystone is outermost')
  }
  // Costs
  const firstRing = nodes.filter(n => n.links.includes('root'))
  ok(firstRing.length >= 6 && firstRing.every(n => n.cost >= 10 && n.cost <= 30), 'first ring costs 10-30')
  const total = nodes.reduce((s, n) => s + n.cost, 0)
  // PT-2 retune: outer rings priced against Moon Shrine T10 income (~4-6k Jade per run); together with
  // the Jade find cap and pricier late stars the full chart takes roughly 32-41 career runs (was 15-20k,
  // finished in ~13 runs). Must stay within the 100,000 Jade the shared smoke test funds.
  ok(total >= 90000 && total <= 100000, 'full tree costs ' + total)
  const inner = nodes.filter(n => n.kind !== 'root' && n.cost <= 160).reduce((s, n) => s + n.cost, 0)
  eq(inner, 3690, 'inner rings (t1-t3, twigs 1-2) keep their v3 prices')
  console.log('  nodes', nodes.length, 'full cost', total)
  console.log('  kinds', JSON.stringify(nodes.reduce((m, n) => (m[n.kind] = (m[n.kind] || 0) + 1, m), {})))
}

// ---------- 5. Tree logic ----------
{
  const { run } = load(undefined)
  const nodes = run('treeNodes')
  eq(run("treeState('root')"), 'owned', 'root owned')
  const first = nodes.find(n => n.links.includes('root')).id
  eq(run(`treeState('${first}')`), 'open', 'first ring open with 0 jade')
  eq(run(`treeBuy('${first}')`), false, 'cannot buy without jade')
  const far = nodes.find(n => n.kind === 'keystone').id
  run('account.jade=1e6')
  eq(run(`treeState('${far}')`), 'locked', 'keystone locked at start')
  eq(run(`treeBuy('${far}')`), false, 'cannot buy locked node')
  eq(run("treeBuy('root')"), false, 'cannot buy root')
  eq(run("treeBuy('nope')"), false, 'cannot buy unknown')
  eq(run("treeState('nope')"), 'locked', 'unknown node locked')
  // Buy everything in BFS order.
  const start = run('account.jade')
  let bought = 0, progress = true
  while (progress) {
    progress = false
    for (const n of run('treeNodes')) if (run(`treeState('${n.id}')`) === 'open' && run(`treeBuy('${n.id}')`)) { bought++; progress = true }
  }
  eq(bought, nodes.length - 1, 'bought every node')
  const total = nodes.reduce((s, n) => s + n.cost, 0)
  eq(run('treeSpent()'), total, 'treeSpent = full cost')
  eq(run('account.jade'), start - total, 'jade spent = full cost')
  const totals = run('treeTotals()')
  ok(Object.keys(totals).every(k => k in run('STATS')), 'totals keys in STATS')
  console.log('  full totals', JSON.stringify(totals))
  // Full tree survives a save/reload.
  const reloaded = load(JSON.stringify(run('account')))
  eq(reloaded.run('treeSpent()'), total, 'tree survives reload')
  const refund = run('treeRespec()')
  eq(refund, total, 'respec refunds exactly the jade spent')
  eq(run('account.jade'), start, 'jade restored after respec')
  eq(run('account.tree.length'), 0, 'tree empty after respec')
  eq(run('treeSpent()'), 0, 'nothing invested after respec')
  eq(run('treeRespec()'), 0, 'second respec refunds nothing')
}

// ---------- 6. buildHero ----------
const NUM_FIELDS = ['hero', 'stars', 'heroLevel', 'x', 'y', 'dx', 'dy', 'face', 'max', 'hp', 'armor', 'regen', 'lives', 'damage', 'dmgMul', 'haste', 'area', 'count', 'pierce', 'crit', 'critDmg', 'speed', 'dashCd', 'dashCharges', 'pickup', 'xpMul', 'jadeFind', 'luck', 'heroXpMul', 'rerolls', 'banishes', 'weaponSlots', 'passiveSlots', 'inscriptionSlots', 'startLevel', 'wardCd', 'enemyHp', 'sigStart']
function checkHero(p, label) {
  for (const k of NUM_FIELDS) ok(typeof p[k] === 'number' && Number.isFinite(p[k]), label + ' ' + k + ' finite (' + p[k] + ')')
  ok(Array.isArray(p.startWith), label + ' startWith array')
  ok(p.flags instanceof Set || (p.flags && p.flags.constructor && p.flags.constructor.name === 'Set'), label + ' flags Set')
  ok(p.uniques && p.uniques.constructor && p.uniques.constructor.name === 'Set', label + ' uniques Set')
  eq(p.hp, p.max, label + ' hp = max')
  ok(p.haste >= 1 && p.area >= 1, label + ' haste/area ≥1')
  ok(p.crit >= 0 && p.critDmg >= 1.5, label + ' crit sane')
  ok(p.dashCd > 0 && p.dashCharges >= 1, label + ' dash sane')
  ok(p.weaponSlots >= 3 && p.passiveSlots >= 4 && p.inscriptionSlots >= 2, label + ' slots')
  ok(Number.isInteger(p.count) && Number.isInteger(p.pierce) && Number.isInteger(p.lives) && Number.isInteger(p.rerolls), label + ' integer counts')
}
{
  const { run } = load(undefined)
  const fresh = run('heroes.map((h,i)=>i)').map(i => run(`buildHero(${i})`))
  fresh.forEach((p, i) => checkHero(p, 'fresh hero ' + i))
  eq(fresh[0].damage, 13, 'fresh damage 13'); eq(fresh[0].max, 100, 'fresh Lin Yue health 100')
  eq(fresh[1].max, 85, 'Mei Lan −15 health'); eq(fresh[2].max, 130, 'Shen Wu +30 health'); eq(fresh[3].max, 90, 'Gu Feng −10 health')
  ok(Math.abs(fresh[3].crit - .2) < 1e-9, 'Gu Feng +15% crit')
  ok(Math.abs(fresh[1].speed - 195 * 1.12) < 1e-9, 'Mei Lan faster')
  eq(fresh[0].count, 0, 'count bonus 0'); eq(fresh[0].pierce, 0, 'pierce bonus 0')
  eq(fresh[0].sigStart, 1, 'fresh sigStart 1'); eq(fresh[0].startWith.length, 0, 'fresh startWith empty')
  eq(fresh[0].enemyHp, 1, 'fresh enemyHp 1'); eq(fresh[0].wardCd, 0, 'fresh no ward'); eq(fresh[0].lives, 0, 'fresh no lives')
  console.log('  fresh power', fresh.map(p => run('power')(p)).join(' '))

  // Full tree, max levels and stars, full legendary gear, top rank.
  run('account.jade=1e7;account.fame=99999')
  let progress = true
  while (progress) { progress = false; for (const n of run('treeNodes')) if (run(`treeBuy('${n.id}')`)) progress = true }
  run(`for(let i=0;i<heroes.length;i++){Object.assign(account.heroes[i],{stars:5,level:50,recruited:true})}
    for(const s of slotIds){const it=makeItem(20,0,4,s);it.plus=10;storeItem(it);equip(it)}`)
  const full = run('heroes.map((h,i)=>i)').map(i => run(`buildHero(${i})`))
  full.forEach((p, i) => checkHero(p, 'full hero ' + i))
  // Weapon slots: 3, +1 from the keystone, +1 from the Grandmaster realm (the Jade Bell's bonus slot, added 18 December 2026).
  ok(full[0].weaponSlots === 5 && full[0].passiveSlots === 5 && full[0].inscriptionSlots === 3, 'keystone and Grandmaster slots applied')
  // The Grandmaster slot arrives exactly at the Grandmaster realm, not one Renown earlier.
  const gm = run('realms[5][0]')
  const slotsAt = f => run(`(()=>{const was=account.fame;account.fame=${f};const n=buildHero(0).weaponSlots;account.fame=was;return n})()`)
  eq(slotsAt(gm - 1), full[0].weaponSlots - 1, 'one Renown short of Grandmaster: no bonus weapon slot')
  eq(slotsAt(gm), full[0].weaponSlots, 'Grandmaster: bonus weapon slot')
  ok(full[0].dashCharges === 2, 'keystone dash charge'); ok(full[0].enemyHp > 1, 'trade-off raises enemy health')
  ok(full[0].lives >= 2, 'lives from stars/tree'); ok(full[0].startLevel >= 2, 'start levels')
  eq(full[0].sigStart, 3, 'rank Master + ★2 sigStart 3'); eq(full[0].startWith[0], 'bell', 'Grandmaster bell')
  ok(full[2].flags.has('staffHeal') && full[1].flags.has('fanReturn') && full[3].flags.has('ghost'), 'L25 flags')
  ok(full[0].pierce >= 2 && full[0].count >= 2, 'Lin Yue talents add pierce/count')
  eq(full[0].mods.map(m => m.source).join(), 'talent:Wind Blade,talent:Swift Wind,talent:Sword Heart', 'talents are recorded as modifiers (stats.js)')
  eq(run(`(()=>{const h=account.heroes[2],was=h.shards;h.shards=9999;const r=[canRecruit(2),recruit(2),h.shards];h.shards=was;return r.join()})()`), 'false,false,9999', 'Shen Wu joins with rank: shards cannot recruit him')
  eq(run('statTrace')(full[0], 'dashCd').map(m => m.op + m.value).join(), '*0.8', 'statTrace finds what changed a stat')
  eq(run('statApply')({ a: 2, flags: new Set(), mods: [] }, [['a', '+', 3], ['a', '*', 2], ['a', 'max', 11], ['b', '=', 4], ['c', 'copy', 'a'], ['flags', 'flag', 'x']], 'test').c, 11, 'statApply runs its list in order')
  const pw = full.map(p => run('power')(p))
  console.log('  full power', pw.join(' '))
  ok(pw.every((x, i) => x > run('power')(fresh[i])), 'full power > fresh power')
  // PT-2: Jade find capped at +60%; PT-1: Wind Step never recharges faster than its 0.32s i-frames.
  ok(full.every(p => p.jadeFind <= .6 + 1e-9), 'jade find capped at 60%')
  ok(full.every(p => p.dashCd >= .4 - 1e-9), 'Wind Step cooldown floor 0.4s')
  const show = full[0]
  console.log('  full Lin Yue', JSON.stringify(Object.fromEntries(NUM_FIELDS.map(k => [k, +show[k].toFixed(3)]))))
}

// ---------- 7. fmtStat ----------
{
  const { run } = load(undefined)
  const keys = Object.keys(run('STATS'))
  for (const k of keys) for (const v of [1, 2, 12.5, -3, 0.5, 0, NaN, undefined]) {
    let s
    try { s = run('fmtStat')(k, v) } catch (e) { ok(false, 'fmtStat threw ' + k); continue }
    ok(typeof s === 'string' && s.length > 2 && !/undefined|NaN/.test(s), 'fmtStat ' + k + ' ' + v + ' → ' + s)
  }
  console.log('  samples:', keys.map(k => run('fmtStat')(k, k === 'ward' ? 20 : 2)).join(' | '))
}

// ---------- 8. Gear, salvage, store, enhance ----------
{
  const { run } = load(undefined)
  run('account.jade=1000;account.stones=1000')
  const it = run('const _it=makeItem(3,0,2,"charm");_it')
  eq(it.slot, 'charm', 'makeItem slot'); ok(it.rarity >= 2, 'makeItem min rarity')
  ok(it.affixes.every(a => run('STATS')[a[0]].roll), 'affixes only from gear stats')
  eq(run('storeItem(_it)'), true, 'store ok'); eq(run('_it.fresh'), true, 'storeItem sets fresh')
  run('_it.locked=true')
  eq(run('salvage(_it)'), 0, 'salvage refuses locked'); eq(run('account.bag.length'), 1, 'locked stays in bag')
  run('_it.locked=false')
  eq(run('equip(_it)'), true, 'equip'); eq(run('salvage(_it)'), 0, 'salvage refuses equipped')
  eq(run('equip(_it)'), false, 'unequip toggles')
  eq(run('enhance(_it)'), true, 'enhance'); eq(run('_it.plus'), 1, 'plus 1')
  const val = run('salvageValue(_it)')
  eq(run('salvage(_it)'), val, 'salvage pays value'); eq(run('account.bag.length'), 0, 'salvaged removed')
  // Full bag salvages new items.
  run('for(let i=0;i<bagCap;i++)account.bag.push(makeItem(1))')
  const stones = run('account.stones')
  eq(run('storeItem(makeItem(1))'), false, 'full bag refuses'); ok(run('account.stones') > stones, 'full bag salvages')
  // ui-5: a salvaged item is not marked fresh (only items that reach the bag are).
  eq(run('const _sv=makeItem(1);storeItem(_sv);!!_sv.fresh'), false, 'salvaged item not marked fresh')
  // PT-2: gear growth flattened — tiers 1-3 and +0..+3 keep (or nearly keep) their old values,
  // a Tier 16 Legendary +10 charm grants about +56% damage instead of +156%.
  const dmgOf = (t, r, p) => run(`itemStats({slot:'charm',rarity:${r},tier:${t},plus:${p},affixes:[]}).dmg`)
  ok(Math.abs(dmgOf(1, 0, 0) - 8) < 1e-9 && Math.abs(dmgOf(1, 4, 3) - 31.2) < 1e-9, 'tier-1 gear and +1..+3 unchanged')
  const top = dmgOf(16, 4, 10)
  ok(top > 45 && top < 65, 'T16 Legendary +10 charm damage ' + top.toFixed(1))
  // Rarity distribution sanity.
  const counts = [0, 0, 0, 0, 0]
  for (let i = 0; i < 20000; i++) counts[run('rollRarity(0)')]++
  console.log('  rarity @luck0', counts.join(' '))
}

// ---------- 9. Heroes, bounties, manuals ----------
{
  const { run } = load(undefined)
  eq(run('isUnlocked(0)&&isUnlocked(1)'), true, 'first two heroes unlocked'); eq(run('isUnlocked(2)'), false, 'Shen Wu locked')
  eq(run('stageUnlocked(0)'), true, 'stage 0 open'); eq(run('stageUnlocked(1)'), false, 'stage 1 locked')
  run('account.fame=225'); eq(run('stageUnlocked(1)'), true, 'Adept opens stage 1'); eq(run('stageUnlocked(2)'), false, 'stage 2 locked at Adept')
  run('account.fame=2500;account.peril[2]=0'); eq(run('stageUnlocked(3)'), false, 'stage 3 needs the Moon Shrine master too')
  run('account.peril[2]=1'); eq(run('stageUnlocked(3)'), true, 'Master + Abbess defeated opens stage 3'); eq(run('stageUnlocked(4)'), false, 'stage 4 locked at Master')
  run('account.fame=7000;account.peril[3]=1;account.peril[4]=0'); eq(run('stageUnlocked(4)'), true, 'Grandmaster + Wan opens stage 4'); eq(run('stageUnlocked(5)'), false, 'stage 5 needs the Frostbell master')
  run('account.peril=[0,0,1,0,0,0];account.fame=225')
  eq(run('gainHeroXp(0,1000)'), run('(()=>{let l=1,x=1000,n=0;while(l<10&&x>=xpNeed(l)){x-=xpNeed(l);l++;n++}return n})()'), 'gainHeroXp levels')
  ok(run('account.heroes[0].level') <= 10, 'level capped at stars*10')
  run('account.heroes[3].shards=20'); eq(run('recruit(3)'), true, 'recruit Gu Feng'); eq(run('isUnlocked(3)'), true, 'Gu Feng unlocked')
  // Wave-7 heroes (4..6): recruited with shards in roster order; shards favour the first one still locked.
  if (run('heroes.length') > 4) {
    eq(run('isUnlocked(4)'), false, 'Su Wanqing locked'); eq(run('recruit(4)'), false, 'Su Wanqing needs shards')
    const favoured = run('const n={};for(let k=0;k<400;k++){const h=randomShardHero();n[h]=(n[h]||0)+1};n')
    ok(favoured[4] > 150, 'shards favour Su Wanqing once Gu Feng is recruited ' + JSON.stringify(favoured))
    run('account.heroes[4].shards=15'); eq(run('recruit(4)'), true, 'recruit Su Wanqing'); eq(run('isUnlocked(4)'), true, 'Su Wanqing unlocked')
    eq(run('buildHero(4).max'), 100, 'Su Wanqing health 100'); eq(run('buildHero(6).max'), 120, 'Yan Zhaoxue +20 health')
    ok(Math.abs(run('buildHero(5).speed') - 195 * 1.05) < 1e-9, 'Lu Mo 5% faster')
  }
  run('account.heroes[0].shards=10;account.jade=50'); eq(run('ascend(0)'), true, 'ascend'); eq(run('account.heroes[0].stars'), 2, 'two stars')
  const d = run('daily()')
  eq(d.list.length, 3, 'three bounties'); ok(new Set(d.list.map(b => b.type)).size === 3, 'distinct bounty types')
  for (const t of ['events', 'awakens', 'unions']) ok(run('bountyTypes').some(b => b.id === t), 'bounty type ' + t)
  for (const b of run('bountyTypes')) ok(typeof b.text(b.goals[0]) === 'string', 'bounty text ' + b.id)
  run('for(const b of daily().list)track(b.type,b.goal*2)')
  for (let i = 0; i < 3; i++) ok(run(`claimBounty(daily().list[${i}])`) !== null, 'claim bounty ' + i)
  eq(run('claimBounty(daily().list[0])'), null, 'cannot claim twice')
  const bonus = run('claimBonus()'); ok(bonus && bonus.item.rarity >= 3, 'bonus epic item'); eq(run('claimBonus()'), null, 'bonus once')
  eq(run('bountyReward.jade'), 60, 'bountyReward in data.js')
  // Manuals
  run("account.pages={iron:1}")
  eq(run("nextPage()"), 'iron', 'started manual finished first')
  run("account.pages={iron:3,lotus:3,knives:3,palm:3,eye:3,shield:3}")
  eq(run("nextPage()"), null, 'all manuals done'); eq(run("learned('eye')"), true, 'learned')
  run("markSeen('awk:sword')"); eq(run("account.seen['awk:sword']"), true, 'markSeen')
}

// ---------- 10. Removed v2 names ----------
{
  const { run } = load(undefined)
  for (const n of ['arts', 'evolutions', 'paths']) eq(run(`typeof ${n}`), 'undefined', n + ' removed from data.js')
}

console.log(failures ? `\n${failures} FAILED, ${passes} passed` : `\nALL ${passes} CHECKS PASSED`)
process.exit(failures ? 1 : 0)
