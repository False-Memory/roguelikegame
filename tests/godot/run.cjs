'use strict'
// The Godot port's test command.
//   node tests/godot/run.cjs core [<suite>...]     run those suites: folders under godot/tests/, with the folders inside them
//   node tests/godot/run.cjs all                   every suite except selftest
//   node tests/godot/run.cjs --jobs=8 all          the same tests, every test file in a Godot of its own, 8 at a time
//   node tests/godot/run.cjs --selftest            prove that the runner fails when it must
// Last line: GODOT SUITES PASSED, or the reasons and GODOT SUITES FAILED (exit code 1).
// Godot exits with code 0 even after a script error, so the exit code is never used: the output is read.
const fs = require('fs'), path = require('path'), cp = require('child_process')

const ROOT = path.resolve(__dirname, '..', '..')
const GODOT_DIR = path.join(ROOT, 'godot')
const TESTS_DIR = path.join(GODOT_DIR, 'tests')
const SELF_DIR = path.join(TESTS_DIR, 'selftest')
const OUT = path.join(ROOT, 'tests', 'out', 'godot')
const DEFAULT_GODOT = 'C:/Users/Daniel Tian/godot/engine/Godot_v4.8-stable_win64_console.exe'
// "Unicode parsing error": Godot replaced or dropped characters while building a String, and carried on
const BAD = /SCRIPT ERROR|ERROR|WARNING|Parse Error|Failed to load|Cannot|Invalid|Unicode parsing error|were replaced with/
// GDScript warnings that project.godot must turn into errors: Godot prints nothing for a plain warning.
const STRICT = ['untyped_declaration', 'unsafe_property_access', 'unsafe_method_access', 'unsafe_call_argument', 'integer_division',
  'narrowing_conversion', 'standalone_expression', 'confusable_capture_reassignment']
// Folders under godot/ whose scripts may use await (a view, a menu). Rules and tests never wait: code that
// waits stops there without a word when it is called without await.
// view/audio: SoundSynth's renderer pauses between frames in a build without threads (SoundSynth.make); its
// synchronous callers (render, stream) give it a Job with no time limit, so it never waits for them.
const AWAIT_ALLOWED = ['view/audio']
const rel = p => path.relative(ROOT, p).replace(/\\/g, '/')
const isGd = name => /\.gd$/i.test(name)
const linesWith = (code, re) => code.split('\n').map((l, i) => (re.test(l) ? i + 1 : 0)).filter(Boolean)

function finish(reasons) {
  if (!reasons.length) { console.log('GODOT SUITES PASSED'); process.exit(0) }
  for (const r of reasons) console.log('REASON: ' + r)
  console.log('GODOT SUITES FAILED'); process.exit(1)
}

function findGodot() {
  const c = process.env.GODOT || DEFAULT_GODOT
  if (fs.existsSync(c)) return c
  console.log(`Godot 4.8 console program not found at '${c}'.\nSet the environment variable GODOT to its path, e.g.  GODOT="C:/path/Godot_v4.8-stable_win64_console.exe" node tests/godot/run.cjs all`)
  console.log('GODOT SUITES FAILED'); process.exit(1)
}

function runGodot(godot, args, logName) {
  const t0 = Date.now()
  const r = cp.spawnSync(godot, ['--headless', '--path', GODOT_DIR, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: (Number(process.env.GODOT_TIMEOUT_MIN) || 30) * 60 * 1000 })   // a loop that never ends is stopped
  const text = (r.stdout || '') + (r.stderr || '') + (r.error ? '\nERROR: could not run Godot: ' + r.error.message : '')
  fs.writeFileSync(path.join(OUT, logName), text)
  return { text, secs: (Date.now() - t0) / 1000 }
}

// The same tests as one run of the suites, with each test file in its own Godot. The answers are put together again:
// one PASS line for a suite, and only when every one of its files passed.
// The slowest file alone would take as long as all the others together, so its tests are shared out as well.
const BY_TEST = ['endless/test_swarm_rivals.gd']
async function runSideBySide(godot, suites, jobs) {
  const t0 = Date.now()
  const work = []
  for (const s of suites) {
    const dir = path.join(TESTS_DIR, s)
    const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^test_.*\.gd$/.test(f)).sort() : []
    if (!files.length) work.push({ s, arg: s })
    for (const f of files) {
      const names = BY_TEST.includes(s + '/' + f) ? [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/^func (test_\w+)/gm)].map(m => m[1]) : []
      if (names.length) work.unshift(...names.map(n => ({ s, arg: s + '@' + f + '@' + n })))
      else work.push({ s, arg: s + '@' + f })
    }
  }
  let next = 0
  const one = async () => {
    while (next < work.length) {
      const w = work[next++], t = Date.now()
      w.text = await new Promise(done => cp.execFile(godot, ['--headless', '--path', GODOT_DIR, '--script', 'res://tests/run_all.gd', '--', w.arg],
        { encoding: 'utf8', maxBuffer: 1 << 28, timeout: (Number(process.env.GODOT_TIMEOUT_MIN) || 30) * 60 * 1000 },
        (e, out, err) => done((out || '') + (err || '') + (e && e.killed ? '\nERROR: Godot was stopped: ' + e.message : e && typeof e.code === 'string' ? '\nERROR: could not run Godot: ' + e.message : ''))))
      w.secs = (Date.now() - t) / 1000
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, work.length) }, one))
  const out = []
  let whole = true
  for (const s of suites) {
    let tests = 0, asserts = 0, ok = true
    for (const w of work.filter(x => x.s === s)) {
      const lines = w.text.split(/\r?\n/)
      const m = lines.map(l => /^PASS (\S+) tests=(\d+) asserts=(\d+)$/.exec(l)).find(x => x && x[1] === w.arg)
      if (m) { tests += +m[2]; asserts += +m[3] } else { ok = false; out.push(`FAIL ${s} ${w.arg}: no PASS line`) }
      if (!lines.includes('RUN_ALL done')) whole = false
      out.push(...lines.filter(l => l !== 'RUN_ALL done' && !l.startsWith('PASS ')).map(l => l.replace(`${w.arg} `, s + ' ')))
    }
    if (ok) out.push(`PASS ${s} tests=${tests} asserts=${asserts}`)
  }
  if (whole) out.push('RUN_ALL done')
  const text = out.join('\n')
  fs.writeFileSync(path.join(OUT, 'run.log'), text)
  console.log('slowest files: ' + work.sort((a, b) => b.secs - a.secs).slice(0, 5).map(w => `${w.arg} ${w.secs.toFixed(0)} s`).join(', '))
  return { text, secs: (Date.now() - t0) / 1000 }
}

// Every folder at or below godot/tests/<name> that holds scripts is a suite, so a test one folder down is not passed
// over. A folder that holds only helpers (support_*.gd) is not a suite.
function suitesUnder(name) {
  const out = []
  const walk = r => {
    const dir = path.join(TESTS_DIR, r)
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return
    const ents = fs.readdirSync(dir, { withFileTypes: true })
    if (ents.some(d => d.isFile() && isGd(d.name) && !/^support_.*\.gd$/.test(d.name))) out.push(r)
    for (const d of ents) if (d.isDirectory()) walk(r + '/' + d.name)
  }
  walk(name)
  return out.length ? out : [name]      // an empty or missing folder stays in the list: run_all.gd reports it
}

function suiteList(args) {
  args = args.map(s => s.replace(/\\/g, '/').split('/').filter(Boolean).join('/')).filter(Boolean)     // "core/" is "core"
  if (args.some(s => s.split('/').includes('..'))) finish(['a suite name may not hold ".."'])
  if (args.length === 1 && args[0] === 'all') {
    args = fs.readdirSync(TESTS_DIR, { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'selftest').map(d => d.name).sort()
  }
  return [...new Set(args.flatMap(suitesUnder))]
}

// GDScript text with comments and the insides of strings blanked. Line breaks stay, so every line keeps its number.
function codeOnly(text) {
  let out = '', i = 0
  const n = text.length
  while (i < n) {
    const c = text[i]
    if (c === '#') { while (i < n && text[i] !== '\n') { out += ' '; i++ } continue }
    if (c === '"' || c === "'") {
      const q = text.startsWith(c + c + c, i) ? c + c + c : c
      i += q.length; out += '"'
      while (i < n && !text.startsWith(q, i)) {
        if (q.length === 1 && text[i] === '\n') break                        // an unclosed one-line string ends with its line
        if (text[i] === '\\' && i + 1 < n) { out += text[i + 1] === '\n' ? ' \n' : '  '; i += 2; continue }
        out += text[i] === '\n' ? '\n' : ' '; i++
      }
      if (text.startsWith(q, i)) i += q.length
      out += '"'
      continue
    }
    out += c; i++
  }
  return out
}

// GDScript keeps ONE constant for 0.0 and -0.0 in a function, and the first one written is used for both
// (measured in Godot 4.8: godot/AGENTS.md). A negative-zero literal can so turn every later 0.0 of its function
// into -0.0. Returns the numbers of the lines where one starts. "x - 0.0" is a subtraction and is let through.
// A line marked "# negzero-ok" is let through too: that is for a test's input list inside one constant array.
const NUM = String.raw`(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?`
const UNARY_AFTER = new Set(['return', 'in', 'and', 'or', 'not', 'if', 'else', 'elif', 'while', 'match', 'when', 'await', 'yield'])
function negZeroLines(text) {
  const src = text.replace(/\r\n/g, '\n')
  const marked = src.split('\n').map(l => /#\s*negzero-ok/.test(l))
  // \u0001 stands for a line break after a backslash: the statement goes on
  let code = codeOnly(src).replace(/\\\n/g, ' \u0001')
  const wrapped = new RegExp(String.raw`\(([\s\u0001]*${NUM}[\s\u0001]*)\)`, 'g')   // -(0.0) is -0.0: brackets round a bare number are dropped
  for (let was = ''; was !== code;) { was = code; code = code.replace(wrapped, ' $1 ') }
  const hits = new Set()
  for (const m of code.matchAll(new RegExp(String.raw`-[\s\u0001]*(${NUM})(?![\w.])`, 'g'))) {
    const lit = m[1].replace(/_/g, '')
    if (!/[.eE]/.test(lit) || Number(lit) !== 0) continue                     // an int zero has no sign
    const upTo = code.slice(0, m.index)
    let depth = 0
    for (const ch of upTo) { if (ch === '(' || ch === '[' || ch === '{') depth++; else if (ch === ')' || ch === ']' || ch === '}') depth-- }
    // inside brackets a line break does not end the expression; outside them a "-" first on its line is a sign
    const before = upTo.replace(depth > 0 ? /[\s\u0001]+$/ : /[ \t\u0001]+$/, '')
    let unary = true                                                          // after an operator, a bracket or a comma, or first in its statement
    if (/[\w)\]}"]/.test(before.slice(-1))) {                                 // after a value it is a subtraction, unless that word is a keyword
      const w = /[A-Za-z_]\w*$/.exec(before)
      unary = !!w && UNARY_AFTER.has(w[0])
    }
    const line = upTo.split(/[\n\u0001]/).length
    if (unary && !marked[line - 1]) hits.add(line)
  }
  return [...hits].sort((x, y) => x - y)
}

function gdFiles(dir, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name)
    if (d.isDirectory()) { if (d.name !== '.godot') gdFiles(p, out) } else if (isGd(d.name)) out.push(p)
  }
  return out
}

async function main(args) {
  const j = args.find(a => /^--jobs=\d+$/.test(a)), jobs = j ? +j.slice(7) : 1
  args = args.filter(a => a !== j)
  fs.mkdirSync(OUT, { recursive: true })
  const godot = findGodot()
  const suites = suiteList(args)
  const reasons = []
  if (!suites.length) finish(['no suite given (use a suite name or "all")'])

  // (a) static checks
  const a = fs.readFileSync(path.join(GODOT_DIR, 'core', 'det_math_v8.gd')), b = fs.readFileSync(path.join(ROOT, 'tools', 'detmath', 'godot', 'det_math_v8.gd'))
  if (!a.equals(b)) reasons.push('godot/core/det_math_v8.gd is not byte-identical to tools/detmath/godot/det_math_v8.gd')
  const proj = fs.readFileSync(path.join(GODOT_DIR, 'project.godot'), 'utf8')
  if (!/^config\/use_custom_user_dir=true$/m.test(proj)) reasons.push('project.godot lacks application/config/use_custom_user_dir=true')
  if (!/^config\/custom_user_dir_name="SwornToTheEnd"$/m.test(proj)) reasons.push('project.godot lacks custom_user_dir_name="SwornToTheEnd"')
  for (const w of STRICT) if (!new RegExp(`^gdscript/warnings/${w}=2$`, 'm').test(proj)) reasons.push(`project.godot lacks gdscript/warnings/${w}=2 (the port treats this warning as an error)`)
  for (const s of suites) {
    const dir = path.join(TESTS_DIR, s)
    if (!fs.existsSync(dir)) continue
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      if (d.isFile() && isGd(d.name) && !/^(test|support)_.*\.gd$/.test(d.name)) reasons.push(`${rel(path.join(dir, d.name))} is neither test_*.gd nor support_*.gd: it would be skipped without a word`)
    }
  }
  for (const f of gdFiles(GODOT_DIR)) {
    // every self-test case is wrong on purpose: it is read only when that very suite is run
    if (f.startsWith(SELF_DIR + path.sep) && !suites.some(s => f.startsWith(path.join(TESTS_DIR, s) + path.sep))) continue
    const text = fs.readFileSync(f, 'utf8')
    const code = codeOnly(text)
    const aw = linesWith(code, /\bawait\b/)
    if (aw.length && !AWAIT_ALLOWED.some(d => f.startsWith(path.join(GODOT_DIR, d) + path.sep))) reasons.push(`await in ${rel(f)} line ${aw.join(', ')}: rules and tests run to their end in one call (a folder that may wait is listed in AWAIT_ALLOWED in tests/godot/run.cjs)`)
    if (f.startsWith(TESTS_DIR + path.sep)) {
      const inner = linesWith(code, /^[ \t]+(?:static[ \t]+)?func[ \t]+test_/)
      if (inner.length) reasons.push(`${rel(f)} line ${inner.join(', ')}: a test_* method inside an inner class is never run; write it at the top level of the file`)
    }
    const hit = negZeroLines(text)
    if (hit.length) reasons.push(`negative-zero literal in ${rel(f)} line ${hit.join(', ')}: 0.0 and -0.0 share one constant per function, see godot/AGENTS.md; compute it from a variable`)
  }

  // (a2) the Node side of a suite (tests/godot/expect/<suite>.cjs) may hand Godot input files: prepare(dir) writes them
  //      into godot/tests/<suite>/gen/ (not in git) before the run, and verify(dir) reads Godot's answers after it
  const node = {}
  for (const s of suites) {
    const ef = path.join(__dirname, 'expect', s + '.cjs')
    if (!fs.existsSync(ef)) continue
    node[s] = require(ef)
    if (node[s].prepare) node[s].prepare(path.join(TESTS_DIR, s, 'gen'))
  }

  // (b) import, (c) run
  const imp = runGodot(godot, ['--import'], 'import.log')
  const run = jobs > 1 ? await runSideBySide(godot, suites, jobs) : runGodot(godot, ['--script', 'res://tests/run_all.gd', '--', ...suites], 'run.log')
  console.log(`import ${imp.secs.toFixed(1)} s, run ${run.secs.toFixed(1)} s`)

  // (d) bad lines
  for (const [name, o] of [['import', imp], ['run', run]]) {
    const bad = o.text.split(/\r?\n/).filter(l => BAD.test(l))
    if (bad.length) reasons.push(`${name} output has ${bad.length} error/warning line(s): ${bad.slice(0, 3).join(' | ')}`)
  }

  // (e) PASS lines and RUN_ALL done
  const lines = run.text.split(/\r?\n/)
  const asserts = {}
  for (const s of suites) {
    const p = lines.find(l => l.startsWith(`PASS ${s} `))
    if (!p) {
      const f = lines.filter(l => l.startsWith(`FAIL ${s} `) || l.startsWith(`FAILED ${s} `))
      reasons.push(`no PASS line for suite ${s}` + (f.length ? ': ' + f.slice(0, 5).join(' | ') : ''))
      continue
    }
    const m = / tests=(\d+) asserts=(\d+)$/.exec(p)
    if (!m) reasons.push(`PASS line of suite ${s} is not "tests=<n> asserts=<n>": ${p}`)
    else asserts[s] = +m[2]
  }
  if (!lines.includes('RUN_ALL done')) reasons.push('RUN_ALL done is missing (the runner stopped early)')

  // (f) CHECK lines against Node; a suite that judged nothing has not passed
  for (const s of suites) {
    const got = {}
    for (const l of lines) {
      const m = /^CHECK (\S+) (\S+) (.*)$/.exec(l)
      if (!m || m[1] !== s) continue
      if (m[2] in got) reasons.push(`CHECK ${s} ${m[2]} printed twice`)
      got[m[2]] = m[3]
    }
    const want = node[s] && node[s].expect ? node[s].expect() : {}
    let n = 0
    const differ = []
    for (const k of Object.keys(got)) {
      n++
      if (!(k in want)) reasons.push(`CHECK ${s} ${k} has no expectation in Node`)
      else if (String(want[k]) !== got[k]) differ.push(`CHECK ${s} ${k} differs: Godot ${got[k]}, Node ${want[k]}`)
    }
    reasons.push(...differ.slice(0, 5))      // the first few say enough: one wrong function can make a hundred lines differ
    if (differ.length > 5) reasons.push(`${differ.length - 5} more CHECK lines of suite ${s} differ`)
    for (const k of Object.keys(want)) if (!(k in got)) reasons.push(`expectation ${s} ${k} has no CHECK line from Godot`)
    if (asserts[s] === 0 && n === 0) reasons.push(`suite ${s} made no assertion and printed no CHECK line`)
    if (node[s] && node[s].verify) for (const r of node[s].verify(path.join(TESTS_DIR, s, 'gen'))) reasons.push(`suite ${s}: ${r}`)
    console.log(`suite ${s}: ${n} CHECK lines compared`)
  }
  finish(reasons)
}

function selftest() {
  let allOk = true

  // 1. the negative-zero finder on its own
  const samples = [
    ['var a: float = -0.0', true], ['var a: float = - 0.0', true], ['x = -.0', true], ['x = -0.', true], ['x = -0e3', true],
    ['x = -00.000', true], ['f(1.0, -0.0)', true], ['x = -0.0_0', true], ['x = y * 0.0 + -0.0  # mixed', true], ['return -0.0', true],
    ['x = a if c else -0.0', true], ['x = (-0.0)', true], ['x = -(0.0)', true], ['x = [-0.0]', true], ['x = n - -0.0', true],
    ['var z: float = -\\\n\t0.0', true], ['var z: float = (\n\t-\n\t0.0)', true], ['var a: float = 1.0\n-0.0', true],
    ['var d: Dictionary = {"k": -0.0}', true], ['var f: Callable = func() -> float: return -0.0', true],
    ['x = -0.05', false], ['x = -1.0', false], ['x = a - 0.5', false], ['x = y * 0.0  # -0.0 here', false], ['s = "-0.0"', false],
    ["s = '-0.0'", false], ['x = -0', false], ['x = 1.5e-0', false], ['x = -_d(0x3F2A01A019C161D5)', false], ['x = -0x0', false],
    ['const XS: Array[float] = [0.0, -0.0]  # negzero-ok: data', false], ['x = -e5', false], ['x = -0.0001', false],
    ['var q: float = r - 0.0', false], ['x = f(a) - 0.0', false], ['x = a[i] - 0.0', false], ['x = 2.0 -0.0', false],
    ['x = n - 0.0 * y', false], ['var s: String = """\n-0.0\n"""', false], ['x = my_return - 0.0', false],
    ['var r: float = (a\n\t- 0.0)', false], ['var r: float = a \\\n\t- 0.0', false], ['s = "a # b" + str(n - 0.0)', false],
    ['s = r"\\d-0.0"', false], ['s = "%s-0.0" % n', false],
  ]
  let wrong = 0
  for (const [line, want] of samples) {
    const got = negZeroLines(line).length > 0
    if (got !== want) { wrong++; console.log(`selftest negative-zero finder: WRONG on ${JSON.stringify(line)} (found: ${got}, wanted: ${want})`) }
  }
  console.log(`selftest negative-zero finder: ${samples.length} sample lines, ${wrong} judged wrongly`)
  if (wrong) allOk = false

  // 2. suites that must fail, each for its own reason. A case with GDScript text is a file that must not stay in the
  //    project (Godot refuses it, or its name is wrong on purpose): it is written here and removed again.
  const head = 'extends PortTest\n\n\nfunc test_refused() -> void:\n'
  const cases = [
    ['selftest/failassert', 'no PASS line for suite selftest/failassert'],
    ['selftest/scripterror', 'SCRIPT ERROR'],
    ['selftest/badcheck', 'differs'],
    ['selftest/empty', 'no test files'],
    ['selftest/notests', 'no method named test_*'],
    ['selftest/noasserts', 'made no assertion'],
    ['selftest/typo', 'method testmis is neither test_* nor a helper'],
    ['selftest/innerclass', 'inside an inner class'],
    ['selftest/awaits', 'the method waits'],
    ['selftest/awaithelper', 'await in godot/tests/selftest/awaithelper/test_a.gd line 8'],
    ['selftest/misnamed', 'is neither test_*.gd nor support_*.gd'],
    ['selftest/nested', 'no PASS line for suite selftest/nested/sub'],
    ['selftest/floatcheck', 'was given a float'],
    ['selftest/zerosign', 'minus zero is not plus zero'],
    ['selftest/negzero', 'negative-zero literal in godot/tests/selftest/negzero/test_a.gd line 6'],
    ['selftest/gen_upper', 'test_b.GD is neither test_*.gd nor support_*.gd', head + '\tok(true, "fine, but the file name ends in .GD")\n', 'test_b.GD'],
    ['selftest/gen_parse', 'Parse Error', head + '\tvar x: int = (\n'],
    ['selftest/gen_intdiv', 'Integer division', head + '\tvar a: int = 7\n\tvar b: int = 2\n\tvar c: int = a / b\n\tok(c == 3, "never judged")\n'],
    ['selftest/gen_narrowing', 'Narrowing conversion', head + '\tvar f: float = 2.5\n\tvar n: int = f\n\tok(n == 2, "never judged")\n'],
    ['selftest/gen_untyped', 'has no static type', head + '\tvar a = 5\n\tok(a == 5, "never judged")\n'],
    ['selftest/gen_unsafe', 'is not present on the inferred type', head + '\tvar v: Variant = 5\n\tv.no_such_method()\n\tok(true, "never judged")\n'],
    ['selftest/gen_standalone', 'Standalone expression', head + '\tvar a: int = 1\n\ta == 2\n\tok(a == 1, "never judged")\n'],
    ['selftest/hooksbad', 'suite selftest/hooksbad: out.txt holds what Godot was asked for'],
    ['selftest/gen_capture', 'lambda capture', head + '\tvar total: int = 0\n\tvar add: Callable = func(n: int) -> void:\n\t\ttotal += n\n\tadd.call(2)\n\tok(total == 0, "never judged")\n'],
  ]
  for (const [suite, why, src, fileName] of cases) {
    const dir = path.join(TESTS_DIR, suite)
    let out = '', status = null
    if (src) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, fileName || 'test_a.gd'), src) }
    try {
      const r = cp.spawnSync(process.execPath, [__filename, suite], { encoding: 'utf8' })
      out = r.stdout || ''; status = r.status
    } finally {
      if (src) fs.rmSync(dir, { recursive: true, force: true })
    }
    const good = out.trimEnd().endsWith('GODOT SUITES FAILED') && status === 1 && out.includes(why)
    console.log(`selftest ${suite}: ${good ? 'runner failed as it must' : 'WRONG'}  (needed: "${why}")`)
    if (!good) { allOk = false; console.log(out) }
  }

  // 3. and suites that must pass: a runner that fails everything would otherwise look healthy
  for (const suite of ['selftest/good', 'selftest\\good/', 'selftest/supportparent', 'selftest/hooks']) {
    const g = cp.spawnSync(process.execPath, [__filename, suite], { encoding: 'utf8' })
    const passed = (g.stdout || '').trimEnd().endsWith('GODOT SUITES PASSED') && g.status === 0
    console.log(`selftest ${suite}: ${passed ? 'runner passed as it must' : 'WRONG'}`)
    if (!passed) { allOk = false; console.log(g.stdout || '') }
  }

  // 4. the JavaScript reference that godot/core/js/js_num.gd translates must itself equal V8
  const sc = cp.spawnSync(process.execPath, [path.join(__dirname, 'expect', 'js.cjs'), '--selfcheck'], { encoding: 'utf8' })
  const scOk = sc.status === 0 && (sc.stdout || '').trimEnd().endsWith('JS REFERENCE SELFCHECK PASSED')
  console.log(`selftest reference for JsNum: ${scOk ? 'equal to V8 on every case' : 'WRONG'}`)
  if (!scOk) { allOk = false; console.log(sc.stdout || '') }

  console.log(allOk ? 'RUNNER SELFTEST PASSED' : 'RUNNER SELFTEST FAILED')
  process.exit(allOk ? 0 : 1)
}

const args = process.argv.slice(2)
if (args[0] === '--selftest') selftest(); else main(args)
