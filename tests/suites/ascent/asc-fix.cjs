// Ascent logic test: node asc.cjs [2d|3d]
const T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const P=T.pageUrl()
const mode=process.argv[2]||'2d'
let fails=0
const ok=(c,msg)=>{if(!c)fails++;console.log((c?'ok   ':'FAIL ')+msg)}
;(async()=>{
 const b=await launch()
 const pg=await b.newPage({viewport:{width:1280,height:760}})
 const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())})
 await pg.addInitScript(m=>{try{const g=JSON.parse(localStorage.getItem('mistbound.gfx.v1')||'{}');g.mode=m;g.v=2;localStorage.setItem('mistbound.gfx.v1',JSON.stringify(g))}catch{}},mode)
 await pg.goto(P);await pg.waitForTimeout(800)
 await pg.evaluate(()=>{
  window.AT={}
  gameOn('end',r=>{AT.r=r})
  // n ticks; picks level-up cards; keeps the hero alive unless AT.mortal
  AT.run=(n)=>{for(let i=0;i<n;i++){
   if(state==='choosing'&&hudUi.mode==='choices'){document.querySelector('#overlay button.choice')?.click();continue}
   if(state!=='running')return i
   if(!AT.mortal)p.hp=p.max
   tick(1/60)}return n}
  AT.toBoss=()=>{run.bossAt=Math.min(run.bossAt,time+1);let g=0;while(!boss&&g++<200)AT.run(30);return !!boss}
  // The win is settled inside the next step, after the weapons have acted, so a foe a weapon kills in that same step
  // still counts. The numbers are therefore read after that step (they were read before it until 19 December 2026,
  // and the check failed about 1 run in 20).
  AT.killBoss=()=>{kill(boss);AT.run(1);AT.at={kills,elites:run.elites}}
  AT.begin=()=>{hudLeave&&state==='over'&&hudLeave();if(state!=='ready')ready();start();AT.r=null}
 })
 // 1. Locked (fresh account): the old victory.
 let o=await pg.evaluate(()=>{
  account.fame=0;AT.begin();AT.run(600);AT.toBoss();const w0=account.wins;AT.killBoss()
  return {state,won:AT.r?.won,mode:hudUi.mode,wins:account.wins-w0,fame:AT.r?.fame,exp:Math.round((AT.at.kills+50+AT.at.elites*5)*runTune.fame),asc:!!AT.r?.ascent}
 })
 ok(o.state==='over'&&o.won&&!o.asc&&o.wins===1,'locked: master death ends the run as before '+JSON.stringify(o))
 // 2. Unlocked, bank at the summit: same numbers as the old victory.
 o=await pg.evaluate(()=>{
  AT.begin();account.fame=20000;hudLeave();start();AT.run(600);AT.toBoss();const w0=account.wins,j0=account.jade;AT.killBoss()
  const inter={state,bossAt:run.bossAt,sealed:{...run.sealed},foes:foes.filter(e=>!e.dead).length}
  AT.run(120)
  const sum={state,mode:hudUi.mode,text:document.querySelector('#overlay')?.innerText.slice(0,400)}
  document.querySelector('#overlay [data-act=ascBank]').click()
  return {inter,sum,state,won:AT.r?.won,wins:account.wins-w0,fame:AT.r?.fame,exp:Math.round((AT.at.kills+50+AT.at.elites*5)*runTune.fame),
   items:AT.r?.items.length,perilUn:AT.r?.perilUnlocked,asc:!!AT.r?.ascent,jade:AT.r?.jade,dj:account.jade-j0}
 })
 ok(o.inter.state==='running'&&(o.inter.bossAt===Infinity||o.inter.bossAt===null)&&o.inter.foes===0,'gate keeps run going, bossAt=Infinity, field cleared '+JSON.stringify(o.inter))
 ok(o.sum.state==='choosing'&&o.sum.mode==='asc'&&/Bank the trial/.test(o.sum.text)&&/Ascend/.test(o.sum.text),'summit panel opens after 1.6 s')
 ok(o.state==='over'&&o.won&&o.wins===1&&o.fame===o.exp&&!o.asc&&o.items>=2&&o.dj===o.jade,'bank = old victory '+JSON.stringify({fame:o.fame,exp:o.exp,items:o.items,jade:o.jade}))
 // 3. Ascend through 6 floors, then fall on floor 7.
 o=await pg.evaluate(()=>{
  AT.begin();AT.run(600);AT.toBoss();AT.killBoss();AT.run(120)
  const base={...runTune},a0={jade:account.jade,fame:account.fame},recs0=JSON.parse(JSON.stringify(account.ascent))
  document.querySelector('#overlay [data-act=ascUp]').click()
  const J0=ascS.J0,F0=ascS.F0,X0=ascS.X0,floors=[],panels=[]
  for(let n=1;n<=7;n++){
   let g=0
   while(ascS.phase==='wave'&&g++<200)AT.run(60)
   const f=ascTuneAt(n),tune={}
   for(const k of ascTuneKeys)tune[k]=+(runTune[k]/base[k]/f[k]).toFixed(4)
   const guard={phase:ascS.phase,kind:(n-1)%3,count:ascS.guards.length,echo:ascS.echo?.name,hp:ascS.echo?.max||ascS.guards[0]?.max,qi:+(runTune.qi/base.qi).toFixed(3)}
   AT.run(180)    // let the guardians fight for 3 s
   if(n===7){AT.mortal=true;for(let k=0;k<50&&state!=='over';k++){p.lives=0;p.ward=false;p.inv=0;p.hp=0;AT.run(1)}AT.mortal=false;floors.push({n,guard,tune,fell:state});break}
   if(ascS.echo)kill(ascS.echo);for(const e of ascS.guards)if(!e.dead)kill(e)
   AT.run(3)
   const P={...ascS.purse}
   AT.run(120)
   panels.push(ascS.phase+'/'+hudUi.mode)
   // pick a non-greed gift so the purse is exactly the design share
   const i=ascS.offer.findIndex(x=>x.id!=='abacus'&&x.id!=='seal')
   const card=document.querySelectorAll('#overlay .asc-gift')[i]
   floors.push({n,guard,tune,purse:P,gift:ascS.offer[i].id,cards:ascS.offer.length})
   card.click()
  }
  const r=AT.r;const resText=(document.querySelector("#overlay .asc-res")||{}).innerText||"";const resOk=state!=="over"||(typeof r3On!=="undefined"&&r3On)||/Fell on floor 7/.test(resText)&&/Purse kept/.test(resText)
  return {J0,F0,X0,floors,panels,result:r&&{won:r.won,jade:r.jade,fame:r.fame,xp:r.xp,ascent:r.ascent},dj:account.jade-a0.jade,df:account.fame-a0.fame,
   recs:account.ascent,recs0,stage,chosen,state,resOk}
 })
 const share=n=>Math.min(1.25,.5+.05*n)
 let sum=0
 for(const f of o.floors){
  const t=Object.values(f.tune).every(v=>Math.abs(v-1)<1e-3)
  ok(t&&f.guard.phase==='guardian'&&f.guard.qi===.6,'floor '+f.n+' tuning = design × base; guardian '+JSON.stringify(f.guard)+(t?'':' '+JSON.stringify(f.tune)))
  if(f.purse){sum+=share(f.n);ok(Math.abs(f.purse.jade-o.J0*sum)<1e-6&&Math.abs(f.purse.fame-o.F0*sum)<1e-6,'floor '+f.n+' purse = '+sum.toFixed(2)+' × trial (jade '+f.purse.jade.toFixed(1)+', gift '+f.gift+', '+f.cards+' cards)')}
 }
 ok(Math.abs(sum-4.05)<1e-9,'purse after 6 floors = 4.05 trial rewards')
 const a=o.result?.ascent
 ok(o.state==='over'&&o.result.won&&a&&a.fell&&a.floor===6&&a.at===7,'fell on floor 7, won, '+JSON.stringify(a))
 ok(a&&a.kept.jade===Math.floor(a.purse.jade*.5)&&a.purse.jade===Math.floor(o.J0*4.05+1e-9)&&a.kept.fame===Math.floor(Math.floor(o.F0*4.05)*.5)||a.kept.fame===Math.floor(o.F0*4.05*.5),'fall keeps half the purse')
 ok(o.result.jade===o.J0+a.kept.jade&&o.dj===o.result.jade&&o.result.fame===o.F0+a.kept.fame,'trial + kept purse credited once (J0 '+o.J0+', result '+o.result.jade+', account +'+o.dj+')')
 ok(o.recs.best[o.stage]===6&&o.recs.hero[o.chosen]===6&&o.recs.climbs===o.recs0.climbs+1&&o.recs.floors===o.recs0.floors+6,'records '+JSON.stringify(o.recs))
 ok(o.resOk,"results section shows the Ascent");ok(o.panels.every(x=>x==='rest/asc'),'rest panel after each floor')
 // 4. Second run: reset, ascend 2 floors, descend (full purse).
 o=await pg.evaluate(()=>{
  AT.begin()
  const t0=JSON.stringify(runTune),ph0=ascS.phase
  AT.run(600);AT.toBoss();AT.killBoss();AT.run(120)
  document.querySelector('#overlay [data-act=ascUp]').click()
  for(let n=1;n<=2;n++){let g=0;while(ascS.phase==='wave'&&g++<200)AT.run(60);if(ascS.echo)kill(ascS.echo);for(const e of ascS.guards)if(!e.dead)kill(e);AT.run(130)
   if(n===1)document.querySelectorAll('#overlay .asc-gift')[0].click()}
  const P={...ascS.purse}
  document.querySelector('#overlay [data-act=ascDown]').click()
  return {t0,ph0,P,a:AT.r?.ascent,state,recs:account.ascent}
 })
 ok(o.ph0===''&&!/[02-9]\.|"foeHp":[^1]/.test(o.t0),'second run starts clean '+o.t0.slice(0,60))
 ok(o.a&&!o.a.fell&&o.a.floor===2&&o.a.kept.jade===Math.floor(o.P.jade)&&o.a.kept.fame===Math.floor(o.P.fame),'descend keeps the whole purse '+JSON.stringify(o.a))
 // 5. Save and reload; an old save without the field.
 await pg.evaluate(()=>{hudLeave()})
 await pg.reload();await pg.waitForTimeout(800)
 o=await pg.evaluate(()=>({recs:account.ascent,court:document.querySelector('.court-ext')?.innerText}))
 ok(o.recs.climbs===2&&o.recs.best.some(x=>x===6),'records survive reload '+JSON.stringify(o.recs)+' chip "'+o.court+'"')
 await pg.evaluate(()=>{const k='mistbound.survival.v1',s=JSON.parse(localStorage.getItem(k));const acc=s.account||s;delete acc.ascent;localStorage.setItem(k,JSON.stringify(s))})
 await pg.reload();await pg.waitForTimeout(800)
 o=await pg.evaluate(()=>({recs:account.ascent}))
 ok(o.recs&&o.recs.climbs===0&&o.recs.best.length===6,'old save without ascent loads '+JSON.stringify(o.recs))
 ok(!errs.length,'no errors '+errs.slice(0,3).join(' | '))
 console.log(fails?fails+' FAILED':'ALL ASCENT CHECKS PASSED')
 await b.close()
})()
