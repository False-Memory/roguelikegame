// Makes the save fixtures that old.cjs did not: old-v1.json (mist-backup), old-v3pre.json (mist-backup-v3pre),
// now.json (a rich save written by the current build) and empty.json (the first save a first visit writes).
// Each save is made in a headless Edge page with that build's own functions, as old.cjs does.
// usage: node make.cjs [outDir] [gameDir]   (defaults: tests/out/saves/make, the game folder from tests/lib/paths.cjs)
// The fixtures in this folder are FROZEN: run this into another folder to compare, never over them.
// The old builds it plays (v1 and v3pre) are in tests/saves/builds/.
const fs=require('fs'),path=require('path')
const {launch}=require('../../lib/browser.cjs'),paths=require('../../lib/paths.cjs')
const BUILDS=path.join(__dirname,'..','builds')
const OUT=path.resolve(process.argv[2]||paths.out('saves','make'))
const GAME=path.resolve(process.argv[3]||paths.GAME)
const url=dir=>require('url').pathToFileURL(path.join(dir,'index.html')).href
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function page(b){
 const ctx=await b.newContext(),pg=await ctx.newPage(),errs=[]
 pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))})
 return {ctx,pg,errs}
}
// v1 (mist-backup): account={jade,ranks[4],best,fame,wins}. Progress through its own end() and shop buttons.
async function makeV1(b){
 const {ctx,pg,errs}=await page(b)
 await pg.goto(url(path.join(BUILDS,'v1')));await pg.waitForTimeout(1200)
 const raw=await pg.evaluate(async()=>{
  const bank=(k,t,won)=>{state='running';kills=k;time=t;earned=Math.floor(k*1.5);end(won)}
  bank(260,610,true);bank(140,300,false);bank(380,620,true)
  // spend Jade through the shop's own buttons: the first enabled rank button, a few times
  for(let n=0;n<6;n++){shop();const btn=[...document.querySelectorAll('#content button')].find(x=>!x.disabled&&/\d\/5/.test(x.textContent));if(!btn)break;btn.click()}
  if(document.querySelector('dialog').open)document.querySelector('dialog').close()
  save();return localStorage.getItem(saveKey)
 })
 await ctx.close();return {raw,errs}
}
// v3pre: same steps as old.cjs makeOld (copied, not imported: old.cjs does not export it).
async function makeOld(b,d){
 const {ctx,pg,errs}=await page(b)
 await pg.goto(url(path.join(BUILDS,d)));await pg.waitForTimeout(1200)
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
 await ctx.close();return {raw,errs}
}
// First visit: the page writes nothing to the account key by itself (checked), so empty.json is what the
// first save() of a first visit writes (any first hall action or run end does this).
async function makeEmpty(b){
 const {ctx,pg,errs}=await page(b)
 await pg.goto(url(GAME));await pg.waitForFunction(()=>typeof state!=='undefined'&&state==='ready',null,{timeout:20000});await pg.waitForTimeout(1500)
 const before=await pg.evaluate(()=>localStorage.getItem(saveKey))
 const raw=await pg.evaluate(()=>{save();return localStorage.getItem(saveKey)})
 await ctx.close();return {raw,errs,before}
}
// The current build, rich: real runs banked through end(), the hall's own actions for vows and gear.
async function makeNow(b){
 const {ctx,pg,errs}=await page(b)
 await pg.goto(url(GAME));await pg.waitForFunction(()=>typeof state!=='undefined'&&state==='ready',null,{timeout:20000});await pg.waitForTimeout(1500)
 await pg.evaluate(()=>{try{r3SetGfx({mode:'2d',quality:'low'})}catch{}
  account.fame+=42000;account.jade+=90000;account.stones+=900
  gainHeroXp(0,9000);account.heroes[0].shards+=300;ascend(0);ascend(0);gainHeroXp(0,9000)
  account.heroes[1].shards+=60;ascend(1);gainHeroXp(1,4000)
  account.heroes[3].shards+=999;recruit(3);gainHeroXp(3,1500)
  save()
  // vows (rank 9+ opens the first set): through the hall's own step action
  hallActs.vowStep('iron:1');hallActs.vowStep('silk:1');hallActs.vowStep('thunder:1')
  if(typeof hallClose==='function')try{hallClose()}catch{}
  const d=document.getElementById('hallDialog');if(d&&d.open)d.close()
 })
 const runs=[{hero:0,stage:0,won:true,kills:520,t:600,el:7,jade:420},{hero:1,stage:0,won:false,kills:180,t:240,el:2,jade:150},
  {hero:3,stage:1,won:true,kills:610,t:600,el:9,jade:500},{hero:0,stage:2,won:false,kills:300,t:410,el:4,jade:260},
  {hero:0,stage:0,won:true,kills:560,t:600,el:8,jade:450}]   // the last one with peril 1 open: the vows are in force and set a record
 const done=[]
 for(const r of runs){
  await pg.evaluate(r=>{selectHero(r.hero);hallActs.stage(r.stage);hallBegin()},r)
  await pg.waitForFunction(()=>state==='running'&&!(typeof r3Warm!=='undefined'&&r3Warm.on)&&time>0,null,{timeout:30000,polling:100})
  done.push(await pg.evaluate(r=>{
   kills=r.kills;time=r.t;run.elites=r.el;run.jade=r.jade;run.events=2
   const l=run.loot;l.items.push(makeItem(stage+2,1),makeItem(stage+3,2,2));l.stones+=25
   if(Array.isArray(l.shards))l.shards[2]=(l.shards[2]||0)+6
   end(r.won)
   return {hero:chosen,stage,won:r.won,runs:account.totals.runs}
  },r))
  await pg.waitForTimeout(1500)
  await pg.evaluate(()=>hudLeave());await pg.waitForFunction(()=>state==='ready',null,{timeout:20000});await pg.waitForTimeout(500)
 }
 const raw=await pg.evaluate(()=>{
  // gear: forge, equip, lock through the hall's own actions
  for(let k=0;k<4;k++)storeItem(makeItem(4+k,2,k>1?3:0))
  const bag=account.bag.slice().sort((a,b)=>b.rarity-a.rarity)
  hallActs.equip(bag[0].id);hallActs.equip(bag[1].id)
  for(let k=0;k<4;k++)hallActs.enhance(bag[0].id)
  hallActs.enhance(bag[1].id);hallActs.lock(bag[2].id)
  // meridian nodes
  let n=0;for(let pass=0;pass<4;pass++)for(const x of treeNodes)if(n<9&&treeState(x.id)==='open'&&treeBuy(x.id))n++
  // bounties: the first finished and claimed, the second part done
  const d=daily(),b0=d.list[0];track(b0.type,b0.goal);claimBounty(b0)
  for(const b of d.list.slice(1))if(bountyProgress(b)<b.goal-1){   // one more part done, never finished
   const half=Math.max(1,Math.floor(b.goal/2)),cur=d.stats[b.type]||0,max=bountyTypes.find(t=>t.id===b.type)?.max
   if(cur<half)track(b.type,max?half:half-cur);break}
  // an Ascent record (records object as ascent.js banks it)
  const rec=ascRec();rec.climbs+=2;rec.floors+=9;rec.best[0]=Math.max(rec.best[0],5);rec.best[1]=Math.max(rec.best[1],4);rec.hero[0]=Math.max(rec.hero[0],5);rec.hero[3]=Math.max(rec.hero[3],4)
  save();return localStorage.getItem(saveKey)
 })
 await ctx.close();return {raw,errs,done}
}
// A save must load in the current build without page errors.
async function loadsClean(b,raw){
 const {ctx,pg,errs}=await page(b)
 await ctx.addInitScript(r=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('mistbound.survival.v1',r)}},raw)
 await pg.goto(url(GAME));await pg.waitForTimeout(2500)
 const hall=await pg.evaluate(()=>!!document.querySelector('#begin'))
 await ctx.close();return {hall,errs}
}
;(async()=>{
 fs.mkdirSync(OUT,{recursive:true})
 const b=await launch()
 const jobs=[['old-v1',()=>makeV1(b)],['old-v3pre',()=>makeOld(b,'v3pre')],['empty',()=>makeEmpty(b)],['now',()=>makeNow(b)]]
 for(const [name,f] of jobs){
  const o=await f()
  if(!o.raw){console.log(name,'NO SAVE',o.errs);continue}
  fs.writeFileSync(path.join(OUT,name+'.json'),o.raw)
  const l=await loadsClean(b,o.raw)
  console.log(name,o.raw.length+' bytes, make errs:'+JSON.stringify(o.errs.slice(0,3))+(o.before!==undefined?' stored before first save:'+o.before:'')+(o.done?' runs:'+JSON.stringify(o.done):'')+' | loads in current: hall '+l.hall+' errs '+JSON.stringify(l.errs.slice(0,3)))
 }
 await b.close()
})()
