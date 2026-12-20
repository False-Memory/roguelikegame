'use strict'
// Proves that the table exporter (tools/port/export.cjs) fails when it must and passes when it must.
//   node tests/port/export-selftest.cjs
// Last line: EXPORT SELFTEST PASSED, or EXPORT SELFTEST FAILED (exit code 1).
// It works on copies of the game and of the export in a temporary folder, which it removes again. The repository is
// only read. node tests/godot/run.cjs --selftest runs it too.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process')
const ROOT = path.resolve(__dirname, '..', '..')
const { GAME, findIn } = require('../lib/paths.cjs')
const RV = require('../lib/rules-vm.cjs')
const EXPORT = path.join(ROOT, 'tools', 'port', 'export.cjs')
const REAL = path.join(ROOT, 'godot'), REAL_CONTENT = path.join(REAL, 'data', 'content')
const CLASSES = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools', 'port', 'export-classes.json'), 'utf8'))
const CURRENT = 'EXPORT CURRENT, 0 unclassified', WRITTEN = 'EXPORT WRITTEN, 0 unclassified', STALE = 'EXPORT STALE, 0 unclassified'
const FAILED = 'EXPORT FAILED, 0 unclassified', STOPPED = /^EXPORT FAILED, the tool stopped: /
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'sworn-export-'))
let allOk = true, cases = 0, made = 0

const run = (...args) => {
  const r = cp.spawnSync(process.execPath, [EXPORT, ...args], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const out = (r.stdout || '') + (r.stderr || '')
  return { out, last: out.trimEnd().split('\n').pop(), status: r.status }
}
const say = (name, ok, detail) => {
  cases++
  console.log(`export selftest ${name}: ${ok ? 'as it must' : 'WRONG'}`)
  if (!ok) { allOk = false; console.log(detail) }
}
// the run must end with the line `last`, with that exit code, and its output must hold every text of `needs`
function must(name, r, last, status, ...needs) {
  const missing = needs.filter(t => !r.out.includes(t))
  const ok = (last instanceof RegExp ? last.test(r.last) : r.last === last) && r.status === status && !missing.length
  say(name, ok, `  wanted the last line ${last} with exit code ${status}` + (missing.length ? ` and the text "${missing.join('", "')}"` : '') +
    `\n  got exit code ${r.status} and:\n` + r.out.trimEnd().split('\n').slice(-10).map(l => '    ' + l.slice(0, 300)).join('\n'))
}
const dir = name => path.join(TMP, name + '-' + (++made))
// a copy of the game's rule files and its index.html: next to each other, or sorted into folders under src/
function copyGame(sorted) {
  const dst = dir(sorted ? 'sorted' : 'game')
  fs.mkdirSync(dst)
  fs.copyFileSync(path.join(GAME, 'index.html'), path.join(dst, 'index.html'))
  for (const f of RV.KINDS.rule) {
    const to = sorted ? path.join(dst, 'src', /^arts/.test(f) ? 'fight/arts' : f === 'game.js' ? 'fight' : 'rules') : dst
    fs.mkdirSync(to, { recursive: true })
    fs.copyFileSync(findIn(GAME, f), path.join(to, f))
  }
  return dst
}
const edit = (file, f) => { const was = fs.readFileSync(file, 'utf8'), now = f(was); if (now === was) throw new Error('selftest: the edit of ' + file + ' changed nothing'); fs.writeFileSync(file, now) }
const changed = (file, f) => { const g = copyGame(false); edit(path.join(g, file), f); return g }
const append = (file, code) => changed(file, t => t + '\n' + code + '\n')
// a copy of the export that is in the repository
function copyExport() {
  const dst = dir('export')
  fs.cpSync(REAL_CONTENT, path.join(dst, 'data', 'content'), { recursive: true })
  fs.mkdirSync(path.join(dst, 'core', 'content'), { recursive: true })
  fs.copyFileSync(path.join(REAL, 'core', 'content', 'content_ids.gd'), path.join(dst, 'core', 'content', 'content_ids.gd'))
  return dst
}
const inExport = (out, name) => name === 'content_ids.gd' ? path.join(out, 'core', 'content', name) : path.join(out, 'data', 'content', name)
const classesWith = f => { const c = JSON.parse(JSON.stringify(CLASSES)); f(c); const p = dir('classes') + '.json'; fs.writeFileSync(p, JSON.stringify(c)); return p }
const filesOf = (d, rel = '') => fs.readdirSync(path.join(d, rel), { withFileTypes: true }).flatMap(e => e.isDirectory() ? filesOf(d, rel + e.name + '/') : [rel + e.name])
const sameFolders = (a, b) => { const fa = filesOf(a).sort(), fb = filesOf(b).sort(); return fa.length > 70 && fa.join('\n') === fb.join('\n') && fa.every(f => fs.readFileSync(path.join(a, f)).equals(fs.readFileSync(path.join(b, f)))) }

function main() {
  // ---- it passes when it must ----
  must('the export in the repository', run('--check'), CURRENT, 0)
  const flat = copyGame(false), sorted = copyGame(true)
  must('a copy of the game without git', run('--check', '--game', flat), CURRENT, 0, 'the base commit was not compared')
  must('the scripts sorted into folders under src/', run('--check', '--game', sorted), CURRENT, 0)
  const o1 = dir('out'), o2 = dir('out'), o3 = dir('out')
  must('writing an export', run('--game', flat, '--out', o1, '--no-fights'), WRITTEN, 0, 'the trial fights were skipped')
  run('--game', flat, '--out', o2, '--no-fights'); run('--game', sorted, '--out', o3, '--no-fights')
  say('written twice: the same bytes', sameFolders(o1, o2), '  the two folders differ: ' + o1 + ' ' + o2)
  say('written from the sorted folders: the same bytes', sameFolders(o1, o3), '  the two folders differ: ' + o1 + ' ' + o3)
  const again = run('--game', flat, '--out', o1, '--no-fights')
  say('written over itself: nothing changes', again.last === WRITTEN && /\n0 of \d+ files were new or changed/.test(again.out), again.out)
  must('an export written without its trial fights is refused by a check', run('--check', '--game', flat, '--out', o1), STALE, 1, 'without its trial fights')

  // ---- the game changes ----
  const fns = fs.readFileSync(path.join(REAL_CONTENT, 'js_functions.json'), 'utf8').split('\n').filter(l => l.startsWith('{"id"')).map(l => JSON.parse(l.replace(/,$/, '')))
  const gameSrc = fs.readFileSync(findIn(GAME, 'game.js'), 'utf8')
  const fn = fns.find(x => x.file === 'game.js' && x.class === 'function' && /^\w+$/.test(x.id) && gameSrc.split('function ' + x.id + '(').length === 2)
  must('a rule function changes', run('--check', '--game', changed('game.js', t => t.replace('function ' + fn.id + '(', 'function ' + fn.id + '(/*selftest*/'))), STALE, 1,
    'changed ' + fn.id, 'game.js has changed since the export')
  must('a table changes', run('--check', '--game', append('data.js', 'heroes[0].dash+=1')), STALE, 1, 'heroes.json differs', 'data.js has changed since the export')
  must('the game gains a name', run('--check', '--game', append('ascent.js', 'const zzSelftest=1')), 'EXPORT FAILED, 1 unclassified', 1, 'ascent.js: zzSelftest (number, const)')
  must('the page loads a new script', run('--check', '--game', changed('index.html', t => t + '<script src="zzselftest.js"></script>')), STOPPED, 1, 'zzselftest.js, which is not listed in KINDS')
  must('the page holds a script with code inside', run('--check', '--game', changed('index.html', t => t + '<script>var zz=1</script>')), STOPPED, 1, 'a script with code inside it')
  must('the page no longer loads a rule file', run('--check', '--game', changed('index.html', t => t.replace(/<script\b[^>]*\bvows\.js[^>]*><\/script>/, ''))), STOPPED, 1, 'no longer loads vows.js')
  must('a shrine blessing calls something', run('--check', '--game', append('game.js', 'evBoons[0].apply=function(){p.dmgMul=Math.max(1,p.dmgMul)}')), FAILED, 1,
    'cannot be read as steps on the hero', "more than the hero's fields")
  must('a shrine blessing is no plain step', run('--check', '--game', append('game.js', 'evBoons[0].apply=function(){p.dmgMul=p.dmgMul*2+1}')), FAILED, 1, 'not a plain multiply, add, set or copy')
  must('a table holds a value with no place in a data file', run('--check', '--game', append('data.js', 'heroes[0].zz=undefined')), FAILED, 1, 'heroes.0.zz is undefined')
  must('a table holds one object twice', run('--check', '--game', append('data.js', 'heroes[0].zz=heroes[1]')), FAILED, 1, 'heroes.1 is the very same object as heroes.0.zz')
  must('a rule file draws a random number while loading', run('--check', '--game', append('data.js', 'Math.random()')), FAILED, 1, 'drew 1 random numbers while loading')
  must('a table holds a text that Godot cannot read', run('--check', '--game', append('data.js', 'heroes[0].zz="a\\u0000b"')), FAILED, 1, "heroes.0.zz holds a text that Godot's reader refuses")
  must('a rule puts another function in a function\'s place during a fight', run('--game', append('game.js', 'function zzSwap(){return 1}\nconst zzEnd=end\nend=function(a,b){zzSwap=function(){return 2};return zzEnd(a,b)}'), '--out', dir('out'),
    '--classes', classesWith(c => c.files['game.js'].function.push('zzSwap', 'zzEnd'))), FAILED, 1, 'these functions are not what they were when the game loaded: zzSwap')
  const ul = fs.readFileSync(path.join(REAL_CONTENT, 'uniqueList.json'), 'utf8').split('\n')[0]
  say('a table that holds the objects of another table says so', /"shared":\[\["uniqueList\.[^"]+","uniques\./.test(ul), '  the head of uniqueList.json: ' + ul.slice(0, 300))

  // ---- the list of classes is wrong ----
  const game = CLASSES.files['game.js'], data = CLASSES.files['data.js']
  must('a name is not sorted', run('--check', '--classes', classesWith(c => c.files['data.js'].table.shift())), 'EXPORT FAILED, 1 unclassified', 1, 'data.js: ' + data.table[0])
  must('a sorted name is no longer in the game', run('--check', '--classes', classesWith(c => c.files['data.js'].table.push('zzGone'))), FAILED, 1, 'zzGone (data.js, table) is in export-classes.json but no longer in the game')
  must('a name is sorted twice', run('--check', '--classes', classesWith(c => c.files['data.js'].state = [data.table[0]])), FAILED, 1, 'lists ' + data.table[0] + ' twice')
  must('a name is sorted under the wrong file', run('--check', '--classes', classesWith(c => { c.files['data.js'].table.shift(); c.files['tree.js'].table.push(data.table[0]) })), FAILED, 1,
    data.table[0] + ' is declared in data.js; export-classes.json has it under tree.js')
  must('a function is sorted as a table', run('--check', '--classes', classesWith(c => { c.files['game.js'].table.push(c.files['game.js'].function.shift()) })), FAILED, 1,
    game.function[0] + ' is a function, but export-classes.json sorts it as table')
  must('a table is sorted as a function', run('--check', '--classes', classesWith(c => { c.files['data.js'].function.push(c.files['data.js'].table.shift()) })), FAILED, 1,
    data.table[0] + ' is a list, but export-classes.json sorts it as a function')
  must('a name is ignored without a reason', run('--check', '--classes', classesWith(c => { delete c.why[Object.keys(c.why)[0]] })), FAILED, 1, 'is ignored without a reason')
  must('a class that does not exist', run('--check', '--classes', classesWith(c => { c.files['data.js'].tables = ['zz'] })), FAILED, 1, '"tables" under data.js is not a class')
  must('a thing handed to the page with a class that does not exist', run('--check', '--classes', classesWith(c => { c.handed.hallActs = 'functon' })), FAILED, 1, '"handed" gives hallActs the class functon')
  must('a pattern that matches no function', run('--check', '--classes', classesWith(c => { c.closures.push('zzGone.*.run') })), FAILED, 1, 'the pattern zzGone.*.run under "closures" matches no function of the game')
  must('state sorted as a table: the trial fights find it', run('--game', flat, '--out', dir('out'), '--classes', classesWith(c => {
    const s = c.files['game.js'].state; s.splice(s.indexOf('kills'), 1); c.files['game.js'].table.push('kills')
  })), FAILED, 1, 'after a fight of', 'consts.json')

  // ---- the export in the repository is not what the tool writes ----
  const fresh = copyExport
  must('a copy of the export', run('--check', '--out', fresh()), CURRENT, 0)
  let e = fresh(); edit(inExport(e, 'heroes.json'), t => t + ' ')
  must('a table file was edited', run('--check', '--out', e), STALE, 1, 'heroes.json differs')
  e = fresh(); fs.unlinkSync(inExport(e, 'heroes.json'))
  must('a table file is missing', run('--check', '--out', e), STALE, 1, 'heroes.json is missing')
  e = fresh(); fs.writeFileSync(inExport(e, 'zz.json'), '{}')
  must('a file the tool does not write', run('--check', '--out', e), STALE, 1, 'zz.json is in data/content but is not written by the exporter')
  e = fresh(); edit(inExport(e, 'content_ids.gd'), t => t.replace(': int = 1\n', ': int = 2\n'))
  must('the constants were edited', run('--check', '--out', e), STALE, 1, 'content_ids.gd differs')
  e = fresh(); edit(inExport(e, 'js_functions.json'), t => t.replace('"id":"' + fn.id + '","file":"game.js","class":"function","src":"' + fn.src + '"', '"id":"' + fn.id + '","file":"game.js","class":"function","src":"00000000"'))
  must('a fingerprint was edited', run('--check', '--out', e), STALE, 1, 'changed ' + fn.id)
  e = fresh(); edit(inExport(e, 'manifest.json'), t => t.replace(/"trials": \{[^}]*\}/, '"trials": null'))
  must('the manifest says no trial fights were played', run('--check', '--out', e), STALE, 1, 'without its trial fights')

  // ---- the map of function texts that milestone M2 writes by hand ----
  e = fresh(); fs.mkdirSync(path.join(e, 'account')); fs.writeFileSync(path.join(e, 'account', 'fx_map.json'), '{}')
  must('a function text that the map does not know', run('--check', '--out', e), FAILED, 1, 'account/fx_map.json has no entry for the function text')
  const texts = {}
  for (const f of fs.readdirSync(REAL_CONTENT)) JSON.parse(fs.readFileSync(path.join(REAL_CONTENT, f), 'utf8'), (k, v) => { if (v && typeof v === 'object' && typeof v.$fn === 'string' && typeof v.text === 'string') texts[v.text] = 'known'; return v })
  fs.writeFileSync(path.join(e, 'account', 'fx_map.json'), JSON.stringify(texts))
  must('a map that knows every function text', run('--check', '--out', e), CURRENT, 0)
  say('the map was put to the test with real texts', Object.keys(texts).length > 20, '  only ' + Object.keys(texts).length + ' function texts were found in the tables')

  // ---- the commit the export names ----
  const repo = copyGame(false), o4 = dir('out')
  const git = (...a) => { const r = cp.spawnSync('git', ['-C', repo, '-c', 'user.name=selftest', '-c', 'user.email=selftest@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8' }); if (r.status !== 0) throw new Error('selftest: git ' + a.join(' ') + ' failed: ' + r.stderr); return r.stdout.trim() }
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'the game')
  const first = git('rev-parse', 'HEAD')
  must('writing from a git checkout', run('--game', repo, '--out', o4, '--no-fights'), WRITTEN, 0)
  say('the manifest names the commit that last changed a rule file', JSON.parse(fs.readFileSync(inExport(o4, 'manifest.json'), 'utf8')).base === first, '  wanted ' + first)
  const land = path.join(repo, 'land.js'), was = fs.readFileSync(land)
  fs.appendFileSync(land, '\n// selftest\n')
  must('rule files with changes that are not committed', run('--game', repo, '--out', dir('out'), '--no-fights'), FAILED, 1, 'not committed')
  git('commit', '-q', '-a', '-m', 'a change'); fs.writeFileSync(land, was); git('commit', '-q', '-a', '-m', 'and back')
  must('the same rule files from a later commit', run('--check', '--game', repo, '--out', o4), STALE, 1, 'the export names commit ' + first.slice(0, 7))
}

try { main() } catch (err) { allOk = false; console.log(err && err.stack || String(err)) } finally { fs.rmSync(TMP, { recursive: true, force: true }) }
console.log(`${cases} cases`)
console.log(allOk ? 'EXPORT SELFTEST PASSED' : 'EXPORT SELFTEST FAILED')
process.exitCode = allOk ? 0 : 1
