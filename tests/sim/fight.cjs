// Runs Mistbound's fight in plain Node (no browser page), with the fewest stand-ins.
// Usage: node fight.cjs [--seed N] [--secs 600] [--hero 0] [--stage 0] [--peril 0] [--out file.json] [--game DIR]
//        [--record] (log every touch of a page stand-in) [--snap 30,60] (snap.cjs at those seconds) [--god] [--fill]
//        [--levels N] [--hz 60]. Without --seed the fight uses Math.random and is not repeatable.
// Read-only for the game: loads files from the game folder into a vm context (default: the one tests/lib/paths.cjs
// finds; --game DIR overrides it).
const fs = require('fs'), vm = require('vm'), path = require('path')
const GAME = (i => i < 0 ? require('../lib/paths.cjs').GAME : process.argv[i + 1])(process.argv.indexOf('--game'))
const FILES = ['land.js', 'peaks.js', 'stats.js', 'data.js', 'tree.js', 'meta.js', 'arts.js', 'artsx0.js', 'artsx1.js', 'artsx2.js',
  'artsx3.js', 'artsx4.js', 'game.js', 'ranks.js', 'terrain.js', 'vows.js', 'ascent.js']
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] ?? true) }
const SEED = arg('seed', null), SECS = +arg('secs', 600), RECORD = process.argv.includes('--record')
const HERO = +arg('hero', 0), STAGE = +arg('stage', 0), OUT = arg('out', null)

// ---- page reach log: every touch of a stand-in, by stand-in and by calling game function, split in/out of tick ----
const reach = { inTick: {}, outTick: {} }
let inTick = false
function caller() {
  if (!RECORD) return ''
  const st = new Error().stack.split('\n').slice(3)
  for (const l of st) {
    if (l.includes('fight.cjs')) continue
    const m = l.match(/at (?:new )?([\w$.]+) \((\w+\.js):(\d+)/) || l.match(/at (\w+\.js):(\d+)/)
    if (m) return m[3] ? m[2] + ' ' + m[1] : m[1] + ' (top level)'
  }
  return '?'
}
function note(what) {
  if (!RECORD) return
  const k = what + '  <-  ' + caller(), t = inTick ? reach.inTick : reach.outTick
  t[k] = (t[k] || 0) + 1
}
// A page object that accepts any property read, write and call, and returns itself (canvas, context, DOM nodes...).
function pageThing(name) {
  const f = function () {}
  const prox = new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0
      if (k === Symbol.iterator) return function* () {}
      if (typeof k === 'symbol') return undefined
      if (k === 'then') return undefined
      if (k in numeric) return numeric[k]
      note(name + '.' + k)
      return pageThing(name + '.' + k)
    },
    set(t, k) { note(name + '.' + String(k) + '='); return true },
    apply() { return pageThing(name + '()') },
    construct() { return pageThing('new ' + name) },
  })
  return prox
}
const numeric = { width: 1280, height: 760, clientWidth: 1280, clientHeight: 760, length: 0, complete: false, naturalWidth: 0, matches: false }

// ---- seeded Math.random (mulberry32) when --seed is given ----
process.on('uncaughtException',e=>{const m=/^(\w+) is not defined/.exec(e.message);console.log(m?'MISSING '+m[1]:'ERROR '+e.stack.split('\n').slice(0,4).join(' | '));process.exit(1)})
const RealMath = Math
let rnd = RealMath.random
if (SEED !== null) {
  let a = (+SEED) >>> 0
  rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
const SimMath = Object.create(RealMath); for (const k of Object.getOwnPropertyNames(RealMath)) SimMath[k] = RealMath[k]
SimMath.random = () => rnd()

// ---- stand-ins ----
const store = new Map()
const stubLog = {}   // named function stand-ins (HUD, hall, figures, sound): calls by name
const ctx = {
  console: { log() {}, warn() {}, info() {}, error: (...a) => { errors.push(a.map(String).join(' ').slice(0, 300)) } },
  Math: SimMath, JSON, Date, Set, Map, WeakSet, WeakMap, Object, Array, Number, String, Symbol, Error, Float64Array, Float32Array,
  Uint8Array, Uint16Array, Int32Array, Promise, Proxy, Reflect, parseInt, parseFloat, isFinite, isNaN, Infinity, NaN, structuredClone,
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
  performance: { now: () => simNow },
  requestAnimationFrame: () => 0, devicePixelRatio: 1,
}
let simNow = 0
const errors = []
ctx.document = pageThing('document')
ctx.window = pageThing('window')
ctx.ResizeObserver = class { observe() { note('ResizeObserver.observe') } }
ctx.Image = function () { return pageThing('Image') }
ctx.navigator = pageThing('navigator')
ctx.location = pageThing('location')
vm.createContext(ctx)
// Named stand-ins for functions that live in files left out (hud.js, hall.js, figures.js, sound.js, music.js, r3*).
// Added one by one until the run went through (see the README section of the report).
const STUBS = 'hudReset hallShow hallHide hudStart hudPause hudClose hudResults hud announce toast vista leaves court sprite fighter avatar r3End hudEmit hudFlash'.split(' ')
// hallActs, hudActions and hudGrace: objects the game gained after this harness was written (found with loop.sh,
// 17 Dec 2026). STUBS=a,b,c adds more page objects without editing this file.
const extra = ['hallActs', 'hudActions', 'hudGrace'].concat((process.env.STUBS || '').split(',').filter(Boolean))
const pending = []
for (const n of STUBS.concat(extra)) {
  if (extra.includes(n)) { ctx[n] = pageThing(n); continue }
  ctx['__stub_' + n] = (...a) => { stubLog[n] = stubLog[n] || { inTick: 0, outTick: 0 }; stubLog[n][inTick ? 'inTick' : 'outTick']++; return pageThing(n + '()') }
}
// hudChoices: the level-up / chest / blessing panel. The bot takes the first card at once (hud.js hudPick logic).
ctx.__choice = opts => { pending.push(opts) }
let src = STUBS.map(n => `var ${n}=(...a)=>__stub_${n}(...a);`).join('\n') + '\nvar hudChoices=o=>__choice(o);\nvar modal=document.querySelector("#modal");var hallExt={pages:[],court:[],hero:[],records:[]};var hudExt={chips:[],pause:[],results:[],settings:[]};\n'
vm.runInContext(src, ctx, { filename: 'stubs.js' })
for (const f of FILES) {
  try { vm.runInContext(fs.readFileSync(require('../lib/paths.cjs').findIn(GAME, f), 'utf8'), ctx, { filename: f }) }
  catch (e) { const m=/^(\w+) is not defined/.exec(e.message); console.log(m?'MISSING '+m[1]:'LOAD FAIL '+f+' '+e.message); process.exit(1) }
}
const run = code => vm.runInContext(code, ctx)

// ---- start a run ----
const GOD=process.argv.includes('--god'),FILL=process.argv.includes('--fill'),PERIL=+arg('peril',0)
run(`chosen=${HERO};stage=${STAGE};peril=${PERIL};artUnlockAll=false`)
run('ready()')
run('start()')
const LEVELS=+arg('levels',0)
const st0 = run('state')
if (st0 !== 'running') { console.log('start() did not start; state =', st0); process.exit(1) }

// ---- the bot: steer away from the nearest foe (weighted by the 6 nearest), dash when one is very close ----
run(`var __bot=function(){
 let ax=0,ay=0
 for(const e of foes){const dx=p.x-e.x,dy=p.y-e.y,d2=dx*dx+dy*dy+1;if(d2<250000){ax+=dx/d2;ay+=dy/d2}}
 if(boss){const dx=p.x-boss.x,dy=p.y-boss.y,d2=dx*dx+dy*dy+1;ax+=3*dx/d2;ay+=3*dy/d2}
 // pull back toward the middle so the hero does not run off forever
 ax-=p.x*2e-7;ay-=p.y*2e-7
 keys.clear()
 if(ax>1e-5)keys.add('d');else if(ax<-1e-5)keys.add('a')
 if(ay>1e-5)keys.add('s');else if(ay<-1e-5)keys.add('w')
 const n=nearestFoe(p,60);if(n)dash()
}`)
const pick = () => {
  while (pending.length) {
    const opts = pending.shift()
    run('__o=null')
    ctx.__o = opts
    run(`(function(){const o=__o;const ch=!o.choices?(artChoices(3)):o.choices;const c=(ch&&ch.length?ch:[{apply(){}}])[0];try{c.apply()}finally{resume()}})()`)
    picks++
  }
}
let picks = 0
const SNAPS = String(arg('snap', '')).split(',').filter(Boolean).map(x => Math.round(+x * 60)), snaps = []
for(let k=0;k<LEVELS;k++){run('runLevelUp();runNextChoice()');pick()}
const HZ = +arg('hz', 60), DT = 1 / HZ, N = Math.round(SECS * HZ)
const times = new Float64Array(N), foeN = new Uint16Array(N)
let ticks = 0, endedAt = null, maxHeap = 0
const t0 = process.hrtime.bigint()
const botFn = ctx.__bot, tickFn = ctx.tick
for (let i = 0; i < N; i++) {
  simNow += 1000 / HZ
  botFn()
  if (GOD) run('p.hp=p.max')
  if (FILL) run('for(let k=0;k<8&&foes.length<runFoeCap;k++)spawn()')
  inTick = true
  const a = process.hrtime.bigint()
  tickFn(DT)
  const b = process.hrtime.bigint()
  inTick = false
  times[i] = Number(b - a) / 1e6
  foeN[i] = run('foes.length')
  ticks++
  pick()
  const s = run('state')
  if (SNAPS.includes(i)) snaps.push(require('./snap.cjs')(ctx, run))
  if (s === 'over') { endedAt = run('time'); break }
  if (s !== 'running') { console.log('stuck in state', s, 'at', run('time')); break }
  if (i % 600 === 0) { const h = process.memoryUsage().heapUsed; if (h > maxHeap) maxHeap = h }
}
const wall = Number(process.hrtime.bigint() - t0) / 1e6
const T = Array.from(times.subarray(0, ticks))
const stats = arr => { if (!arr.length) return null; const s = arr.slice().sort((x, y) => x - y); return { n: s.length, mean: +(s.reduce((x, y) => x + y, 0) / s.length).toFixed(4), p50: +s[Math.floor(s.length * .5)].toFixed(4), p95: +s[Math.floor(s.length * .95)].toFixed(4), p99: +s[Math.floor(s.length * .99)].toFixed(4), max: +s[s.length - 1].toFixed(3) } }
const atCap = T.filter((_, i) => foeN[i] >= 200), first5 = T.slice(0, 5 * HZ)
const res = {
  seed: SEED, levels: LEVELS, god: GOD, fill: FILL, peril: PERIL, hero: HERO, stage: STAGE, ticks, hz: HZ, gameSeconds: +(ticks / HZ).toFixed(1), ended: endedAt !== null, endTime: endedAt,
  state: run('state'), kills: run('kills'), level: run('p.level'), hp: run('Math.round(p.hp)'), lives: run('p.lives'),
  foesMax: Math.max(...foeN.subarray(0, ticks)), ticksAt200plus: atCap.length, ticksAtCap220: T.filter((_, i) => foeN[i] >= 220).length,
  worst: T.map((t,i)=>[t,i]).sort((a,b)=>b[0]-a[0]).slice(0,6).map(([t,i])=>({ms:+t.toFixed(2),atSec:+(i/HZ).toFixed(2),foes:foeN[i]})),
  picks, wallMs: Math.round(wall),
  tick: stats(T), tickAtFoes200plus: stats(atCap), tickFirst5s: stats(first5),
  heapUsedMB: +(process.memoryUsage().heapUsed / 1048576).toFixed(1), maxHeapMB: +(maxHeap / 1048576).toFixed(1), rssMB: +(process.memoryUsage().rss / 1048576).toFixed(1),
  counts: run('({foes:foes.length,drops:drops.length,effects:effects.length,hazards:hazards.length,boss:!!boss})'),
  errors: errors.slice(0, 10), errorCount: errors.length, stubs: stubLog,
}
// End-state fingerprint for the repeatability test (B)
res.fingerprint = run(`JSON.stringify({time:+time.toFixed(4),kills,x:+p.x.toFixed(3),y:+p.y.toFixed(3),hp:+p.hp.toFixed(3),level:p.level,xp:p.xp,
 foes:foes.map(e=>[e.kind,Math.round(e.x),Math.round(e.y),Math.round(e.hp)]),drops:drops.length,arts:typeof artSummary==='function'?JSON.stringify(artSummary()):''})`)
const crypto = require('crypto')
res.fingerprintHash = crypto.createHash('sha1').update(res.fingerprint).digest('hex').slice(0, 12)
if (RECORD) res.reach = reach
if (snaps.length) res.snaps = snaps
const outStr = JSON.stringify(res, null, 1)
if (OUT) fs.writeFileSync(OUT, outStr)
const { fingerprint, reach: _r, ...brief } = res
console.log(JSON.stringify(brief, null, 1).slice(0, 4000))
// Optional: dump a snapshot of state for section D
if (process.argv.includes('--snapshot')) {
  // deliberately done by snap.cjs
}
module.exports = { ctx, run }
