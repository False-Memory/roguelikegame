// The players' live connection: one WebSocket at /api/online for friends, guilds, rankings and co-op rooms.
//   the game's first message   {t:"hello", token, page, again}     the sign-in's session token; page: a random word of
//                              this window; again: it had the account before and comes back by itself
//   an account is online in one window: the newest sign-in. The one before hears {t:"bye", why:"elsewhere"} and its
//   connection ends (4002); so does one that comes back "again" while another window has the account.
//   the answer                 {t:"welcome", me, room}
//   a request and its answer   {id, do:"friends.add", a:{who:"..."}}  ->  {id, ok:true, ...} or {id, error:"word"}
//   a fight's messages         {t:"i"|"check"|"over"|"loaded", ...}   no answer (rooms.js fightWords)
//   told by the server         {t:"room"|"start"|"turn"|"left"|"invite"|"friend"|"news"|"bye", ...}
// The requests are the actions of social.js and rooms.js, and room.invite here.
import { accept } from './wire.js'
import { createSocial, Refusal } from './social.js'
import { createRooms } from './rooms.js'

const HELLO_MS = 10000, PING_MS = 15000, TICK_MS = 10
const PLAYERS = 500, STRANGERS = 100          // connections at once, and of those not yet signed in
const PER_SEC = 40, BURST = 120               // messages of one player
const BEHIND = 4e6                            // bytes a slow connection may leave unread

export function createOnline({ db, origin, playerOf, now = Date.now }) {
  const social = createSocial(db, now)
  const here = new Map(), strangers = new Set()
  const send = (n, m) => { const c = here.get(n); if (c) say(c, m) }
  const say = (c, m) => {
    if (c.wire.waiting() > BEHIND) return c.wire.close(1013)
    c.wire.send(typeof m === 'string' ? m : JSON.stringify(m))
  }
  const rooms = createRooms({ send, card: social.card, now })
  // What a friend may see: whether they are here, and whether there is a room to join.
  const status = n => ({ online: here.has(n), room: here.has(n) && rooms.joinable(n) ? rooms.codeOf(n) : '', playing: rooms.codeOf(n) !== '' })
  const tellFriends = n => { for (const f of social.friends(n)) if (here.has(f)) send(f, { t: 'friend', number: n, ...status(n) }) }

  function dress(act, r) {
    if (act === 'friends.list') for (const p of r.friends) Object.assign(p, status(p.number))
    if (r.guild && r.guild.members) for (const p of r.guild.members) p.online = here.has(p.number)
    return r
  }
  function invite(n, a) {
    const code = rooms.codeOf(n)
    if (!code || !rooms.joinable(n)) throw new Refusal('no_room')
    if (!social.friends(n).includes(a.who)) {
      const g = social.act(n, 'guild.mine').guild
      if (!g || !g.members.some(m => m.number === a.who)) throw new Refusal('nobody')
    }
    if (!here.has(a.who)) throw new Refusal('not_here')
    send(a.who, { t: 'invite', from: social.card(n), code })
    return {}
  }
  function request(c, m) {
    let out
    const n = c.number, a = m.a && typeof m.a === 'object' ? m.a : {}
    try {
      if (m.do === 'room.invite') out = invite(n, a)
      else if (rooms.has(m.do)) {
        const before = rooms.codeOf(n) + rooms.joinable(n)
        out = rooms.act(n, m.do, a)
        if (rooms.codeOf(n) + rooms.joinable(n) !== before) tellFriends(n)
      } else if (social.has(m.do)) {
        const { to, tell, ...rest } = social.act(n, m.do, a)
        out = dress(m.do, rest)
        if (to !== undefined) { send(to, { t: 'news', of: 'friends' }); if (rest.now !== undefined) out.name = social.card(to).name }
        for (const x of tell || []) if (x !== n) send(x, { t: 'news', of: 'guild' })
      } else throw new Refusal('bad_request')
      out = { id: m.id, ok: true, ...out }
    } catch (e) {
      if (!(e instanceof Refusal)) console.error('Online request failed', m.do, e.code || e.name)
      out = { id: m.id, error: e instanceof Refusal ? e.message : 'server' }
    }
    say(c, out)
  }
  async function hello(c, m) {
    c.asked = true
    c.page = String(m.page || '').slice(0, 64)
    let n
    try { n = await playerOf(String(m.token || '')) } catch { return c.wire.close(4001) }
    if (c.shut) return
    if (m.again === true && here.has(n) && here.get(n).page !== c.page) return c.wire.close(4002)
    if (here.size >= PLAYERS && !here.has(n)) return c.wire.close(1013)
    strangers.delete(c)
    const old = here.get(n)
    c.number = n
    here.set(n, c)
    if (old) { say(old, { t: 'bye', why: 'elsewhere' }); old.wire.close(4002) }
    const me = social.me(n)
    social.seen(n)
    say(c, { t: 'welcome', me, room: rooms.codeOf(n) })
    rooms.back(n)
    if (!old) tellFriends(n)
  }
  function heard(c, text) {
    const t = now()
    c.left = Math.min(BURST, c.left + (t - c.at) / 1000 * PER_SEC) - 1
    c.at = t
    if (c.left < 0) return c.wire.close(1008)
    let m
    try { m = JSON.parse(text) } catch { return c.wire.close(1007) }
    if (!m || typeof m !== 'object') return c.wire.close(1007)
    if (c.number === null) return m.t === 'hello' && !c.asked ? void hello(c, m) : c.wire.close(4001)
    if (typeof m.do === 'string') request(c, m)
    else if (typeof m.t === 'string') rooms.fightWord(c.number, m)
  }
  function closed(c) {
    c.shut = true
    strangers.delete(c)
    if (c.number === null || here.get(c.number) !== c) return
    here.delete(c.number)
    social.seen(c.number)
    rooms.away(c.number)
    tellFriends(c.number)
  }

  const clock = setInterval(() => rooms.tick(), TICK_MS)
  const pulse = setInterval(() => {
    const t = now()
    for (const c of [...here.values(), ...strangers]) {
      if (c.number === null && t - c.made > HELLO_MS || c.quiet >= 2) { c.wire.close(1001); continue }
      c.quiet++
      c.wire.ping()
    }
  }, PING_MS)
  clock.unref()
  pulse.unref()

  return {
    upgrade(req, socket, head) {
      socket.on('error', () => socket.destroy())
      const refuse = line => socket.end(`HTTP/1.1 ${line}\r\nConnection: close\r\n\r\n`)
      if (req.url !== '/api/online') return refuse('404 Not Found')
      if (!playerOf) return refuse('503 Service Unavailable')
      if (req.headers.origin !== origin) return refuse('403 Forbidden')
      if (strangers.size >= STRANGERS) return refuse('503 Service Unavailable')
      const wire = accept(req, socket, head)
      if (!wire) return
      // number: null until the sign-in is checked. 0 is a player (the developers' accounts are 0 to 10).
      const c = { wire, number: null, asked: false, shut: false, quiet: 0, page: '', made: now(), at: now(), left: BURST }
      strangers.add(c)
      wire.onText = text => { c.quiet = 0; heard(c, text) }
      wire.onPong = () => { c.quiet = 0 }
      wire.onClose = () => closed(c)
    },
    stop() {
      clearInterval(clock)
      clearInterval(pulse)
      for (const c of [...here.values(), ...strangers]) c.wire.close(1001)
    }
  }
}
