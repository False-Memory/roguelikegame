// Part 1d: make progress in each old build with its own functions, then load that save into the current build.
// Exported as a function for test.cjs; run alone: node old.cjs (writes tests/out/saves/old-<build>.json)
const fs=require('fs'),path=require('path'),nodeUrl=require('url'),paths=require('../lib/paths.cjs')
// The old builds of the game, as they were shipped, live in tests/saves/builds/<build>/ (see README.md).
const BUILDS=path.join(__dirname,'builds')
const CUR=paths.pageUrl()
const builds=['v2','v3final','v4pre','v5pre']
const dir=d=>path.join(BUILDS,d)
const url=d=>nodeUrl.pathToFileURL(path.join(dir(d),'index.html')).href
async function makeOld(b,d){
 const ctx=await b.newContext(),pg=await ctx.newPage(),errs=[]
 pg.on('pageerror',e=>errs.push(String(e)))
 await pg.goto(url(d));await pg.waitForTimeout(1200)
 const raw=await pg.evaluate(()=>{
  account.jade+=20000;account.fame+=4000;account.stones+=55;account.wins+=2;account.best=Math.max(account.best,600)
  gainHeroXp(0,3000);account.heroes[0].shards+=40;ascend(0);gainHeroXp(0,900)
  account.heroes[3].shards+=999;recruit(3)
  for(let k=0;k<4;k++){const it=makeItem(2+k,1);storeItem(it);if(k<2)try{equip(it)}catch{}}
  if(Array.isArray(account.ranks)){account.ranks[0]+=2;account.ranks[5]+=1}
  if(typeof treeBuy==='function'){let n=0;for(const x of treeNodes)if(n<4&&treeState(x.id)==='open'&&treeBuy(x.id))n++}
  account.totals.runs+=7;account.totals.kills+=1234
  save();return localStorage.getItem(saveKey)
 })
 await ctx.close()
 return {raw,errs}
}
async function loadInCurrent(b,raw){
 const ctx=await b.newContext(),pg=await ctx.newPage(),errs=[]
 pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())})
 await ctx.addInitScript(r=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('mistbound.survival.v1',r)}},raw)
 await pg.goto(CUR);await pg.waitForTimeout(1500)
 const res=await pg.evaluate(raw=>{
  const old=JSON.parse(raw),lost=[]
  const refund=Array.isArray(old.ranks)?metaRankRefund(old.ranks):0
  if(account.jade!==old.jade+refund)lost.push('jade '+old.jade+'+'+refund+'->'+account.jade)
  for(const k of ['fame','wins','stones','best'])if(account[k]!==old[k])lost.push(k)
  old.heroes.forEach((h,i)=>{const a=account.heroes[i];for(const k of ['level','xp','stars','shards','recruited'])if(a[k]!==h[k])lost.push('hero'+i+'.'+k+' '+h[k]+'->'+a[k])})
  if(account.bag.length!==old.bag.length)lost.push('bag '+old.bag.length+'->'+account.bag.length)
  old.bag.forEach((it,i)=>{const a=account.bag[i];if(!a)return;for(const k of ['id','slot','rarity','tier','name','unique'])if(a[k]!==it[k])lost.push('item'+i+'.'+k);if((a.affixes||[]).length!==(it.affixes||[]).length)lost.push('item'+i+'.affixes')})
  for(const s in old.equip)if(old.equip[s]&&account.equip[s]!==old.equip[s])lost.push('equip.'+s)
  for(const id of old.tree||[])if(!account.tree.includes(id))lost.push('tree '+id)
  for(const k in old.totals)if(account.totals[k]!==old.totals[k])lost.push('totals.'+k)
  for(const k in old)if(k!=='ranks'&&!(k in account))lost.push('field '+k)
  return {lost,summary:'jade '+account.jade+' fame '+account.fame+' h0 L'+account.heroes[0].level+'*'+account.heroes[0].stars+' bag '+account.bag.length+' tree '+account.tree.length+' refund '+refund,hall:!!document.querySelector('#begin')}
 },raw)
 await ctx.close()
 return Object.assign(res,{errs})
}
async function oldSaves(b){
 const out=[]
 for(const d of builds){
  if(!fs.existsSync(path.join(dir(d),'index.html'))){out.push({d,skip:'missing'});continue}
  try{
   const o=await makeOld(b,d)
   if(!o.raw){out.push({d,skip:'no save',errs:o.errs});continue}
   const r=await loadInCurrent(b,o.raw)
   out.push({d,raw:o.raw,oldErrs:o.errs,...r})
  }catch(e){out.push({d,skip:'error '+e.message.slice(0,160)})}
 }
 return out
}
module.exports={oldSaves}
if(require.main===module)(async()=>{
 const b=await require('../lib/browser.cjs').launch()
 const out=await oldSaves(b)
 for(const o of out){
  if(o.raw)fs.writeFileSync(paths.out('saves','old-'+o.d+'.json'),o.raw)
  console.log(o.d,o.skip||('lost:'+JSON.stringify(o.lost)+' errs:'+JSON.stringify(o.errs.slice(0,3))+' oldErrs:'+o.oldErrs.length+' '+o.summary+' hall:'+o.hall))
 }
 await b.close()
})()
