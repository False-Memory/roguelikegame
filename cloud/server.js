import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import sirv from 'sirv'
import { createOnline } from './online.js'

export function clerkIssuer(key) {
  if (!/^pk_(test|live)_[\w-]+={0,2}$/.test(key)) throw Error('Invalid Clerk publishable key')
  const domain = Buffer.from(key.split('_').slice(2).join('_'), 'base64url').toString()
  if (!/^[a-z0-9.-]+\.[a-z]+\$$/.test(domain)) throw Error('Invalid Clerk domain')
  return 'https://' + domain.slice(0, -1)
}

function migratePlayerZero(db) {
  db.exec('BEGIN IMMEDIATE')
  try {
    // Keep the account and its Fellowship records together when moving the legacy player #0 to #1.
    const moved = db.prepare('UPDATE players SET number=1 WHERE number=0').run()
    const hasFellowship = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='online_players'")
    if (moved.changes && hasFellowship.get()) {
      db.exec(`
        UPDATE online_players SET number=1,
          name=CASE WHEN named=0 THEN 'Wanderer 1' ELSE name END,
          fold=CASE WHEN named=0 THEN 'wanderer1' ELSE fold END
          WHERE number=0;
        UPDATE online_friends SET a=1 WHERE a=0;
        UPDATE online_friends SET b=1 WHERE b=0;
        UPDATE online_members SET number=1 WHERE number=0;
        UPDATE online_guild_asks SET number=1 WHERE number=0;
      `)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function createGame({ origin, key, file, root, verificationKey, legacyBridge }) {
  const issuer = key && clerkIssuer(key)
  const jwks = verificationKey || (issuer && createRemoteJWKSet(new URL(issuer + '/.well-known/jwks.json')))
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS players (
      number INTEGER PRIMARY KEY AUTOINCREMENT,
      issuer TEXT NOT NULL, subject TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 0, progress TEXT,
      UNIQUE(issuer,subject)
    );
    INSERT INTO sqlite_sequence(name,seq)
      SELECT 'players',10 WHERE NOT EXISTS (SELECT 1 FROM sqlite_sequence WHERE name='players');
  `)
  try { migratePlayerZero(db) } catch (error) { db.close(); throw error }
  const register = db.prepare('INSERT INTO players(issuer,subject) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM players WHERE issuer=? AND subject=?)')
  const read = db.prepare('SELECT number,revision,progress FROM players WHERE issuer=? AND subject=?')
  const write = db.prepare('UPDATE players SET progress=?,revision=revision+1 WHERE issuer=? AND subject=? AND revision=?')
  const serve = root && sirv(root, { dev: true, etag: true })
  // The signed-in player's id at the issuer, or an error.
  async function subjectOf(token) {
    const {payload} = await jwtVerify(token,jwks,{
      issuer, algorithms:['RS256'], requiredClaims:['exp','iat','nbf','sid','sub','azp']
    })
    if (payload.azp !== origin || !/^user_[a-zA-Z0-9]+$/.test(payload.sub) ||
        !payload.sid || payload.sts === 'pending') throw Error('Invalid session')
    return payload.sub
  }
  const server = createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    const send = (status, data = {}) => {
      res.writeHead(status, {'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    try {
      if (req.url === '/api/config' && req.method === 'GET') return send(200,{key:key || null,issuer:issuer || null,legacyBridge:legacyBridge || null})
      if (req.url !== '/api/save') {
        if (serve && ['GET','HEAD'].includes(req.method)) return serve(req,res,()=>send(404))
        return send(404)
      }
      if (!issuer) return send(503)
      if (req.headers.origin && req.headers.origin !== origin) return send(403)
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1]
      if (!token) return send(401)
      let subject
      try { subject = await subjectOf(token) } catch { return send(401) }
      if (req.method === 'GET') {
        register.run(issuer,subject,issuer,subject)
        const row = read.get(issuer,subject)
        return send(200,{...row,progress:JSON.parse(row.progress)})
      }
      if (req.method !== 'PUT') return send(405)
      if (req.headers['content-type'] !== 'application/json') return send(415)
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 2000000) return send(413)
        chunks.push(chunk)
      }
      let body
      try { body = JSON.parse(Buffer.concat(chunks)) } catch { return send(400) }
      const p = body?.progress
      if (!Number.isSafeInteger(body?.revision) || !Number.isSafeInteger(p?.v) || p.v < 0 ||
          !Number.isFinite(p.fame) || !Number.isFinite(p.jade) || !Array.isArray(p.heroes)) return send(400)
      const result = write.run(JSON.stringify(p),issuer,subject,body.revision)
      if (!result.changes) return send(409)
      send(200,{revision:body.revision+1})
    } catch (error) {
      console.error('Game request failed',error.code || error.name)
      if (!res.headersSent) send(500)
    }
  })
  // Friends, guilds, rankings and co-op rooms: one WebSocket at /api/online (online.js). It shares the players' numbers
  // with the saves and touches nothing else of them.
  const online = createOnline({db, origin, playerOf: issuer ? async token => {
    const subject = await subjectOf(token)
    register.run(issuer,subject,issuer,subject)
    return read.get(issuer,subject).number
  } : null})
  server.on('upgrade',online.upgrade)
  server.online = online
  server.on('close',()=>{ online.stop(); db.close() })
  return server
}
