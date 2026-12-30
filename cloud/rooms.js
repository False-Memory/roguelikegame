// Co-op rooms and the clock of their fights. A room gathers 2 to 4 players; when its host starts, everybody gets the
// same setup, and then the same numbered turn every TURN_MS: what each player pressed since the last one. Every
// game works the fight out by itself from that (godot/fight/coop_run.gd), so the server knows no fight rules. It
// compares the games' checksums, and keeps the turns so that a player whose connection broke can catch up.
// Nothing here reads a clock or a socket: tick(now) is called often, and send(number, message) is given.
import { randomInt } from 'node:crypto'
import { Refusal } from './social.js'

const no = why => { throw new Refusal(why) }
export const PARTY = 4, TURN_MS = 50
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', CODE = 6
const ROOMS = 200            // on the whole server
const LOAD_MS = 25000        // the fight begins without those who have not loaded by then
const AWAY_MS = 60000        // a broken connection keeps its hero this long
const IDLE_MS = 30 * 60000   // a room nobody touched
const LATE_CHECKS = 4        // checksums compared at once, at most
const END_MS = 30000         // once most games have seen the fight's end, the others have this long
const MAX_TURNS = 20 * 60 * 30
const ACTS = 4               // Wind Steps and card choices one player sends in one turn, at most
const LOADOUT = 24000        // characters

const int = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v)

export function createRooms({ send, card, now = Date.now, random = randomInt }) {
  const rooms = new Map(), where = new Map()

  const seatOf = (r, n) => r.players.findIndex(p => p.number === n)
  const tell = (r, m) => { for (const p of r.players) if (!p.gone && !p.away) send(p.number, m) }
  const view = r => ({ code: r.code, host: r.host, stage: r.stage, peril: r.peril, bond: r.bond, playing: !!r.fight,
    players: r.players.filter(p => !p.gone).map(p => ({ ...card(p.number), number: p.number, ready: p.ready, away: p.away > 0,
      hero: p.loadout.hero, stars: p.loadout.stars, level: p.loadout.level })) })
  const show = r => tell(r, { t: 'room', room: view(r) })
  const mine = n => rooms.get(where.get(n)) || no('no_room')
  const hostOnly = n => { const r = mine(n); if (r.host !== n) no('not_allowed'); if (r.fight) no('playing'); return r }

  function loadout(v) {
    if (!plain(v) || JSON.stringify(v).length > LOADOUT || !int(v.hero, 0, 99) || !Array.isArray(v.mods)) no('bad_request')
    return v
  }
  function place(a) {
    if (!int(a.stage, 0, 99) || !int(a.peril, 0, 99)) no('bad_request')
    return { stage: a.stage, peril: a.peril, bond: a.bond === true }
  }
  const newPlayer = (n, a) => ({ number: n, loadout: loadout(a.loadout), ready: false, away: 0, gone: false, loaded: false, over: false })
  // Two games of different builds would work out different fights.
  const build = a => typeof a.build === 'string' && a.build.length <= 64 ? a.build : no('bad_request')

  function close(r) {
    rooms.delete(r.code)
    for (const p of r.players) if (where.get(p.number) === r.code) where.delete(p.number)
  }
  // A player goes for good. In a fight their seat stays (seats are the fight's), and the others' games are told.
  function drop(r, n, why) {
    const i = seatOf(r, n)
    if (i < 0) return
    const p = r.players[i]
    where.delete(n)
    if (why) send(n, { t: 'left', why })
    if (r.fight) {
      if (p.gone) return
      p.gone = true
      r.fight.inputs.push({ s: i, q: 1 })
    } else r.players.splice(i, 1)
    const left = r.players.filter(x => !x.gone)
    if (!left.length) return close(r)
    if (r.host === n) r.host = (left.find(x => !x.away) || left[0]).number
    if (r.fight) settle(r)
    show(r)
  }
  // The room is a room again once every game still there has seen the fight's end.
  function settle(r) {
    if (!r.fight || !r.players.every(p => p.gone || p.over)) return
    r.fight = null
    r.players = r.players.filter(p => !p.gone)
    for (const p of [...r.players]) { p.ready = false; p.loaded = false; p.over = false }
    for (const p of [...r.players]) if (p.away) drop(r, p.number, '')
  }
  function compare(r, turn) {
    const f = r.fight, got = f.checks.get(turn)
    const here = r.players.map((p, i) => i).filter(i => !r.players[i].gone && !r.players[i].over && !r.players[i].away)
    if (!here.every(i => got.has(i))) return
    f.checks.delete(turn)
    const votes = new Map()
    for (const i of here) votes.set(got.get(i), (votes.get(got.get(i)) || 0) + 1)
    if (votes.size < 2) return
    // The game most agree on goes on; with no majority, the host's.
    const best = Math.max(...votes.values()), top = [...votes].filter(v => v[1] === best).map(v => v[0])
    const hostSum = got.get(seatOf(r, r.host))
    const right = top.length === 1 ? top[0] : top.includes(hostSum) ? hostSum : top[0]
    for (const i of here) if (got.get(i) !== right) drop(r, r.players[i].number, 'apart')
  }

  const actions = {
    'room.make': (n, a) => {
      if (where.has(n)) no('in_room')
      if (rooms.size >= ROOMS) no('server_full')
      const r = { ...place(a), build: build(a), host: n, players: [newPlayer(n, a)], fight: null, touched: now() }
      do { r.code = Array.from({ length: CODE }, () => LETTERS[random(LETTERS.length)]).join('') } while (rooms.has(r.code))
      rooms.set(r.code, r)
      where.set(n, r.code)
      return { room: view(r) }
    },
    'room.join': (n, a) => {
      if (where.has(n)) no('in_room')
      const r = typeof a.code === 'string' && rooms.get(a.code.trim().toUpperCase()) || no('no_room')
      if (r.build !== build(a)) no('other_build')
      if (r.fight) no('playing')
      if (r.players.length >= PARTY) no('room_full')
      r.players.push(newPlayer(n, a))
      where.set(n, r.code)
      show(r)
      return { room: view(r) }
    },
    'room.leave': n => { const r = mine(n); drop(r, n, ''); return { room: null } },
    'room.kick': (n, a) => {
      const r = hostOnly(n)
      if (a.who === n || seatOf(r, a.who) < 0) no('nobody')
      drop(r, a.who, 'kicked')
      return {}
    },
    // The players look at the new choice before they are ready for it.
    'room.set': (n, a) => {
      const r = hostOnly(n)
      Object.assign(r, place(a))
      for (const p of r.players) p.ready = false
      show(r)
      return {}
    },
    'room.ready': (n, a) => {
      const r = mine(n)
      if (r.fight) no('playing')
      const p = r.players[seatOf(r, n)]
      if (a.loadout !== undefined) p.loadout = loadout(a.loadout)
      p.ready = a.ready === true
      show(r)
      return {}
    },
    'room.start': n => {
      const r = hostOnly(n)
      if (r.players.length < 2) no('alone')
      if (r.players.some(p => p.away || !p.ready && p.number !== n)) no('not_ready')
      const setup = { seed: random(1, 2 ** 31), stage: r.stage, peril: r.peril, bond: r.bond, party: r.players.map(p => p.loadout) }
      r.fight = { setup, seats: r.players.map(p => p.number), turn: 0, inputs: [], log: [], checks: new Map(), made: now(), next: 0, ended: 0 }
      show(r)
      r.players.forEach((p, i) => { p.loaded = false; p.over = false; send(p.number, { t: 'start', setup, seat: i, seats: r.fight.seats }) })
      return {}
    }
  }

  // The messages of a running fight have no answer. Anything out of place is left out: a late one is normal.
  const fightWords = {
    loaded(r, i) { r.players[i].loaded = true },
    // i: {m: [x, y], d: 1, a: [...]}: passed on in this shape only, whatever else was sent.
    i(r, i, a) {
      const o = { s: i }
      if (Array.isArray(a.m) && a.m.length === 2 && a.m.every(v => int(v, -100, 100))) o.m = [a.m[0], a.m[1]]
      if (a.d === 1) o.d = 1
      if (Array.isArray(a.a) && ['pick', 'reroll', 'banish'].includes(a.a[0]) && int(a.a[1], 0, 1e6))
        o.a = a.a[0] === 'reroll' ? ['reroll', a.a[1]] : int(a.a[2], 0, 99) ? [a.a[0], a.a[1], a.a[2]] : ['pick', a.a[1], 0]
      const f = r.fight
      const sent = f.inputs.filter(x => x.s === i && !x.q)
      if (o.d || o.a) { if (sent.filter(x => x.d || x.a).length < ACTS) f.inputs.push(o) }
      else if (o.m) {
        const last = sent.at(-1)      // only the newest wish to move counts in a turn
        if (last && last.m && !last.d && !last.a) last.m = o.m
        else f.inputs.push(o)
      }
    },
    check(r, i, a) {
      const f = r.fight
      if (!int(a.turn, 1, f.turn) || !Number.isSafeInteger(a.sum)) return
      if (!f.checks.has(a.turn)) f.checks.set(a.turn, new Map())
      f.checks.get(a.turn).set(i, a.sum)
      compare(r, a.turn)
    },
    over(r, i) {
      r.players[i].over = true
      const here = r.players.filter(p => !p.gone && !p.away)
      if (!r.fight.ended && here.filter(p => p.over).length * 2 > here.length) r.fight.ended = now()
      settle(r)
      if (!r.fight && rooms.has(r.code)) show(r)
    }
  }

  return {
    has: act => Object.hasOwn(actions, act),
    act(n, act, args) {
      const out = actions[act](n, plain(args) ? args : {})
      const r = rooms.get(where.get(n))
      if (r) r.touched = now()
      return out
    },
    fightWord(n, m) {
      const r = rooms.get(where.get(n))
      if (!r || !r.fight || !Object.hasOwn(fightWords, m.t)) return
      const i = seatOf(r, n)
      if (!r.players[i].gone) fightWords[m.t](r, i, m)
    },
    codeOf: n => where.get(n) || '',
    joinable(n) { const r = rooms.get(where.get(n)); return !!r && !r.fight && r.players.length < PARTY },
    // The connection broke. Outside a fight that is leaving; in one the hero stands still and may be taken up again.
    away(n) {
      const r = rooms.get(where.get(n))
      if (!r) return
      const i = seatOf(r, n), p = r.players[i]
      if (!r.fight) return drop(r, n, '')
      p.away = now()
      r.fight.inputs.push({ s: i, m: [0, 0] })
      show(r)
      for (const turn of [...r.fight.checks.keys()]) if (r.fight && r.fight.checks.has(turn)) compare(r, turn)
    },
    // Back again (a new connection of the same player). fresh: their game has started anew and knows no fight, so it
    // gets the setup and every turn so far.
    back(n) {
      const r = rooms.get(where.get(n))
      if (!r) return
      const i = seatOf(r, n), p = r.players[i]
      p.away = 0
      // Whoever has finished the fight already stays with the results.
      if (r.fight && !p.over) {
        p.loaded = true
        send(n, { t: 'start', setup: r.fight.setup, seat: i, seats: r.fight.seats, turn: r.fight.turn, log: JSON.parse('[' + r.fight.log.join() + ']') })
      }
      show(r)
    },
    tick(t = now()) {
      for (const r of [...rooms.values()]) {
        const f = r.fight
        if (!f) { if (t - r.touched > IDLE_MS) for (const p of [...r.players]) drop(r, p.number, 'idle'); continue }
        for (const p of [...r.players]) if (p.away && !p.gone && t - p.away > AWAY_MS) drop(r, p.number, '')
        if (f.ended && t - f.ended > END_MS) for (const p of [...r.players]) if (!p.gone && !p.over && !p.away) drop(r, p.number, 'apart')
        if (!r.fight) continue
        if (!f.next) {
          if (!r.players.every(p => p.gone || p.loaded || p.away) && t - f.made < LOAD_MS) continue
          for (const p of [...r.players]) if (!p.gone && !p.loaded && !p.away) drop(r, p.number, 'slow')
          if (!r.fight) continue
          f.next = t
        }
        if (t - f.next > 1000) f.next = t      // the server itself stood still: the fight goes on from here
        while (r.fight && f.next <= t) {
          f.next += TURN_MS
          f.turn++
          const m = { t: 'turn', n: f.turn }
          if (f.inputs.length) { m.i = f.inputs; f.log.push(JSON.stringify([f.turn, f.inputs])); f.inputs = [] }
          tell(r, m)
          if (f.turn >= MAX_TURNS) { for (const p of [...r.players]) if (!p.gone) drop(r, p.number, 'idle') }
        }
        // A game that never sends its checksum holds nothing up.
        while (f.checks.size > LATE_CHECKS) f.checks.delete(f.checks.keys().next().value)
      }
      return rooms.size
    },
    size: () => rooms.size
  }
}
