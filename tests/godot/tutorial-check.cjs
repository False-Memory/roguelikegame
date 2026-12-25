#!/usr/bin/env node
// The new player's tutorial in the Godot web build, in a headless browser (no window appears), on three screens: a
// desktop window (1280x720), a short one (1024x576) and a phone held sideways with touch (844x390). A browser with no
// save is asked whether to play the tutorial; the check clicks through it all: the coach's first lines, a Wind Step,
// the advised cards up to the first awakening and union (level-ups are given by the probe), the results, the tour of
// the Sect Hall by the ringed buttons, and that nothing asks again after a reload. Then a second browser skips it.
//   node tests/godot/tutorial-check.cjs              build, then check
//   node tests/godot/tutorial-check.cjs --no-build   check the build made last
// Pictures go to tests/out/tutorial/. Last line TUTORIAL CHECK PASSED or TUTORIAL CHECK FAILED.
const fs = require('fs'), path = require('path')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')

const OUT = path.join(REPO, 'tests', 'out', 'tutorial')
const PREFS = 'sworntotheend.prefs.v1'
const failures = []
const sleep = ms => new Promise(r => setTimeout(r, ms))
const SCREENS = [
  { name: 'desktop', width: 1280, height: 720 },
  { name: 'short', width: 1024, height: 576 },
  { name: 'phone', width: 844, height: 390, touch: true },
]

async function open(browser, base, scr) {
  const context = await browser.newContext({ viewport: { width: scr.width, height: scr.height }, hasTouch: !!scr.touch, isMobile: !!scr.touch, deviceScaleFactor: scr.touch ? 2 : 1 })
  const page = await context.newPage()
  const p = { page, context, log: [], scr, fail: why => { failures.push(scr.name + ': ' + why); console.log('FAIL ' + scr.name + ': ' + why) } }
  page.on('console', m => { p.log.push(m.text()); if (/SCRIPT ERROR|USER ERROR/.test(m.text())) p.fail(m.text()) })
  page.on('pageerror', e => p.fail('page error ' + e.message))
  p.wait = async (re, ms, from = 0) => {
    const end = Date.now() + ms
    while (Date.now() < end) {
      const i = p.log.findIndex((m, j) => j >= from && re.test(m))
      if (i >= 0) return p.log[i]
      await sleep(50)
    }
    return ''
  }
  p.probe = async (cmd, re) => { const from = p.log.length; await page.evaluate(c => window.swornProbe(c), cmd); return p.wait(re, 4000, from) }
  p.tutor = async () => {
    const l = await p.probe('tutor', /^WEBTUTOR /)
    const o = { line: l }
    for (const m of l.split(' coach=')[0].matchAll(/(\w+)=(\S*)/g)) o[m[1]] = m[2]
    const m = l.match(/ coach=(.*) \| hall=(.*)$/)
    if (m) { o.coach = m[1]; o.hall = m[2] }
    return o
  }
  p.where = async what => {
    const m = (await p.probe('where:' + what, /^WEBWHERE /)).match(/view=(\d+),(\d+) rect=(-?\d+),(-?\d+),(\d+),(\d+)/)
    if (!m || +m[5] === 0) return null
    const kx = scr.width / +m[1], ky = scr.height / +m[2]
    return { x: +m[3] * kx, y: +m[4] * ky, w: +m[5] * kx, h: +m[6] * ky }
  }
  p.click = async (what, why) => {
    const r = await p.where(what)
    if (!r) { p.fail(why + ': ' + what + ' is not drawn'); return false }
    if (r.x < 0 || r.y < 0 || r.x + r.w > scr.width + 1 || r.y + r.h > scr.height + 1) p.fail(why + ': ' + what + ' is cut off ' + JSON.stringify(r))
    const x = r.x + r.w / 2, y = r.y + r.h / 2
    if (scr.touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y)
    await sleep(350)
    return true
  }
  p.shot = name => page.screenshot({ path: path.join(OUT, scr.name + '-' + name + '.png') })
  p.expect = async (what, test, ms = 4000) => {
    const end = Date.now() + ms
    let t
    do { t = await p.tutor(); if (test(t)) return t; await sleep(150) } while (Date.now() < end)
    p.fail(what + ' (' + t.line + ')')
    return t
  }
  await page.goto(base + '?probe')
  if (!await p.wait(/^WEBREADY/, 90000)) p.fail('the lobby did not take input in 90 s')
  if (!await p.wait(/^WEBWARM/, 90000)) p.fail('the world was not ready in 90 s')
  await sleep(500)
  return p
}

const asked = async p => / dialog=true .*first journey/.test(await p.probe('dialog', /^WEBCALL dialog /))
const pref = p => p.page.evaluate(k => localStorage.getItem(k), PREFS)

async function walk(p) {
  if (!await asked(p)) return p.fail('a new player is not asked')
  await p.shot('01-offer')
  await p.click('button:Play the tutorial', 'the question')
  await p.expect('the guided run began', t => t.mode === '1' && t.state === '1' && t.coach === 'Walk', 15000)
  await sleep(700); await p.shot('02-walk')
  if (p.scr.touch) {
    const cdp = await p.context.newCDPSession(p.page)
    const f = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts })
    await f('touchStart', [{ x: 250, y: 300, id: 1 }]); await f('touchMove', [{ x: 320, y: 300, id: 1 }])
    await p.expect('walking is seen', t => +t.basic >= 1, 8000)
    await f('touchEnd', [])
    await p.shot('03-dash')
    await p.click('pad:dash', 'the Wind Step button')
  } else {
    await p.page.focus('canvas'); await p.page.keyboard.down('d')
    await p.expect('walking is seen', t => +t.basic >= 1, 8000)
    await p.shot('03-dash')
    await p.page.keyboard.press('Space', { delay: 60 }); await p.page.keyboard.up('d')
  }
  await p.expect('the Wind Step is seen', t => +t.basic >= 2)
  let awake = false, union = false
  for (let n = 1; n <= 40 && !union; n++) {
    let t = await p.tutor()
    if (t.state === '1') { await p.probe('level', /^WEBCALL level/); t = await p.expect('a hand opened', q => q.state === '2') }
    if (t.state !== '2') break
    await sleep(p.scr.touch ? 500 : 60)
    if (n === 1) await p.shot('04-first-cards')
    if (+t.advised < 0) { await p.click('card:0', 'a hand without advice'); continue }
    if (n === 3) await p.shot('05-cards')
    if (n === 3 && p.scr.name !== 'desktop') {
      const c = await p.where('card:0'), b = await p.where('button:Skip tutorial')
      if (!c || !b || c.y < 0 || b.y + b.h > p.scr.height) p.fail('the cards with their advice do not fit ' + JSON.stringify([c, b]))
    }
    await p.click('card:' + t.advised, 'the advised card')
    await sleep(100)
    t = await p.tutor()
    if (t.state === '2') continue
    await sleep(120)
    t = await p.tutor()
    if (!awake && /^Awakened/.test(t.coach)) { awake = true; await p.shot('06-awakened') }
    if (/^Union forged/.test(t.coach) || p.log.some(l => /union=1/.test(l))) union = true
    if (awake && !union && /^Goal: union/.test(t.coach) && !p.goal) { p.goal = true; await p.shot('07-union-goal') }
  }
  if (!awake) p.fail('no awakening was told')
  await p.expect('the union is told', t => /^Union forged/.test(t.coach), 25000)
  await p.shot('08-union')
  if (p.scr.name !== 'phone') await p.probe('spoils', /^WEBCALL spoils/)
  await p.probe('result', /^WEBCALL result/)
  await sleep(700); await p.shot('09-result')
  if (!/"hall"/.test(await pref(p) || '')) p.fail('the hall\'s part is not kept: ' + await pref(p))
  await p.click('button:Menu', 'the results\' Menu')
  await sleep(600)
  for (let n = 0; n < 3 && / dialog=true /.test(await p.probe('dialog', /^WEBCALL dialog /)); n++) { await p.shot('10-dialog-' + n); await p.click('button:Close', 'a notice') }
  let t = await p.expect('the tour begins', q => q.hall === 'The Meridian Chart' && q.ring === 'true')
  await p.shot('11-tour-chart')
  await p.click('ring', 'the Meridians button')
  t = await p.expect('the chart is open', q => q.page === 'tree' && q.tour === '1')
  await p.shot('12-tour-point')
  if (p.scr.name !== 'phone' && t.ring !== 'true') p.fail('900 Jade opens no point')
  if (t.ring === 'true') {
    await p.click('ring', 'the ringed point'); await sleep(200); await p.shot('13-tour-open')
    await p.click('ring', 'the Open button')
  } else { console.log('INFO ' + p.scr.name + ' no Jade for a point'); await p.click('button:Next', 'Next') }
  t = await p.expect('the Armory is next', q => q.tour === '2' && q.ring === 'true')
  await p.click('ring', 'the Armory button')
  t = await p.expect('the Armory is open', q => q.page === 'armory' && q.tour === '3')
  await p.shot('14-tour-gear')
  if (p.scr.name !== 'phone' && t.ring !== 'true') p.fail('no gear came from the run')
  if (t.ring === 'true') {
    await p.click('ring', 'the ringed item'); await sleep(200); await p.shot('15-tour-equip')
    await p.click('ring', 'Equip')
  } else { console.log('INFO ' + p.scr.name + ' no gear in the bag'); await p.click('button:Next', 'Next') }
  t = await p.expect('the slot upgrade is next', q => q.tour === '4')
  await p.shot('16-tour-slot')
  await p.click(t.ring === 'true' ? 'ring' : 'button:Next', 'the upgrade')
  await p.expect('the last step', q => q.tour === '5')
  await p.shot('17-tour-end')
  await p.click('button:Finish', 'Finish')
  await p.expect('the tutorial is over', q => q.mode === '0' && q.pref === 'done' && q.page === 'court')
  await p.shot('18-after')
  const from = p.log.length
  await p.page.reload()
  await p.wait(/^WEBWARM/, 90000, from); await sleep(800)
  if (await asked(p) || (await p.tutor()).mode !== '0') p.fail('it asks again after a reload')
}

async function skip(p) {
  if (!await asked(p)) return p.fail('a new player is not asked (skip)')
  await p.click('button:Skip tutorial', 'the question')
  await p.expect('skipped', t => t.mode === '0' && t.pref === 'done')
  const from = p.log.length
  await p.page.reload()
  await p.wait(/^WEBWARM/, 90000, from); await sleep(800)
  if (await asked(p)) p.fail('a skipped tutorial asks again')
}

async function main() {
  if (!process.argv.includes('--no-build')) {
    const err = build()
    if (err) { console.log('FAIL the web build: ' + err); console.log('TUTORIAL CHECK FAILED'); process.exit(1) }
  }
  fs.mkdirSync(OUT, { recursive: true })
  const { server, base } = await start(WEB, 0)
  const browser = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio'] })
  try {
    for (const scr of SCREENS) {
      const p = await open(browser, base, scr)
      await walk(p)
      console.log('INFO ' + scr.name + ' done')
      await p.context.close()
    }
    const p = await open(browser, base, { ...SCREENS[0], name: 'skip' })
    await skip(p)
    await p.context.close()
  } finally { await browser.close(); server.close() }
  if (failures.length) { console.log('TUTORIAL CHECK FAILED (' + failures.length + ')'); process.exit(1) }
  console.log('TUTORIAL CHECK PASSED')
}
main().catch(e => { console.log('FAIL ' + (e.stack || e)); console.log('TUTORIAL CHECK FAILED'); process.exit(1) })
