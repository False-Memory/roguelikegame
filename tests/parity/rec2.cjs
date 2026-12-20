// rec2.cjs: rec.cjs plus the phase-0 options (docs/port/phase0-determinism.md). Same file format and same results
// as rec.cjs when none of the extra options is given.
//   --detmath      sin, cos, atan2, asin, hypot and exp come from tools/detmath/detmath.cjs (the portable copies)
//   --sites FILE   every call site of Math's float functions and random, as TSV (function, file, line, column, caller, tick/out, count)
//   --ranges FILE  the argument ranges of sin, cos, atan2, asin, hypot, pow, exp, log, as JSON
//   --peril N      Tribulation level (default 0)
// Usage: node rec2.cjs --hero 0 --stage 0 --seed 1 [--secs 600] [--out file.jsonl] [--game dir] [--tune foeHp=1.1]
//        [--rngsites file.json]  (count Math.random calls by calling function; slow, for the report only)
// Read-only for the game: loads the rules files from the game folder (default: the one tests/lib/paths.cjs finds;
// --game DIR overrides it) into a Node vm context.
// The format and the bot are specified in SPEC.md next to this file, so another language can write the same file.
'use strict'
const fs = require('fs'), vm = require('vm'), path = require('path'), crypto = require('crypto')
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const PERIL = +arg("peril", 0), HERO = +arg("hero", 0), STAGE = +arg('stage', 0), SEED = +arg('seed', 1), SECS = +arg('secs', 600)
const OUT = arg('out', null), GAME = arg('game', require('../lib/paths.cjs').GAME), TUNE = arg('tune', ''), RNGSITES = arg('rngsites', null)
const FILES = ['land.js', 'peaks.js', 'stats.js', 'data.js', 'tree.js', 'meta.js', 'arts.js', 'artsx0.js', 'artsx1.js', 'artsx2.js',
  'artsx3.js', 'artsx4.js', 'game.js', 'ranks.js', 'terrain.js', 'vows.js', 'ascent.js']
const HZ = 60, DT = 1 / 60, VIEW_W = 1280, VIEW_H = 720, FIXED_DATE = Date.UTC(2026, 11, 17, 12, 0, 0)

// ---- seeded random: mulberry32, the only source of randomness the rules see ----
let rs = SEED >>> 0, rngCalls = 0
const rngSites = {}
function rnd() {
  rngCalls++
  if (RNGSITES) { const l = new Error().stack.split('\n')[2] || ''; const m = l.match(/at (?:Object\.)?([\w$.<>]+) \((\w+\.js):/) || l.match(/\((\w+\.js):/); const k = m ? (m[2] ? m[2] + ' ' + m[1] : m[1] + ' top') : '?'; rngSites[k] = (rngSites[k] || 0) + 1 }
  rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296
}
const SimMath = Object.create(null); for (const k of Object.getOwnPropertyNames(Math)) SimMath[k] = Math[k]
SimMath.random = rnd
// ---- experiments for the report (not used for golden files) ----
// --ulp sin,cos:N   every N-th call of the named functions returns the next float up (a 1-ulp libm difference)
// --f32             hero, foe and drop positions rounded to 32-bit floats after every tick (Godot Vector2 storage)
// --mathprobe FILE  counts calls of each Math function inside and outside tick(), with sampled call sites
const SITES = arg("sites", null), siteCount = {}
if (SITES) {
  for (const n of ["sin","cos","tan","atan2","atan","asin","acos","hypot","pow","exp","log","sqrt","random","cbrt","log2","log10","expm1","log1p","sinh","cosh","tanh","fround"]) {
    const f = SimMath[n]
    const w = function (...a) {
      const o = {}; const lim = Error.stackTraceLimit; Error.stackTraceLimit = 1; Error.captureStackTrace(o, w); const st = o.stack; Error.stackTraceLimit = lim
      const m = st.match(/at (?:Object\.)?([^\s(]*) ?\(?(\w+\.js):(\d+):(\d+)/)
      const k = n + "\t" + (m ? m[2] + "\t" + m[3] + "\t" + m[4] + "\t" + m[1] : "?\t\t\t") + "\t" + (inTick ? "tick" : "out")
      siteCount[k] = (siteCount[k] || 0) + 1
      return f.apply(null, a)
    }
    SimMath[n] = w
  }
}
// --detmath: sin, cos, atan2, asin, hypot replaced by detmath.cjs (the portable copies); --ranges FILE: argument ranges
if (process.argv.includes('--detmath')) { const D = require(require('../lib/paths.cjs').REPO + '/tools/detmath/detmath.cjs'); for (const n of ['sin', 'cos', 'atan2', 'asin', 'hypot', 'exp']) SimMath[n] = D[n] }
const RANGES = arg('ranges', null), rng = {}
if (RANGES) {
  for (const n of ['sin', 'cos', 'atan2', 'asin', 'hypot', 'pow', 'exp', 'log']) {
    const f = SimMath[n]
    SimMath[n] = function (...a) {
      const r = rng[n] || (rng[n] = { calls: 0, maxAbs: a.map(() => 0), minAbs: a.map(() => Infinity), decades: {}, nonFinite: 0, args: n === 'pow' || n === 'exp' || n === 'log' ? {} : undefined })
      r.calls++
      a.forEach((v, i) => { const x = Math.abs(v); if (!isFinite(v)) r.nonFinite++; if (x > r.maxAbs[i]) r.maxAbs[i] = x; if (x < r.minAbs[i]) r.minAbs[i] = x })
      const d = a[0] === 0 ? 'zero' : 'e' + Math.floor(Math.log10(Math.abs(a[0]))); r.decades[d] = (r.decades[d] || 0) + 1
      if (r.args) { const k = a.map(String).join(','); r.args[k] = (r.args[k] || 0) + 1 }
      return f.apply(null, a)
    }
  }
}
const ULP = arg('ulp', ''), F32 = process.argv.includes('--f32'), MATHPROBE = arg('mathprobe', null)
let inTick = false
const probe = { inTick: {}, outTick: {}, sites: {} }
const nextUp = x => { if (!isFinite(x) || x === 0) return x; const b = new Float64Array([x]), u = new BigUint64Array(b.buffer); u[0] += x > 0 ? 1n : -1n; return b[0] }
if (ULP) {
  const [names, every] = ULP.split(':'); let k = 0
  for (const n of names.split(',')) { const f = Math[n]; SimMath[n] = (...a) => { const r = f(...a); return ++k % (+every || 1) === 0 ? nextUp(r) : r } }
}
if (MATHPROBE) {
  for (const n of ['sin', 'cos', 'tan', 'atan2', 'atan', 'asin', 'acos', 'hypot', 'pow', 'exp', 'log', 'sqrt', 'random', 'floor', 'round', 'ceil', 'min', 'max', 'abs', 'sign', 'trunc', 'imul']) {
    const f = SimMath[n]; let c = 0
    SimMath[n] = function (...a) {
      const t = inTick ? probe.inTick : probe.outTick; t[n] = (t[n] || 0) + 1
      if ((++c & 255) === 1) { const l = new Error().stack.split('\n')[2] || ''; const m = l.match(/at (?:Object\.)?([\w$.<>]+) \((\w+\.js):/); const s = n + ' ' + (m ? m[2] + ' ' + m[1] : '?') + (inTick ? '' : ' [outside tick]'); probe.sites[s] = (probe.sites[s] || 0) + 1 }
      return f.apply(null, a)
    }
  }
}

// ---- stand-ins for the page (everything outside the rules) ----
function pageThing() {
  const prox = new Proxy(function () {}, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0
      if (k === Symbol.iterator) return function* () {}
      if (typeof k === 'symbol' || k === 'then') return undefined
      if (k in numeric) return numeric[k]
      return prox
    },
    set() { return true }, apply() { return prox }, construct() { return prox },
  })
  return prox
}
const numeric = { width: VIEW_W, height: VIEW_H, clientWidth: VIEW_W, clientHeight: VIEW_H, length: 0, complete: false, naturalWidth: 0, matches: false, open: false }
class FixedDate extends Date { constructor(...a) { a.length ? super(...a) : super(FIXED_DATE) } static now() { return FIXED_DATE } }
const store = new Map(), errors = []
const ctx = {
  console: { log() {}, warn() {}, info() {}, error: (...a) => errors.push(a.map(String).join(' ').slice(0, 200)) },
  Math: SimMath, JSON, Date: FixedDate, Set, Map, WeakSet, WeakMap, Object, Array, Number, String, Symbol, Error, Float64Array, Float32Array,
  Uint8Array, Uint16Array, Int32Array, Promise, Proxy, Reflect, parseInt, parseFloat, isFinite, isNaN, Infinity, NaN, structuredClone,
  setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
  localStorage: { getItem: k => store.has(k) ? store.get(k) : null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
  performance: { now: () => simNow }, requestAnimationFrame: () => 0, devicePixelRatio: 1,
  document: pageThing(), window: pageThing(), navigator: pageThing(), location: pageThing(),
  ResizeObserver: class { observe() {} }, Image: function () { return pageThing() },
}
let simNow = 0
vm.createContext(ctx)
const pending = []
ctx.__choice = o => pending.push(o)
ctx.__results = r => { endResult = r }
let endResult = null
const STUBS = 'hudReset hallShow hallHide hudStart hudPause hudClose hud announce toast vista leaves court sprite fighter r3End hudEmit hudFlash'.split(' ')
vm.runInContext(STUBS.map(n => `var ${n}=()=>document;`).join('\n') +
  '\nvar avatar=()=>"<svg data-stub=1></svg>";var hudChoices=o=>__choice(o);var hallActs=document,hudActions=document,hudGrace=document;var hudResults=r=>__results(r);var modal=document.querySelector("#modal");' +
  'var hallExt={pages:[],court:[],hero:[],records:[]};var hudExt={chips:[],pause:[],results:[],settings:[]};', ctx, { filename: 'stubs.js' })
for (const f of FILES) vm.runInContext(fs.readFileSync(require('../lib/paths.cjs').findIn(GAME, f), 'utf8'), ctx, { filename: f })
const run = code => vm.runInContext(code, ctx)

// ---- the run: fresh account, every hero allowed, fixed view size ----
run(`isUnlocked=()=>true;resize=function(){scale=1;W=${VIEW_W};H=${VIEW_H}};resize();chosen=${HERO};stage=${STAGE};peril=${PERIL}`)
run('ready()')
if (TUNE) { const [k, v] = TUNE.split('='); run(`gameOn('prestart',()=>{runTune.${k}*=${+v}})`) }   // test-the-test only
const rec = { taken: 0, boss: null }
ctx.__rec = rec
run(`gameOn('hurt',n=>{__rec.taken+=n});gameOn('boss',b=>{__rec.boss={at:time,max:b.max}});gameOn('bossdown',()=>{__rec.boss.down=time})`)
run('start()')
if (run('state') !== 'running') { console.error('start() did not start'); process.exit(2) }

// ---- the bot (spec: BOT-AND-FORMAT.md section 1). Only + - * / and comparisons, foes in list order. ----
run(`var __bot=function(){
 let ax=0,ay=0
 for(let i=0;i<foes.length;i++){const e=foes[i];if(e.dead||!(e.hp>0))continue
  const dx=p.x-e.x,dy=p.y-e.y,d2=dx*dx+dy*dy+1;if(d2<250000){ax+=dx/d2;ay+=dy/d2}}
 if(boss&&!boss.dead){const dx=p.x-boss.x,dy=p.y-boss.y,d2=dx*dx+dy*dy+1;ax+=3*dx/d2;ay+=3*dy/d2}
 ax-=p.x*2e-7;ay-=p.y*2e-7
 keys.clear()
 if(ax>1e-5)keys.add('d');else if(ax<-1e-5)keys.add('a')
 if(ay>1e-5)keys.add('s');else if(ay<-1e-5)keys.add('w')
 for(let i=0;i<foes.length;i++){const e=foes[i];if(e.dead||!(e.hp>0))continue
  const dx=p.x-e.x,dy=p.y-e.y;if(dx*dx+dy*dy<=3600){dash();break}}
}`)
const lines = []
const w = o => lines.push(JSON.stringify(o))
const f3 = x => Math.round(x * 1000) / 1000
w({ rec: 'header', format: 'mistbound-parity/1', hero: HERO, heroName: run(`heroes[${HERO}].name`), stage: STAGE, seed: SEED,
  rng: 'mulberry32', hz: HZ, view: [VIEW_W, VIEW_H], secs: SECS, bot: 'flee-v1', choice: 'first-card', tune: TUNE || null, ...(ULP ? { ulp: ULP } : {}), ...(F32 ? { f32: true } : {}) })

// Level-up and other choice panels: the bot takes card 0 of the deal (hud.js hudDeal = artChoices(3)).
const pick = () => {
  while (pending.length) {
    ctx.__o = pending.shift()
    const r = run(`(function(){const o=__o,own=!o.choices
     const ch=own?artChoices(3):o.choices.length?o.choices.slice():[]
     const offered=ch.map(c=>c.id||c.name||'?'),c=ch[0]
     try{if(c)c.apply()}finally{resume()}
     return {t:+time.toFixed(4),level:p.level,title:o.title||'',offered,taken:offered[0]??null}})()`)
    w({ rec: 'pick', ...r })
  }
}
// Hash of the fight state: SHA-256 over float64 little-endian values, layout in BOT-AND-FORMAT.md section 3.
const KINDS = Object.keys(run('runKinds'))
function stateHash() {
  const v = run(`(function(){const a=[time,kills,p.x,p.y,p.hp,p.xp,p.level,p.charges,run.jade,runDmgTotal(),foes.length]
   for(const e of foes)a.push(e.x,e.y,e.hp,e.dead?1:0,${JSON.stringify(KINDS)}.indexOf(e.kind))
   a.push(drops.length);for(const d of drops)a.push(d.x,d.y)
   a.push(hazards.length);for(const h of hazards)a.push(h.x??0,h.y??0)
   return a})()`)
  const b = Buffer.alloc(8 * v.length)
  v.forEach((x, i) => b.writeDoubleLE(+x, 8 * i))
  return crypto.createHash('sha256').update(b).digest('hex').slice(0, 16)
}
function owned() {
  return run(`(function(){const o={};for(const k of Object.keys(p.weapons).sort())o[k]=p.weapons[k]
   for(const k of Object.keys(p.fused||{}).sort())if(p.fused[k])o[k]='U'
   const q={};for(const k of Object.keys(p.passives).sort())q[k]=p.passives[k]
   for(const k of Object.keys(p.inscriptions||{}).sort())q[k]='i'+p.inscriptions[k];return [o,q]})()`)
}
pick()   // start levels (none on a fresh account)
const N = SECS * HZ
let ticks = 0
const tickFn = ctx.tick, botFn = ctx.__bot
const f32Fn = F32 ? run(`(function(){const r=Math.fround;return function(){p.x=r(p.x);p.y=r(p.y);for(const e of foes){e.x=r(e.x);e.y=r(e.y)}for(const d of drops){d.x=r(d.x);d.y=r(d.y)}}})()`) : null
for (let i = 1; i <= N; i++) {
  simNow += 1000 / HZ
  botFn()
  inTick = true; tickFn(DT); inTick = false
  if (F32) f32Fn()
  ticks = i
  pick()
  const st = run('state')
  if (i % HZ === 0 || st === 'over') {
    const [weapons, passives] = owned()
    w({ rec: 's', tick: i, t: f3(run('time')), kills: run('kills'), alive: run('foes.filter(e=>!e.dead&&e.hp>0).length'),
      hp: f3(run('p.hp')), max: f3(run('p.max')), level: run('p.level'), dealt: run('runDmgTotal()'), taken: rec.taken,
      boss: run('boss?Math.max(0,Math.round(boss.hp)):null'), rng: rngCalls, weapons, passives, hash: stateHash() })
  }
  if (st === 'over') break
  if (st !== 'running') { w({ rec: 'stuck', state: st, tick: i }); break }
}
const b = rec.boss
w({ rec: 'boss', arrived: b ? f3(b.at) : null, max: b ? b.max : null, down: b && b.down != null ? f3(b.down) : null, ttk: b && b.down != null ? f3(b.down - b.at) : null })
let summary = null
if (endResult) {
  const r = endResult, sortObj = o => Object.fromEntries(Object.entries(o || {}).sort(([a], [c]) => a < c ? -1 : 1))
  summary = { won: r.won, time: f3(r.time), kills: r.kills, elites: r.elites, events: r.events, jade: r.jade, fame: r.fame, xp: r.xp,
    stones: r.stones, shards: r.shards, pages: sortObj(r.pages), items: (r.items || []).map(it => [it.slot, it.rarity, it.id ?? it.name ?? '']),
    levelBefore: r.levelBefore, levelAfter: r.levelAfter, dmg: sortObj(r.dmg), build: (r.build?.weapons || []).map(x => x.id + ':' + x.level) }
}
w({ rec: 'end', ended: !!endResult, ticks, summary, errors: errors.length, finalHash: stateHash(), rngCalls })
const text = lines.join('\n') + '\n'
if (OUT) fs.writeFileSync(OUT, text); else process.stdout.write(text)
if (RNGSITES) fs.writeFileSync(RNGSITES, JSON.stringify(Object.entries(rngSites).sort((a, c) => c[1] - a[1]), null, 1))
if (RANGES) fs.writeFileSync(RANGES, JSON.stringify(rng))
if (SITES) fs.writeFileSync(SITES, Object.entries(siteCount).map(([k,v])=>k+"\t"+v).join("\n")+"\n")
if (MATHPROBE) fs.writeFileSync(MATHPROBE, JSON.stringify({ inTick: probe.inTick, outTick: probe.outTick, sitesSampledEvery256th: Object.entries(probe.sites).sort((a, c) => c[1] - a[1]) }, null, 1))
