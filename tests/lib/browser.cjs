// Starts the headless browser for every test suite. Always headless: no window ever appears.
// Which browser: the environment variable TEST_BROWSER, else Microsoft Edge on Windows, else Google Chrome.
//   TEST_BROWSER=chrome | msedge | edge | chrome-beta | msedge-dev ...  an installed Chrome or Edge, found by playwright
//   TEST_BROWSER=chromium                                              playwright's own Chromium (needs "npx playwright install chromium")
//   TEST_BROWSER=/path/to/browser-program                              any Chromium-based browser program
// usage: const { launch } = require('../../lib/browser.cjs'); const browser = await launch({ args: [...] })
const fs = require('fs')
const { chromium } = require('playwright-core')

const WINDOWS_EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe']

// The launch options that pick the browser: { executablePath } or { channel } or nothing (bundled Chromium).
function pick() {
  const want = (process.env.TEST_BROWSER || '').trim()
  if (want) {
    if (/[\\/]/.test(want) || fs.existsSync(want)) return { executablePath: want }
    if (want === 'chromium') return {}
    return { channel: want === 'edge' ? 'msedge' : want }
  }
  if (process.platform === 'win32') {
    const exe = WINDOWS_EDGE.find(p => fs.existsSync(p))
    return exe ? { executablePath: exe } : { channel: 'msedge' }
  }
  return { channel: 'chrome' }
}

async function start(how, ...a) {
  const which = pick()
  const options = a.pop()
  try {
    return await chromium[how](...a, { ...options, ...which, headless: true })
  } catch (e) {
    throw new Error('tests/lib/browser.cjs could not start the browser ' + JSON.stringify(which) +
      '. Set TEST_BROWSER to an installed browser (chrome, msedge, or a path to the program).\n' + e.message, { cause: e })
  }
}
// A browser; open pages with browser.newPage() or browser.newContext().
const launch = (options = {}) => start('launch', options)
// A browser context that keeps its profile (storage, caches) in userDataDir between runs.
const launchPersistent = (userDataDir, options = {}) => start('launchPersistentContext', userDataDir, options)

module.exports = { launch, launchPersistent, pick, chromium }
