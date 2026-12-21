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
const fs = require('fs'), path = require('path'), http = require('http')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')

const KEY = 'mistbound.godot.preview.v1', JS_KEY = 'mistbound.survival.v1', ONLY = 'mistbound.cloud.only.v1'
const TAB = 'mistbound.cloud.tab.v1', GUEST = 'mistbound.cloud.guest.v1', MARK = 'mistbound.godot.cloud.v1'
const ISSUER = 'https://clerk.fake.test', BRIDGE = 'https://old.fake.test/bridge.html'
const failures = []
const fail = why => { failures.push(why); console.log('FAIL ' + why) }
const check = (ok, why) => { if (!ok) fail(why); return ok }
const sleep = ms => new Promise(r => setTimeout(r, ms))
const fixture = name => fs.readFileSync(path.join(REPO, 'tests', 'saves', 'fix', name), 'utf8')

// ---- the stand-in server: cloud/server.js's API on plain Node, players kept in memory --------------------------
function standIn() {
  const s = { config: { key: null, issuer: null, legacyBridge: null }, players: new Map(), next: 11, down: false, puts: 0, gets: 0, origins: new Set(), log: [] }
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
      if (body.revision !== p.revision) { s.log.push('PUT 409 ' + m[1]); return send(409) }
      p.progress = JSON.stringify(g); p.revision++
      s.log.push('PUT 200 ' + m[1] + ' r' + p.revision)
      send(200, { revision: body.revision + 1 })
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
  if (opts.bridge) await context.route(BRIDGE, r => r.fulfill({ status: 200, contentType: 'text/html', body: bridgePage(opts.bridge) }))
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
  await page.goto(base + (opts.js ? '' : '?probe'))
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
// Waits for a dialog whose title matches re; the lobby's own notices (the chart's refund) are closed on the way.
async function waitDialog(p, re, ms = 20000) {
  const end = Date.now() + ms; let t = ''
  while (Date.now() < end) {
    t = await dialog(p)
    if (re.test(t)) return t
    if (/Meridian|Rank|rank|Chart/.test(t)) { console.log('INFO cloud-check notice closed: ' + t); await p.page.focus('canvas'); await p.page.keyboard.press('Escape') }
    await sleep(300)
  }
  return t
}
// Closes the lobby's own notices (the chart's refund) so that a button press reaches the page.
async function clearNotices(p) {
  for (let i = 0; i < 4; i++) {
    const t = await dialog(p)
    if (!/Meridian|Rank|rank|Chart/.test(t)) return
    await p.page.focus('canvas'); await p.page.keyboard.press('Escape'); await sleep(300)
  }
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
  const e = errorsIn(p)
  check(!e.length, label + ': errors in the console: ' + e.slice(0, 5).join(' | '))
  await p.context.close()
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
        check((await dialog(p)) === '' || /Meridian|Chart|Rank/.test(await dialog(p)), 'guest: a dialog other than the lobby notice came up')
      }
      const gst = await storage(p)
      s.guestText = gst[KEY] || ''
      await closeAll(p, 'guest')
    }
    s.config = { key: 'pk_test_ZmFrZQ', issuer: ISSUER, legacyBridge: null }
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
    }
    await closeAll(p, 'sign-in')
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
      check(/older version can no longer open your cloud save/.test(await dialogText(p)), 'the question does not warn about the browser game\'s older version')
      await probe(p, 'dpress:Load cloud save')
      const st = await waitState(p, / revision=2 /)
      const ls = await storage(p)
      const acc = JSON.parse(ls[KEY] || '{}')
      check(acc.totals && acc.totals.runs === nowAcc.totals.runs && acc.fame === nowAcc.fame, 'the cloud save did not load with the same runs and Renown')
      // A browser-game save (version 1) is upgraded on load (the redrawn Meridian Chart refunds its points), and the
      // upgrade is written and sent at once.
      check(JSON.parse(ls[KEY] || '{}').v === 2, 'the browser game\'s save was not upgraded on load')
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
        // Not compared: the save stamp, and whether the chart's refund notice was shown and closed (this tab closed it).
        if (a1) for (const k of ['sav', 'refund', 'rankNotice']) { delete a1[k]; delete a2[k] }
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
      check(/ revision=1 .*only=true/.test(st) && ls[ONLY] === '1', 'cloud-only mode was not set: ' + st)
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
      void m
    }
    await closeAll(p, 'cloud only')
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
