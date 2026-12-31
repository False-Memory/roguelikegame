import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { connect } from 'node:net'
import { createSocial } from './social.js'
import { createRooms, TURN_MS } from './rooms.js'
import { devServer } from './dev-online.js'

const refuses = (f, why) => assert.throws(f, e => e.message === why)
function people(n) {
  let t = 1000
  const s = createSocial(new DatabaseSync(':memory:'), () => t++)
  for (let i = 11; i < 11 + n; i++) s.me(i)
  return s
}
test('names: unique without case, no strange letters, numbers and given names are nobody\'s to take', () => {
  const s = people(3)
  assert.equal(s.me(11).name, 'Wanderer 11')
  assert.equal(s.me(11).named, false)
  assert.equal(s.act(11, 'me.name', { name: '  Lin   Feng ' }).me.name, 'Lin Feng')
  assert.equal(s.me(11).named, true)
  refuses(() => s.act(12, 'me.name', { name: 'LINFENG' }), 'name_taken')
  s.act(12, 'me.name', { name: '林枫' })
  for (const name of ['x', 'a'.repeat(17), 'a\nb', '<b>x</b>', '🙂🙂', '1234', 'Wanderer 13', 5, 'a\u200bb']) refuses(() => s.act(13, 'me.name', { name }), 'bad_name')
  s.act(11, 'me.name', { name: 'lin feng' })
})
test('friends: asked, answered, both ways, dropped', () => {
  const s = people(3)
  s.act(12, 'me.name', { name: 'Bai Yun' })
  refuses(() => s.act(11, 'friends.add', { who: 11 }), 'yourself')
  refuses(() => s.act(11, 'friends.add', { who: 'nobody here' }), 'nobody')
  assert.deepEqual(s.act(11, 'friends.add', { who: 'baiyun' }), { to: 12, now: false })
  assert.equal(s.act(12, 'friends.list').asks[0].number, 11)
  assert.equal(s.act(11, 'friends.list').asked[0].name, 'Bai Yun')
  assert.deepEqual(s.friends(11), [])
  assert.deepEqual(s.act(12, 'friends.add', { who: '#11' }), { to: 11, now: true })
  assert.deepEqual([s.friends(11), s.friends(12)], [[12], [11]])
  refuses(() => s.act(11, 'friends.add', { who: 12 }), 'already')
  s.act(11, 'friends.drop', { who: 12 })
  assert.deepEqual(s.friends(12), [])
})
test('guilds: joining, asking, ranks, the leader leaving, the last one out', () => {
  const s = people(5)
  const g = s.act(11, 'guild.make', { name: 'Iron Lotus', tag: 'IL' }).guild
  assert.equal(g.role, 2)
  refuses(() => s.act(11, 'guild.make', { name: 'Other', tag: 'OT' }), 'in_guild')
  refuses(() => s.act(12, 'guild.make', { name: 'iron lotus', tag: 'XX' }), 'name_taken')
  refuses(() => s.act(12, 'guild.make', { name: 'Steel Lotus', tag: 'il' }), 'tag_taken')
  assert.equal(s.act(12, 'guild.join', { guild: g.id }).guild, null)
  assert.equal(s.act(11, 'guild.mine').guild.asks[0].number, 12)
  refuses(() => s.act(12, 'guild.answer', { who: 12, yes: true }), 'no_guild')
  s.act(11, 'guild.answer', { who: 12, yes: true })
  s.act(11, 'guild.set', { notice: 'hello', open: true })
  assert.equal(s.act(13, 'guild.join', { guild: g.id }).guild.members.length, 3)
  assert.equal(s.act(13, 'guild.mine').guild.asks, undefined)
  refuses(() => s.act(13, 'guild.kick', { who: 12 }), 'not_allowed')
  s.act(11, 'guild.role', { who: 13, role: 1 })
  refuses(() => s.act(13, 'guild.kick', { who: 11 }), 'not_allowed')
  s.act(13, 'guild.kick', { who: 12 })
  s.act(11, 'me.standing', { hero: 2, fame: 500, floor: 3, trials: 4 })
  assert.equal(s.act(14, 'guild.list', { find: 'lotus' }).guilds[0].fame, 500)
  assert.equal(s.card(13).tag, 'IL')
  assert.deepEqual(s.act(11, 'guild.leave').tell, [13])
  assert.equal(s.act(13, 'guild.mine').guild.role, 2)
  s.act(13, 'guild.leave')
  assert.equal(s.act(14, 'guild.list', {}).guilds.length, 0)
})
test('rankings: best first, own place, friends only, impossible numbers refused', () => {
  const s = people(60)
  for (let i = 11; i < 71; i++) s.act(i, 'me.standing', { hero: 1, fame: i, floor: i % 7, trials: 0 })
  const b = s.act(11, 'rank.board', { board: 'fame' })
  assert.deepEqual([b.rows.length, b.rows[0].number, b.place], [50, 70, 60])
  assert.equal(s.act(11, 'rank.board', { board: 'trials' }).place, 0)
  s.act(11, 'friends.add', { who: 70 }); s.act(70, 'friends.add', { who: 11 })
  assert.deepEqual(s.act(11, 'rank.board', { board: 'fame', friends: true }).rows.map(r => r.number), [70, 11])
  for (const fame of [-1, NaN, 1e13, '5', null]) refuses(() => s.act(11, 'me.standing', { hero: 1, fame, floor: 0, trials: 0 }), 'bad_request')
  refuses(() => s.act(11, 'rank.board', { board: 'name' }), 'bad_request')
})

const LOAD = { hero: 0, stars: 1, level: 1, mods: [] }
function table() {
  let t = 0
  const got = {}
  const r = createRooms({ send: (n, m) => (got[n] ||= []).push(JSON.parse(JSON.stringify(m))), card: n => ({ number: n, name: 'P' + n }), now: () => t })
  const make = n => r.act(n, 'room.make', { stage: 1, peril: 2, bond: true, build: 'b', loadout: LOAD }).room.code
  const join = (n, code) => r.act(n, 'room.join', { code, build: 'b', loadout: { ...LOAD, hero: 1 } })
  const pass = ms => { const end = t + ms; while (t < end) { t += 10; r.tick() } }
  const of = (n, k) => (got[n] || []).filter(m => m.t === k)
  const begin = (...ns) => {
    const code = make(ns[0])
    for (const n of ns.slice(1)) { join(n, code); r.act(n, 'room.ready', { ready: true }) }
    r.act(ns[0], 'room.start')
    for (const n of ns) r.fightWord(n, { t: 'loaded' })
    return code
  }
  return { r, got, make, join, pass, of, begin }
}
test('a room: code, four at most, one build, ready before the start, host only', () => {
  const { r, make, join, of } = table()
  const code = make(11)
  assert.match(code, /^[A-Z]{6}$/)
  refuses(() => r.act(12, 'room.join', { code, build: 'other', loadout: LOAD }), 'other_build')
  refuses(() => r.act(12, 'room.join', { code: 'QQQQQQQ', build: 'b', loadout: LOAD }), 'no_room')
  refuses(() => r.act(11, 'room.start'), 'alone')
  join(12, code.toLowerCase()); join(13, code); join(14, code)
  refuses(() => join(15, code), 'room_full')
  refuses(() => r.act(12, 'room.start'), 'not_allowed')
  refuses(() => r.act(11, 'room.start'), 'not_ready')
  for (const n of [12, 13, 14]) r.act(n, 'room.ready', { ready: true })
  r.act(11, 'room.set', { stage: 2, peril: 0, bond: false })
  refuses(() => r.act(11, 'room.start'), 'not_ready')
  r.act(11, 'room.kick', { who: 14 })
  assert.equal(of(14, 'left')[0].why, 'kicked')
  r.act(11, 'room.leave')
  assert.equal(of(12, 'room').at(-1).room.host, 12)
  refuses(() => r.act(12, 'room.ready', { ready: true, loadout: { hero: 1, mods: 'x' } }), 'bad_request')
  refuses(() => r.act(12, 'room.ready', { ready: true, loadout: { hero: 1, mods: ['x'.repeat(30000)] } }), 'bad_request')
})
test('a fight: the same setup and the same turns for all, inputs cleaned', () => {
  const { r, pass, of, begin } = table()
  begin(11, 12, 13)
  const [a, b] = [of(11, 'start')[0], of(12, 'start')[0]]
  assert.deepEqual(a.setup, b.setup)
  assert.deepEqual([a.seat, b.seat, a.setup.party.length], [0, 1, 3])
  pass(10)
  r.fightWord(12, { t: 'i', m: [100, 0] })
  r.fightWord(12, { t: 'i', m: [0, 100], s: 0, q: 1 })
  r.fightWord(13, { t: 'i', m: [1e9, 0], a: ['cheat', 1, 1] })
  for (let i = 0; i < 9; i++) r.fightWord(13, { t: 'i', d: 1 })
  pass(1000)
  const turns = of(11, 'turn')
  assert.ok(Math.abs(turns.length - 1000 / TURN_MS) <= 1)
  assert.deepEqual(turns.map(m => m.n), turns.map((m, i) => i + 1))
  assert.deepEqual(turns.find(m => m.i).i, [{ s: 1, m: [0, 100] }, ...Array(4).fill({ s: 2, d: 1 })])
  assert.deepEqual(turns, of(13, 'turn'))
})
test('nobody waits for ever: a game that does not load, one that breaks off, one that comes back', () => {
  const { r, pass, of, make, join } = table()
  const code = make(11)
  for (const n of [12, 13]) { join(n, code); r.act(n, 'room.ready', { ready: true }) }
  r.act(11, 'room.start')
  r.fightWord(11, { t: 'loaded' }); r.fightWord(12, { t: 'loaded' })
  pass(20000)
  assert.equal(of(11, 'turn').length, 0)
  pass(6000)
  assert.equal(of(13, 'left')[0].why, 'slow')
  assert.deepEqual(of(11, 'turn')[0].i, [{ s: 2, q: 1 }])
  r.fightWord(12, { t: 'i', m: [5, 5] })
  pass(100)
  r.away(12)
  const seen = of(12, 'turn').length
  pass(5000)
  assert.equal(of(12, 'turn').length, seen)
  r.back(12)
  const back = of(12, 'start').at(-1)
  assert.equal(back.turn, of(11, 'turn').at(-1).n)
  assert.deepEqual(back.log, of(11, 'turn').filter(m => m.i).map(m => [m.n, m.i]))
  r.away(12)
  pass(61000)
  assert.deepEqual(of(11, 'turn').filter(m => m.i).at(-1).i, [{ s: 1, q: 1 }])
  r.away(11)
  pass(61000)
  assert.equal(r.size(), 0)
})
test('checksums: the game that differs leaves; with two, the host stays; the end makes it a room again', () => {
  const a = table()
  a.begin(11, 12, 13)
  a.pass(2100)
  for (const [n, sum] of [[11, 5], [12, 7], [13, 7]]) a.r.fightWord(n, { t: 'check', turn: 40, sum })
  assert.equal(a.of(11, 'left')[0].why, 'apart')
  assert.equal(a.of(12, 'room').at(-1).room.host, 12)
  a.r.fightWord(12, { t: 'over' })
  assert.equal(a.of(12, 'room').at(-1).room.playing, true)
  a.r.fightWord(13, { t: 'over' })
  const room = a.of(12, 'room').at(-1).room
  assert.deepEqual([room.playing, room.players.length, room.players[0].ready], [false, 2, false])
  const b = table()
  b.begin(11, 12)
  b.pass(2100)
  b.r.fightWord(12, { t: 'check', turn: 40, sum: 1 }); b.r.fightWord(11, { t: 'check', turn: 40, sum: 2 })
  assert.equal(b.of(12, 'left')[0].why, 'apart')
  const c = table()
  c.begin(11, 12, 13)
  c.pass(100)
  c.r.fightWord(11, { t: 'over' }); c.r.fightWord(12, { t: 'over' })
  c.pass(31000)
  assert.equal(c.of(13, 'left')[0].why, 'apart')
})

test('over a real connection: sign-in, friends seeing each other, an invitation, a fight, a second window', async t => {
  const server = devServer()
  await new Promise(ok => server.listen(0, '127.0.0.1', ok))
  t.after(() => { server.online.stop(); server.close() })
  const port = server.address().port
  const enter = async (n, token = 'player ' + n, more = {}) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/online`), got = [], waits = []
    ws.onmessage = e => { got.push(JSON.parse(e.data)); for (const w of waits.splice(0)) w() }
    let shut
    const closed = new Promise(ok => { shut = ok })
    ws.onclose = e => { shut(e.code); for (const w of waits.splice(0)) w() }
    await new Promise(ok => { ws.onopen = ok })
    const say = m => ws.send(JSON.stringify(m))
    const wait = async f => {
      const end = Date.now() + 5000
      for (;;) {
        const i = got.findIndex(f)
        if (i >= 0) return got.splice(i, 1)[0]
        if (Date.now() > end) throw Error('no answer; got ' + JSON.stringify(got).slice(0, 500))
        await new Promise(ok => { waits.push(ok); setTimeout(ok, 200) })
      }
    }
    let id = 0
    const ask = (what, a) => { say({ id: ++id, do: what, a }); const me = id; return wait(m => m.id === me) }
    say({ t: 'hello', token, ...more })
    return { ws, say, wait, ask, closed }
  }
  assert.equal(await (await enter(0, 'forged')).closed, 4001)
  const a = await enter(11), b = await enter(12)
  assert.equal((await a.wait(m => m.t === 'welcome')).me.number, 11)
  await b.wait(m => m.t === 'welcome')
  await a.ask('friends.add', { who: 12 })
  await b.wait(m => m.t === 'news')
  assert.equal((await b.ask('friends.add', { who: 11 })).now, true)
  assert.equal((await a.ask('friends.list')).friends[0].online, true)
  const put = { stage: 0, peril: 0, bond: true, build: 'b', loadout: { ...LOAD, mods: [['x', '+', 1.25]], pad: 'y'.repeat(9000) } }
  const { room } = await a.ask('room.make', put)
  await a.ask('room.invite', { who: 12 })
  assert.equal((await b.wait(m => m.t === 'invite')).code, room.code)
  assert.equal((await b.ask('room.join', { ...put, code: room.code })).room.players.length, 2)
  assert.equal((await a.ask('room.start')).error, 'not_ready')
  await b.ask('room.ready', { ready: true })
  await a.ask('room.start')
  const s = await b.wait(m => m.t === 'start')
  assert.equal(s.setup.party[0].mods[0][2], 1.25)
  a.say({ t: 'loaded' }); b.say({ t: 'loaded' })
  a.say({ t: 'i', m: [10, 20] })
  assert.deepEqual((await b.wait(m => m.t === 'turn' && m.i)).i, [{ s: 0, m: [10, 20] }])
  const again = await enter(12)
  assert.equal((await b.wait(m => m.t === 'bye')).why, 'elsewhere')
  assert.ok((await again.wait(m => m.t === 'start')).log.length >= 1)
  assert.equal((await a.ask('nonsense')).error, 'bad_request')
  assert.equal((await a.ask('constructor')).error, 'bad_request')
  for (let i = 0; i < 400; i++) a.say({ t: 'i', m: [1, 1] })
  assert.equal(await a.closed, 1008)
  // The newest sign-in has the account. One that comes back by itself does not take it from a newer one.
  const welcome = m => m.t === 'welcome'
  // Player 0 is a player like any other: heard after the welcome, told of a request, and gone when they leave.
  const zero = await enter(0)
  await zero.wait(welcome)
  const one = await enter(1)
  await one.wait(welcome)
  assert.equal((await one.ask('friends.add', { who: 0 })).ok, true)
  await zero.wait(m => m.t === 'news')
  assert.equal((await zero.ask('friends.add', { who: 1 })).ok, true)
  assert.equal((await one.ask('friends.list')).friends[0].online, true)
  zero.ws.close()
  await zero.closed
  await one.wait(m => m.t === 'friend' && m.number === 0 && m.online === false)
  const first = await enter(21, undefined, { page: 'one' })
  await first.wait(welcome)
  const second = await enter(21, undefined, { page: 'two' })
  await second.wait(welcome)
  assert.equal(await first.closed, 4002)
  assert.equal(await (await enter(21, undefined, { page: 'one', again: true })).closed, 4002)
  assert.equal((await second.ask('friends.list')).ok, true)
  // The same window back before its broken line was noticed; and nobody there any more.
  const back = await enter(21, undefined, { page: 'two', again: true })
  await back.wait(welcome)
  assert.equal(await second.closed, 4002)
  back.ws.close()
  await back.closed
  const late = await enter(21, undefined, { page: 'one', again: true })
  await late.wait(welcome)
  await (await enter(21, undefined, { page: 'one' })).wait(welcome)
  assert.equal(await late.closed, 4002)
  // Bytes that are no WebSocket, and a frame too large.
  const raw = await new Promise(ok => { const c = connect(port, '127.0.0.1', () => c.write('GET /api/online HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n')); let s = ''; c.on('data', d => { s += d }); c.on('close', () => ok(s)) })
  assert.match(raw, /^HTTP\/1.1 400/)
  const big = await enter(13)
  await big.wait(m => m.t === 'welcome')
  big.ws.send('x'.repeat(70000))
  assert.equal(await big.closed, 1009)
})
