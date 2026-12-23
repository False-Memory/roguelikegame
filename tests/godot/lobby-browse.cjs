#!/usr/bin/env node
// node tests/godot/lobby-browse.cjs [--no-build]
// The Armory must keep both lists in place while browsing. Read geometry from the
// web probe, but drive selection and scrolling through the actual canvas.
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const { build, start, WEB, REPO } = require('./serve-web.cjs')
const { launch } = require('../lib/browser.cjs')
const OUT = path.join(REPO, 'tests/out/lobby-browse')
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function check(browser, base, phone) {
  const mode = phone ? 'phone' : 'desktop'
  const viewport = phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }
  const context = await browser.newContext({ viewport, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', msg => { if (/SCRIPT ERROR|Parse Error/.test(msg.text())) errors.push(msg.text()) })
  const shot = name => page.screenshot({ path: path.join(OUT, mode + '-' + name + '.png') })
  async function probe(cmd, prefix) {
    const line = page.waitForEvent('console', { predicate: m => m.text().startsWith(prefix), timeout: 10000 })
    await page.evaluate(c => window.swornProbe(c), cmd)
    return (await line).text()
  }
  async function state() {
    const line = await probe('touch', 'WEBTOUCH ')
    return Object.fromEntries(line.split(' ').slice(1).map(pair => pair.split('=')))
  }
  async function rect(name) {
    const line = await probe('where:' + name, 'WEBWHERE ' + name + ' ')
    const match = line.match(/view=(\d+),(\d+) rect=(-?\d+),(-?\d+),(\d+),(\d+)/)
    assert(match, line)
    const [, vw, vh, x, y, w, h] = match.map(Number)
    const k = viewport.width / vw, j = viewport.height / vh
    return { x: x * k, y: y * j, w: w * k, h: h * j, cx: (x + w / 2) * k, cy: (y + h / 2) * j }
  }
  async function click(r) {
    assert(r.cx > 0 && r.cx < viewport.width && r.cy > 0 && r.cy < viewport.height, 'control outside viewport')
    if (phone) await page.touchscreen.tap(r.cx, r.cy)
    else await page.mouse.click(r.cx, r.cy)
    await sleep(400)
  }
  try {
    // Preserve the equipped charm and legendary robe. Add enough ordinary gear
    // for several scroll lengths even when the inventory packs many tiles per row.
    const save = JSON.parse(fs.readFileSync(path.join(REPO, 'tests/saves/fix/now.json'), 'utf8'))
    const originals = save.bag.slice()
    for (let id = originals.length + 1; id <= 100; id++) {
      save.bag.push({ ...originals[id % 2 ? 1 : 2], id, subs: [], rarity: 2, tier: 2, fresh: true })
    }
    save.nextId = 101
    const ids = save.bag.filter(it => !Object.values(save.equip).includes(it.id))
      .sort((a, b) => b.rarity - a.rarity || b.tier - a.tier || b.id - a.id).map(it => it.id)
    await page.addInitScript(v => localStorage.setItem('mistbound.survival.v1', v), JSON.stringify(save))
    const warm = page.waitForEvent('console', { predicate: m => /^WEBWARM/.test(m.text()), timeout: 90000 })
    await page.goto(base + '?probe')
    await warm
    for (let n = 0; n < 6 && (await state()).dialog === 'true'; n++) await click(await rect('button:Close'))
    await click(await rect('nav:armory'))
    const initial = await state()
    assert.equal(initial.page, 'armory')
    const bag = await rect('bag'), worn = await rect('item:' + save.equip.charm)
    await shot('start')
    async function browse(offset) {
      const visible = []
      for (const id of ids) {
        const r = await rect('item:' + id)
        if (r.x >= bag.x - 1 && r.x + r.w <= bag.x + bag.w + 1 && r.y >= bag.y - 1 && r.y + r.h <= bag.y + bag.h + 1) {
          visible.push({ id, r })
          if (visible.length === 2) break
        }
      }
      assert.equal(visible.length, 2, 'need two fully visible bag items')
      for (const { id, r } of [...visible, { id: save.equip.charm, r: worn }, visible[0]]) {
        await click(r)
        const s = await state()
        console.log(mode, 'selected', s.item, 'expected', id, 'bag scroll', s.bag_scroll)
        assert.equal(+s.item, id)
        assert.equal(s.dialog, 'false')
        assert.equal(s.page, 'armory')
        assert.equal(s.scroll, initial.scroll)
        assert.equal(+s.bag_scroll, offset)
        assert.deepEqual(await rect('bag'), bag)
        assert.deepEqual(await rect('item:' + save.equip.charm), worn)
        assert.deepEqual(await rect('item:' + id), r)
        const details = await rect('details')
        assert(details.x >= bag.x + bag.w - 1 && details.x + details.w <= viewport.width + 1 &&
          details.y >= 0 && details.y + details.h <= viewport.height + 1, 'details overlap bag or leave viewport')
      }
    }
    await browse(0)
    await shot('selected')
    const before = await state()
    if (phone) {
      const cdp = await context.newCDPSession(page)
      const finger = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y ? [{ x: bag.cx, y, id: 1 }] : [] })
      await finger('touchStart', bag.y + bag.h * 0.8)
      for (let i = 1; i <= 6; i++) await finger('touchMove', bag.y + bag.h * (0.8 - i * 0.1))
      await finger('touchEnd')
    } else {
      await page.mouse.move(bag.cx, bag.cy)
      await page.mouse.wheel(0, 160)
    }
    await sleep(600)
    const after = await state()
    assert.equal(after.item, before.item, 'scrolling changed selection')
    assert(+after.bag_scroll > 0, 'bag failed to scroll independently')
    await browse(+after.bag_scroll)
    await shot('scrolled')
    assert.deepEqual(errors, [])
  } catch (e) {
    await shot('failure').catch(() => {})
    throw e
  } finally {
    await context.close()
  }
}

async function main() {
  if (!process.argv.includes('--no-build')) assert.equal(build(), '')
  fs.mkdirSync(OUT, { recursive: true })
  const { server, base } = await start(WEB, 0)
  try {
    const browser = await launch({ args: ['--ignore-gpu-blocklist', '--mute-audio'] })
    try {
      for (const phone of [true, false]) await check(browser, base, phone)
    } finally { await browser.close() }
  } finally { server.close() }
  console.log('LOBBY BROWSE PASSED')
}
main().catch(e => { console.error('LOBBY BROWSE FAILED', e); process.exitCode = 1 })
