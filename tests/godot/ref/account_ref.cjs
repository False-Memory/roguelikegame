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
//     then PORT_STEPS, the port's own steps. Step 1->2 refunds the Jade of every point of an old chart at the frozen
//     old prices (godot/data/account/chart_v1.json) and empties it (SaveClean._step 1 is its GDScript twin).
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
 // 1->2: the Meridian Chart was redrawn (232 smaller points): every point of the old chart is refunded at its old
 // price and the chart is emptied. A save with no points keeps its Jade and its (empty) list.
 1:o=>{
  if(!Array.isArray(o.tree)||!o.tree.length)return
  let jade=0
  for(const id of new Set(o.tree.filter(id=>typeof id==='string')))if(Object.hasOwn(__oldCost,id))jade+=__oldCost[id]
  o.tree=[]
  if(jade>0){o.jade=metaInt(o.jade)+jade;o.refund=metaInt(o.refund)+jade}
 }
})`

function port(ctx, run) {
  const data = path.join(__dirname, '..', '..', '..', 'godot', 'data', 'account')
  if (run('metaV') !== PORT_V - 1) throw new Error('account_ref: the JavaScript game reads save version ' + run('metaV') +
    '; the port\'s own steps start at version ' + (PORT_V - 1) + ' and must be renumbered')
  const old = JSON.parse(fs.readFileSync(path.join(data, 'chart_v1.json'), 'utf8'))
  ctx.__oldCost = Object.fromEntries(old.nodes.map(n => [n.id, n.cost]))
  ctx.__chart = JSON.parse(fs.readFileSync(path.join(data, 'chart.json'), 'utf8'))
  run('treeNodes.length=0;treeNodes.push(...__chart.nodes);treeIndex.clear();for(const n of treeNodes)treeIndex.set(n.id,n)')
  run(`var __portV=${PORT_V},__portSteps=${PORT_STEPS};metaUp=function(old){const o=Object.assign({v:0},old)
   for(let n=metaVer(o);n<__portV;n++)(n<metaV?metaSteps[n]:__portSteps[n])(o)
   o.v=Math.max(__portV,metaVer(old));return o}`)
}

module.exports = { load, PORT_V }
