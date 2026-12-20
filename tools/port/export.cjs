'use strict'
// The port's table exporter. It copies the JavaScript game's tables out of the loaded game into data files for the
// Godot project, and takes a fingerprint of every function of the rule files, so that a later change to the
// JavaScript game is noticed. What it writes and how the files are shaped: tools/port/README.md.
//
//   node tools/port/export.cjs             write godot/data/content/ and godot/core/content/content_ids.gd
//   node tools/port/export.cjs --check     write nothing: say whether the committed files are what the game gives today
//       --game DIR    read another copy of the game (default: this repository's)
//       --out DIR     use DIR in place of godot/ (DIR/data/content, DIR/core/content, DIR/account/fx_map.json)
//       --no-fights   write without the trial fights (one full fight per hero, to see that no table changes while
//                     the game is played). For tests of this tool only: a check refuses such an export.
//       --classes F   read the classes of the names from F instead of export-classes.json (for tests of this tool)
//
// Last line:  EXPORT WRITTEN, 0 unclassified      the files were written
//             EXPORT CURRENT, 0 unclassified      --check: the committed files are what the game gives
//             EXPORT STALE, 0 unclassified        --check: the game has changed since the export (exit code 1)
//             EXPORT FAILED, N unclassified       something has to be decided by a person first (exit code 1)
const fs = require('fs'), path = require('path'), crypto = require('crypto'), cp = require('child_process')
const ROOT = path.resolve(__dirname, '..', '..')
const RV = require(path.join(ROOT, 'tests', 'lib', 'rules-vm.cjs'))
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const CHECK = process.argv.includes('--check'), FIGHTS = !process.argv.includes('--no-fights')
const GAME = path.resolve(arg('game', require(path.join(ROOT, 'tests', 'lib', 'paths.cjs')).GAME))
const OUT = path.resolve(arg('out', path.join(ROOT, 'godot')))
const CONTENT = path.join(OUT, 'data', 'content'), IDS_FILE = path.join(OUT, 'core', 'content', 'content_ids.gd')
const FX_MAP = path.join(OUT, 'account', 'fx_map.json')
const CLASSES_FILE = path.resolve(arg('classes', path.join(__dirname, 'export-classes.json')))
const CLASSES = ['table', 'function', 'state', 'view-only', 'page', 'ignored']
const OWN_FILES = ['consts', 'manifest', 'js_functions']       // file names the exporter keeps for itself
const TRIAL_SECS = 600

const sha256 = b => crypto.createHash('sha256').update(b).digest('hex')
const lf = s => s.replace(/\r\n/g, '\n')
const fp = text => sha256(Buffer.from(lf(text), 'utf8')).slice(0, 8)          // the fingerprint of a function: of its text
const tagOf = v => Object.prototype.toString.call(v).slice(8, -1)
const isIndex = k => /^(0|[1-9]\d*)$/.test(k)
const isPlain = v => { const p = Object.getPrototypeOf(v); return p === null || Object.getPrototypeOf(p) === null }
const num = x => Number.isFinite(x) && !Object.is(x, -0) ? x : { $num: Object.is(x, -0) ? '-0' : String(x) }
class Bad extends Error {}       // something a person has to decide: reported as a PROBLEM, never as a crash

// ---- what a person has decided: the class of every name ----
function readClasses(problems) {
  const c = JSON.parse(fs.readFileSync(CLASSES_FILE, 'utf8'))
  const of = new Map()
  for (const [file, byClass] of Object.entries(c.files)) for (const [cls, names] of Object.entries(byClass)) {
    if (!CLASSES.includes(cls)) { problems.push(`export-classes.json: "${cls}" under ${file} is not a class (${CLASSES.join(', ')})`); continue }
    for (const n of names) {
      if (of.has(n)) problems.push(`export-classes.json lists ${n} twice (${of.get(n).file} ${of.get(n).cls}, ${file} ${cls})`)
      of.set(n, { file, cls })
    }
  }
  for (const [n, o] of of) if (o.cls === 'ignored' && !(c.why && c.why[n])) problems.push(`export-classes.json: ${n} is ignored without a reason under "why"`)
  for (const list of ['fields', 'handed']) for (const [g, cls] of Object.entries(c[list] || {})) if (!['function', 'view-only', 'page', 'ignored'].includes(cls)) problems.push(`export-classes.json: "${list}" gives ${g} the class ${cls}, which a function cannot have`)
  return { c, of }
}
const matchOf = (globs, segs) => globs.find(g => { const p = g.split('.'); return p.length === segs.length && p.every((s, i) => s === '*' || s === segs[i]) })
const matches = (globs, segs) => matchOf(globs, segs) !== undefined
// a text Godot's exact reader refuses (godot/core/js/js_json.gd): the character 0, or half of a surrogate pair
const refused = s => /\u0000|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(s)

// ---- one loaded game -> every table and every fingerprint ----
// The tables are read after the page-load step, as a player's page has them.
function snapshot(rules, classes, problems, withHanded) {
  const { c, of } = classes
  const closures = c.closures || [], probes = c.probe || [], fieldClass = Object.entries(c.fields || {})
  const functions = [], byFn = new Map(), tables = new Map(), consts = [], toProbe = [], inState = [], unclassified = []
  const holder = new Map(), hit = new Set()      // the table that held an object first; the patterns of the class file that matched
  const counts = { names: 0, byClass: {}, functions: 0, fields: 0, handed: 0 }
  // the rule file a function's text is in: the given one if it is there, otherwise the first that has it
  const whereIs = (text, prefer) => prefer && rules.files[prefer] && rules.files[prefer].src.includes(text) ? prefer : rules.order.find(f => rules.files[f].src.includes(text)) || prefer || ''
  const fnEntry = (id, fn, file, cls) => {
    const text = String(fn)
    if (/\{\s*\[native code\]\s*\}$/.test(text)) throw new Bad(`${id} is not a function written in the game (it is built in or bound)`)
    if (functions.some(x => x.id === id)) throw new Bad(`two functions would be called ${id}`)
    const e = { id, file, class: cls, src: fp(text), len: lf(text).length }
    if (byFn.has(fn)) e.same = byFn.get(fn); else byFn.set(fn, id)      // the very same function under a second name
    functions.push(e)
    return e
  }
  const classOfField = (segs, containerClass) => {
    for (const [g, cls] of fieldClass) if (matches([g], segs)) { hit.add('fields ' + g); return cls }
    return containerClass === 'table' ? 'function' : containerClass
  }
  // the names of the rows of a list: their ids, when every row has its own
  const rowIds = a => {
    if (!a.length || !a.every(e => e !== null && typeof e === 'object' && !Array.isArray(e) && typeof e.id === 'string' && e.id !== '' && !isIndex(e.id) && !e.id.includes('.'))) return null
    return new Set(a.map(e => e.id)).size === a.length ? a.map(e => e.id) : null
  }
  // strict: a value the data files cannot hold stops the export.
  // shared: the objects of this table that an earlier table holds too (the very same object), as [path here, path there]
  function encoder(file, table, shared) {
    const seen = new Map()
    let quiet = 0
    return enc
    function enc(v, segs, parent) {
      const where = segs.join('.')
      switch (typeof v) {
        case 'string': if (refused(v)) throw new Bad(`${where} holds a text that Godot's reader refuses (the character 0, or half of a surrogate pair)`); return v
        case 'boolean': return v
        case 'number': return num(v)
        case 'function': {
          if (rules.isPageThing(v)) throw new Bad(`${where} is a stand-in for a thing of the page`)
          const text = String(v), e = fnEntry(where, v, whereIs(text, file), classOfField(segs, 'table'))
          const ref = { $fn: where, src: e.src }, cg = matchOf(closures, segs), pg = matchOf(probes, segs)
          if (cg !== undefined) { hit.add('closures ' + cg); ref.text = lf(text) }
          if (pg !== undefined) { hit.add('probe ' + pg); toProbe.push({ ref, fn: v, self: parent, id: where }) }
          return ref
        }
        case 'object': break
        default: throw new Bad(`${where} is ${typeof v}: the data files cannot hold that`)
      }
      if (v === null) return null
      if (rules.isPageThing(v)) throw new Bad(`${where} is a stand-in for a thing of the page`)
      if (seen.has(v)) throw new Bad(`${where} is the very same object as ${seen.get(v)}: a data file would hold two copies of it`)
      seen.set(v, where)
      const first = holder.get(v), copy = first !== undefined && first.table !== table
      if (!first) holder.set(v, { table, where })
      else if (copy && !quiet) shared.push([where, first.where])
      if (copy) quiet++
      try { return encodeObject(v, segs, where) } finally { if (copy) quiet-- }
    }
    function encodeObject(v, segs, where) {
      const tag = tagOf(v), step = k => {
        if (k.includes('.')) throw new Bad(`${where} has the key "${k}": a key with a dot in it cannot be a step of a path`)
        if (refused(k)) throw new Bad(`${where} has a key that Godot's reader refuses (the character 0, or half of a surrogate pair)`)
        return segs.concat(k)
      }
      if (Object.getOwnPropertySymbols(v).length) throw new Bad(`${where} has a symbol key`)
      for (const k of Object.keys(v)) { const d = Object.getOwnPropertyDescriptor(v, k); if (d.get || d.set) throw new Bad(`${where}.${k} is computed on reading (a getter)`) }
      if (tag === 'Array') {
        const keys = Object.keys(v), extra = keys.filter(k => !isIndex(k))
        if (keys.length - extra.length !== v.length) throw new Bad(`${where} is a list with gaps`)
        const ids = rowIds(v)
        const list = v.map((e, i) => enc(e, segs.concat(ids ? ids[i] : String(i)), v))
        return extra.length ? { $array: list, $props: extra.map(k => [k, enc(v[k], step(k), v)]) } : list
      }
      if (tag === 'Set') return { $set: [...v].map((e, i) => enc(e, segs.concat(String(i)), v)) }
      if (tag === 'Map') return { $map: [...v].map(([k, e], i) => [enc(k, segs.concat(i + 'k'), v), enc(e, segs.concat(String(i)), v)]) }
      if (tag !== 'Object' || !isPlain(v)) throw new Bad(`${where} is a ${tag}: the data files cannot hold that`)
      const out = {}
      for (const k of Object.keys(v)) {
        if (k[0] === '$' || k === '__proto__') throw new Bad(`${where} has the key ${k}, which the data files keep for themselves`)
        out[k] = enc(v[k], step(k), v)
      }
      return out
    }
  }
  // lenient: only looks for functions, in what is not written to a data file
  function scan(v, segs, file, cls, seen) {
    if (rules.isPageThing(v)) return
    if (typeof v === 'function') {
      if (cls === 'state') { inState.push(segs.join('.')); return }       // made while the game runs: it has no lasting name
      fnEntry(segs.join('.'), v, whereIs(String(v), file), classOfField(segs, cls))
      return
    }
    if (v === null || typeof v !== 'object' || seen.has(v)) return
    seen.add(v)
    const tag = tagOf(v)
    if (tag === 'Array') { const ids = rowIds(v); v.forEach((e, i) => scan(e, segs.concat(ids ? ids[i] : String(i)), file, cls, seen)); for (const k of Object.keys(v)) if (!isIndex(k)) scan(v[k], segs.concat(k), file, cls, seen) }
    else if (tag === 'Set') { let i = 0; for (const e of v) scan(e, segs.concat(String(i++)), file, cls, seen) }
    else if (tag === 'Map') { let i = 0; for (const [, e] of v) scan(e, segs.concat(String(i++)), file, cls, seen) }
    else if (tag === 'Object') for (const k of Object.keys(v)) scan(v[k], segs.concat(k), file, cls, seen)
  }
  const tryTo = f => { try { f() } catch (err) { if (!(err instanceof Bad)) throw err; problems.push(err.message) } }

  // first every top-level function, so that a function a table also holds keeps its own name
  const inGame = new Set(), values = []
  for (const file of rules.order) for (const { name, how } of rules.names[file]) {
    counts.names++; inGame.add(name)
    const v = rules.get(name), thing = rules.isPageThing(v), isFn = typeof v === 'function' && !thing
    const kind = thing ? 'page thing' : isFn ? 'function' : v === null ? 'null' : Array.isArray(v) ? 'list' : typeof v === 'object' ? tagOf(v) : typeof v
    const known = of.get(name)
    if (!known) { unclassified.push(`${file}: ${name} (${kind}${isFn ? '' : ', ' + how})`); continue }
    if (known.file !== file) { problems.push(`${name} is declared in ${file}; export-classes.json has it under ${known.file}`); continue }
    const cls = known.cls
    counts.byClass[cls] = (counts.byClass[cls] || 0) + 1
    tryTo(() => {
      if (isFn) {
        if (cls === 'table' || cls === 'state') throw new Bad(`${name} is a function, but export-classes.json sorts it as ${cls}`)
        fnEntry(name, v, file, cls); counts.functions++
      } else if (cls === 'function') throw new Bad(`${name} is a ${kind}, but export-classes.json sorts it as a function`)
      else if (thing) { if (cls !== 'page') throw new Bad(`${name} is a stand-in for a thing of the page, but export-classes.json sorts it as ${cls}`) }
      else values.push({ file, name, cls, v })
    })
  }
  for (const [n, o] of of) if (!inGame.has(n)) problems.push(`${n} (${o.file}, ${o.cls}) is in export-classes.json but no longer in the game: take it out`)
  // then every other value: tables are written out, the rest is only searched for functions
  for (const { file, name, cls, v } of values) tryTo(() => {
    if (cls !== 'table') { scan(v, [name], file, cls, new Set()); return }
    if (v === undefined) throw new Bad(`${name} has no value`)
    if (v === null || typeof v !== 'object') { consts.push({ name, from: file, v: encoder(file, name, [])(v, [name], null) }); return }
    const shared = [], e = encoder(file, name, shared)(v, [name], null), head = { schema: 1, name, from: file }
    let rows
    if (Array.isArray(v)) { head.kind = 'list'; rows = e.$array || e; head.order = rowIds(v) || []; if (e.$props) head.props = e.$props }
    else if (e.$set) { head.kind = 'set'; head.order = []; rows = e.$set }
    else if (e.$map) { head.kind = 'pairs'; head.order = []; rows = e.$map }
    else { head.kind = 'map'; head.order = Object.keys(e); rows = Object.values(e) }
    if (shared.length) head.shared = shared
    tables.set(name, { head, rows })
  })
  counts.fields = functions.length - counts.functions

  // what the rules hand to the page: the handlers they store on it and the listeners they add to it
  if (withHanded) {
    const nth = {}, said = new Set()
    const items = [
      ...rules.page.sets.map(s => ({ segs: [s.on, s.key], v: s.value, file: s.file })),
      ...rules.page.listeners.map(l => { const k = l.file.replace(/\.js$/, '') + '.' + l.type; nth[k] = nth[k] === undefined ? 0 : nth[k] + 1; return { segs: ['listeners', ...k.split('.'), String(nth[k])], v: l.fn, file: l.file } }),
      { segs: ['hallExt'], v: rules.ctx.hallExt, file: '' }, { segs: ['hudExt'], v: rules.ctx.hudExt, file: '' },
    ]
    for (const it of items) {
      const on = it.segs[0], cls = (c.handed || {})[on]
      if (!cls) { if (!said.has(on)) problems.push(`the rules hand "${on}" to the page, and export-classes.json does not say what that is (under "handed")`); said.add(on); continue }
      tryTo(() => scan(it.v, it.segs, it.file, cls, new Set()))
    }
    counts.handed = functions.length - counts.functions - counts.fields
  }

  // a pattern of the class file that matches no function any more would quietly decide nothing
  if (withHanded) for (const [list, globs] of [['fields', fieldClass.map(x => x[0])], ['closures', closures], ['probe', probes]]) for (const g of globs) if (!hit.has(list + ' ' + g)) problems.push(`export-classes.json: the pattern ${g} under "${list}" matches no function of the game`)

  // shrine blessings: what the function does to the hero, found by running it on a recorder
  for (const t of toProbe) tryTo(() => { t.ref.ops = probeOps(rules, t.fn, t.self, t.id) })
  return { tables, consts, functions, unclassified, counts, inState }
}

// What a function does to the hero, as a list of steps:
//   ["mul", field, k]      field = field * k              ["add", field, k]    field = field + k
//   ["mulOr1", field, k]   field = (field || 1) * k       ["set", field, v]    field = v
//   ["copy", field, from]  field = the other field
// It only takes a function whose text uses nothing but the hero's fields, numbers and arithmetic, runs it with a
// recorder in the hero's place, five times with different numbers in every field, and accepts a step only when one
// reading explains all five runs. Anything else stops the export.
function probeOps(rules, fn, self, id) {
  const no = why => new Bad(`${id} cannot be read as steps on the hero: ${why}`)
  const text = lf(String(fn))
  const rest = text.replace(/^[\w$]*\s*\(\s*\)\s*(=>)?/, '').replace(/\bp\.[A-Za-z_$][\w$]*/g, '').replace(/(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/gi, '').replace(/[\s{}()+\-*\/=|;]/g, '')
  if (rest) throw no(`it uses more than the hero's fields, numbers and arithmetic (${JSON.stringify(rest.slice(0, 40))})`)
  const trial = base => {
    const vals = new Map(), log = []
    let reads = []
    const val = k => { if (!vals.has(k)) vals.set(k, base(k, vals.size)); return vals.get(k) }
    const hero = new Proxy({}, {
      get(t, k) { if (typeof k !== 'string') return undefined; reads.push(k); return val(k) },
      set(t, k, v) { if (typeof k !== 'string') return true; log.push({ k, v, cur: val(k), read: reads.includes(k), reads, vals: new Map(vals) }); reads = []; vals.set(k, v); return true },
    })
    rules.ctx.__kept = rules.run('p'); rules.ctx.__probe = hero
    rules.run('p=__probe')
    try { fn.call(self) } catch (e) { throw no('it stopped with ' + (e && e.message)) } finally { rules.run('p=__kept'); delete rules.ctx.__kept; delete rules.ctx.__probe }
    return log
  }
  const primes = [3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67, 71, 73]
  const runs = [trial(() => 0), trial(() => 1), trial(() => 2), trial((k, i) => primes[i % primes.length] + 100 * Math.floor(i / primes.length)), trial((k, i) => 211 - 2 * i)]
  const n = runs[0].length
  if (!n) throw no('it changes nothing on the hero')
  if (runs.some(r => r.length !== n || r.some((s, i) => s.k !== runs[0][i].k))) throw no('what it changes depends on the numbers')
  const ops = []
  for (let i = 0; i < n; i++) {
    const steps = runs.map(r => r[i]), k = steps[0].k, fits = []
    if (steps.every(s => s.read)) {
      const mul = steps[1].v, add = steps[0].v            // from the runs that start at 1 and at 0
      if (typeof mul === 'number' && mul !== 1 && steps.every(s => Object.is(s.v, s.cur * mul))) fits.push(['mul', k, num(mul)])
      if (typeof mul === 'number' && mul !== 1 && steps.every(s => Object.is(s.v, (s.cur || 1) * mul))) fits.push(['mulOr1', k, num(mul)])
      if (typeof add === 'number' && add !== 0 && steps.every(s => Object.is(s.v, s.cur + add))) fits.push(['add', k, num(add)])
    } else if (steps.every(s => !s.read)) {
      const v = steps[0].v
      if (['number', 'boolean', 'string'].includes(typeof v) && steps.every(s => Object.is(s.v, v))) fits.push(['set', k, typeof v === 'number' ? num(v) : v])
      for (const g of new Set(steps[0].reads)) if (g !== k && steps.every(s => s.reads.includes(g) && Object.is(s.v, s.vals.get(g)))) fits.push(['copy', k, g])
    }
    if (fits.length !== 1) throw no(`its change of "${k}" is ${fits.length ? 'explained in more than one way' : 'not a plain multiply, add, set or copy'}`)
    ops.push(fits[0])
  }
  return ops
}

// ---- the files ----
function tableText(head, rows) {
  return JSON.stringify(head).slice(0, -1) + (rows.length ? ',"rows":[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]}\n' : ',"rows":[]}\n')
}
function idsText(snap, classes, problems) {
  const lines = ['class_name ContentIds', 'extends RefCounted', '## Generated by tools/port/export.cjs. Do not edit: run the exporter.',
    '## The position of a row in its table (godot/data/content/<table>.json, "order"), for the tables listed under "ids"',
    '## in tools/port/export-classes.json. Whole numbers only: a number with a fraction is never generated into a script.']
  const used = new Set()
  for (const [table, prefix] of Object.entries(classes.c.ids || {})) {
    const t = snap.tables.get(table)
    if (!t) { problems.push(`export-classes.json asks for the ids of ${table}, which is not an exported table`); continue }
    if (!t.head.order.length) { problems.push(`export-classes.json asks for the ids of ${table}, whose rows have no names`); continue }
    if (!/^[A-Z][A-Z0-9]*$/.test(prefix) || prefix === 'N') { problems.push(`export-classes.json gives ${table} the prefix "${prefix}": a prefix is capital letters and digits, and not N`); continue }
    lines.push('', `# ${table}.json`)
    const take = name => { const ok = /^[A-Z][A-Z0-9_]*$/.test(name) && !used.has(name); if (!ok) problems.push(`${table} gives the constant ${name}, which is ${used.has(name) ? 'already taken' : 'not a name'}`); used.add(name); return ok }
    t.head.order.forEach((id, i) => {
      const name = prefix + '_' + id.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toUpperCase()
      if (take(name)) lines.push(`const ${name}: int = ${i}`)
    })
    if (take('N_' + prefix)) lines.push(`const N_${prefix}: int = ${t.head.order.length}`)       // how many rows; N_ cannot meet a row's name
  }
  return lines.join('\n') + '\n'
}
function buildFiles(snap, problems) {
  const files = new Map(), taken = new Set(OWN_FILES)
  for (const [name, t] of snap.tables) {
    if (taken.has(name.toLowerCase())) problems.push(`the table ${name} would get a file name that is already taken`)
    taken.add(name.toLowerCase())
    files.set(name + '.json', tableText(t.head, t.rows))
  }
  files.set('consts.json', tableText({ schema: 1, name: 'consts', from: '', kind: 'list', order: snap.consts.map(x => x.name) }, snap.consts))
  files.set('js_functions.json', tableText({ schema: 1, name: 'js_functions', count: { top: snap.counts.functions, inTables: snap.counts.fields, handedToPage: snap.counts.handed } }, snap.functions))
  return files
}

// The commit of the JavaScript game the export was made from: the newest one in this checkout's history that changed
// a rule file. null when the game folder has no history (a copy, or a checkout with only the last commit).
function baseCommit(rules) {
  const git = a => cp.execFileSync('git', ['-C', rules.dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  const paths = rules.order.map(n => path.relative(rules.dir, rules.files[n].path).replace(/\\/g, '/'))
  try {
    if (git(['rev-parse', '--is-inside-work-tree']) !== 'true') return { base: null, why: 'the game folder is not in a git checkout' }
    if (git(['rev-parse', '--is-shallow-repository']) === 'true') return { base: null, why: 'this checkout holds only part of the history' }
    const base = git(['log', '-1', '--format=%H', '--', ...paths])
    if (!base) return { base: null, why: 'the rule files are not in the repository' }
    return { base, dirty: git(['status', '--porcelain', '--', ...paths]) !== '' }
  } catch (e) { return { base: null, why: 'the game folder is not in a git checkout' } }
}

// ---- trial fights: a table must be the same after the game has been played ----
// The fight of tests/parity/rec.cjs: a fresh account, the bot that runs from the foes, the first card of every deal.
function trialFight(rules, hero, secs) {
  const run = rules.run
  rules.ctx.__trialKept = { isUnlocked: run('isUnlocked'), resize: run('resize') }      // the fight's stand-ins go again afterwards
  run(`isUnlocked=()=>true;resize=function(){scale=1;W=1280;H=720};resize();chosen=${hero};stage=${hero % run('stages.length')};peril=0`)
  run('ready()'); run('start()')
  if (run('state') !== 'running') throw new Error('trial fight: start() did not start for hero ' + hero)
  const bot = run(`(function(){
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
  })`)
  const pick = run('(function(o){const ch=!o.choices?artChoices(3):o.choices.length?o.choices.slice():[];try{if(ch[0])ch[0].apply()}finally{resume()}})')
  const tick = rules.ctx.tick
  let picks = 0
  for (let i = 0; i < secs * 60 && run('state') === 'running'; i++) {
    rules.now += 1000 / 60
    bot(); tick(1 / 60)
    while (rules.choices.length) { pick(rules.choices.shift()); picks++ }
  }
  run('end(false,true)')        // the hero falls: the run is paid out to the account
  run('isUnlocked=__trialKept.isUnlocked;resize=__trialKept.resize'); delete rules.ctx.__trialKept
  return { kills: run('kills'), level: run('p.level'), picks, state: run('state') }
}

// ---- main ----
function main() {
  const problems = [], notes = []
  const classes = readClasses(problems)
  const rules = RV.load({ dir: GAME, names: true })
  let snap, files, ids, base
  try {
    if (rules.draws()) problems.push(`the rule files drew ${rules.draws()} random numbers while loading: a table could differ from one load to the next`)
    rules.pageLoad()
    snap = snapshot(rules, classes, problems, true)
    files = buildFiles(snap, problems)
    ids = idsText(snap, classes, problems)
    base = baseCommit(rules)
  } finally { rules.close() }
  if (rules.errors.length) problems.push(`the game reported ${rules.errors.length} errors while loading: ${rules.errors[0]}`)
  if (snap.inState.length) notes.push(`${snap.inState.length} functions sit inside state and have no fingerprint of their own: ${snap.inState.slice(0, 6).join(', ')}${snap.inState.length > 6 ? ', ...' : ''}`)

  // every function text the account's hand-written map has to know (milestone M2 writes the map)
  const texts = new Set()
  JSON.stringify([...snap.tables.values()].map(t => t.rows), (k, v) => { if (v && typeof v === 'object' && typeof v.$fn === 'string' && typeof v.text === 'string') texts.add(v.text); return v })
  if (fs.existsSync(FX_MAP)) {
    const known = JSON.parse(fs.readFileSync(FX_MAP, 'utf8'))
    for (const t of texts) if (!Object.prototype.hasOwnProperty.call(known, t)) problems.push(`account/fx_map.json has no entry for the function text  ${t}`)
  } else notes.push(`account/fx_map.json is not written yet (milestone M2): ${texts.size} different function texts wait for it`)

  // The same game loaded again and played must give the same tables, byte for byte. That is part of writing the
  // export. A check does not repeat it: the manifest names the rule files the fights were played with.
  let trials = null
  if (CHECK) { try { trials = JSON.parse(fs.readFileSync(path.join(CONTENT, 'manifest.json'), 'utf8')).trials || null } catch (e) {} }
  else if (!FIGHTS) notes.push('the trial fights were skipped (--no-fights): such an export is for a test, not for the repository')
  else if (!problems.length && !snap.unclassified.length) {
    const heroes = snap.tables.get('heroes').rows.length
    let trialKills = 0, trialPicks = 0
    for (let hero = 0; hero < heroes && !problems.length; hero++) {
      const r2 = RV.load({ dir: GAME })          // without the inspector, which slows a fight down; the names are the same
      r2.names = rules.names
      try {
        r2.pageLoad()
        const f = trialFight(r2, hero, TRIAL_SECS)
        trialKills += f.kills; trialPicks += f.picks
        if (!(f.kills > 0 && f.picks > 0)) problems.push(`the trial fight of hero ${hero} killed ${f.kills} foes and took ${f.picks} cards: the trial is broken`)
        const p2 = [], s2 = snapshot(r2, classes, p2, false), again = buildFiles(s2, p2)
        const changed = [...files.keys()].filter(n => n !== 'js_functions.json' && again.get(n) !== files.get(n))
        // the functions themselves: a rule could put another function in a function's place while the game is played
        const was = new Map(snap.functions.slice(0, snap.counts.functions + snap.counts.fields).map(x => [x.id, x.src])), now = new Map(s2.functions.map(x => [x.id, x.src]))
        const swapped = [...new Set([...was.keys(), ...now.keys()])].filter(id => was.get(id) !== now.get(id))
        if (swapped.length) problems.push(`after a fight of ${TRIAL_SECS} s with hero ${hero} these functions are not what they were when the game loaded: ${swapped.slice(0, 8).join(', ')}${swapped.length > 8 ? ', ...' : ''}. The port translates the functions the game loads: a rule that puts another function in their place while the game is played has to be ported by hand.`)
        if (r2.errors.length) problems.push(`the game reported an error in the trial fight of hero ${hero}: ${r2.errors[0]}`)
        if (changed.length || p2.length) problems.push(`after a fight of ${TRIAL_SECS} s with hero ${hero} (${f.kills} kills, level ${f.level}, ${f.picks} cards taken) these are not what they were when the game loaded: ${changed.join(', ') || p2[0]}. A table does not change while the game is played: what changes is state.`)
      } finally { r2.close() }
    }
    if (!problems.length) {
      trials = { fights: heroes, secs: TRIAL_SECS, kills: trialKills, cards: trialPicks }
      notes.push(`${heroes} trial fights of ${TRIAL_SECS} s, one per hero (${trialKills} kills, ${trialPicks} cards taken): every table and every function is the same afterwards`)
    }
  }

  const game = {}
  for (const n of rules.order) game[n] = sha256(fs.readFileSync(rules.files[n].path))
  const hashes = {}
  for (const [n, text] of files) hashes[n] = sha256(Buffer.from(text, 'utf8'))
  const manifest = { schema: 1, base: base.base, order: rules.order, game, files: hashes, content_ids: sha256(Buffer.from(ids, 'utf8')), trials,
    count: { names: snap.counts.names, ...Object.fromEntries(CLASSES.map(k => [k, snap.counts.byClass[k] || 0])), tableFiles: snap.tables.size, consts: snap.consts.length,
      functions: snap.counts.functions, functionsInTables: snap.counts.fields, functionsHandedToPage: snap.counts.handed } }
  files.set('manifest.json', JSON.stringify(manifest, null, 1) + '\n')
  if (base.base === null) notes.push('no base commit: ' + base.why)

  const u = snap.unclassified
  if (u.length) { console.log(`${u.length} names of the rule files are not sorted yet. Add each to tools/port/export-classes.json, under its file and its class (${CLASSES.join(', ')}):`); for (const x of u) console.log('  ' + x) }
  console.log(`${snap.counts.names} names in ${rules.order.length} rule files: ${CLASSES.map(k => `${snap.counts.byClass[k] || 0} ${k}`).join(', ')}`)
  console.log(`${snap.tables.size} table files and ${snap.consts.length} single values; fingerprints of ${snap.counts.functions} functions, ${snap.counts.fields} functions inside tables and ${snap.counts.handed} handed to the page`)
  for (const n of notes) console.log('note: ' + n)
  const done = word => { console.log(`EXPORT ${word}, ${u.length} unclassified`); process.exitCode = word === 'WRITTEN' || word === 'CURRENT' ? 0 : 1 }
  if (problems.length || u.length) { for (const p of problems) console.log('PROBLEM: ' + p); return done('FAILED') }

  const disk = n => n === 'content_ids.gd' ? IDS_FILE : path.join(CONTENT, n)
  const all = new Map([...files, ['content_ids.gd', ids]])
  if (CHECK) {
    const stale = []
    for (const [n, text] of all) {
      if (!fs.existsSync(disk(n))) { stale.push(n + ' is missing'); continue }
      const have = fs.readFileSync(disk(n), 'utf8')
      if (have === text) continue
      const before = stale.length
      if (n === 'manifest.json') {
        let old = null; try { old = JSON.parse(have) } catch (e) {}
        if (old && base.base === null && JSON.stringify({ ...old, base: null }) === JSON.stringify(manifest)) { console.log('note: the base commit was not compared'); continue }
        if (old && JSON.stringify(old.order) !== JSON.stringify(rules.order)) stale.push('index.html loads the rule files in another order than at the export')
        if (old) for (const k of rules.order) if ((old.game || {})[k] !== game[k]) stale.push(`${k} has changed since the export`)
        if (old && base.base !== null && old.base !== base.base) stale.push(`the export names commit ${String(old.base).slice(0, 7)}; the rule files were last changed in ${base.base.slice(0, 7)}`)
      } else if (n === 'js_functions.json') {
        const read = t => new Map(t.split('\n').filter(l => l.startsWith('{"id"')).map(l => { const o = JSON.parse(l.replace(/,$/, '')); return [o.id, o.src] }))
        const was = read(have), now = read(text), list = []
        for (const [id, src] of now) if (!was.has(id)) list.push('new ' + id); else if (was.get(id) !== src) list.push('changed ' + id)
        for (const id of was.keys()) if (!now.has(id)) list.push('gone ' + id)
        if (list.length) stale.push(`${list.length} functions: ${list.slice(0, 25).join(', ')}${list.length > 25 ? ', ...' : ''}`)
      }
      if (stale.length === before) stale.push(n + ' differs')
    }
    if (fs.existsSync(CONTENT)) for (const n of fs.readdirSync(CONTENT)) if (!all.has(n)) stale.push(n + ' is in data/content but is not written by the exporter')
    if (!trials && fs.existsSync(disk('manifest.json'))) stale.push('the export was written without its trial fights (--no-fights)')
    if (stale.length) {
      for (const s of stale) console.log('STALE: ' + s)
      console.log('The game is not what it was at the export. Run  node tools/port/export.cjs  and commit what it writes.')
      return done('STALE')
    }
    return done('CURRENT')
  }
  if (base.dirty) { console.log('PROBLEM: the rule files have changes that are not committed. The export names the commit it was made from: commit them first.'); return done('FAILED') }
  fs.mkdirSync(CONTENT, { recursive: true }); fs.mkdirSync(path.dirname(IDS_FILE), { recursive: true })
  let wrote = 0
  for (const [n, text] of all) if (!fs.existsSync(disk(n)) || fs.readFileSync(disk(n), 'utf8') !== text) { fs.writeFileSync(disk(n), text); wrote++ }
  for (const n of fs.readdirSync(CONTENT)) if (n.endsWith('.json') && !all.has(n)) { fs.unlinkSync(path.join(CONTENT, n)); console.log('removed ' + n + ': the exporter no longer writes it') }
  console.log(`${wrote} of ${all.size} files were new or changed, in ${path.relative(ROOT, OUT).replace(/\\/g, '/') || OUT}`)
  return done('WRITTEN')
}
try { main() } catch (e) {
  console.log(e && e.stack || String(e))
  console.log('EXPORT FAILED, the tool stopped: ' + String(e && e.message || e).split('\n')[0])
  process.exitCode = 1
}
