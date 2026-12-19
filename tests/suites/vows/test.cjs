// Vows logic test: node test.cjs  -> one line per check, PASS/FAIL
const T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const P=T.pageUrl()
let fails=0
const ok=(name,cond,info)=>{if(!cond)fails++;console.log((cond?'PASS ':'FAIL ')+name+(info!==undefined?'  '+JSON.stringify(info):''))}
;(async()=>{
 const b=await launch()
 const ctx=await b.newContext({viewport:{width:1280,height:760}})
 const pg=await ctx.newPage()
 const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())})
 // An old save (no vows key) loads cleanly.
 await pg.goto(P);await pg.waitForTimeout(500)
 await pg.evaluate(()=>{const a=JSON.parse(JSON.stringify(account));delete a.vows;a.fame=7000;localStorage.setItem('mistbound.survival.v1',JSON.stringify(a))})
 await pg.reload();await pg.waitForTimeout(700)
 let r=await pg.evaluate(()=>({v:account.vows,chip:document.querySelector('#hall .vow-chip')?.textContent}))
 ok('old save loads with fresh vows',JSON.stringify(r.v.on)==='{}'&&r.v.best.length===6,r)
 ok('locked chip shows the rank',/reach Oathbound/.test(r.chip||''),r.chip)
 // A corrupt vows field is cleaned.
 await pg.evaluate(()=>{const a=JSON.parse(JSON.stringify(account));a.vows={on:{iron:9,bogus:2,blade:2,hunted:2,pond:2,wrath:2,incense:2,twin:2,bowl:2,rain:2},best:'x',seals:{silk:7}};localStorage.setItem('mistbound.survival.v1',JSON.stringify(a))})
 await pg.reload();await pg.waitForTimeout(700)
 r=await pg.evaluate(()=>({v:account.vows,sum:vowSum(account.vows.on)}))
 ok('corrupt vows cleaned (unknown dropped, degrees clamped, trimmed to 30)',!r.v.on.bogus&&Object.values(r.v.on).every(d=>d>=1&&d<=3)&&r.sum<=30&&r.v.seals.silk===3&&r.v.best.every(n=>n===0),r)
 // Rich account: all sets, cap 30; trial 0 master fallen; hero 0 with a revive.
 await pg.evaluate(()=>{account.fame=300000;account.peril[0]=1;account.peril[1]=0;account.heroes[0].stars=Math.max(4,account.heroes[0].stars);account.vows.on={};save()})
 await pg.reload();await pg.waitForTimeout(700)
 await pg.evaluate(()=>{
  window.V={
   go(on,secs,opt={}){
    if(state!=='ready')ready()
    chosen=0;stage=opt.stage||0;peril=0;account.vows.on=on
    const ev={storm:0,archer:0,hurt:[],elite:0}
    const offs=[gameOn('storm',()=>ev.storm++),gameOn('spawn',e=>{if(e.kind==='archer')ev.archer++}),gameOn('hurt',n=>ev.hurt.push(n)),gameOn('elite',()=>ev.elite++)]
    start()
    const m={tune:{...runTune},pts:vowPoints(),bossAt:run.bossAt,dashCharges:p.dashCharges,dashCd:p.dashCd,slots:p.weaponSlots,lives:p.lives,ward:p.ward,wardCd:p.wardCd}
    // probes at time 0
    m.dashOk=(()=>{const c=p.charges;dash();return p.charges<c})()
    const pr=spawn('bandit',{angle:1});m.banditHp=pr.max;m.banditSpeed=pr.speed;runVanish(pr)
    p.hp=Math.max(1,p.hp-30);const h0=p.hp;heal(10);m.healed=p.hp-h0
    const fe=foes.length;const el=spawn('bandit',{elite:true});m.eliteLoot=el.loot;m.eliteAdded=foes.length-fe;m.twinLoot=foes.slice(fe+1).map(e=>e.loot)
    for(let i=fe;i<foes.length;i++)runVanish(foes[i])
    // contact damage: a bandit on the hero
    for(const e of foes)if(!e.dead)runVanish(e)
    // The bandit is given far too much health to die before it touches the hero, and the damage is read from the game's
    // own 'hurt' event, so a kill or a heal in the same step cannot hide it (that failed about 1 run in 25).
    p.inv=0;p.ward=false;const t=spawn('bandit',{x:p.x,y:p.y});t.speed=0;t.hp=t.max=1e9;const hN=ev.hurt.length;tick(1/60);m.touch=ev.hurt.length>hN?ev.hurt[hN]:0;runVanish(t);p.hp=p.max
    const x0=p.xp;runPickups.qi({value:10});m.qi=p.xp-x0
    let hunters=0
    for(let i=0;i<60*secs&&state!=='over';i++){
     if(state==='choosing')document.querySelector('#overlay button.choice')?.click()
     if(state==='running'){p.hp=p.max;p.inv=1;tick(1/60)}
     if(opt.at&&Math.abs(time-opt.at)<1/120)opt.cb?.(m)
     hunters=Math.max(hunters,foes.filter(e=>e.vowHunter&&!e.dead).length)
    }
    m.hunters=hunters;m.weapons=p.weapons.size??Object.keys(p.weapons).length;m.livesLate=p.lives;m.time=time
    Object.assign(m,{storms:ev.storm,archers:ev.archer,elites:ev.elite,hurtN:ev.hurt.length})
    offs.forEach(f=>f());return m
   },
   boss(on){
    if(state!=='ready')ready()
    chosen=0;stage=0;peril=0;account.vows.on=on;start()
    run.bossAt=time;tick(1/60)
    const b=boss;if(!b)return {none:true}
    return {every:b.special.every,base:runBosses[0].every,enrage:b.special.enrage||0,hp:b.max,cast:b.cast}
   }
  }
 })
 const off=await pg.evaluate(()=>V.go({},62))
 ok('off: no vow in force, runTune untouched',off.pts===0&&off.tune.foeHp===1&&off.tune.storm===1&&off.tune.heal===1,{pts:off.pts,t:off.tune})
 const T={}
 for(const [id,d] of [['iron',3],['silk',3],['thunder',2],['swift',2],['beggar',2],['twin',2],['bowl',2],['rain',2],['pond',2],['incense',2],['blade',2],['hunted',2],['breath',1]])
  T[id]=await pg.evaluate(([id,d])=>V.go({[id]:d},62),[id,d])
 ok('iron: foes 2x health',Math.abs(T.iron.banditHp/off.banditHp-2)<.05&&T.iron.tune.bossHp===1.5,[T.iron.banditHp,off.banditHp])
 ok('silk: contact hurts 2x',off.touch>0&&Math.abs(T.silk.touch/off.touch-2)<.3,[T.silk.touch,off.touch])
 ok('thunder: storms 2.5x as often',T.thunder.storms>=off.storms*2,[T.thunder.storms,off.storms])
 ok('swift: foes 25% faster',Math.abs(T.swift.banditSpeed/off.banditSpeed-1.25)<.01,[T.swift.banditSpeed,off.banditSpeed])
 ok('beggar: elite drops no chest, qi x0.7',T.beggar.eliteLoot==='guard'&&off.eliteLoot==='elite'&&Math.abs(T.beggar.qi/off.qi-.7)<.01,[T.beggar.eliteLoot,T.beggar.qi,off.qi])
 ok('twin: elite + 2 twins without chest',T.twin.eliteAdded===3&&off.eliteAdded===1&&T.twin.twinLoot.every(l=>l==='guard'),[T.twin.eliteAdded,T.twin.twinLoot])
 ok('bowl: nothing heals',T.bowl.healed===0&&off.healed>0,[T.bowl.healed,off.healed])
 ok('rain: archer squads',T.rain.archers>=18&&off.archers<=3,[T.rain.archers,off.archers])
 ok('pond: no Wind Step',T.pond.dashCharges===0&&!T.pond.dashOk&&off.dashOk,[T.pond.dashCharges,T.pond.dashOk])
 ok('incense: master at 2:00',T.incense.bossAt===120&&off.bossAt===180&&T.incense.tune.bossHp===1.5,[T.incense.bossAt])
 ok('blade: one weapon slot',T.blade.slots===1&&T.blade.weapons<=1&&off.slots>=3,[T.blade.slots,T.blade.weapons,off.weapons])
 ok('hunted: two hunters',T.hunted.hunters===2&&off.hunters===0,[T.hunted.hunters])
 ok('breath: no revives, no ward',T.breath.lives===0&&T.breath.livesLate===0&&off.lives>0,[T.breath.lives,off.lives])
 const pond1=await pg.evaluate(()=>V.go({pond:1},1))
 ok('pond I: charges-1 (min 1), cooldown x1.5',pond1.dashCharges===Math.max(1,off.dashCharges-1)&&Math.abs(pond1.dashCd/off.dashCd-1.5)<.01,[pond1.dashCharges,pond1.dashCd,off.dashCd])
 const w0=await pg.evaluate(()=>V.boss({})),w1=await pg.evaluate(()=>V.boss({wrath:1})),w2=await pg.evaluate(()=>V.boss({wrath:2}))
 ok('wrath I: enrage 0.5',w1.enrage===.5&&w1.every===w0.every,[w0,w1])
 ok('wrath II: every/1.7, enrage .85, hp x1.5',Math.abs(w2.every*1.7-w0.every)<1e-9&&w2.enrage===.85&&Math.abs(w2.hp/w0.hp-1.5)<.02,[w2,w0.hp])
 // Sleeping trial: stage 1 master never fell.
 const sl=await pg.evaluate(()=>V.go({iron:3},1,{stage:1}))
 ok('sleeping trial applies nothing',sl.pts===0&&sl.tune.foeHp===1,[sl.pts,sl.tune.foeHp])
 // Rewards: set 1 at top degrees (19 points), a win and a loss.
 const rw=await pg.evaluate(()=>{
  const on={iron:3,silk:3,thunder:2,swift:2,beggar:2},out={}
  for(const won of [false,true]){
   if(state!=='ready')ready()
   chosen=0;stage=0;peril=0;account.vows.on={};start();const base={...runTune};ready()
   account.vows.on=on;start();const P=vowPoints(),startTune={...runTune}
   for(let i=0;i<60*20;i++){if(state==='choosing')document.querySelector('#overlay button.choice')?.click();if(state==='running'){p.hp=p.max;p.inv=1;tick(1/60)}}
   if(won){run.bossAt=time;tick(1/60);kill(boss)}
   const tuneEnd={...runTune},k=kills,el=run.elites
   let res=null;const off=gameOn('end',r=>{res=r});end(won);off()
   out[won?'win':'loss']={P,base,startTune,tuneEnd,fame:res.fame,expFame:Math.round((k+(won?50:0)+el*5)*tuneEnd.fame),vows:res.vows,best:account.vows.best[0],
    html:document.querySelector('#overlay')?.innerText.includes(won?'Vows kept: 19 points':'Vows sworn: 19 points')}
  }
  return out
 })
 const f=(x,P,won)=>won?[1+.04*P,1+.04*P,1+.03*P,1+.02*P]:[1,1,1,1+.02*P] /* a lost run keeps only the loot share (changed in the review round) */
 for(const k of ['loss','win']){
  const o=rw[k],won=k==='win',e=f(0,o.P,won),keys=['jade','fame','heroXp','loot']
  const ratio=keys.map(x=>o.tuneEnd[x]/o.base[x])
  ok('rewards '+k+' (P='+o.P+'): runTune ratios match the formula',o.P===19&&ratio.every((r,i)=>Math.abs(r-e[i])<1e-9),{ratio,e})
  ok('rewards '+k+': banked Renown is the tuned number, results section shows',o.fame===o.expFame&&o.html,{fame:o.fame,exp:o.expFame,html:o.html})
 }
 ok('win records best 19 and seals',rw.win.best===19&&rw.win.vows.record&&rw.win.vows.seals.length>=4,{best:rw.win.best,seals:rw.win.vows.seals})
 // Save and reload keep the selection.
 await pg.evaluate(()=>{if(state!=='ready')ready();account.vows.on={iron:2,rain:1};save()})
 await pg.reload();await pg.waitForTimeout(700)
 r=await pg.evaluate(()=>({on:account.vows.on,best:account.vows.best[0],chip:document.querySelector('#hall .vow-chip')?.textContent}))
 ok('reload keeps the selection and record',r.on.iron===2&&r.on.rain===1&&r.best===19,r)
 // Dialog: + respects the cap. Cap 8 at 13,500 Renown.
 r=await pg.evaluate(()=>{account.fame=13500;account.vows.on={};hallRefresh();vowDialog()
  const d=document.querySelector('#hallDialog');const press=a=>{const el=d.querySelector('[data-act="vowStep"][data-arg="'+a+'"]');if(el&&!el.disabled)el.click();return !!el&&!el.disabled}
  press('iron:1');press('iron:1');press('iron:1');press('silk:1');press('silk:1');press('silk:1')
  const plusSilk=d.querySelector('[data-act="vowStep"][data-arg="thunder:1"]').disabled,twinLocked=d.querySelector('[data-act="vowStep"][data-arg="twin:1"]').disabled
  const out={on:{...account.vows.on},plusSilk,twinLocked,sum:d.querySelector('.vow-sum')?.textContent}
  hallCloseDialog();return out})
 ok('dialog: + disabled at the cap, set 2 locked at rank 9',r.on.iron===3&&r.on.silk===3&&r.plusSilk&&r.twinLocked&&/8 of 8/.test(r.sum),r)
 ok('no page errors',errs.length===0,errs.slice(0,4))
 console.log(fails?'FAILED '+fails:'ALL VOW CHECKS PASSED')
 await b.close()
})()
