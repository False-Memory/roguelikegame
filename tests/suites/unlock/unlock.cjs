// weapons-infra checks: arsenal unlock gating, old saves, late-registered arts, results news, ascend, screenshots.
// node unlock.cjs [shotDir]
const T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const P=T.pageUrl()
const OUT=process.argv[2]||T.out('unlock')
let fails=0
const check=(ok,msg)=>{if(!ok){fails++;console.log('  FAIL',msg)}else console.log('  ok  ',msg)}
async function page(b,seed,vp={width:1280,height:760}){
 const ctx=await b.newContext({viewport:vp})
 if(seed)await ctx.addInitScript(s=>{try{if(!localStorage.getItem('w8seeded')){localStorage.setItem('mistbound.survival.v1',s);localStorage.setItem('w8seeded','1')}}catch{}},seed)
 const pg=await ctx.newPage()
 const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text());if(m.text().startsWith('W8DBG'))console.log(m.text())})
 await pg.goto(P,{timeout:90000});await pg.waitForTimeout(700)
 return {ctx,pg,errs}
}
;(async()=>{
 const b=await launch()
 // ---- 1. No save: the rule set at every threshold, for every hero ----
 console.log('No save (new account)')
 let {ctx,pg,errs}=await page(b)
 const r1=await pg.evaluate(()=>{
  const out={keep:account.arsenal.keep.slice(),rule:[],offers:{},union:{},late:{}}
  const ok=(u,h)=>h.level>=(u.level||1)&&h.stars>=(u.stars||1)
  // every hero, every threshold: open === rule (and the arsenal order is signature, Lv3, Lv6, Lv10, ★2, ★4)
  for(let i=0;i<heroes.length;i++)for(const [level,stars] of [[1,1],[2,1],[3,1],[5,1],[6,1],[9,1],[10,1],[10,2],[20,3],[30,4],[40,5]]){
   const h=account.heroes[i];h.level=level;h.stars=stars
   for(const r of artArsenal(i)){const u=r.def.unlock;if(r.open!==(!u||ok(u,h)))out.rule.push(i+':'+r.def.id+'@'+level+'/'+stars)}
   const keys=artArsenal(i).map(r=>r.def.signature?0:(r.def.unlock.stars||1)*100+(r.def.unlock.level||0))
   if(keys.some((k,j)=>j&&k<keys[j-1]))out.rule.push('order '+i)
  }
  out.slots=artArsenal(0).map(r=>r.slot+':'+r.def.id)
  for(const h of account.heroes){h.level=1;h.stars=1}
  // 300 rolls at each threshold for hero 0 (its own exclusive arts only)
  chosen=0;start()
  const own=Object.values(arts).filter(a=>a.hero===0&&!a.signature).map(a=>a.id)
  const roll=()=>{const seen=new Set();for(let k=0;k<300;k++)for(const c of artChoices(3))seen.add(c.id);return own.filter(id=>seen.has(id))}
  for(const [level,stars] of [[1,1],[3,1],[6,1],[10,1],[10,2]]){account.heroes[0].level=level;account.heroes[0].stars=stars;out.offers[level+'/'+stars]=roll()}
  // union gating: both parts awakened, union locked → no card, no toast, recipe sealed
  account.heroes[0].level=1;account.heroes[0].stars=1;chosen=0;start();out.union.hint=artHint(arts.spirit,1)
  account.heroes[0].level=9
  for(let k=0;k<5;k++){artGrant('sword');artGrant('spirit')}
  artGrant('seal');artGrant('thread')
  const toasts=[];const t0=toast;toast=(h)=>{toasts.push(h)}
  artRun.told.clear();artCheckAwaken();toast=t0
  out.union.awake=!!(p.awake.sword&&p.awake.spirit)
  out.union.lockedCard=[...Array(50)].some(()=>artChoices(3).some(c=>c.id==='myriad'))
  out.union.toast=toasts.some(h=>h.includes('Myriad'))
  out.union.recipe=artRecipes().map(r=>r.text).find(t=>t.includes('sealed'))||''
  account.heroes[0].level=10
  out.union.openCard=artChoices(3).some(c=>c.id==='myriad')
  // grants are not gated; artUnlockAll opens everything
  account.heroes[0].level=1;artUnlockAll=true
  out.allOpen=Object.values(arts).concat(fusions).every(d=>artUnlocked(d))
  artUnlockAll=false
  // late registration: an art and a union added after arts.js loaded
  arts.zlate=artWeapon('zlate','Late Test','试','#ffffff','A test weapon.',['a','b','c','d','e'],{name:'Late Awake',desc:'x',needs:'thread'},{hero:0,unlock:{stars:2}})
  fusions.push({id:'zlateu',name:'Late Union',glyph:'试',color:'#fff',needs:['sword','zlate'],hero:0,unlock:{stars:4},desc:'x'})
  out.late.inArsenal=artArsenal(0).map(r=>r.def.id).filter(id=>id.startsWith('zlate'))
  out.late.locked=!artUnlocked(arts.zlate)&&!artUnlocked(artFusion('zlateu'))
  out.late.offerable=artOfferable('zlate')
  out.late.grant=artGrant('zlate')
  account.heroes[0].stars=2;out.late.open2=artUnlocked(arts.zlate)&&!artUnlocked(artFusion('zlateu'))
  account.heroes[0].stars=4;{const lv=account.heroes[0].level;account.heroes[0].level=10;out.late.open4=artUnlocked(artFusion('zlateu'));account.heroes[0].level=lv} /* a union stays sealed while the passive that awakens one of its parts is sealed (thread: hero level 6) */
  account.heroes[0].stars=1
  hallUi.page='library';hallUi.lib='weapon';const lib=hallLibrary()
  out.late.library=lib.includes('Late Test')||lib.includes('unlocks at ★2')
  delete p.weapons.zlate;delete arts.zlate;fusions.splice(fusions.findIndex(f=>f.id==='zlateu'),1)
  out.manualIds=manualIds.length===Object.values(arts).filter(a=>a.manual).length
  state='over';return out
 })
 check(r1.keep.length===0,'new account keeps nothing ('+r1.keep.length+')')
 check(r1.rule.length===0,'open === rule for 7 heroes x 11 thresholds '+r1.rule.slice(0,4).join(' '))
 console.log('   hero 0 arsenal:',r1.slots.join(', '))
 check(!r1.offers['1/1'].length,'level 1: no exclusive art offered in 300 rolls '+r1.offers['1/1'])
 check(r1.offers['3/1'].includes('spirit')&&!r1.offers['3/1'].includes('thread'),'level 3: spirit offered, thread not '+r1.offers['3/1'])
 check(r1.offers['6/1'].includes('thread'),'level 6: thread offered '+r1.offers['6/1'])
 const third=Object.values(r1.slots).find(s=>s.startsWith('Third weapon'))
 if(third){const id=third.split(':')[1];check(!r1.offers['10/1'].includes(id)&&r1.offers['10/2'].includes(id),'third weapon '+id+' only from ★2')}
 else console.log('   (no third weapon registered for hero 0 yet)')
 check(r1.union.awake&&!r1.union.lockedCard&&!r1.union.toast,'locked union: no card, no toast')
 check(/sealed until hero level 10/.test(r1.union.recipe),'recipe sealed: '+r1.union.recipe)
 check(/\(Hero level 6\)/.test(r1.union.hint),'hint names the locked catalyst: '+r1.union.hint)
 check(r1.union.openCard,'level 10: union card offered')
 check(r1.allOpen,'artUnlockAll opens everything')
 check(r1.late.inArsenal.join()==='zlate,zlateu'&&r1.late.locked&&!r1.late.offerable&&r1.late.grant,'late art: in arsenal, locked, not offered, grantable')
 check(r1.late.open2&&r1.late.open4&&r1.late.library,'late art: opens at ★2 / ★4, shows in Library')
 check(r1.manualIds,'manualIds matches the arts table')
 // results news + Wanderers New mark (no save, hero 0 at level 2 just short of 3)
 const r2=await pg.evaluate(()=>{
  const h=account.heroes[0];h.level=2;h.xp=xpNeed(2)-5;h.stars=1
  state='ready';chosen=0;start();const st=state;let R=null;const off=gameOn('end',r=>{R={b:r.levelBefore,a:r.levelAfter,n:r.arsenalNew}});time=60;kills=200;end(true);off();console.log('W8DBG',st,state,JSON.stringify(R),JSON.stringify(account.arsenal))
  const news=[...document.querySelectorAll('#overlay .ov-news li')].map(li=>li.textContent)
  const fresh=account.arsenal.fresh.slice()
  hallShow();hallOpen('heroes')
  const mark=[...document.querySelectorAll('.arsenal-track li.new')].map(li=>li.dataset.ars)
  const left=account.arsenal.fresh.slice()
  hallRefresh();const again=document.querySelectorAll('.arsenal-track li.new').length
  const marks=[...document.querySelectorAll('.lt-mark.art')].map(m=>m.title)
  return {level:h.level,news,fresh,mark,left,again,marks}
 })
 check(r2.level>=3&&r2.news.some(t=>t==='Arsenal · '+'Sword Spirit unlocked'||/^Arsenal · .* unlocked$/.test(t)),'results news: '+r2.news.filter(t=>t.startsWith('Arsenal')))
 check(r2.fresh.includes('spirit')&&r2.mark.includes('spirit')&&!r2.left.length&&r2.again===1,'Wanderers marks it New once (fresh '+r2.fresh+' → '+r2.left.length+')')
 console.log('   level-track art marks:',r2.marks.join(' | '))
 const r3=await pg.evaluate(()=>{
  const h=account.heroes[0];h.level=10;h.stars=1;h.shards=999;account.jade=99999
  hallAscend(0)
  const flash=document.body.innerText.match(/[^\n]*joins the arsenal|[^\n]*join the arsenal/)
  return {stars:h.stars,fresh:account.arsenal.fresh.slice(),flash:flash&&flash[0]}
 })
 console.log('   ascend ★2: fresh',r3.fresh,'flash',r3.flash)
 check(r3.stars===2,'ascended to ★2')
 check(errs.length===0,'no page errors '+errs.slice(0,3))
 await ctx.close()
 // ---- 2. Old save (written before wave 8: no arsenal key) ----
 console.log('Old save')
 ;({ctx,pg,errs}=await page(b))
 const old=await pg.evaluate(()=>{const a=metaFresh();delete a.arsenal;a.fame=50;return JSON.stringify(a)})
 await ctx.close()
 ;({ctx,pg,errs}=await page(b,old))
 const r4=await pg.evaluate(()=>{
  const out={keep:account.arsenal.keep.length,lv:account.heroes[0].level}
  out.open=['spirit','thread','ribbon','mark'].every(id=>artUnlocked(arts[id]))&&['myriad','eclipse'].every(id=>artUnlocked(artFusion(id)))
  out.newLocked=Object.values(arts).concat(fusions).filter(d=>d.unlock&&!artArsOld.includes(d.id)).every(d=>!artUnlocked(d))
  chosen=0;start();const seen=new Set();for(let k=0;k<300;k++)for(const c of artChoices(3))seen.add(c.id)
  out.offered=['spirit','thread'].filter(id=>seen.has(id));state='over'
  out.between=artUnlocksBetween(0,{level:1,stars:1},{level:10,stars:1}).map(d=>d.id)
  save();return out
 })
 check(r4.keep===12&&r4.lv===1&&r4.open,'old save: keep 12, spirit/thread/ribbon/mark/myriad/eclipse open at level 1')
 check(r4.newLocked,'old save: wave-8 arts still follow the rule')
 check(r4.offered.length===2,'old save: spirit and thread offered at level 1')
 check(r4.between.every(id=>!artArsOld.includes(id)),'old save: kept arts never announced as new '+r4.between)
 await pg.reload();await pg.waitForTimeout(500)
 check(await pg.evaluate(()=>account.arsenal.keep.length===12),'old save: keep persisted after save + reload')
 check(errs.length===0,'no page errors '+errs.slice(0,3))
 await ctx.close()
 // ---- 3. Screenshots: arsenal track, desktop and phone ----
 const shots=[]
 for(const [vp,hero,name] of [[{width:1280,height:760},4,'desk'],[{width:390,height:844},0,'phone']]){
  ;({ctx,pg,errs}=await page(b,null,vp))
  await pg.evaluate(i=>{const h=account.heroes[i];account.heroes[i].recruited=true;h.level=6;h.stars=1
   account.seen['fus:myriad']=true;account.arsenal.fresh=['thread','calm'];chosen=i;hallShow();hallOpen('heroes')},hero)
  const el=await pg.$('.arsenal-track')
  if(!el){console.log('  FAIL no arsenal track');fails++;continue}
  const panel=await el.evaluateHandle(e=>e.closest('.panel'))
  await panel.scrollIntoViewIfNeeded()
  const f=OUT+'/ars-'+name+'.png';await panel.screenshot({path:f});shots.push(f)
  const all=await pg.evaluate(()=>{const o={};for(let i=0;i<heroes.length;i++){chosen=i;hallRefresh();o[i]=document.querySelectorAll('.arsenal-track li').length}return o})
  console.log('   rows per hero ('+name+'):',JSON.stringify(all))
  const over=await pg.evaluate(()=>{const t=document.querySelector('.arsenal-track');return t?t.scrollWidth-t.clientWidth:-1})
  check(over<=0,name+': arsenal track does not overflow sideways ('+over+')')
  check(errs.length===0,name+': no page errors '+errs.slice(0,3))
  await ctx.close()
 }
 const ctx2=await b.newContext({viewport:{width:1400,height:900}}),pg2=await ctx2.newPage()
 await pg2.setContent('<body style="margin:0;background:#111;display:flex;gap:10px;align-items:flex-start">'+shots.map(f=>'<img style="max-width:'+(f.includes('phone')?400:980)+'px" src="data:image/png;base64,'+require('fs').readFileSync(f).toString('base64')+'">').join('')+'</body>')
 await pg2.waitForTimeout(300);await pg2.screenshot({path:OUT+'/ars-sheet.png',fullPage:true})
 await b.close()
 console.log(fails?fails+' FAILED':'ALL UNLOCK CHECKS PASSED')
})()
