// Mistbound v3 smoke test. Usage: node smoke.cjs [gameDir] [outDir]   (defaults: the game folder from tests/lib/paths.cjs, tests/out/smoke)
// Loads the game in headless Edge, migrates an old save, simulates runs for every hero,
// opens every lobby page, and writes screenshots. Exits 1 on any page error or failed check.
const path=require('path'),fs=require('fs'),T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const project=process.argv[2]||T.GAME
const out=process.argv[3]||T.out('smoke')
fs.mkdirSync(out,{recursive:true})
const url=require('url').pathToFileURL(path.join(project,'index.html')).href
const failures=[]
let mode=''
const check=(ok,msg)=>{msg=(mode?'['+mode+'] ':'')+msg;console.log((ok?'  ok   ':'  FAIL ')+msg);if(!ok)failures.push(msg)}

;(async()=>{
const browser=await launch()
try{
const page=await browser.newPage({viewport:{width:1280,height:760}})
const errors=[]
page.on('pageerror',e=>errors.push('pageerror: '+e.message))
page.on('console',m=>m.type()==='error'&&errors.push('console: '+m.text()))
const shot=name=>page.screenshot({path:path.join(out,mode+'-'+name+'.png')})
// Polls a page condition for up to ms milliseconds.
const until=async(fn,ms=2000)=>{const t0=Date.now();while(Date.now()-t0<ms){if(await page.evaluate(fn))return true;await page.waitForTimeout(50)}return !!(await page.evaluate(fn))}
// In 3D the results panel waits up to 2.6 s for the victory or defeat pose when a run ended in play (hud.js hudResults),
// and a press skips the wait. The runs below are simulated inside one page call, so they press too. The wait applies
// only while the 3D view is on, which for a simulated run means that no frame was drawn since the last results screen:
// it happens on a busy computer, and without the press this suite then failed now and then.
await page.addInitScript(()=>{
 window.smokeResults=()=>{if(state==='over'&&!document.querySelector('#overlay [data-act="home"]'))window.dispatchEvent(new Event('pointerdown'))}
 window.smokeHome=()=>{smokeResults();document.querySelector('#overlay [data-act="home"]').click()}
})

for(mode of ['3d','2d']){
console.log('\n===== Graphics mode: '+mode+' =====')
await page.setViewportSize({width:1280,height:760})
console.log('1. Fresh load')
await page.goto(url);await page.evaluate(m=>{localStorage.clear();localStorage.setItem('mistbound.gfx.v1',JSON.stringify({mode:m}))},mode);await page.reload();await page.waitForTimeout(500)
check(await page.evaluate(()=>state==='ready'),'state is ready after load')
check(await page.evaluate(m=>r3Gfx.mode===m,mode),'graphics mode setting is '+mode)
check(await page.evaluate(()=>account.jade===0&&Array.isArray(account.tree)),'fresh account has tree')
await shot('01-court-fresh')

console.log('2. Migrate a v2 save')
await page.evaluate(()=>localStorage.setItem('mistbound.survival.v1',JSON.stringify({jade:100,best:104,ranks:[2,1,0,1,1,0,2],fame:5000,wins:3,stones:40,
 heroes:[{level:6,xp:10,stars:2,shards:4,recruited:false},{level:3,xp:0,stars:1,shards:0,recruited:false},{level:1,xp:0,stars:1,shards:0,recruited:false},{level:1,xp:0,stars:1,shards:20,recruited:false}],
 bag:[{id:1,slot:'charm',rarity:4,tier:3,plus:2,spent:20,affixes:[['hp',1],['crit',.9],['haste',1.1]],name:'Dragon Whisker Tassel',unique:'dragon'},{id:2,slot:'robe',rarity:1,tier:1,plus:0,spent:0,affixes:[['speed',1]],name:'Hemp Robe'}],
 equip:{charm:1,robe:0,boots:0,pendant:0},pages:{iron:3,knives:1},nextId:3,peril:[2,0,0]})))
await page.reload();await page.waitForTimeout(500)
// old prices: idx0 r0,r1 = 10+40; idx1 = 10; idx3 = 10; idx4 = 80; idx6 = 30+70  => 250
const mig=await page.evaluate(()=>({jade:account.jade,ranks:account.ranks,refund:account.refund,stars:account.heroes[0].stars,bag:account.bag.length,eq:account.equip.charm,pages:account.pages.iron}))
check(mig.jade===350&&mig.ranks===undefined,'old ranks refunded as Jade (expected 350, got '+mig.jade+')')
check(mig.stars===2&&mig.bag===2&&mig.eq===1&&mig.pages===3,'heroes, gear and manual pages survive migration')
await shot('02-court-migrated')

console.log('3. Lobby pages')
for(const name of ['court','heroes','armory','tree','library','bounties','records']){
 await page.evaluate(n=>hallOpen(n),name);await page.waitForTimeout(250);await shot('03-page-'+name)
 check(errors.length===0,'page '+name+' opens without errors')
}
await page.evaluate(()=>hallOpen('court'))

console.log('4. Skill tree')
const tree=await page.evaluate(()=>{
 account.jade=treeNodes.reduce((sum,n)=>sum+(n.cost||0),0)   // exactly enough for the whole chart
 const ids=new Set(treeNodes.map(n=>n.id)),bad=[]
 for(const n of treeNodes){for(const l of n.links){if(!ids.has(l))bad.push(n.id+'->'+l);else if(!treeNode(l).links.includes(n.id))bad.push('asym '+n.id+'->'+l)}
  for(const k of Object.keys(n.stats||{}))if(!STATS[k])bad.push('stat '+k)}
 let bought=0,progress=true
 while(progress){progress=false;for(const n of treeNodes)if(treeState(n.id)==='open'&&treeBuy(n.id)){bought++;progress=true}}
 const owned=treeNodes.filter(n=>treeState(n.id)==='owned').length,spent=treeSpent(),before=account.jade
 const full=buildHero(0),refund=treeRespec(),after=account.jade,bare=buildHero(0)
 return {count:treeNodes.length,bad,bought,owned,spent,refund,delta:after-before,fullMax:full.max,bareMax:bare.max,fullDmg:full.dmgMul*full.damage,bareDmg:bare.dmgMul*bare.damage,
  slots:[full.weaponSlots,bare.weaponSlots],ownedAfter:treeNodes.filter(n=>treeState(n.id)==='owned').length}
})
console.log('  ',JSON.stringify(tree))
check(tree.count>=60,'tree has at least 60 nodes ('+tree.count+')')
check(tree.bad.length===0,'tree links symmetric and stats known')
check(tree.owned===tree.count,'every node reachable and purchasable')
check(tree.refund===tree.spent&&tree.delta===tree.spent,'respec refunds everything')
check(tree.fullMax>tree.bareMax&&tree.fullDmg>tree.bareDmg,'tree changes hero stats')
check(tree.ownedAfter===1,'only the root is owned after respec')
await page.evaluate(()=>{account.jade=350;save()})

console.log('5. Simulated runs')
const heroCount=await page.evaluate(()=>heroes.length)
const sim=(hero,st,per,secs=200)=>page.evaluate(([hero,st,per,secs])=>{
 if(!isUnlocked(hero)){account.heroes[hero].recruited=true;account.fame=Math.max(account.fame,5000)}
 selectHero(hero);stage=st;peril=per;start()
 if(state!=='running'&&state!=='choosing')return {hero,error:'did not start, state='+state}
 let picks=0,maxFoes=0,events=new Set(),slowest=0
 for(let k=0;k<secs*60&&state!=='over';k++){
  // wave 8: once the Ascent is open (10,000 Renown) a fallen master opens the Summit panel: bank the trial (the old victory)
  if(state==='choosing'){const b=document.querySelector('#overlay button.choice')||document.querySelector('#overlay [data-act="ascBank"]');if(!b)return {hero,error:'choosing without a .choice button at '+time};b.click();picks++}
  if(k%90===0){keys.clear();keys.add(['w','a','s','d'][k/90%4])}
  if(state==='running'){const t0=performance.now();tick(1/60);slowest=Math.max(slowest,performance.now()-t0)}
  if(state==='paused')return {hero,error:'paused unexpectedly at '+time}
  maxFoes=Math.max(maxFoes,foes.length);if(run.event)events.add(run.event.name)
 }
 const s=artSummary()
 const r={hero,state,time:Math.round(time),kills,level:p.level,picks,maxFoes,slowestTickMs:+slowest.toFixed(1),hp:Math.round(p.hp),elites:run.elites,events:[...events],
  weapons:s.weapons.map(w=>w.id+w.level+(w.awake?'*':'')+(w.fused?'#':'')),passives:s.passives.map(w=>w.id+w.level),inscriptions:s.inscriptions.map(w=>w.id+w.level),
  loot:{items:run.loot.items.length,stones:run.loot.stones,shards:run.loot.shards,pages:run.loot.pages},dmg:run.dmg,nan:[p.hp,p.x,p.y,p.max].some(v=>!Number.isFinite(v))}
 if(state!=='over')end()
 smokeResults()
 r.overlay=!!document.querySelector('#overlay [data-act="home"]')
 return r
},[hero,st,per,secs])
for(const [h,st,per] of [[0,0,0],[1,0,0],[2,0,0],[3,0,0],[0,1,0],[1,2,0],[2,0,2],[4,0,0],[5,1,0],[6,2,0]].filter(([h])=>h<heroCount)){
 const r=await sim(h,st,per);console.log('  ',JSON.stringify(r))
 check(!r.error,'hero '+h+' stage '+st+' peril '+per+' simulates'+(r.error?' — '+r.error:''))
 if(r.error)continue
 check(!r.nan,'no NaN in player state');check(r.kills>50,'bot gets kills ('+r.kills+')');check(r.overlay,'results overlay has a home button')
 check(r.slowestTickMs<50,'slowest tick under 50ms ('+r.slowestTickMs+')')
 if(h===0&&st===0&&per===0)await shot('05-results')
 await page.evaluate(()=>smokeHome())
 check(await page.evaluate(()=>state==='ready'),'home button returns to the lobby')
}

console.log('6. Every art works')
// wave 8 bot for the weapon checks: walk a small closed loop (2.7 s: the Cinnabar Circle needs one), then stand still 3.3 s
// (the Held Chord and the Dome of Silence need a hero at rest, the Returning Parry needs to be struck)
await page.evaluate(()=>{window.w8Drive=k=>{const t=(k%360)/60;keys.clear();const d=t<.75?'w':t<1.35?'a':t<1.95?'s':t<2.7?'d':'';if(d)keys.add(d)}})
const artsOut=await page.evaluate(()=>{
 const out=[]
 const runFor=secs=>{for(let k=0;k<secs*60&&state!=='over';k++){
  if(state==='choosing')document.querySelector('#overlay button.choice').click()
  w8Drive(k)
  if(state==='running')tick(1/60)}}
 for(const hero of heroes.map((_,i)=>i)){
  for(const id of Object.keys(arts)){
   const a=arts[id];if(a.kind!=='weapon'||a.signature||(a.hero!==undefined&&a.hero!==hero)||(a.hero===undefined&&hero!==0))continue
   if(state==='over')smokeHome();else if(state!=='ready'){end();smokeHome()}
   selectHero(hero);stage=0;peril=0;start();p.max=p.hp=99999
   // Sturdy foes within reach: a strong signature weapon can otherwise clear the sparse early spawns
   // before a short-range weapon (e.g. the bell's pulse) ever meets one, making this check flaky.
   foes.forEach((e,i)=>{const a=i*Math.PI/3;e.x=p.x+Math.cos(a)*150;e.y=p.y+Math.sin(a)*150;e.hp=e.max=200})
   let granted=0;while(artGrant(id))granted++
   if(a.awaken)artGrant(a.awaken.needs)
   runFor(25)
   out.push({id,hero,granted,level:p.weapons[id]||0,awake:!!p.awake[id],dmg:Math.round(run.dmg[id]||0),state})
  }
 }
 if(state!=='ready'){if(state!=='over')end();smokeHome()}
 return out
})
for(const a of artsOut){console.log('  ',JSON.stringify(a));check(a.level>0&&a.dmg>0,'weapon '+a.id+' deals damage');check(a.awake,'weapon '+a.id+' awakens')}

console.log('7. Fusions')
const fus=await page.evaluate(()=>{
 const out=[]
 // wave 8: exclusive unions are sealed until the hero's level or stars open them; this section tests that every union works
 if(typeof artUnlockAll!=='undefined')artUnlockAll=true
 for(const f of fusions){
  const hero=f.hero??0
  if(state!=='ready'){if(state!=='over')end();smokeHome()}
  selectHero(hero);stage=0;peril=0;start();p.max=p.hp=99999;p.weaponSlots=4
  for(const w of f.needs){while(artGrant(w));if(arts[w].awaken)artGrant(arts[w].awaken.needs)}
  const offered=artChoices(3).find(ch=>ch.kind==='fusion'&&ch.id===f.id)
  if(offered)offered.apply()
  for(let k=0;k<25*60&&state!=='over';k++){
   if(state==='choosing')document.querySelector('#overlay button.choice').click()
   w8Drive(k)
   if(state==='running')tick(1/60)}
  out.push({id:f.id,hero,awake:f.needs.map(w=>!!p.awake[w]),offered:!!offered,fused:!!p.fused[f.id],dmg:Math.round(run.dmg[f.id]||0),left:f.needs.filter(w=>p.weapons[w])})
 }
 if(state!=='ready'){if(state!=='over')end();smokeHome()}
 if(typeof artUnlockAll!=='undefined')artUnlockAll=false
 return out
})
for(const f of fus){console.log('  ',JSON.stringify(f));check(f.offered&&f.fused,'fusion '+f.id+' is offered and forged');check(f.dmg>0,'fusion '+f.id+' deals damage');check(f.left.length===0,'fusion '+f.id+' consumes its parts')}

console.log('8. In-run screenshots')
await page.evaluate(()=>{selectHero(0);stage=0;peril=0;start()
 for(let k=0;k<70*60&&state!=='over';k++){if(state==='choosing')document.querySelector('#overlay button.choice').click();if(k%90===0){keys.clear();keys.add(['w','a','s','d'][k/90%4])}if(state==='running')tick(1/60)}})
await page.waitForTimeout(300);await shot('08-run')
{const v=await page.evaluate(()=>({on:r3On,gl:getComputedStyle(document.getElementById('gl')).display,w:document.getElementById('gl').getBoundingClientRect().width}))
 if(mode==='3d')check(v.on===true&&v.gl!=='none'&&v.w>100,'3D run: r3On is true and #gl is visible ('+JSON.stringify(v)+')')
 else check(v.on===false&&v.gl==='none','2D run: r3On is false and #gl is hidden ('+JSON.stringify(v)+')')}
await page.evaluate(()=>{p.xp=p.goal;p.max=p.hp=9999;for(let k=0;k<30&&state==='running';k++)tick(1/60)})
await page.waitForTimeout(300);await shot('08-levelup')
check(await page.evaluate(()=>state==='choosing'&&document.querySelectorAll('#overlay button.choice').length>=1),'level-up shows choice cards')
// Number keys are ignored for a moment after a hand opens (so a quick second press cannot pick from a hand
// not yet seen), and the dialog's cancel event can land a frame after the key: wait, then poll.
// The pick counts once this hand is gone: the run resumed, and may already have opened the next queued hand.
await page.waitForTimeout(400)
await page.evaluate(()=>{document.querySelector('#overlay .ov-cards').dataset.smoke='picked'})
await page.keyboard.press('1')
check(await until(()=>state==='running'||state==='choosing'&&!document.querySelector('#overlay .ov-cards[data-smoke]')),'key 1 picks a card and resumes')
// Clear any further queued hands (as the harness loop does) so Escape meets a running game.
for(let t0=Date.now(),calm=0;calm<3&&Date.now()-t0<3000;){
 const s=await page.evaluate(()=>{if(state==='choosing')document.querySelector('#overlay button.choice').click();return state})
 calm=s==='running'?calm+1:0;await page.waitForTimeout(50)
}
await page.keyboard.press('Escape');check(await until(()=>state==='paused'),'Escape pauses')
await page.waitForTimeout(300);await shot('08-pause')
{const g=await page.evaluate(()=>({row:!!document.querySelector('#overlay .ov-gfx'),btns:[...document.querySelectorAll('#overlay .ov-gfx-btn')].map(b=>b.dataset.act+(b.classList.contains('on')?'*':''))}))
 check(g.row&&g.btns.length===5,'pause menu has the Graphics row ('+g.btns.join(' ')+')')
 // Switch view while paused, both ways; the next frame must follow.
 await page.evaluate(a=>document.querySelector('#overlay [data-act="'+a+'"]').click(),mode==='3d'?'gfx2d':'gfx3d')
 await page.waitForTimeout(400)
 check(await page.evaluate(m=>r3On===(m!=='3d'),mode),'pause: switching view to '+(mode==='3d'?'2D':'3D')+' takes effect')
 await page.evaluate(a=>document.querySelector('#overlay [data-act="'+a+'"]').click(),mode==='3d'?'gfx3d':'gfx2d')
 await page.waitForTimeout(400)
 check(await page.evaluate(m=>r3On===(m==='3d'),mode),'pause: switching back restores '+mode)}
await page.keyboard.press('Escape');check(await until(()=>state==='running'),'Escape resumes')
await page.evaluate(()=>end());await page.waitForTimeout(200)
await page.evaluate(()=>smokeHome())

console.log('9. Persistence and phone layout')
await page.reload();await page.waitForTimeout(400)
check(await page.evaluate(()=>account.totals.runs>0&&state==='ready'),'progress persists across reload')
await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400)
for(const name of ['court','heroes','armory','tree','library','bounties']){await page.evaluate(n=>hallOpen(n),name);await page.waitForTimeout(250);await shot('09-phone-'+name)}
await page.evaluate(()=>{hallOpen('court');selectHero(0);start();for(let k=0;k<40*60&&state!=='over';k++){if(state==='choosing')document.querySelector('#overlay button.choice').click();if(k%90===0){keys.clear();keys.add(['w','a','s','d'][k/90%4])}if(state==='running')tick(1/60)}})
await page.waitForTimeout(300);await shot('09-phone-run')
await page.evaluate(()=>{p.xp=p.goal;p.max=p.hp=9999;for(let k=0;k<30&&state==='running';k++)tick(1/60)});await page.waitForTimeout(300);await shot('09-phone-levelup')

if(mode==='3d'){
 console.log('10. Memory over 5 runs (3D)')
 await page.setViewportSize({width:1280,height:760})
 const mem=[]
 for(let i=0;i<5;i++){
  await page.evaluate(i=>{selectHero(i%3);stage=i%3;peril=0;start()},i)
  await page.waitForTimeout(700)
  await page.evaluate(()=>{for(let k=0;k<25*60&&state!=='over';k++){if(state==='choosing')document.querySelector('#overlay button.choice').click();if(k%90===0){keys.clear();keys.add(['w','a','s','d'][k/90%4])}if(state==='running')tick(1/60)}})
  await page.waitForTimeout(500)
  const on=await page.evaluate(()=>r3On)
  await page.evaluate(()=>{if(state!=='over')end();smokeHome()})
  await page.waitForTimeout(300)
  const m=await page.evaluate(()=>({g:r3Renderer.info.memory.geometries,t:r3Renderer.info.memory.textures}))
  mem.push(m);console.log('   run',i+1,'rendered in 3D:',on,'after home:',JSON.stringify(m))
  check(on===true,'memory run '+(i+1)+' rendered in 3D')
 }
 check(mem[4].g<=mem[2].g&&mem[4].t<=mem[2].t,'geometries/textures do not grow between run 3 and run 5 ('+mem[2].g+'/'+mem[2].t+' -> '+mem[4].g+'/'+mem[4].t+')')
}
}
console.log('Errors:',errors.length?errors:'none')
check(errors.length===0,'no page or console errors')
}finally{await browser.close()}
console.log(failures.length?'\nFAILED ('+failures.length+'):\n - '+failures.join('\n - '):'\nALL CHECKS PASSED')
process.exit(failures.length?1:0)
})().catch(e=>{console.error('HARNESS CRASH',e);process.exit(2)})
