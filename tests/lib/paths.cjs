// Where things are, for every test and tool. Nothing else in tests/ may hold an absolute path.
// The game folder is the one that holds index.html and game.js: js-game/ in the repository, or the repository root
// (the layout before the JavaScript game moved into its own folder). GAME_DIR overrides both.
const path = require('path'), fs = require('fs'), url = require('url')
const fwd = p => p.replace(/\\/g, '/')
const REPO = path.resolve(__dirname, '..', '..')
const isGame = d => fs.existsSync(path.join(d, 'game.js')) && fs.existsSync(path.join(d, 'index.html'))
if (process.env.GAME_DIR && !isGame(path.resolve(process.env.GAME_DIR))) throw new Error('paths.cjs: GAME_DIR=' + process.env.GAME_DIR + ' holds no game (it needs index.html and game.js)')
const GAME = [process.env.GAME_DIR, path.join(REPO, 'js-game'), REPO].filter(Boolean).map(d => path.resolve(d)).find(isGame)
if (!GAME) throw new Error('paths.cjs: no game folder found (looked for js-game/ and the repository root); set GAME_DIR')
const TESTS = path.join(REPO, 'tests')
// Everything a test writes (logs, screenshots, recordings) goes under tests/out/, which is not committed.
const OUT = process.env.TEST_OUT ? path.resolve(process.env.TEST_OUT) : path.join(TESTS, 'out')
function out(...parts) {
  const p = path.join(OUT, ...parts)
  fs.mkdirSync(path.extname(p) ? path.dirname(p) : p, { recursive: true })
  return fwd(p)
}
// file:// address of a page of the game, e.g. pageUrl() or pageUrl('index.html', '?seed=1')
const pageUrl = (file = 'index.html', query = '') => url.pathToFileURL(path.join(GAME, file)).href + query
module.exports = { REPO: fwd(REPO), GAME: fwd(GAME), TESTS: fwd(TESTS), OUT: fwd(OUT), out, pageUrl, game: (...p) => fwd(path.join(GAME, ...p)) }
