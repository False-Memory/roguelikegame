'use strict'
// Loads the JavaScript game's account code in a Node vm, as the game page holds it after loading: stats.js, data.js,
// tree.js, meta.js, the feature files that own a saved field (arts.js and artsx0-4.js: arsenal, ranks.js: renown,
// vows.js, ascent.js) and the `sav` cleaner of saves.js (only its metaExt statement: the rest of saves.js is page code).
// and game.js's runTune. localStorage is empty, so the live account is a fresh one; Math.random is seeded.
// Used by tests/godot/ref/account_data.cjs (the content JSON) and tests/godot/expect/account.cjs (reference outputs).
//
// The port's own account rules are then put in, so that the JavaScript code answers for the port's account:
//   - the Meridian Chart is the port's (godot/data/account/chart.json, written by tools/chart/make_chart.cjs): treeNodes
//     and treeIndex are filled with its points, so treeState, treeBuy, treeTotals, buildHero and the rest use it;
//   - the save version is PORT_V (2), one above the JavaScript game's metaV (1): metaUp runs the game's metaSteps and
//     then PORT_STEPS, the port's own steps, then OLD_CHART: a save without the port's chartRefund field (any
//     JavaScript save, whatever its version) has the Jade of every point of the old chart refunded at the frozen old
//     prices (godot/data/account/chart_v1.json) and its chart emptied (SaveClean.old_chart is its GDScript twin);
//     metaFresh writes chartRefund: 0;
//   - the Renown ranks give unlocks only (the owner, 20 December 2026): every stat bonus a rank gave (its hero stat
//     changes, its run tunes, the ward from rank 15, the Jade Bell and its slot from rank 6, the signature art's
//     level from rank 5, Sect Elder's +10% Jade from rank 7, and the Ascent perks restHeal, fallKeep and ascLife) is
//     a rare point of the chart instead (tools/chart/make_chart.cjs RANK_POINTS), and the unlocks that stay on the
//     ranks come earlier (PORT_PERKS). No unlock comes later than it did, so no account loses one and no save step
//     is needed. rankTable, realms' reward texts and vowSetRank are rewritten to say so; buildHero, rankPerk and the
//     ranks' 'prestart' and 'start' listeners read the chart instead of the rank; __portPrestart() is the new
//     'prestart' (the bank suite calls it), and a run's `elder` is always false.
//
//   const game = require('./account_ref.cjs').load(root)   // root: a JavaScript checkout (default: this repository)
//   game.run('metaRestore(JSON.parse(text))')
const vm = require('vm'), fs = require('fs'), path = require('path')

const FILES = ['src/shared/stats.js', 'src/shared/data.js', 'src/account/tree.js', 'src/account/meta.js',
  'src/weapons/arts.js', 'src/weapons/artsx0.js', 'src/weapons/artsx1.js', 'src/weapons/artsx2.js',
  'src/weapons/artsx3.js', 'src/weapons/artsx4.js', 'src/account/ranks.js', 'src/fight/vows.js', 'src/fight/ascent.js']

function load(rootIn) {
  const root = path.resolve(rootIn || path.join(__dirname, '../../..'))
  let s = 1
  const M = Object.create(Math)
  M.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 }
  const bag = () => new Proxy({}, { get: (t, k) => k in t ? t[k] : (t[k] = []) })
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error() {} }, Math: M, JSON, Date, Set, Map, Object, Array, Number, String, Symbol,
    Error, Proxy, Reflect, Infinity, NaN, setTimeout() {}, clearTimeout() {}, addEventListener() {},
    document: { querySelector: () => null, getElementById: () => null, addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    hudExt: bag(), hallExt: bag(), hallActs: {}, hudActions: {}, hudGrace: {}, chosen: 0,
  })
  ctx.window = ctx
  // game.js gameOn: the listeners are kept with the file that bound them, so a test can call one file's
  // (__on: [{name, file, fn}], in the order bound).
  ctx.__on = []
  ctx.gameOn = (name, fn) => { ctx.__on.push({ name, file: ctx.__file, fn }) }
  for (const f of FILES) {
    ctx.__file = f
    vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f })
  }
  ctx.__file = ''
  // saves.js's cleaner for `sav`: the one statement, taken from the file as it is.
  const saves = fs.readFileSync(path.join(root, 'src/account/saves.js'), 'utf8')
  const m = /^metaExt\('sav',[\s\S]*?\n(?=\/\/)/m.exec(saves)
  if (!m) throw new Error("account_ref: metaExt('sav', ...) not found in saves.js")
  vm.runInContext(m[0], ctx, { filename: 'saves.js (sav cleaner)' })
  // game.js's run tunes (ranks.js's run() changes them): the one statement, taken from the file as it is.
  const game = fs.readFileSync(path.join(root, 'src/fight/game.js'), 'utf8')
  const t = /^const runTune=\{[\s\S]*?\}\n/m.exec(game)
  if (!t) throw new Error('account_ref: runTune not found in game.js')
  vm.runInContext(t[0] + 'function runTuneReset(){for(const k in runTune)runTune[k]=1}', ctx, { filename: 'game.js (runTune)' })
  const run = code => vm.runInContext(code, ctx)
  port(ctx, run)
  if (run("metaExts.map(x=>x.key).join()") !== 'arsenal,renown,vows,ascent,sav') throw new Error('account_ref: cleaners are ' + run("metaExts.map(x=>x.key).join()"))
  return { run, ctx, root }
}
// The port's save version and its steps after the JavaScript game's (see the head of this file). Frozen once shipped.
const PORT_V = 2
const PORT_STEPS = `({
 // 1->2: the Meridian Chart was redrawn. The old chart's points are refunded by __oldChart after the steps, for a
 // save of any version (SaveClean.old_chart).
 1:o=>{}
})`

// SaveClean.old_chart: a save without chartRefund holds the old chart's points: each refunded at its old price, the
// list emptied, the Jade to jade and refund, and chartRefund written (the Jade given back; 0 with no points).
const OLD_CHART = `o=>{
  if(typeof o.chartRefund==='number'&&isFinite(o.chartRefund))return
  let jade=0
  if(Array.isArray(o.tree)&&o.tree.length){
   for(const id of new Set(o.tree.filter(id=>typeof id==='string')))if(Object.hasOwn(__oldCost,id))jade+=__oldCost[id]
   o.tree=[]
   if(jade>0){o.jade=metaInt(o.jade)+jade;o.refund=metaInt(o.refund)+jade}
  }
  o.chartRefund=jade
 }`

function port(ctx, run) {
  const data = path.join(__dirname, '..', '..', '..', 'godot', 'data', 'account')
  if (run('metaV') !== PORT_V - 1) throw new Error('account_ref: the JavaScript game reads save version ' + run('metaV') +
    '; the port\'s own steps start at version ' + (PORT_V - 1) + ' and must be renumbered')
  const old = JSON.parse(fs.readFileSync(path.join(data, 'chart_v1.json'), 'utf8'))
  ctx.__oldCost = Object.fromEntries(old.nodes.map(n => [n.id, n.cost]))
  ctx.__chart = JSON.parse(fs.readFileSync(path.join(data, 'chart.json'), 'utf8'))
  run('treeNodes.length=0;treeNodes.push(...__chart.nodes);treeIndex.clear();for(const n of treeNodes)treeIndex.set(n.id,n)')
  run(`var __portV=${PORT_V},__portSteps=${PORT_STEPS},__oldChart=${OLD_CHART},__fresh=metaFresh;metaFresh=function(){return Object.assign(__fresh(),{chartRefund:0})};metaUp=function(old){const o=Object.assign({v:0},old)
   for(let n=metaVer(o);n<__portV;n++)(n<metaV?metaSteps[n]:__portSteps[n])(o)
   __oldChart(o)
   o.v=Math.max(__portV,metaVer(old));return o}`)
  portRanks(ctx, run)
}

// The unlocks each rank gives (by rank index; rank number = index + 1), replacing ranks.js's perks. Only earlier or
// at the same rank as in the JavaScript game: Ascent 8->5, Vows 9->6, a second set 11->7, four gifts 16->8, a third
// set 14->9, the Ascent's first gift 21->10, a fourth set 17->11, 24 points 20->16, 30 points 23->20.
const PORT_PERKS = {
 4: { ascent: true },
 5: { vows: true, vowSets: 1, vowCap: 8 },
 6: { vowSets: 2, vowCap: 12 },
 7: { gifts: 4 },
 8: { vowSets: 3, vowCap: 16 },
 9: { startGift: true },
 10: { vowSets: 4, vowCap: 20 },
 15: { vowCap: 24 },
 19: { vowCap: 30 },
}
// The rank that opens each vow set (vowSetRank, rank numbers): from PORT_PERKS.
const PORT_SET_RANK = [0, 6, 7, 9, 11]
// What each rank says it gives (realms' third column), by rank index.
const PORT_REWARDS = [
 'Bamboo Court and two wanderers', 'Shen Wu and his Sun Staff', 'Ember Pass · faster enemies, +25% Jade',
 'Moon Shrine · tougher enemies, +50% Jade', 'Reedmist Ferry · the Ascent opens',
 'Frostbell Monastery · Vows open · one set, 8 points', 'Jade Gate Frontier · a second vow set · 12 points',
 'Four gifts at every Ascent rest', 'A third vow set · 16 points',
 'The Ascent begins with a gift · once: 300 Spirit Stones', 'A fourth vow set · 20 points',
 'Once: 10 shards for every recruited hero', 'Once: 2,500 Jade', 'A new title', 'Once: an Epic item',
 'Vow limit 24 points', 'A new title', 'Once: 15 shards for every recruited hero', 'A new title', 'Vow limit 30 points',
 'A new title', 'Once: 600 Spirit Stones', 'A new title', 'Once: a Legendary item', 'A new title', 'A new title',
 'Once: 5,000 Jade', 'A new title', 'Once: 40 shards for every recruited hero and a Legendary item',
 'Gold title · Echoes begin',
]
// The chart's stats that do what the ranks did (account.json "ranks" "chart"): the rank perks a chart stat adds to
// (a number: default + stat / 100; true or false: default or stat > 0), the run tunes a chart stat raises
// (tune *= 1 + stat / 100), the stat that starts a run under a ward, and the two the built hero reads.
const PORT_CHART = { perks: ['restHeal', 'fallKeep', 'ascLife'],
  tunes: { runJade: 'jade', runFame: 'fame', runHeroXp: 'heroXp', runLoot: 'loot' }, ward: 'wardStart',
  sig: 'sigStart', bell: 'bell' }
// The words for those stats (added to STATS, after every stat a gear roll can have, so no roll changes).
const PORT_STATS = {
  sigStart: { name: 'Signature art level at the start', plural: 'Signature art levels at the start' },
  bell: { name: 'Jade Bell at the start' }, wardStart: { name: 'Qi ward at the start' },
  runJade: { name: 'Jade from every run', pct: true }, runFame: { name: 'Renown from every run', pct: true },
  runHeroXp: { name: 'Hero experience from every run', pct: true }, runLoot: { name: 'Loot chance', pct: true },
  restHeal: { name: 'Ascent rest healing', pct: true }, fallKeep: { name: 'Purse kept after an Ascent fall', pct: true },
  ascLife: { name: 'Revive at the first Ascent rest' },
}

function portRanks(ctx, run) {
  if (run('realms.length') !== PORT_REWARDS.length) throw new Error('account_ref: realms has ' + run('realms.length') + ' ranks; PORT_REWARDS has ' + PORT_REWARDS.length)
  // A rank unlock the port gives later than the JavaScript game would take it from an account: refuse.
  const js = JSON.parse(run('JSON.stringify(Object.fromEntries(Object.entries(rankTable).filter(e=>e[1].perk).map(e=>[e[0],e[1].perk])))'))
  const at = (perks, key, val) => Math.min(...Object.entries(perks).filter(([, p]) => p[key] !== undefined && (val === undefined || p[key] >= val)).map(([k]) => +k))
  for (const [k, p] of Object.entries(js)) for (const [key, val] of Object.entries(p)) {
    if (PORT_CHART.perks.includes(key)) continue
    const v = typeof val === 'number' ? val : undefined
    if (!(at(PORT_PERKS, key, v) <= +k)) throw new Error('account_ref: the port opens ' + key + ' ' + val + ' later than rank ' + (+k + 1))
  }
  ctx.__portPerks = PORT_PERKS
  ctx.__portRewards = PORT_REWARDS
  ctx.__portChart = PORT_CHART
  ctx.__portStats = PORT_STATS
  run(`for(const k of Object.keys(rankTable)){const o=rankTable[k].once;delete rankTable[k];if(o)rankTable[k]={once:o}}
   for(const [k,perk] of Object.entries(__portPerks))rankTable[k]=Object.assign(rankTable[k]||{},{perk})
   realms.forEach((r,k)=>{r[2]=__portRewards[k]})
   vowSetRank.splice(0,vowSetRank.length,...${JSON.stringify(PORT_SET_RANK)})
   for(const [k,s] of Object.entries(__portStats))if(!Object.hasOwn(STATS,k))STATS[k]=s
   var __portWhole=k=>Math.max(0,Math.round(treeTotals()[k]||0))
   var __portBuild=buildHero
   buildHero=function(i){
    const rank=rankIndex
    rankIndex=()=>-1
    let p
    try{p=__portBuild(i)}finally{rankIndex=rank}
    p.sigStart+=__portWhole(__portChart.sig)
    if(__portWhole(__portChart.bell)>0)p.startWith=['bell']
    return p
   }
   var __portPerk=rankPerk
   rankPerk=function(key){
    const v=__portPerk(key)
    if(!__portChart.perks.includes(key))return v
    const t=treeTotals()[key]||0
    return typeof rankDefaults[key]==='boolean'?(!!v||t>0):v+t/100
   }
   function __portPrestart(){
    rankUi.start=rankIndex()
    const t=treeTotals()
    for(const [k,key] of Object.entries(__portChart.tunes))if(t[k])runTune[key]*=1+t[k]/100
   }
   function __portStart(){if(__portWhole(__portChart.ward)>0)p.ward=true}`)
  // The ranks' own 'prestart' and 'start' listeners become the port's.
  for (const e of ctx.__on) if (e.file === 'src/account/ranks.js') {
    if (e.name === 'prestart') e.fn = ctx.__portPrestart
    else if (e.name === 'start') e.fn = ctx.__portStart
  }
}

module.exports = { load, PORT_V, PORT_CHART }
