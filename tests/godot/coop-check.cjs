// Whole games playing together: starts the online test server (cloud/dev-online.js) and, for each case, one Godot with
// two games in it (godot/tools/coop_games.gd). No windows, no sign-in, no saves. The cases run side by side.
//   node tests/godot/coop-check.cjs [social|apart|cut|leave|reload|away|twice|moved ...]
// Godot is found as run.cjs finds it: GODOT, or C:/Users/<you>/godot/engine.
const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')
const root = path.join(__dirname, '..', '..')
const engine = path.join(process.env.USERPROFILE || process.env.HOME || '', 'godot', 'engine')
const godot = process.env.GODOT || [path.join(engine, 'Godot_v4.8-stable_win64_console.exe'), 'godot'].find(f => f === 'godot' || fs.existsSync(f))
// An empty save, only read: the player's own is never opened.
const account = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'sworn-coop-')), 'account.json')
fs.writeFileSync(account, '{}')
const cases = process.argv.slice(2).length ? process.argv.slice(2) : ['social', 'apart', 'cut', 'leave', 'reload', 'away', 'twice', 'moved']

;(async () => {
  const { devServer } = await import('../../cloud/dev-online.js')
  const server = devServer()
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const url = `ws://127.0.0.1:${server.address().port}/api/online`
  const results = await Promise.all(cases.map((c, i) => new Promise(done => {
    let out = ''
    const p = spawn(godot, ['--headless', '--path', path.join(root, 'godot'), '-s', 'res://tools/coop_games.gd', '--',
      '--account=' + account, '--online=' + url, '--case=' + c, // The friends are players 0 and 1: 0 is a number like any other.
      '--first=' + (c === 'social' ? 0 : 11 + i * 10)], { stdio: ['ignore', 'pipe', 'pipe'] })
    const stop = setTimeout(() => p.kill(), 100000)
    // A script error ends the case at once (a moment later, so that the error is whole).
    const hear = d => { out += d; if (/SCRIPT ERROR/.test(out)) p.kill() }
    p.stdout.on('data', hear)
    p.stderr.on('data', hear)
    p.on('close', code => {
      clearTimeout(stop)
      // "twice" also asks an address that refuses it, which the engine reports.
      if (c === 'twice') out = out.replace(/ERROR: (Not enough response headers\.|Invalid response headers\.)/g, 'refused: $1')
      const bad = code !== 0 || !out.includes(`COOP GAMES ${c}: PASSED`) || /SCRIPT ERROR|ERROR: (?!.*(leaked|still in use|Pages in use exist at exit))/.test(out)
      console.log(`---- ${c}: ${bad ? 'FAILED' : 'passed'}`)
      console.log(bad ? out.slice(0, 4000) : out.split('\n').filter(l => /^(OK|fight of)/.test(l)).join('\n'))
      done(!bad)
    })
  })))
  server.close()
  fs.rmSync(path.dirname(account), { recursive: true })
  const all = results.every(Boolean)
  console.log(all ? 'COOP CHECK PASSED' : 'COOP CHECK FAILED')
  process.exit(all ? 0 : 1)
})()
