import { test } from 'node:test'
import assert from 'node:assert/strict'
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
async function client(t, pk=key){
  const app = createGame({origin,key:pk,file:':memory:',verificationKey:publicKey})
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
  t.after(()=>app.close())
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
