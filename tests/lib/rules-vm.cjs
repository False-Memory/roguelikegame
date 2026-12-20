'use strict'
// The game's rules in a Node vm context, with no page. For the port's tools: the table exporter first.
//
//   const rules = require('../lib/rules-vm.cjs').load()         // or load({ dir, names: true, seed, date, view })
//   rules.pageLoad()                                            // what the page does once every script has run
//   rules.get('heroes')      rules.run('runTuneReset()')      rules.order      rules.files['game.js'].src
//
// load() runs the scripts that hold rules, in the order index.html loads them. It finds each script by its file name
// (findIn in paths.cjs), so it works with the scripts in the game folder itself and with the scripts sorted into
// folders under src/. The page is replaced by the stand-ins that tests/parity/rec.cjs uses for the recorded fights.
// rec.cjs keeps its own copy of them: the recorded fights must not change when this file does.
//
// Two things differ from rec.cjs, and neither changes what a fight does (measured: the 42 recorded fights are the
// same with the page-load step run):
//   1. What the rules hand to the page is kept instead of dropped: the handlers stored on hallActs, hudActions and
//      hudGrace (rules.page.sets) and every listener added to the page (rules.page.listeners).
//   2. A global addEventListener exists, as on the page, so arts.js registers its page-load step. rec.cjs has none,
//      so its fights run without the four listeners that step connects. pageLoad() runs the step.
const fs = require('fs'), vm = require('vm'), path = require('path')
const { GAME, findIn } = require('./paths.cjs')

// What every script that index.html loads is to the port. A script that is not listed stops load(), so a new script
// cannot join the game without somebody saying whether it holds rules. Every r3*.js is the 3D view.
const KINDS = {
  rule: ['land.js', 'peaks.js', 'data.js', 'tree.js', 'meta.js', 'arts.js', 'artsx0.js', 'artsx1.js', 'artsx2.js', 'artsx3.js',
    'artsx4.js', 'game.js', 'ranks.js', 'terrain.js', 'vows.js', 'ascent.js'],
  view: ['figures.js'],
  page: ['hud.js', 'hall.js'],
  sound: ['sound.js', 'music.js'],
  save: ['saves.js', 'cloud.js'],
  dev: ['autododge.js'],          // developer-only steering: the fight calls it only when it is loaded, and here it is not
  vendor: ['three.min.js', 'GLTFLoader.js'],
}
const kindOfScript = name => Object.keys(KINDS).find(k => KINDS[k].includes(name)) || (/^r3[\w-]*\.js$/.test(name) ? 'view' : null)

// Every script of the page, in page order: [{ name, kind }]
function scripts(dir = GAME) {
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
  const out = []
  for (const m of html.matchAll(/<script\b([^>]*)>/gi)) {
    const src = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1])
    if (!src) throw new Error('rules-vm.cjs: index.html holds a script with code inside it instead of a file. Nothing says whether that code holds rules.')
    const name = path.posix.basename((src[1] !== undefined ? src[1] : src[2]).split(/[?#]/)[0])
    const kind = kindOfScript(name)
    if (!kind) throw new Error(`rules-vm.cjs: index.html loads ${name}, which is not listed in KINDS (tests/lib/rules-vm.cjs). Add it there: "rule" if it holds game rules, otherwise what it is.`)
    if (out.some(s => s.name === name)) throw new Error(`rules-vm.cjs: index.html loads ${name} twice`)
    out.push({ name, kind })
  }
  const missing = KINDS.rule.filter(n => !out.some(s => s.name === n))
  if (missing.length) throw new Error('rules-vm.cjs: index.html no longer loads ' + missing.join(', ') + ' (listed as rule files in KINDS)')
  return out
}

const STUBS = 'hudReset hallShow hallHide hudStart hudPause hudClose hud announce toast vista leaves court sprite fighter r3End hudEmit hudFlash'.split(' ')

// opts: dir    the game folder (default: this repository's game)
//       names  true: also say which file declared which top-level name (rules.names); needs Node's inspector
//       seed   seed of Math.random inside the rules (mulberry32, default 1); rules.draws() counts the draws
//       date   what the rules read as today, in ms (default 17 December 2026 12:00 UTC, as in rec.cjs)
//       view   { w, h } of the stand-in page (default 1280 x 720, as in rec.cjs)
function load(opts = {}) {
  const dir = path.resolve(opts.dir || GAME)
  const order = scripts(dir).filter(s => s.kind === 'rule').map(s => s.name)
  const FIXED = opts.date === undefined ? Date.UTC(2026, 11, 17, 12, 0, 0) : opts.date
  const view = opts.view || { w: 1280, h: 720 }
  const nums = { width: view.w, height: view.h, clientWidth: view.w, clientHeight: view.h, length: 0, complete: false, naturalWidth: 0, matches: false, open: false }
  let rs = (opts.seed === undefined ? 1 : opts.seed) >>> 0, draws = 0, current = ''
  const rnd = () => { draws++; rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  const SimMath = Object.create(null); for (const k of Object.getOwnPropertyNames(Math)) SimMath[k] = Math[k]
  SimMath.random = rnd
  class FixedDate extends Date { constructor(...a) { a.length ? super(...a) : super(FIXED) } static now() { return FIXED } }
  const store = new Map(), errors = [], page = { sets: [], listeners: [] }, things = new WeakSet()
  const rules = { dir, order, files: {}, names: null, store, errors, page, now: 0, choices: [], results: null }
  // One value that answers every question the page could be asked, so that page code inside the rules runs to its end.
  // keep: what the rules store on it is kept in page.sets (the handlers of hallActs and hudActions).
  function pageThing(name, keep) {
    const prox = new Proxy(function () {}, {
      get(t, k) {
        if (k === Symbol.toPrimitive) return () => 0
        if (k === Symbol.iterator) return function* () {}
        if (typeof k === 'symbol' || k === 'then') return undefined
        if (k in nums) return nums[k]
        if (k === 'addEventListener') return (type, fn) => { page.listeners.push({ on: name, type: String(type), fn, file: current }); return prox }
        return prox
      },
      set(t, k, v) { if (keep && typeof k === 'string') page.sets.push({ on: name, key: k, value: v, file: current }); return true },
      apply() { return prox }, construct() { return prox },
    })
    things.add(prox)
    return prox
  }
  rules.isPageThing = v => (typeof v === 'function' || typeof v === 'object') && v !== null && things.has(v)
  const ctx = {
    console: { log() {}, warn() {}, info() {}, error: (...a) => errors.push(a.map(String).join(' ').slice(0, 200)) },
    Math: SimMath, JSON, Date: FixedDate, Set, Map, WeakSet, WeakMap, Object, Array, Number, String, Symbol, Error, Float64Array, Float32Array,
    Uint8Array, Uint16Array, Int32Array, Promise, Proxy, Reflect, parseInt, parseFloat, isFinite, isNaN, Infinity, NaN, structuredClone,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    performance: { now: () => rules.now }, requestAnimationFrame: () => 0, devicePixelRatio: 1,
    document: pageThing('document'), window: pageThing('window'), navigator: pageThing('navigator'), location: pageThing('location'),
    addEventListener: (type, fn) => { page.listeners.push({ on: 'window', type: String(type), fn, file: current }) },
    ResizeObserver: class { observe() {} }, Image: function () { return pageThing('image') },
    __choice: o => rules.choices.push(o), __results: r => { rules.results = r }, __page: n => pageThing(n, true),
  }
  // The inspector is the one exact way to list the names a script declares with let, const or class: they are not
  // properties of the context. var and function names are. It answers before post() returns.
  let session = null, lexical = () => []
  if (opts.names) {
    const inspector = require('node:inspector')
    session = new inspector.Session(); session.connect()
    const made = []
    session.on('Runtime.executionContextCreated', m => made.push(m.params.context))
    session.post('Runtime.enable')
    vm.createContext(ctx, { name: 'sworn-rules' })
    const found = made.filter(c => c.name === 'sworn-rules').pop()
    if (!found) { session.disconnect(); throw new Error('rules-vm.cjs: the inspector did not report the rules context, so the declared names cannot be listed') }
    lexical = () => {
      let names = null, err = null
      session.post('Runtime.globalLexicalScopeNames', { executionContextId: found.id }, (e, r) => { err = e; names = r && r.names })
      if (!names) throw new Error('rules-vm.cjs: the inspector did not list the declared names' + (err ? ': ' + err.message : ''))
      return names
    }
  } else vm.createContext(ctx)
  const run = code => vm.runInContext(code, ctx)
  rules.ctx = ctx; rules.run = run; rules.get = run; rules.draws = () => draws
  rules.close = () => { if (session) { session.disconnect(); session = null } }
  // The page's load event: the listeners the rules added to the window run in the order they were added.
  rules.pageLoad = (which = () => true) => { for (const l of page.listeners.slice()) if (l.on === 'window' && l.type === 'load' && which(l)) l.fn() }
  try {
    current = 'stubs.js'
    vm.runInContext(STUBS.map(n => `var ${n}=()=>document;`).join('\n') +
      '\nvar avatar=()=>"<svg data-stub=1></svg>";var hudChoices=o=>__choice(o);var hallActs=__page("hallActs"),hudActions=__page("hudActions"),hudGrace=__page("hudGrace");var hudResults=r=>__results(r);var modal=document.querySelector("#modal");' +
      'var hallExt={pages:[],court:[],hero:[],records:[]};var hudExt={chips:[],pause:[],results:[],settings:[]};', ctx, { filename: 'stubs.js' })
    const seenLex = new Set(lexical()), before = new Map(Object.getOwnPropertyNames(ctx).map(n => [n, ctx[n]]))
    if (opts.names) rules.names = {}
    for (const name of order) {
      const file = findIn(dir, name)
      const src = fs.readFileSync(file, 'utf8')
      rules.files[name] = { path: file, src }
      current = name
      vm.runInContext(src, ctx, { filename: name })
      if (!opts.names) continue
      // how: "const" cannot be given another value; "let" (let or class) and "var" (var or function) can.
      const list = []
      for (const n of lexical()) if (!seenLex.has(n)) {
        seenLex.add(n)
        let how = 'let'
        try { run(n + '=' + n) } catch (e) { how = 'const' }
        list.push({ name: n, how })
      }
      // A name that was a stand-in before and holds something else now was declared again by this file
      // (court, vista and leaves: land.js and peaks.js declare what the page files also use).
      for (const n of Object.getOwnPropertyNames(ctx)) if (!before.has(n) || before.get(n) !== ctx[n]) {
        const again = before.has(n)
        before.set(n, ctx[n])
        if (again && !new RegExp('(^|[^\\w$.])(var|function)\\s+' + n.replace(/\$/g, '\\$') + '\\b').test(src)) continue
        list.push({ name: n, how: 'var' })
      }
      rules.names[name] = list
    }
    current = ''
  } catch (e) { rules.close(); throw e }
  return rules
}

module.exports = { load, scripts, KINDS }
