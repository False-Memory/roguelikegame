// Where things are, for every test and tool. Nothing else in tests/ may hold an absolute path.
// The game folder is the one that holds index.html: the repository root. GAME_DIR overrides it.
// The game's scripts are in folders under src/ and its styles under styles/. File names are unique in the game, so a
// test names a file ("hud.js") and game(), pageUrl() and findIn() find it. They look in the folder itself first, which
// also serves an older, flat copy of the game (tests/saves/builds/).
const path = require('path'), fs = require('fs'), url = require('url')
const fwd = p => p.replace(/\\/g, '/')
const REPO = path.resolve(__dirname, '..', '..')
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
const indexes = new Map()
// The path of the game file called name in the game folder dir. Only src/ and styles/ are searched, never the whole
// folder: the repository also holds copies of game files that are not the game (tests/saves/builds/, trials/).
function findIn(dir, name) {
  const direct = path.join(dir, name)
  if (/[\\/]/.test(name) || fs.existsSync(direct)) return direct
  const key = path.resolve(dir)
  if (!indexes.has(key)) {
    const index = new Map()
    for (const sub of ['src', 'styles']) if (fs.existsSync(path.join(key, sub))) for (const f of walk(path.join(key, sub))) {
      const base = path.basename(f)
      if (index.has(base)) throw new Error('paths.cjs: two game files are called ' + base + ': ' + index.get(base) + ' and ' + f)
      index.set(base, f)
    }
    indexes.set(key, index)
  }
  return indexes.get(key).get(name) || direct
}
const isGame = d => fs.existsSync(path.join(d, 'index.html')) && fs.existsSync(findIn(d, 'game.js'))
if (process.env.GAME_DIR && !isGame(path.resolve(process.env.GAME_DIR))) throw new Error('paths.cjs: GAME_DIR=' + process.env.GAME_DIR + ' holds no game (it needs index.html and game.js)')
const GAME = [process.env.GAME_DIR, REPO].filter(Boolean).map(d => path.resolve(d)).find(isGame)
if (!GAME) throw new Error('paths.cjs: no game found in the repository root (it needs index.html and game.js); set GAME_DIR')
const TESTS = path.join(REPO, 'tests')
// Everything a test writes (logs, screenshots, recordings) goes under tests/out/, which is not committed.
const OUT = process.env.TEST_OUT ? path.resolve(process.env.TEST_OUT) : path.join(TESTS, 'out')
function out(...parts) {
  const p = path.join(OUT, ...parts)
  fs.mkdirSync(path.extname(p) ? path.dirname(p) : p, { recursive: true })
  return fwd(p)
}
// file:// address of a page of the game, e.g. pageUrl() or pageUrl('index.html', '?seed=1')
const pageUrl = (file = 'index.html', query = '') => url.pathToFileURL(findIn(GAME, file)).href + query
// game('hud.js') is the path of that game file; game('assets', 'music') is a path inside the game folder
const game = (...p) => fwd(p.length === 1 ? findIn(GAME, p[0]) : path.join(GAME, ...p))
module.exports = { REPO: fwd(REPO), GAME: fwd(GAME), TESTS: fwd(TESTS), OUT: fwd(OUT), out, pageUrl, game, findIn }
