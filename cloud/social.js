// Names, friends, guilds and rankings: the tables and the actions on them. An action takes the acting player's number
// and plain arguments and returns a plain object, or throws Refusal with a word the game has a sentence for. It knows
// nothing of connections. The saves are neither read nor written here.
//
// The standings are what a player's own game reports, like the saves themselves (README.md): fit for a board among
// friends, not for prizes.

export class Refusal extends Error {}
const no = why => { throw new Refusal(why) }

export const RULES = {
  name: [2, 16], tag: [2, 4], notice: 200, friends: 100, asks: 50, guild: 30, guildAsks: 50, board: 50
}
// The boards, best first. fame: Renown. floor: the deepest Ascent floor. peril: trial clears, the hardest first.
export const BOARDS = ['fame', 'floor', 'trials']
const LIMITS = { fame: 1e12, floor: 1e5, trials: 1e4 }

const SPACE = /[ \u3000]+/g
// Letters and digits of any script, single spaces, - ' and the middle dot. Compared without case and width.
function name(v, [least, most], why) {
  if (typeof v !== 'string') no(why)
  const s = v.normalize('NFKC').replace(SPACE, ' ').trim()
  const n = [...s].length
  if (n < least || n > most || !/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '\-·]*$/u.test(s) || /\p{M}{3}/u.test(s)) no(why)
  return s
}
const fold = s => s.toLowerCase().replace(/[ '\-·]/g, '')

export function createSocial(db, now = Date.now) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS online_players (
      number INTEGER PRIMARY KEY, name TEXT NOT NULL, fold TEXT NOT NULL UNIQUE, named INTEGER NOT NULL DEFAULT 0,
      hero INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0,
      fame REAL NOT NULL DEFAULT 0, floor REAL NOT NULL DEFAULT 0, trials REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS online_fame ON online_players(fame DESC);
    CREATE INDEX IF NOT EXISTS online_floor ON online_players(floor DESC);
    CREATE INDEX IF NOT EXISTS online_trials ON online_players(trials DESC);
    CREATE TABLE IF NOT EXISTS online_friends (
      a INTEGER NOT NULL, b INTEGER NOT NULL, both INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(a,b)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS online_friends_b ON online_friends(b);
    CREATE TABLE IF NOT EXISTS online_guilds (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, fold TEXT NOT NULL UNIQUE,
      tag TEXT NOT NULL, tagfold TEXT NOT NULL UNIQUE, notice TEXT NOT NULL DEFAULT '', open INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS online_members (
      number INTEGER PRIMARY KEY, guild INTEGER NOT NULL, role INTEGER NOT NULL, since INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS online_members_guild ON online_members(guild);
    CREATE TABLE IF NOT EXISTS online_guild_asks (
      number INTEGER NOT NULL, guild INTEGER NOT NULL, PRIMARY KEY(number,guild)
    ) WITHOUT ROWID;
  `)
  const made = new Map()
  const q = (sql, ...a) => prep(sql).all(...a)
  const one = (sql, ...a) => prep(sql).get(...a)
  const run = (sql, ...a) => prep(sql).run(...a).changes
  function prep(sql) {
    if (!made.has(sql)) made.set(sql, db.prepare(sql))
    return made.get(sql)
  }
  const all = f => {
    db.exec('BEGIN IMMEDIATE')
    try { const r = f(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e }
  }
  const CARD = `p.number, p.name, p.hero, p.fame, p.floor, p.trials, p.seen,
    (SELECT g.tag FROM online_members m JOIN online_guilds g ON g.id=m.guild WHERE m.number=p.number) AS tag`
  const card = n => ({ ...one(`SELECT ${CARD} FROM online_players p WHERE number=?`, n) })
  const cards = rows => rows.map(r => ({ ...r }))

  function find(who) {
    const key = typeof who === 'number' ? who : /^#?\d+$/.test(String(who).trim()) ? +String(who).trim().replace('#', '') : null
    const row = Number.isSafeInteger(key) ? one('SELECT number FROM online_players WHERE number=?', key) : null
    const got = row || (typeof who === 'string' && one('SELECT number FROM online_players WHERE fold=?', fold(who.normalize('NFKC'))))
    return got ? got.number : no('nobody')
  }
  const member = n => one('SELECT guild, role FROM online_members WHERE number=?', n)
  const mine = (n, role) => { const m = member(n); if (!m) no('no_guild'); if (m.role < role) no('not_allowed'); return m }
  const size = g => one('SELECT COUNT(*) AS n FROM online_members WHERE guild=?', g).n
  const enter = (n, g, role) => {
    if (member(n)) no('in_guild')
    if (size(g) >= RULES.guild) no('guild_full')
    run('INSERT INTO online_members VALUES(?,?,?,?)', n, g, role, now())
    run('DELETE FROM online_guild_asks WHERE number=?', n)
  }
  function guild(id, forMember) {
    const g = one('SELECT id, name, tag, notice, open FROM online_guilds WHERE id=?', id) || no('no_guild')
    const out = { ...g, open: !!g.open,
      members: cards(q(`SELECT ${CARD}, m.role FROM online_members m JOIN online_players p ON p.number=m.number WHERE m.guild=? ORDER BY m.role DESC, p.fame DESC`, id)) }
    out.fame = out.members.reduce((s, m) => s + m.fame, 0)
    if (forMember >= 1) out.asks = cards(q(`SELECT ${CARD} FROM online_guild_asks a JOIN online_players p ON p.number=a.number WHERE a.guild=?`, id))
    return out
  }
  const myGuild = n => { const m = member(n); return { guild: m ? { ...guild(m.guild, m.role), role: m.role } : null } }

  const actions = {
    // hero: the hero shown on the player's card.
    'me.name': (n, a) => {
      const s = name(a.name, RULES.name, 'bad_name')
      if (/^wanderer\d+$/.test(fold(s)) || /^\d+$/.test(fold(s))) no('bad_name')   // the names given by number stay their owners'
      const other = one('SELECT number FROM online_players WHERE fold=?', fold(s))
      if (other && other.number !== n) no('name_taken')
      run('UPDATE online_players SET name=?, fold=?, named=1 WHERE number=?', s, fold(s), n)
      return { me: social.me(n) }
    },
    'me.standing': (n, a) => {
      const v = k => { const x = a[k]; return typeof x === 'number' && x >= 0 && x <= LIMITS[k] ? Math.floor(x) : no('bad_request') }
      const hero = Number.isSafeInteger(a.hero) && a.hero >= 0 && a.hero < 100 ? a.hero : 0
      run('UPDATE online_players SET hero=?, fame=?, floor=?, trials=? WHERE number=?', hero, v('fame'), v('floor'), v('trials'), n)
      return {}
    },
    'friends.list': n => ({
      friends: cards(q(`SELECT ${CARD} FROM online_friends f JOIN online_players p ON p.number=CASE WHEN f.a=? THEN f.b ELSE f.a END WHERE (f.a=? OR f.b=?) AND f.both=1 ORDER BY p.name`, n, n, n)),
      asks: cards(q(`SELECT ${CARD} FROM online_friends f JOIN online_players p ON p.number=f.a WHERE f.b=? AND f.both=0`, n)),
      asked: cards(q(`SELECT ${CARD} FROM online_friends f JOIN online_players p ON p.number=f.b WHERE f.a=? AND f.both=0`, n))
    }),
    // who: a name or a number. Asking somebody who has asked you makes you friends.
    'friends.add': (n, a) => {
      const b = find(a.who)
      if (b === n) no('yourself')
      const row = one('SELECT a, both FROM online_friends WHERE (a=? AND b=?) OR (a=? AND b=?)', n, b, b, n)
      if (row && row.both) no('already')
      if (social.friends(n).length >= RULES.friends) no('friends_full')
      if (row && row.a === n) return { to: b, now: false }
      if (row) {
        if (social.friends(b).length >= RULES.friends) no('friends_full')
        run('UPDATE online_friends SET both=1 WHERE a=? AND b=?', b, n)
        return { to: b, now: true }
      }
      if (one('SELECT COUNT(*) AS n FROM online_friends WHERE b=? AND both=0', b).n >= RULES.asks ||
          one('SELECT COUNT(*) AS n FROM online_friends WHERE a=? AND both=0', n).n >= RULES.asks) no('asks_full')
      run('INSERT INTO online_friends VALUES(?,?,0)', n, b)
      return { to: b, now: false }
    },
    // Ends a friendship, turns a request down, or takes one's own back.
    'friends.drop': (n, a) => {
      const b = find(a.who)
      run('DELETE FROM online_friends WHERE (a=? AND b=?) OR (a=? AND b=?)', n, b, b, n)
      return { to: b }
    },
    'guild.mine': n => myGuild(n),
    'guild.list': (n, a) => {
      const s = typeof a.find === 'string' ? fold(a.find.normalize('NFKC').slice(0, 32)) : ''
      return { guilds: q(`SELECT g.id, g.name, g.tag, g.open, COUNT(m.number) AS size, COALESCE(SUM(p.fame),0) AS fame,
          EXISTS(SELECT 1 FROM online_guild_asks x WHERE x.guild=g.id AND x.number=?) AS asked
        FROM online_guilds g JOIN online_members m ON m.guild=g.id JOIN online_players p ON p.number=m.number
        WHERE instr(g.fold,?)>0 OR g.tagfold=? GROUP BY g.id ORDER BY fame DESC, g.id LIMIT ?`, n, s, s, RULES.board)
        .map(g => ({ ...g, open: !!g.open, asked: !!g.asked })) }
    },
    'guild.make': (n, a) => {
      if (member(n)) no('in_guild')
      const s = name(a.name, RULES.name, 'bad_name'), tag = name(a.tag, RULES.tag, 'bad_tag')
      if (/[ '\-·]/.test(tag)) no('bad_tag')
      if (one('SELECT 1 FROM online_guilds WHERE fold=?', fold(s))) no('name_taken')
      if (one('SELECT 1 FROM online_guilds WHERE tagfold=?', fold(tag))) no('tag_taken')
      const id = Number(prep('INSERT INTO online_guilds(name,fold,tag,tagfold,open,made) VALUES(?,?,?,?,?,?)').run(s, fold(s), tag, fold(tag), a.open === true ? 1 : 0, now()).lastInsertRowid)
      enter(n, id, 2)
      return myGuild(n)
    },
    // An open guild takes the player at once; another gets a request its elders answer.
    'guild.join': (n, a) => {
      const g = Number.isSafeInteger(a.guild) && one('SELECT id, open FROM online_guilds WHERE id=?', a.guild) || no('no_guild')
      if (member(n)) no('in_guild')
      if (g.open) { enter(n, g.id, 0); return myGuild(n) }
      if (one('SELECT COUNT(*) AS n FROM online_guild_asks WHERE guild=?', g.id).n >= RULES.guildAsks) no('asks_full')
      run('INSERT OR IGNORE INTO online_guild_asks VALUES(?,?)', n, g.id)
      return { ...myGuild(n), asked: g.id, tell: q('SELECT number FROM online_members WHERE guild=? AND role>=1', g.id).map(r => r.number) }
    },
    'guild.answer': (n, a) => {
      const m = mine(n, 1), b = find(a.who)
      if (!run('DELETE FROM online_guild_asks WHERE number=? AND guild=?', b, m.guild)) no('nobody')
      if (a.yes === true) enter(b, m.guild, 0)
      return { ...myGuild(n), tell: [b] }
    },
    // The leader cannot leave others behind without a leader: the longest-serving elder, else member, follows.
    'guild.leave': n => {
      const m = mine(n, 0)
      run('DELETE FROM online_members WHERE number=?', n)
      const next = one('SELECT number FROM online_members WHERE guild=? ORDER BY role DESC, since, number LIMIT 1', m.guild)
      if (!next) {
        run('DELETE FROM online_guild_asks WHERE guild=?', m.guild)
        run('DELETE FROM online_guilds WHERE id=?', m.guild)
      } else if (m.role === 2) run('UPDATE online_members SET role=2 WHERE number=?', next.number)
      return { guild: null, tell: next ? [next.number] : [] }
    },
    'guild.kick': (n, a) => {
      const m = mine(n, 1), b = find(a.who), o = member(b)
      if (!o || o.guild !== m.guild) no('nobody')
      if (o.role >= m.role) no('not_allowed')
      run('DELETE FROM online_members WHERE number=?', b)
      return { ...myGuild(n), tell: [b] }
    },
    // role 0 member, 1 elder, 2 leader (the leader hands the guild over and becomes an elder).
    'guild.role': (n, a) => {
      const m = mine(n, 2), b = find(a.who), o = member(b)
      if (!o || o.guild !== m.guild || b === n) no('nobody')
      if (![0, 1, 2].includes(a.role)) no('bad_request')
      run('UPDATE online_members SET role=? WHERE number=?', a.role, b)
      if (a.role === 2) run('UPDATE online_members SET role=1 WHERE number=?', n)
      return { ...myGuild(n), tell: [b] }
    },
    'guild.set': (n, a) => {
      const m = mine(n, 2)
      if (typeof a.notice !== 'string' || [...a.notice].length > RULES.notice) no('bad_request')
      run('UPDATE online_guilds SET notice=?, open=? WHERE id=?', a.notice.replace(/\p{C}/gu, ' ').trim(), a.open === true ? 1 : 0, m.guild)
      return myGuild(n)
    },
    // board: one of BOARDS, or "guilds". friends: only the player and their friends.
    'rank.board': (n, a) => {
      if (a.board === 'guilds') return { board: 'guilds', rows: actions['guild.list'](n, {}).guilds }
      if (!BOARDS.includes(a.board)) no('bad_request')
      const b = a.board
      let rows, place = 0
      if (a.friends === true) {
        rows = [n, ...social.friends(n)].map(card).filter(p => p[b] > 0).sort((x, y) => y[b] - x[b] || x.number - y.number)
        place = rows.findIndex(p => p.number === n) + 1
        rows = rows.slice(0, RULES.board)
      } else {
        rows = cards(q(`SELECT ${CARD} FROM online_players p WHERE p.${b}>0 ORDER BY p.${b} DESC, p.number LIMIT ?`, RULES.board))
        const me = card(n)
        if (me[b] > 0) place = one(`SELECT COUNT(*) AS n FROM online_players WHERE ${b}>? OR (${b}=? AND number<?)`, me[b], me[b], n).n + 1
      }
      return { board: b, friends: a.friends === true, rows, place, me: card(n) }
    }
  }

  const social = {
    // The player's own card; made at the first visit, with a name by number until they choose one.
    me(n) {
      run("INSERT OR IGNORE INTO online_players(number,name,fold) VALUES(?,?,?)", n, 'Wanderer ' + n, 'wanderer' + n)
      return { ...card(n), named: !!one('SELECT named FROM online_players WHERE number=?', n).named }
    },
    card,
    seen(n) { run('UPDATE online_players SET seen=? WHERE number=?', now(), n) },
    friends: n => q('SELECT CASE WHEN a=? THEN b ELSE a END AS n FROM online_friends WHERE (a=? OR b=?) AND both=1', n, n, n).map(r => r.n),
    has: act => Object.hasOwn(actions, act),
    // "tell" in an answer: players whose own lists changed. online.js takes it out and nudges them.
    act(n, act, args) {
      return all(() => actions[act](n, args && typeof args === 'object' ? args : {}))
    }
  }
  return social
}
