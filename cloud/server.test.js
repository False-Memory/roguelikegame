import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { generateKeyPair, SignJWT } from 'jose'
import { createGame, clerkIssuer } from './server.js'

const origin = 'https://play.example.org'
const key = 'pk_test_' + Buffer.from('test.clerk.accounts.dev$').toString('base64url')
const issuer = clerkIssuer(key)
const { publicKey, privateKey } = await generateKeyPair('RS256')
function session(sub, overrides={}, signer=privateKey) {
  return new SignJWT({sub,azp:origin,sid:'sess_1',iss:issuer, ...overrides})
    .setIssuedAt().setNotBefore(0).setExpirationTime(overrides.exp ?? '1m')
    .setProtectedHeader({alg:'RS256'}).sign(signer)
}
async function client(t, pk=key, file=':memory:'){
  const app = createGame({origin,key:pk,file,verificationKey:publicKey})
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
  t.after(()=>new Promise(resolve=>app.close(resolve)))
  return (token,body)=>fetch('http://127.0.0.1:'+app.address().port+'/api/save',{
    headers:{authorization:'Bearer '+token,'content-type':'application/json'},
    method:body?'PUT':'GET', body:JSON.stringify(body)
  })
}
test('rejects unauthenticated, expired, wrong origin, wrong issuer and forged sessions',async t=>{
  const request=await client(t)
  for(const token of ['',await session('user_A',{exp:1}),await session('user_A',{azp:origin+'.fake'}),
    await session('user_A',{iss:'https://other.example.org'}),await session('user_A',{},(await generateKeyPair('RS256')).privateKey)]){
    assert.equal((await request(token)).status,401)
  }
})
test('disabled until configured',async t=>{
  assert.equal((await (await client(t,''))('')).status,503)
})
test('stable numbers, isolated saves, stale writes and malformed data',async t=>{
  const request=await client(t)
  const a=await session('user_A'), b=await session('user_B')
  const read=async token=>(await request(token)).json()
  assert.equal((await read(a)).number,11)
  assert.equal((await read(a)).number,11)
  assert.equal((await read(b)).number,12)
  const progress={v:1,fame:1,jade:5,heroes:[]}
  assert.equal((await request(a,{revision:0,progress:{}})).status,400)
  assert.equal((await request(a,{revision:0,progress,userId:'user_B'})).status,200)
  assert.equal((await request(a,{revision:0,progress:{...progress,jade:99}})).status,409)
  assert.deepEqual(await read(a),{revision:1,number:11,progress})
  assert.equal((await read(b)).progress,null)
  assert.equal((await request(b,{revision:0,progress,extra:'x'.repeat(2000000)})).status,413)
})

test('startup moves player zero and Fellowship records to one, preserving player two', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'sworn-player-number-'))
  try {
    const file = join(dir, 'game.sqlite')
    const app = createGame({origin,key,file,verificationKey:publicKey})
    await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
    await new Promise(resolve=>app.close(resolve))

    const progress = {v:1,fame:9,jade:5,heroes:[]}
    const db = new DatabaseSync(file)
    try {
      const add = db.prepare('INSERT INTO players VALUES (?,?,?,?,?)')
      add.run(0, issuer, 'user_A', 3, JSON.stringify(progress))
      add.run(2, issuer, 'user_B', 0, null)
      db.exec(`
        INSERT INTO online_players(number,name,fold,fame) VALUES (0,'Wanderer 0','wanderer0',9);
        INSERT INTO online_friends VALUES (0,2,1), (12,0,0);
        INSERT INTO online_members VALUES (0,5,2,7);
        INSERT INTO online_guild_asks VALUES (0,6);
      `)
    } finally {
      db.close()
    }

    const request = await client(t, key, file)
    t.after(()=>rmSync(dir,{recursive:true,force:true}))
    const read = async subject => (await request(await session(subject))).json()
    assert.deepEqual(await read('user_A'), {number:1,revision:3,progress})
    assert.deepEqual(await read('user_B'), {number:2,revision:0,progress:null})
    assert.equal((await read('user_C')).number, 11)

    const migrated = new DatabaseSync(file, {readOnly:true})
    try {
      const rows = sql => migrated.prepare(sql).all().map(row => ({...row}))
      assert.deepEqual(rows('SELECT number,name,fold,fame FROM online_players'), [
        {number:1,name:'Wanderer 1',fold:'wanderer1',fame:9}
      ])
      assert.deepEqual(rows('SELECT a,b,both FROM online_friends ORDER BY a'), [
        {a:1,b:2,both:1}, {a:12,b:1,both:0}
      ])
      assert.deepEqual(rows('SELECT * FROM online_members'), [{number:1,guild:5,role:2,since:7}])
      assert.deepEqual(rows('SELECT * FROM online_guild_asks'), [{number:1,guild:6}])
    } finally {
      migrated.close()
    }
  } catch (error) {
    rmSync(dir,{recursive:true,force:true})
    throw error
  }
})
