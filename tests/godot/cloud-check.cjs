#!/usr/bin/env node
// Cloud sign-in and cloud saves of the Godot web build, in a headless browser (no window appears), against a
// stand-in for the cloud server (cloud/server.js: /api/config, GET and PUT /api/save with a revision, 409 on a
// stale revision, 400 on a save it would refuse, 401 without a token) and a stand-in for the Clerk sign-in scripts
// (served for the issuer's address by the browser itself). The browser game (index.html in the repository root)
// runs against the same stand-in on its own address, so a save one build sends is the one the other reads.
// Prints WEBCLOUD lines and CLOUD CHECK PASSED (exit 0) or CLOUD CHECK FAILED.
//   node tests/godot/cloud-check.cjs              build the web build (Godot, headless), then check
//   node tests/godot/cloud-check.cjs --no-build   check the build made last
// Needs tests/node_modules (playwright-core, tests/README.md). Only Node's own modules besides. Not part of
// tests/all.cjs: like web-check.cjs it checks the Godot build and makes the web export first.
// What it cannot check: the real Clerk service and the real server (token signatures, the issuer, the origin and
// azp checks, the database). The stand-ins copy their API; the live check needs the collaborator's server.
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')

const KEY = 'sworntotheend.account.v1', JS_KEY = 'mistbound.survival.v1', ONLY = 'sworntotheend.cloud.only.v1'
const JS_ONLY = 'mistbound.cloud.only.v1'
const TAB = 'sworntotheend.cloud.tab.v1', GUEST = 'sworntotheend.cloud.guest.v1', MARK = 'sworntotheend.cloud.v1'
const ISSUER = 'https://clerk.fake.test', BRIDGE = 'https://old.fake.test/bridge.html'
const failures = []
// Each failure names its case ([label]) so that a run on an older build says which cases found a bug.
let label = ''
const fail = why => { failures.push((label ? '[' + label + '] ' : '') + why); console.log('FAIL ' + (label ? '[' + label + '] ' : '') + why) }
const check = (ok, why) => { if (!ok) fail(why); return ok }
const sleep = ms => new Promise(r => setTimeout(r, ms))
const fixture = name => fs.readFileSync(path.join(REPO, 'tests', 'saves', 'fix', name), 'utf8')

// ---- the stand-in server: cloud/server.js's API on plain Node, players kept in memory --------------------------
function standIn() {
  const s = { config: { key: null, issuer: null, legacyBridge: null }, players: new Map(), next: 11, down: false, lose: false, puts: 0, gets: 0, origins: new Set(), log: [] }
  s.player = sub => { if (!s.players.has(sub)) s.players.set(sub, { number: s.next++, revision: 0, progress: null }); return s.players.get(sub) }
  s.api = (req, res, rel) => {
    const send = (status, data = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(data)) }
    if (rel === '/api/config' && req.method === 'GET') return send(200, s.config)
    if (rel !== '/api/save') return send(404)
    if (s.down) { req.socket.destroy(); return }
    if (!s.config.key) return send(503)
    if (req.headers.origin && !s.origins.has(req.headers.origin)) return send(403)
    const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1]
    const m = token && /^fake\.(user_[a-zA-Z0-9]+)\.(sess_[a-zA-Z0-9]+)$/.exec(token)
    if (!m) return send(401)
    const p = s.player(m[1])
    if (req.method === 'GET') { s.gets++; s.log.push('GET ' + m[1]); return send(200, { number: p.number, revision: p.revision, progress: JSON.parse(p.progress) }) }
    if (req.method !== 'PUT') return send(405)
    if (req.headers['content-type'] !== 'application/json') return send(415)
    const chunks = []; let size = 0, big = false
    req.on('data', c => { size += c.length; if (size > 2000000) big = true; else chunks.push(c) })
    req.on('end', () => {
      if (big) return send(413)
      s.puts++
      let body
      try { body = JSON.parse(Buffer.concat(chunks)) } catch { s.log.push('PUT 400'); return send(400) }
      const g = body?.progress
      if (!Number.isSafeInteger(body?.revision) || !Number.isSafeInteger(g?.v) || g.v < 0 || !Number.isFinite(g.fame) || !Number.isFinite(g.jade) || !Array.isArray(g.heroes)) { s.log.push('PUT 400'); return send(400) }
      if (body.revision !== p.revision) { s.log.push('PUT 409 ' + m[1]); return setTimeout(() => send(409), s.delay || 0) }
      p.progress = JSON.stringify(g); p.revision++
      s.log.push('PUT 200 ' + m[1] + ' r' + p.revision + (s.lose ? ' (answer lost)' : ''))
      // s.lose: the server saves the write, and its answer never reaches the browser.
      if (s.lose) { req.socket.destroy(); return }
      // s.delay: the answer to a PUT comes that many ms late (an upload still on its way when the player acts).
      setTimeout(() => send(200, { revision: body.revision + 1 }), s.delay || 0)
    })
  }
  return s
}

// ---- the stand-in Clerk: the scripts the issuer would serve -----------------------------------------------------
// Signed in = localStorage 'fakeclerk.user'; openSignIn signs in as 'fakeclerk.next' (user_A by default) at once.
const CLERK_JS = `(function(){
  const listeners=[]; window.__clerkCalls=[]
  const mk=u=>u?{id:'sess_'+u.replace(/[^A-Za-z0-9]/g,'')+(localStorage.getItem('fakeclerk.n')||'1'),user:{id:u},getToken:async()=>'fake.'+u+'.sess_1'}:null
  const C={session:null,
    async load(){C.session=mk(localStorage.getItem('fakeclerk.user'))},
    addListener(f){listeners.push(f);f({session:C.session});return()=>{}},
    _emit(){for(const f of listeners)f({session:C.session})},
    openSignIn(){window.__clerkCalls.push('signIn');const u=localStorage.getItem('fakeclerk.next')||'user_A';localStorage.setItem('fakeclerk.user',u);C.session=mk(u);C._emit()},
    openSignUp(){window.__clerkCalls.push('signUp');C.openSignIn()},
    openUserProfile(){window.__clerkCalls.push('account')},
    async signOut(){window.__clerkCalls.push('signOut');localStorage.removeItem('fakeclerk.user');C.session=null;C._emit()}}
  window.Clerk=C})()`
const CLERK_UI = 'window.__internal_ClerkUICtor=function(){}'
// The old site's bridge page: answers a read with the save it holds and records a delete.
const bridgePage = save => `<!doctype html><script>
  const data=${JSON.stringify({ [JS_KEY]: save })}; let deleted=false
  addEventListener('message',e=>{const m=e.data||{};
    if(m.type==='sworn-save-read')e.source.postMessage({type:'sworn-save-data',id:m.id,data:deleted?{}:data,origin:location.origin},e.origin)
    if(m.type==='sworn-save-delete'){deleted=true;e.source.postMessage({type:'sworn-save-deleted',id:m.id,ok:true},e.origin);parent.postMessage({type:'test-bridge-deleted'},'*')}})
  parent.postMessage({type:'sworn-bridge-ready'},'*')</script>`

async function open(browser, base, init, opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const bridged = { deleted: false }
  await context.route(ISSUER + '/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: /clerk-js/.test(r.request().url()) ? CLERK_JS : CLERK_UI, headers: { 'Access-Control-Allow-Origin': '*' } }))
  if (opts.bridge) await context.route(opts.bridgeAt || BRIDGE, r => r.fulfill({ status: 200, contentType: 'text/html', body: bridgePage(opts.bridge) }))
  if (opts.noConfig) await context.route('**/api/config', r => r.abort())
  const page = await context.newPage()
  const log = [], requests = []
  page.on('console', m => log.push({ type: m.type(), text: m.text() }))
  page.on('pageerror', e => log.push({ type: 'error', text: 'pageerror: ' + e.message }))
  page.on('request', r => requests.push(r.method() + ' ' + r.url()))
  await page.exposeFunction('__bridgeDeleted', () => { bridged.deleted = true })
  await page.addInitScript(v => {
    addEventListener('message', e => { if (e.data && e.data.type === 'test-bridge-deleted') window.__bridgeDeleted() })
    if (sessionStorage.getItem('cloudcheck.seeded')) return
    sessionStorage.setItem('cloudcheck.seeded', '1')
    for (const [a, b] of Object.entries(JSON.parse(v))) localStorage.setItem(a, b)
  }, JSON.stringify(init || {}))
  await page.goto(base + (opts.at || '') + (opts.js ? '' : '?probe' + (opts.dev ? '&devonly' : '')))
  return { context, page, log, requests, bridged }
}
async function waitLine(p, re, ms, from = 0) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const i = p.log.findIndex((m, j) => j >= from && re.test(m.text))
    if (i >= 0) return i
    await sleep(100)
  }
  return -1
}
// One probe command; resolves to the line it printed that matches re ('' when none came).
async function probe(p, cmd, re = /^WEBCALL /) {
  const a = p.log.length
  await p.page.evaluate(c => window.swornProbe(c), cmd)
  const i = await waitLine(p, re, 4000, a)
  return i >= 0 ? p.log[i].text : ''
}
const state = async p => { const t = await probe(p, 'cloud', /^WEBCLOUD /); console.log('INFO cloud-check ' + t); return t }
const dialog = async p => { const t = await probe(p, 'dialog', /^WEBCALL dialog /); const m = / dialog=(\w+) title=(.*)$/.exec(t); return m && m[1] === 'true' ? m[2] : '' }
const dialogText = async p => (await probe(p, 'dialog_text', /^WEBDIALOG /)).slice(10)
async function waitState(p, re, ms = 15000) {
  const end = Date.now() + ms; let t = ''
  while (Date.now() < end) { t = await probe(p, 'cloud', /^WEBCLOUD /); if (re.test(t)) return t; await sleep(300) }
  return t
}
// Closes a lobby notice with its Close button, as a player does: the next notice (the gear's after the chart's)
// then opens in the same visit, and Escape only where it has none.
async function closeNotice(p) {
  if (/ \|\| buttons=.*\bClose\b/.test(await dialogText(p))) await probe(p, 'dpress:Close')
  else { await p.page.focus('canvas'); await p.page.keyboard.press('Escape') }
}
// Waits for a dialog whose title matches re; the lobby's own notices (the chart's refund) are closed on the way.
async function waitDialog(p, re, ms = 20000) {
  const end = Date.now() + ms; let t = ''
  while (Date.now() < end) {
    t = await dialog(p)
    if (re.test(t)) return t
    if (/Meridian|Rank|rank|Chart|Gear|Armory|Heroes grow|Star shards|rebuilt/.test(t)) { console.log('INFO cloud-check notice closed: ' + t); await closeNotice(p) }
    await sleep(300)
  }
  return t
}
// Closes the lobby's own notices (the welcome, the chart's refund, the gear's new rules, the heroes') so that a button press reaches the page.
async function clearNotices(p) {
  for (let i = 0; i < 6; i++) {
    const t = await dialog(p)
    if (!/Meridian|Rank|rank|Chart|Gear|Armory|Heroes grow|Star shards|rebuilt/.test(t)) return
    await closeNotice(p); await sleep(300)
  }
}
// Plays as a guest from the welcome (when a cloud is configured), then closes the lobby's notices.
async function asGuest(p) {
  if (/^Sign in or play as guest$/.test(await waitDialog(p, /^Sign in or play as guest$/, 8000))) await probe(p, 'dpress:Play as guest')
  await sleep(300); await clearNotices(p)
}
// Closes the "Progress loaded" message after a load or an Undo, and the lobby notices it may bring.
async function closeLoaded(p) {
  if (/^Progress loaded$/.test(await waitDialog(p, /^Progress loaded$/, 5000))) await probe(p, 'dpress:OK')
  await sleep(300); await clearNotices(p)
}
async function ready(p, label, from = 0) {
  if (!check((await waitLine(p, /^WEBREADY/, 90000, from)) >= 0, label + ': the lobby did not take input in 90 s')) return false
  return true
}
const storage = (p, area = 'localStorage') => p.page.evaluate(a => Object.fromEntries(Object.keys(window[a]).map(k => [k, window[a].getItem(k)])), area)
// Where two texts or two accounts first differ, for a failure message.
const firstDiff = (a, b) => { a = String(a); b = String(b); let i = 0; while (i < a.length && a[i] === b[i]) i++; return i >= a.length && a.length === b.length ? 'same' : '@' + i + ' "' + a.slice(Math.max(0, i - 40), i + 40) + '" vs "' + b.slice(Math.max(0, i - 40), i + 40) + '"' }
const keyDiff = (a, b) => Object.keys({ ...a, ...b }).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).join(',')
const noSav = t => { const a = JSON.parse(t); delete a.sav; return JSON.stringify(a) }
// Plays a few seconds of a fight and leaves it from the pause menu (the run is banked and the save written).
async function playRun(p) {
  await clearNotices(p)
  await p.page.focus('canvas')
  await p.page.keyboard.press('Digit1'); await sleep(300)
  const a = p.log.length
  await waitLine(p, /^WEBWARM/, 90000)        // a fight asked for before waits for the world's shaders
  await p.page.keyboard.press('Enter')
  if (!check((await waitLine(p, /^WEBSTATE (RUNNING|CHOOSING)/, 10000, a)) >= 0, 'Enter did not start a fight')) return
  for (let i = 0; i < 8; i++) { await p.page.keyboard.down('KeyD'); await sleep(250); await p.page.keyboard.press('Digit1'); await p.page.keyboard.up('KeyD') }
  const b = p.log.length
  await p.page.keyboard.press('Escape'); await sleep(300); await p.page.keyboard.press('KeyM')
  if ((await waitLine(p, /^WEBSTATE MENU/, 5000, b)) < 0) { await p.page.keyboard.press('Escape'); await sleep(300); await p.page.keyboard.press('KeyM') }
  check((await waitLine(p, /^WEBSTATE MENU/, 5000, b)) >= 0, 'the pause menu did not lead back to the lobby')
  await sleep(1500)
}
function errorsIn(p) {
  return p.log.filter(m => (m.type === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text)) || /SCRIPT ERROR|^ERROR|Parse Error|Failed to load script/.test(m.text))
    .map(m => m.text.split('\n')[0])
}
async function closeAll(p, label) {
  // The stand-in server here has saves but no online address, like a real server that has not been updated yet:
  // the game tries it, is told 404, and must carry on. Only that exact message is expected.
  const e = errorsIn(p).filter(t => !/^WebSocket connection to 'ws:\/\/127\.0\.0\.1:\d+\/api\/online' failed: Error during WebSocket handshake: Unexpected response code: 404$/.test(t))
  check(!e.length, label + ': errors in the console: ' + e.slice(0, 5).join(' | '))
  await p.context.close()
}
// A second tab of the same browser (same storage, its own sessionStorage).
async function tab(o, base) {
  const page = await o.context.newPage()
  const t = { context: o.context, page, log: [], requests: [], bridged: o.bridged }
  page.on('console', m => t.log.push({ type: m.type(), text: m.text() }))
  page.on('pageerror', e => t.log.push({ type: 'error', text: 'pageerror: ' + e.message }))
  page.on('request', r => t.requests.push(r.method() + ' ' + r.url()))
  await page.goto(base + '?probe')
  return t
}
const runsOf = t => { try { return JSON.parse(t).totals.runs } catch { return null } }
const md5 = t => crypto.createHash('md5').update(t, 'utf8').digest('hex')
// The dialog's buttons as dialog_text lists them ("text [primary]" / ...).
const buttonsOf = t => (/ \|\| buttons=(.*)$/.exec(t) || [, ''])[1]
async function reload(p, label) {
  const r = p.log.length
  await p.page.reload()
  return ready(p, label, r)
}
// Signs in from the welcome as user (fakeclerk.next) with this browser's save, uploads it and keeps sync on.
async function signInAndUpload(p, label, only) {
  if (!(await ready(p, label))) return false
  await waitDialog(p, /^Sign in or play as guest$/)
  await probe(p, 'dpress:Sign in')
  if (!check(/^Existing local save detected$/.test(await waitDialog(p, /^Existing local save detected$/)), label + ': no question about the local save')) return false
  await probe(p, 'dpress:Import local save to cloud')
  if (!check(/^Save imported to cloud$/.test(await waitDialog(p, /^Save imported to cloud$/)), label + ': no keep-or-delete question')) return false
  await probe(p, only ? 'dpress:Use the cloud save from now on' : 'dpress:Keep local save')
  return check(/ revision=1 /.test(await waitState(p, / revision=1 /)), label + ': sync did not start')
}

async function main() {
  if (!process.argv.includes('--no-build')) {
    const t = Date.now()
    const err = build()
    if (err) { console.log('FAIL the web build: ' + err); return }
    console.log('INFO cloud-check build_s=' + ((Date.now() - t) / 1000).toFixed(1))
  }
  const s = standIn()
  const g = await start(WEB, 0, undefined, undefined, undefined, s.api)
  const js = await start(REPO, 0, '', '', '', s.api)
  s.origins.add(g.base.replace(/\/$/, '')); s.origins.add(js.base.replace(/\/$/, ''))
  const browser = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio'] })
  const now = fixture('now.json'), nowAcc = JSON.parse(now)
  try {
    label = 'guest'
    // 1. Guest without config: no sign-in, no cloud request, no error; the page is not cross-origin isolated
    //    (the no-threads export needs no COOP/COEP, which would block the sign-in scripts and the bridge's frame).
    {
      const p = await open(browser, g.base, { [JS_KEY]: now })
      if (await ready(p, 'guest')) {
        const st = await state(p)
        check(/ on=false ready=false session=- /.test(st), 'guest: the cloud is not off without a key: ' + st)
        const iso = await p.page.evaluate(() => String(window.crossOriginIsolated))
        console.log('INFO cloud-check crossOriginIsolated=' + iso)
        check(!p.requests.some(r => /\/api\/save|clerk\.fake\.test/.test(r)), 'guest: a cloud request was made: ' + p.requests.filter(r => /api|clerk/.test(r)).join(', '))
        await probe(p, 'save_page'); await sleep(300)
        check((await dialog(p)) === '' || /Meridian|Chart|Rank|Gear|Armory|Heroes grow|Star shards|rebuilt/.test(await dialog(p)), 'guest: a dialog other than the lobby notice came up')
      }
      const gst = await storage(p)
      s.guestText = gst[KEY] || ''
      await closeAll(p, 'guest')
    }
    s.config = { key: 'pk_test_ZmFrZQ', issuer: ISSUER, legacyBridge: null }
    label = 'sign-in'
    // 2. Sign in with an empty cloud save, then the local save is uploaded. First the welcome, as a guest.
    let p = await open(browser, g.base, { [JS_KEY]: now })
    if (await ready(p, 'sign-in')) {
      check(/^Sign in or play as guest$/.test(await waitDialog(p, /^Sign in or play as guest$/)), 'the welcome did not come up')
      await probe(p, 'dpress:Play as guest')
      check((await storage(p, 'sessionStorage'))[GUEST] === '1', 'the guest choice was not kept for the tab')
      const m0 = p.log.length
      const r0 = p.log.length
      await p.page.reload()
      await ready(p, 'guest reload', r0)
      await waitLine(p, /^WEBCLOUD/, 1, m0)
      await sleep(1500)
      check(!/^Sign in or play as guest$/.test(await dialog(p)), 'the welcome came again in the same tab')
      check(/ ready=true session=- /.test(await waitState(p, / ready=true /)), 'sign-in was not ready')
      await clearNotices(p)
      await probe(p, 'save_page'); await sleep(300)
      await probe(p, 'press:Sign in')
      check(/^Existing local save detected$/.test(await waitDialog(p, /^Existing local save detected$/)), 'signed in with an empty cloud: no question about the local save')
      // The first sync with an empty cloud: this build's newer version goes to the cloud, and the player is told
      // that the browser game cannot open it then.
      label = 'older note'
      check(/can no longer open your cloud save/.test(await dialogText(p)), 'the first upload of a browser-game save does not warn about the browser game')
      label = 'sign-in'
      await probe(p, 'dpress:Import local save to cloud')
      check(/^Save imported to cloud$/.test(await waitDialog(p, /^Save imported to cloud$/)), 'no keep-or-delete question after the upload')
      await probe(p, 'dpress:Keep local save')
      const st = await waitState(p, / revision=1 /)
      check(/ number=11 revision=1 syncing=false only=false title=Player #000011 msg=Cloud sync is on for this tab/.test(st), 'after the upload: ' + st)
      check(/title=Player #000011/.test(st), 'the title is not Player #000011: ' + st)
      const a = s.player('user_A'), ls = await storage(p), ss = await storage(p, 'sessionStorage')
      check(a.revision === 1 && a.progress === ls[KEY], 'the cloud does not hold exactly the save text of this browser')
      check(ls[JS_KEY] === now, 'the browser game\'s key was changed')
      check(a.progress && JSON.parse(a.progress).totals.runs === nowAcc.totals.runs, 'the uploaded runs differ from the save')
      check(JSON.parse(ss[TAB] || '{}').revision === 1 && ss[GUEST] === undefined, 'the tab keys: ' + JSON.stringify(ss))
      check(!!ls[MARK], 'no mark of the confirmed save')
      // 3. Sync after a change: a run banked, the revision goes up and the cloud holds the new save.
      const runs0 = JSON.parse(ls[KEY]).totals.runs
      await playRun(p)
      const st3 = await waitState(p, / revision=2 /)
      check(/ revision=2 /.test(st3), 'a banked run did not sync: ' + st3)
      const l3 = await storage(p)
      check(JSON.parse(l3[KEY]).totals.runs === runs0 + 1 && a.progress === l3[KEY], 'the cloud does not hold the banked run')
      // A reload with the same save on both sides carries on without a question (C4).
      const m1 = p.log.length
      const r1 = p.log.length
      await p.page.reload()
      await ready(p, 'resume reload', r1)
      const st4 = await waitState(p, / revision=2 /)
      check(/ revision=2 /.test(st4) && (await dialog(p)) === '', 'a reload with the same save did not resume quietly: ' + st4 + ' dialog=' + await dialog(p))
      // 4. A 409: another device wrote the cloud save; the next sync pauses with the conflict message, and no
      //    later save is sent until the player compares.
      a.revision++
      await probe(p, 'touch_save')
      const st5 = await waitState(p, / revision=-1 /)
      check(/ revision=-1 .*msg=Another device updated your cloud save\. Compare saves to continue\./.test(st5), 'a 409 did not pause sync: ' + st5)
      const puts = s.puts
      await probe(p, 'touch_save'); await sleep(1500)
      check(s.puts === puts, 'a save was sent while sync was paused')
      check((await storage(p, 'sessionStorage'))[TAB] === undefined, 'the tab key stayed after the pause')
      // Compare saves after the conflict asks again.
      await clearNotices(p)
      await probe(p, 'save_page'); await sleep(300)
      await probe(p, 'press:Compare saves')
      const t6 = await waitDialog(p, /^Sync this tab\?$/)
      check(/^Sync this tab\?$/.test(t6), 'Compare saves did not ask: ' + t6)
      await probe(p, 'dpress:Not now')
      // A reload after the 409: the cloud holds a write this browser never saw (the mark is no longer what it
      // holds), so the page asks instead of sending this browser's save over it.
      label = '409 reload'
      const puts2 = s.puts
      await reload(p, '409 reload')
      const t7 = await waitDialog(p, /^Existing local save detected$/)
      check(/^Existing local save detected$/.test(t7), 'a reload after a 409 did not ask: ' + t7 + ' ' + await state(p))
      check(s.puts === puts2, 'a reload after a 409 sent this browser\'s save over the cloud\'s')
      await probe(p, 'dpress:Not now')
    }
    await closeAll(p, 'sign-in')
    label = 'js save'
    // 5. The browser game signs in with its own save and sends it; the Godot build then loads that save from the
    //    cloud with the same values as when it reads the same save from the browser.
    {
      const j = await open(browser, js.base, { [JS_KEY]: now, 'fakeclerk.next': 'user_B' }, { js: true })
      await j.page.waitForFunction(() => typeof cloud === 'object' && cloud.ready, null, { timeout: 60000 }).catch(() => fail('the browser game\'s sign-in did not get ready'))
      const press = async re => {
        await j.page.waitForFunction(r => { const d = document.querySelector('#hallDialog'); return d && d.open && [...d.querySelectorAll('button')].some(b => new RegExp(r).test(b.textContent)) }, re, { timeout: 20000 })
        await j.page.evaluate(r => [...document.querySelectorAll('#hallDialog button')].find(b => new RegExp(r).test(b.textContent)).click(), re)
      }
      try {
        await press('^Sign in$')
        await press('^Import local save to cloud$')
        await press('^Keep local save$')
      } catch (e) { fail('the browser game did not upload its save: ' + e.message.split('\n')[0]) }
      await sleep(1000)
      const b = s.player('user_B')
      check(b.revision === 1 && JSON.parse(b.progress).v === 1, 'the browser game\'s save is not in the cloud (revision ' + b.revision + ')')
      s.jsCloud = b.progress
      await j.context.close()
    }
    p = await open(browser, g.base, { 'fakeclerk.user': 'user_B' })
    if (await ready(p, 'js save')) {
      const t = await waitDialog(p, /^Cloud save found$/)
      check(/^Cloud save found$/.test(t), 'a cloud save from the browser game did not lead to the question: ' + t)
      check(/can no longer open your cloud save/.test(await dialogText(p)), 'the question does not warn about the browser game\'s older version')
      await probe(p, 'dpress:Load cloud save')
      const st = await waitState(p, / revision=2 /)
      const ls = await storage(p)
      const acc = JSON.parse(ls[KEY] || '{}')
      check(acc.totals && acc.totals.runs === nowAcc.totals.runs && acc.fame === nowAcc.fame, 'the cloud save did not load with the same runs and Renown')
      // A browser-game save (version 1) is upgraded on load (the redrawn Meridian Chart refunds its points), and the
      // upgrade is written and sent at once.
      check(JSON.parse(ls[KEY] || '{}').v > 1, 'the browser game\'s save was not upgraded on load')
      check(/ revision=2 .*title=Player #000012/.test(st), 'after the load: ' + st)
      const b = s.player('user_B'), mine = JSON.parse(ls[KEY] || '{}')
      check(b.progress === ls[KEY], 'the cloud does not hold this build\'s save: ' + firstDiff(b.progress, ls[KEY]))
      // The same values as when this build reads the same save from the browser game's key, as a guest.
      const q = await open(browser, g.base, { [JS_KEY]: s.jsCloud })
      if (await ready(q, 'js save as guest')) {
        await sleep(1000)
        await probe(q, 'touch_save'); await sleep(500)
        const qs = await storage(q)
        const a1 = JSON.parse(qs[KEY] || 'null'), a2 = JSON.parse(JSON.stringify(mine))
        // Not compared: the save stamp, and whether the welcome and the chart's refund notice were shown and closed
        // (this tab closed them).
        if (a1) for (const k of ['sav', 'refund', 'rankNotice', 'portNotice']) { delete a1[k]; delete a2[k] }
        check(a1 && JSON.stringify(a1) === JSON.stringify(a2), 'the cloud save does not load with the same values as the same save read from the browser: ' + (a1 ? keyDiff(a1, a2) : 'nothing read'))
        console.log('INFO cloud-check js_save runs=' + mine.totals.runs + ' fame=' + mine.fame + ' jade=' + mine.jade + ' same_as_browser_read=' + !!(a1 && JSON.stringify(a1) === JSON.stringify(a2)))
      }
      await closeAll(q, 'js save as guest')
      check(!!ls[KEY + '.saves.undo'], 'the load kept no Undo record')
    }
    await closeAll(p, 'js save')
    // The browser game, reading the save this build sent: it refuses a newer version and keeps its own copy.
    {
      const j = await open(browser, js.base, { [JS_KEY]: now, 'fakeclerk.user': 'user_B' }, { js: true })
      const msg = await j.page.waitForFunction(() => typeof cloud === 'object' && /newer version/.test(cloud.message) && cloud.message, null, { timeout: 60000 }).then(h => h.jsonValue(), () => '')
      console.log('INFO cloud-check browser_game_reads_godot_save="' + msg + '"')
      check(/newer version/.test(msg), 'the browser game did not refuse the newer save as expected')
      check((await storage(j))[JS_KEY] === now, 'the browser game\'s own save changed')
      await j.context.close()
    }
    label = 'cloud only'
    // 6. Cloud-only mode, then sign out.
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.next': 'user_C' })
    if (await ready(p, 'cloud only')) {
      await waitDialog(p, /^Sign in or play as guest$/)
      await probe(p, 'dpress:Sign in')
      await waitDialog(p, /^Existing local save detected$/)
      await probe(p, 'dpress:Import local save to cloud')
      await waitDialog(p, /^Save imported to cloud$/)
      await probe(p, 'dpress:Use the cloud save from now on')
      const st = await waitState(p, / only=true /)
      const ls = await storage(p)
      check(/ revision=1 .*only=true/.test(st), 'cloud-only mode was not set: ' + st)
      label = 'own only key'
      check(ls[ONLY] === '1' && ls[JS_ONLY] === undefined, 'the choice is not kept under this build\'s own key only: ' + JSON.stringify({ [ONLY]: ls[ONLY], [JS_ONLY]: ls[JS_ONLY] }))
      label = 'cloud only'
      check(!!ls[KEY] && ls[JS_KEY] === now, 'cloud-only mode removed the working copy or touched the browser game\'s key')
      const m = p.log.length
      const r0 = p.log.length
      await p.page.reload()
      await ready(p, 'cloud only reload', r0)
      const st2 = await waitState(p, / revision=1 /)
      check(/ revision=1 .*only=true/.test(st2) && (await dialog(p)) === '', 'cloud-only did not resume quietly: ' + st2)
      await clearNotices(p)
      await probe(p, 'save_page'); await sleep(300)
      await probe(p, 'press:Sign out')
      const st3 = await waitState(p, / session=- /)
      const l3 = await storage(p)
      check(/msg=Signed out\. Local saves are active for guest play\./.test(st3), 'sign-out: ' + st3)
      check(l3[ONLY] === undefined, 'sign-out kept the cloud-only flag')
      const fresh = JSON.parse(l3[KEY] || '{}')
      check(fresh.totals && fresh.totals.runs === 0 && l3[JS_KEY] === now, 'sign-out in cloud-only mode did not leave a fresh account (the cloud has the progress)')
      check(s.player('user_C').revision === 1, 'sign-out changed the cloud save')
      label = 'sign-out backup'
      const keptCopy = Object.keys(l3).find(k => k.startsWith(KEY + '.before-load-'))
      check(!!keptCopy && runsOf(l3[keptCopy]) === nowAcc.totals.runs && !!l3[KEY + '.saves.undo'], 'sign-out cleared the progress without keeping it beside (before-load copy, Undo): ' + Object.keys(l3).join(', '))
      s.confirmedC = ls[KEY]
      void m
    }
    await closeAll(p, 'cloud only')
    label = 'network down'
    // 7. Network failure: the save server does not answer, then /api/config cannot be fetched. Play goes on locally.
    s.down = true
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.user': 'user_A' })
    if (await ready(p, 'network down')) {
      const st = await waitState(p, /msg=Cloud sync paused/)
      check(/ revision=-1 .*msg=Cloud sync paused\. Your local progress stays here\./.test(st), 'no answer did not pause sync: ' + st)
      await waitDialog(p, /^$/, 3000)
      const before = JSON.parse((await storage(p))[KEY] || 'null')
      await playRun(p)
      const after = JSON.parse((await storage(p))[KEY] || 'null')
      check(after && after.totals.runs === (before ? before.totals.runs : nowAcc.totals.runs) + 1, 'with the server down the run was not saved in the browser')
    }
    await closeAll(p, 'network down')
    s.down = false
    p = await open(browser, g.base, { [JS_KEY]: now }, { noConfig: true })
    if (await ready(p, 'no config')) {
      const st = await state(p)
      check(/ on=false ready=false /.test(st), 'without /api/config the cloud did not stay off: ' + st)
      await playRun(p)
      check(JSON.parse((await storage(p))[KEY] || '{"totals":{}}').totals.runs === nowAcc.totals.runs + 1, 'without /api/config the run was not saved')
    }
    await closeAll(p, 'no config')
    label = 'old site'
    // 8. The old site's save, through its bridge: compared and confirmed (C2), imported, then deleted there.
    s.config = { key: 'pk_test_ZmFrZQ', issuer: ISSUER, legacyBridge: BRIDGE }
    const old = JSON.parse(fixture('old-v5pre.json'))
    p = await open(browser, g.base, { 'fakeclerk.user': 'user_D' }, { bridge: old })
    if (await ready(p, 'old site')) {
      const t = await waitDialog(p, /^Existing save detected$/)
      check(/^Existing save detected$/.test(t), 'the old site\'s save was not offered: ' + t)
      await probe(p, 'dpress:Import save from old.fake.test')
      check(/^Import save to cloud\?$/.test(await waitDialog(p, /^Import save to cloud\?$/)), 'the old site\'s save was imported without a comparison')
      await probe(p, 'dpress:Import & sync to cloud')
      await waitDialog(p, /^Save imported to cloud$/)
      await probe(p, 'dpress:Use the cloud save from now on')
      await sleep(1500)
      const d = s.player('user_D'), ls = await storage(p)
      check(d.revision >= 1 && JSON.parse(d.progress).totals.runs === old.totals.runs, 'the old site\'s save is not in the cloud')
      check(JSON.parse(ls[KEY] || '{}').totals?.runs === old.totals.runs, 'the old site\'s save was not loaded here')
      check(p.bridged.deleted, 'the old site\'s save was not deleted there')
    }
    await closeAll(p, 'old site')
    // 9. The old site's save next to a local save: the local save is uploaded; the old site's save was not imported,
    //    so it is not offered for removal, and the main button does not remove it.
    label = 'old site + local'
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.user': 'user_L' }, { bridge: old })
    if (await ready(p, label)) {
      check(/^Existing local save detected$/.test(await waitDialog(p, /^Existing local save detected$/)), 'no question about the local save')
      await probe(p, 'dpress:Import local save to cloud')
      check(/^Save imported to cloud$/.test(await waitDialog(p, /^Save imported to cloud$/)), 'no keep-or-delete question after the upload')
      const t = await dialogText(p)
      check(!/delete old save|is removed/.test(t), 'the old site\'s save is offered for removal after a local upload: ' + buttonsOf(t))
      await probe(p, 'confirm')
      await sleep(2000)
      const pl = s.player('user_L')
      check(runsOf(pl.progress) === nowAcc.totals.runs, 'the cloud does not hold the local save')
      check(!p.bridged.deleted, 'the old site\'s save was deleted although it was never imported')
    }
    await closeAll(p, label)
    // 10. Two tabs of one browser: tab B follows the same cloud save, tab A banks a run, then tab B writes. B must
    //     not write over A's save, and a reload of B must not send its stale save over the cloud.
    s.config = { key: 'pk_test_ZmFrZQ', issuer: ISSUER, legacyBridge: null }
    label = 'two tabs'
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.next': 'user_T' })
    if (await signInAndUpload(p, label, false)) {
      const b = await tab(p, g.base)
      await ready(b, 'two tabs: tab B')
      check(/ revision=1 /.test(await waitState(b, / revision=1 /)), 'tab B did not follow the cloud save')
      const runs0 = runsOf((await storage(p))[KEY])
      await playRun(p)
      check(/ revision=2 /.test(await waitState(p, / revision=2 /)), 'tab A did not sync its run')
      const aText = (await storage(p))[KEY]
      await probe(b, 'touch_save')
      const sb = await waitState(b, / revision=-1 /)
      check(/ revision=-1 .*msg=Sync paused\. Check the local save/.test(sb), 'tab B did not stop syncing: ' + sb)
      await probe(b, 'touch_save'); await sleep(800)
      const lb = await storage(b)
      check(lb[KEY] === aText, 'tab B wrote its stale save over tab A\'s (runs ' + runsOf(lb[KEY]) + ', tab A had ' + (runs0 + 1) + ')')
      check(Object.keys(lb).some(k => k.startsWith(KEY + '.other-tab-')), 'tab B\'s own progress was not kept beside it')
      await reload(b, 'two tabs: tab B reload')
      await sleep(3000)
      const pl = s.player('user_T')
      check(runsOf(pl.progress) === runs0 + 1 && pl.revision === 2, 'a reload of tab B changed the cloud save (runs ' + runsOf(pl.progress) + ', revision ' + pl.revision + ')')
      const sb2 = await state(b)
      check(/ revision=2 /.test(sb2) && (await dialog(b)) === '' && (await storage(b))[KEY] === aText, 'tab B did not go on quietly with the newer save after its reload: ' + sb2)
      await b.page.close()
    }
    await closeAll(p, label)
    // 11. Page loads that carry on without asking: "send" (this browser saved while the server could not be
    //     reached) and "take" (another device went on with the same save); then a write the server saved but whose
    //     answer was lost.
    label = 'send reload'
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.next': 'user_H' })
    if (await signInAndUpload(p, label, false)) {
      s.down = true
      await probe(p, 'touch_save')
      check(/ revision=-1 /.test(await waitState(p, /msg=Cloud sync paused/)), 'no answer did not pause sync')
      s.down = false
      const sent = (await storage(p))[KEY]
      await reload(p, label)
      const st = await waitState(p, / revision=2 /)
      const h = s.player('user_H')
      check(/ revision=2 /.test(st) && (await dialog(p)) === '' && h.progress === sent, 'the reload did not send the save the cloud had not received: ' + st)
      label = 'take reload'
      const other = JSON.parse(h.progress)
      other.sav.n += 1; other.jade += 5
      h.progress = JSON.stringify(other); h.revision++
      await reload(p, label)
      const st2 = await waitState(p, / revision=(3|4) /)
      const ls = await storage(p)
      check(/ revision=(3|4) /.test(st2) && (await dialog(p)) === '' && JSON.parse(ls[KEY]).jade === other.jade, 'the reload did not take the cloud\'s newer save: ' + st2)
      check(!!ls[KEY + '.saves.undo'], 'taking the cloud save kept no Undo record')
      label = 'lost answer'
      s.lose = true
      await probe(p, 'touch_save')
      check(/ revision=-1 /.test(await waitState(p, /msg=Cloud sync paused/)), 'a lost answer did not pause sync')
      s.lose = false
      const mine = (await storage(p))[KEY]
      check(h.progress === mine, 'the stand-in did not save the write')
      await reload(p, label)
      const st3 = await waitState(p, new RegExp(' revision=' + h.revision + ' '))
      check(new RegExp(' revision=' + h.revision + ' ').test(st3) && (await dialog(p)) === '', 'after a lost answer the reload did not go on quietly: ' + st3)
      const r0 = h.revision
      await playRun(p)
      check(h.revision === r0 + 1 && h.progress === (await storage(p))[KEY], 'after a lost answer the next run did not sync')
    }
    await closeAll(p, 'send reload')
    // 12. Another account signs in on a browser last synced with Player #000011 (C3): its progress is not the main
    //     button. The old site's bridge is named with plain http here: it is not opened.
    label = 'other account'
    s.config = { key: 'pk_test_ZmFrZQ', issuer: ISSUER, legacyBridge: 'http://old.fake.test/bridge.html' }
    p = await open(browser, g.base, { [KEY]: now, [MARK]: JSON.stringify({ number: 11, id: 'other', n: 1, sum: 'x' }), 'fakeclerk.user': 'user_E' },
      { bridge: old, bridgeAt: 'http://old.fake.test/bridge.html' })
    if (await ready(p, label)) {
      const t = await waitDialog(p, /^Existing local save detected$/)
      const body = await dialogText(p)
      check(/^Existing local save detected$/.test(t) && /another cloud account \(Player #000011\)/.test(body), 'the question does not say the progress was synced with another account: ' + t)
      check(!/Import local save to cloud \[primary\]/.test(buttonsOf(body)), 'another account\'s progress is the main button: ' + buttonsOf(body))
      label = 'http bridge'
      check(!p.requests.some(r => /old\.fake\.test/.test(r)), 'a bridge named with plain http was opened')
      await probe(p, 'dpress:Not now')
    }
    await closeAll(p, 'other account')
    s.config = { key: 'pk_test_ZmFrZQ', issuer: ISSUER, legacyBridge: null }
    // 13. A cloud save this version cannot read (C7): nothing is loaded or sent until the player compares and
    //     confirms replacing it.
    label = 'unreadable cloud'
    {
      const f = s.player('user_F')
      f.progress = JSON.stringify({ v: 999, fame: 0, jade: 0, heroes: [] }); f.revision = 1
    }
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.user': 'user_F' })
    if (await ready(p, label)) {
      const st = await waitState(p, / number=\d+ /)
      check(/ revision=-1 /.test(st), 'sync started over a cloud save that cannot be read: ' + st)
      await playRun(p)
      check(s.player('user_F').revision === 1 && !s.log.some(l => /^PUT 200 user_F/.test(l)), 'a save was sent over a cloud save that cannot be read')
      await clearNotices(p)
      await probe(p, 'save_page'); await sleep(300)
      await probe(p, 'press:Compare saves')
      check(/^The cloud save cannot be opened here$/.test(await waitDialog(p, /^The cloud save cannot be opened here$/)), 'Compare saves did not offer to replace the unreadable cloud save')
      await probe(p, 'dpress:Replace the cloud save')
      await sleep(1500)
      const f = s.player('user_F')
      check(f.revision === 2 && f.progress === (await storage(p))[KEY], 'replacing the unreadable cloud save did not send this browser\'s save')
    }
    await closeAll(p, label)
    // 14. Cloud-only sign-out with progress the cloud has not received (the server could not be reached): the
    //     browser's copy stays.
    label = 'cloud only unsent'
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.next': 'user_G' })
    if (await signInAndUpload(p, label, true)) {
      s.down = true
      await playRun(p)
      check(/ revision=-1 /.test(await waitState(p, /msg=Could not reach cloud save/)), 'no answer did not pause sync')
      s.down = false
      const mine = (await storage(p))[KEY]
      await clearNotices(p)
      await probe(p, 'save_page'); await sleep(300)
      await probe(p, 'press:Sign out')
      const st = await waitState(p, / session=- /)
      const ls = await storage(p)
      check(/still holds progress the cloud has not received/.test(st) && ls[KEY] === mine, 'sign-out cleared progress the cloud had not received: ' + st)
    }
    await closeAll(p, label)
    // 15. Cloud-only sign-out of another account: this browser holds Player #000013's confirmed save (case 6), and
    //     player user_Y signs in and out. The copy is not Y's confirmed save, so it stays.
    label = 'other account sign-out'
    if (s.confirmedC) {
      const c = s.player('user_C'), sav = JSON.parse(s.confirmedC).sav
      p = await open(browser, g.base, { [KEY]: s.confirmedC, [MARK]: JSON.stringify({ number: c.number, id: sav.id, n: sav.n, sum: md5(s.confirmedC) }),
        [ONLY]: '1', [JS_ONLY]: '1', 'fakeclerk.user': 'user_Y' })
      if (await ready(p, label)) {
        await waitDialog(p, /^Existing local save detected$/)
        await probe(p, 'dpress:Not now')
        await clearNotices(p)
        await probe(p, 'save_page'); await sleep(300)
        await probe(p, 'press:Sign out')
        await waitState(p, / session=- /)
        await sleep(500)
        check(runsOf((await storage(p))[KEY]) === runsOf(s.confirmedC), 'signing out of another account cleared this browser\'s progress')
      }
      await closeAll(p, label)
    } else fail('case 6 left no confirmed save to start from')

    // 16. Compare saves pressed while the first upload is on its way (s.delay holds its answer): the upload's own
    //     question settles it, and after "Keep local save" sync is on as the page says, and a write is sent.
    label = 'upload + compare'
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.next': 'user_Q' })
    if (await ready(p, label)) {
      await waitDialog(p, /^Sign in or play as guest$/)
      await probe(p, 'dpress:Sign in')
      await waitDialog(p, /^Existing local save detected$/)
      s.delay = 3000
      await probe(p, 'dpress:Import local save to cloud')
      await clearNotices(p)
      await probe(p, 'save_page')
      await probe(p, 'press:Compare saves')
      check(/^Save imported to cloud$/.test(await waitDialog(p, /^Save imported to cloud$/, 15000)), 'no keep-or-delete question after the upload')
      await sleep(2000)
      await probe(p, 'dpress:Keep local save')
      s.delay = 0
      await sleep(1500)
      const st = await state(p)
      const shown = await dialog(p)
      check(/ revision=1 .*msg=Cloud sync is on/.test(st) || shown !== '', 'sync is off while the page says it is on, and no question is shown: ' + st)
      const before = s.player('user_Q').revision
      await probe(p, 'touch_save'); await sleep(2000)
      check(shown !== '' || s.player('user_Q').revision === before + 1, 'a write after "Keep local save" was not sent (cloud revision ' + s.player('user_Q').revision + ')')
    }
    await closeAll(p, label)
    // 17. The first upload is refused (409: another device saved first) while a Compare is queued: the compare is
    //     kept and asked once the refusal is closed.
    label = '409 + compare'
    p = await open(browser, g.base, { [JS_KEY]: now, 'fakeclerk.next': 'user_R' })
    if (await ready(p, label)) {
      await waitDialog(p, /^Sign in or play as guest$/)
      await probe(p, 'dpress:Sign in')
      await waitDialog(p, /^Existing local save detected$/)
      const r = s.player('user_R'); r.progress = now; r.revision = 1
      s.delay = 3000
      await probe(p, 'dpress:Import local save to cloud')
      await clearNotices(p)
      await probe(p, 'save_page')
      await probe(p, 'press:Compare saves')
      const t = await waitDialog(p, /^Not loaded$/, 15000)
      s.delay = 0
      if (check(t === 'Not loaded', 'the refused upload was not reported')) {
        await probe(p, 'dpress:OK')
        const q = await waitDialog(p, /^(?!Not loaded$).+/, 10000)
        check(q !== '' && q !== 'Not loaded', 'the compare asked during the refused upload was dropped')
        check(/ revision=-1 /.test(await state(p)), 'sync went on after a refused upload')
      }
    }
    await closeAll(p, label)
    // 18. Three tabs of one browser: each write over another tab's save is refused, the first tab is not hurt,
    //     and the refused tabs' progress is kept beside the save.
    label = 'three tabs'
    // Tab A upgrades the old save and closes the lobby's notices (whose answers are saved), so that tabs B and C
    // open on a save that needs no write on loading.
    p = await open(browser, g.base, { [KEY]: now })
    if (await ready(p, label)) {
      await asGuest(p)
      await probe(p, 'touch_save'); await sleep(800)
      const b = await tab(p, g.base); await ready(b, 'three tabs: tab B')
      const c = await tab(p, g.base); await ready(c, 'three tabs: tab C')
      await probe(p, 'touch_save'); await sleep(800)
      const aText = (await storage(p))[KEY]
      check(!!aText, 'tab A did not save')
      await probe(b, 'touch_save'); await sleep(800)
      await probe(c, 'touch_save'); await sleep(800)
      let ls = await storage(p)
      check(Object.keys(ls).filter(k => k.startsWith(KEY + '.other-tab-')).length === 2, 'the two refused tabs were not both kept beside the save')
      // Tab A may have saved again meanwhile (it is the tab that holds the save); it goes on saving, which it would
      // refuse if B or C had written over its save.
      const n0 = JSON.parse(ls[KEY]).sav.n
      check(n0 >= JSON.parse(aText).sav.n, 'the save went back')
      await probe(p, 'touch_save'); await sleep(800)
      ls = await storage(p)
      check(JSON.parse(ls[KEY]).sav.n > n0 && !p.log.some(m => /another tab changed the save/.test(m.text)), 'tab A could not save any more: tab B or C wrote over its save')
      check(b.log.some(m => /another tab changed the save/.test(m.text)) && c.log.some(m => /another tab changed the save/.test(m.text)), 'tab B or C was not refused')
      await b.page.close(); await c.page.close()
    }
    await closeAll(p, label)
    // 19. Undo and a file load followed by writes: this tab's own load is not another tab's write.
    label = 'undo then write'
    p = await open(browser, g.base, { [KEY]: now })
    if (await ready(p, label)) {
      await asGuest(p)
      await probe(p, 'touch_save'); await sleep(800)
      // The save as this build wrote it (upgraded), with more Jade: a load is seen by its Jade.
      const other = JSON.parse((await storage(p))[KEY]); other.jade += 1234; delete other.sav
      const file = JSON.stringify({ app: 'wuxia-survivors-save', format: 1, saved: new Date().toISOString(), summary: {}, data: { [JS_KEY]: other } })
      await probe(p, 'save_page')
      const fc = p.page.waitForEvent('filechooser', { timeout: 10000 })
      await probe(p, 'pick')
      try { await (await fc).setFiles({ name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(file, 'utf8') }) } catch (e) { fail('the file picker did not open: ' + e.message) }
      const t = await waitDialog(p, /^Load this progress\?$/, 5000)
      if (check(t === 'Load this progress?', 'no question for a loaded file: ' + t)) {
        await probe(p, 'dpress:Load it'); await sleep(2000); await closeLoaded(p)
        let ls = await storage(p)
        check(JSON.parse(ls[KEY]).jade === other.jade, 'the file was not loaded')
        await probe(p, 'touch_save'); await sleep(800)
        ls = await storage(p)
        check(!Object.keys(ls).some(k => k.startsWith(KEY + '.other-tab-')), 'a write after a file load was taken for another tab\'s')
        await probe(p, 'save_page'); await probe(p, 'press:Undo')
        await waitDialog(p, /Undo/i, 5000); await probe(p, 'dpress:Undo'); await sleep(2000); await closeLoaded(p)
        ls = await storage(p)
        check(JSON.parse(ls[KEY]).jade !== other.jade, 'Undo did not put the progress back')
        await probe(p, 'touch_save'); await sleep(800)
        ls = await storage(p)
        check(!Object.keys(ls).some(k => k.startsWith(KEY + '.other-tab-')), 'a write after an Undo was taken for another tab\'s')
      }
    }
    await closeAll(p, label)
    // 20. Many loads: only the newest three copies of the replaced save stay (and no key of the browser game is
    //     touched). 21. A tab's progress kept beside the save is listed on the Save page and loads from there.
    label = 'bounded copies'
    const seeded = { [KEY]: now, [JS_KEY]: now }
    for (let i = 0; i < 6; i++) seeded[KEY + '.before-load-' + (1766000000000 + i)] = now
    p = await open(browser, g.base, seeded)
    if (await ready(p, label)) {
      await asGuest(p)
      await probe(p, 'touch_save'); await sleep(800)
      let ls = await storage(p)
      // A tab's progress kept beside the save (as a refused write keeps it), with more Jade than the save.
      const tabAcc = JSON.parse(ls[KEY]); tabAcc.jade += 777; delete tabAcc.sav
      await p.page.evaluate(([k, t]) => localStorage.setItem(k, t), [KEY + '.other-tab-1766000000000', JSON.stringify(tabAcc)])
      check(Object.keys(ls).filter(k => k.startsWith(KEY + '.before-load-')).length === 3, 'more than three before-load copies stay: ' + Object.keys(ls).filter(k => k.startsWith(KEY + '.before-load-')).length)
      check(ls[JS_KEY] === now, 'the browser game\'s save was touched')
      label = 'restore tab copy'
      await probe(p, 'save_page'); await sleep(300)
      const pressed = await probe(p, 'press:Load this copy')
      const t = await waitDialog(p, /^Load this progress\?$/, 5000)
      if (check(t === 'Load this progress?', 'the kept tab copy has no Load button on the Save page (' + pressed + ', ' + t + ')')) {
        await probe(p, 'dpress:Load it'); await sleep(2000); await closeLoaded(p)
        ls = await storage(p)
        check(JSON.parse(ls[KEY]).jade === tabAcc.jade, 'the kept tab copy was not loaded')
        check(Object.keys(ls).filter(k => k.startsWith(KEY + '.before-load-')).length === 3, 'the load left more than three copies')
        check(!!ls[KEY + '.saves.undo'], 'the load has no Undo record')
      }
    }
    await closeAll(p, label)
    label = 'dev gate'
    // The developers' test build (a check build opened with ?devonly; the players' copy is the "Web (developers)"
    // preset): the lobby stays shut and nothing is written or sent until an account numbered 0 to 10 signs in. A
    // player numbered 600 is refused and nothing changes; player 3 gets in, and the usual questions follow.
    // It is opened at /beta/, where the server puts that copy.
    s.players.set('user_out', { number: 600, revision: 0, progress: null })
    s.players.set('user_dev', { number: 3, revision: 0, progress: null })
    p = await open(browser, g.base, { [KEY]: now, 'fakeclerk.next': 'user_out' }, { dev: true, at: 'beta/' })
    if (check((await waitLine(p, /^WEBPROBE ready/, 90000)) >= 0, 'the dev build did not start')) {
      const gate = async (re, ms = 20000) => { const end = Date.now() + ms; let t = ''
        while (Date.now() < end) { t = await probe(p, 'gate', /^WEBGATE /); if (re.test(t)) return t; await sleep(300) }
        return t }
      let t = await gate(/locked=true shown=true lobby=false text=.*Sign in with a developer account to play this test/)
      check(/locked=true shown=true lobby=false .*Sign in with a developer account to play this test/.test(t), 'the gate is not shown at start: ' + t)
      check((await dialog(p)) === '', 'a dialog (the guest welcome?) came up behind the gate')
      const putsBefore = s.puts
      await probe(p, 'gpress:Sign in')
      t = await gate(/open to the developers' accounts only/)
      check(/locked=true shown=true lobby=false .*open to the developers' accounts only/.test(t), 'player 600 was not refused: ' + t)
      await probe(p, 'save_page'); await probe(p, 'touch_save'); await probe(p, 'page:tree')
      await sleep(1000)
      const ls = await storage(p)
      check(ls[KEY] === now, 'the refused player\'s save was changed: ' + firstDiff(ls[KEY], now))
      check(s.puts === putsBefore && !s.log.some(l => /PUT .*user_out/.test(l)), 'something was sent for the refused player: ' + s.log.join(', '))
      check(Object.keys(ls).every(k => !k.startsWith(KEY + '.')), 'copies were written beside the save: ' + Object.keys(ls).join(', '))
      await probe(p, 'gpress:Sign out')
      t = await gate(/locked=true .*Sign in with a developer account to play this test/)
      check(/locked=true /.test(t), 'not locked after the sign-out: ' + t)
      await p.page.evaluate(() => localStorage.setItem('fakeclerk.next', 'user_dev'))
      await probe(p, 'gpress:Sign in')
      t = await gate(/locked=false shown=false lobby=true/)
      check(/locked=false shown=false lobby=true/.test(t), 'player 3 did not get past the gate: ' + t)
      const st = await waitState(p, / number=3 /)
      check(/ number=3 /.test(st), 'the developer is not player 3: ' + st)
      check(/^Existing local save detected$/.test(await waitDialog(p, /^Existing local save detected$/)), 'the usual question about the local save did not follow')
      // A switch from the developer straight to another account (no sign-out between) closes the gate again.
      await p.page.evaluate(() => { localStorage.setItem('fakeclerk.next', 'user_out'); window.Clerk.openSignIn() })
      t = await gate(/locked=true .*open to the developers' accounts only/)
      check(/locked=true shown=true lobby=false .*open to the developers' accounts only/.test(t), 'a switch to player 600 was not refused: ' + t)
      await sleep(1000)
      check(!s.log.some(l => /PUT .*user_out/.test(l)), 'something was sent for player 600 after the switch: ' + s.log.join(', '))
    }
    await closeAll(p, label)
    label = 'players\' build at a path'
    // Only the developers' copy signs in away from the site's root: the players' build there never asks for the cloud.
    p = await open(browser, g.base, {}, { at: 'beta/' })
    if (check((await waitLine(p, /^WEBPROBE ready/, 90000)) >= 0, 'the build did not start')) {
      await sleep(1000)
      check(!p.requests.some(r => r.includes('/api/')), 'the players\' build asked for the cloud at a path: ' + p.requests.filter(r => r.includes('/api/')).join(', '))
    }
    await closeAll(p, label)
    label = ''
    console.log('INFO cloud-check server ' + s.log.join(', '))
  } finally {
    await browser.close()
    g.server.close(); js.server.close()
  }
}

main().then(() => {
  console.log(failures.length ? 'CLOUD CHECK FAILED' : 'CLOUD CHECK PASSED')
  process.exit(failures.length ? 1 : 0)
}, e => { console.log('FAIL ' + (e && e.stack || e)); console.log('CLOUD CHECK FAILED'); process.exit(1) })
