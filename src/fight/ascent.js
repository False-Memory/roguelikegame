// ascent.js: the Ascent, the endless climb after the trial's master falls (prefix asc). Design: W8-SYSTEMS.md B.
// Flow: the master falls → runWinGate keeps the run going → Summit panel (bank the trial, or ascend) → floors of a
// 50 s wave and a guardian → rest panel (a gift and climb on, or descend and bank) → the run ends by a fall,
// a descent, giving up or closing the page. The trial is sealed at the master's fall (run.sealed, read by
// game.js jadeReward/runBank), so the climb pays only through the purse banked here on 'bank'.
// Floor tuning is multiplied into runTune: each floor divides its own previous factor out first (vows and ranks
// write the same keys). Game hooks used: runWinGate, run.bossAt, run.sealed, gameOn tick/bank/prestart/start,
// hudExt chips/pause/results, hud.js hudClock → ascHudClock(), hallExt court/hero/records, metaExt('ascent').

const ascWave=50
const ascTuneKeys=['foeHp','foeDmg','bossDmg','bossHp','foeSpeed','spawn','elites','storm']
const ascGuardNames=['Gate Wardens','Duel of Echoes',"Master's Echo"]
const ascS={run:null,phase:'',on:false,n:0,cleared:0,t:0,f:{},guards:[],echo:null,purse:{jade:0,fame:0,xp:0},
 J0:0,F0:0,X0:0,picks:{},bonusJ:0,bonusF:0,breathAt:-9,descended:false,rank0:0,open0:null,offer:[],life:false,
 clock:{timer:'',wave:'',progress:0,final:false},start:false}

// ---------- records (account.ascent) ----------
function ascFresh(){return {best:[0,0,0,0,0,0],hero:heroes.map(()=>0),climbs:0,floors:0}}
metaExt('ascent',ascFresh,raw=>{
 const o=metaObj(raw),f=ascFresh()
 const list=(a,n)=>Array.from({length:n},(_,i)=>metaInt(Array.isArray(a)?a[i]:0,0,0,9999))
 return {best:list(o.best,Math.max(6,stages.length)),hero:list(o.hero,heroes.length),
  climbs:metaInt(o.climbs,f.climbs),floors:metaInt(o.floors,f.floors)}
})
function ascRec(){return account.ascent||(account.ascent=ascFresh())}
function ascBest(s=stage){return ascRec().best[s]||0}

// ---------- rules ----------
// Unlock: rank 8 "Summit Seeker". ranks.js exposes rankAscentOpen()/rankPerk(); until it does, 10,000 Renown.
function ascOpen(){
 try{
  if(typeof rankAscentOpen==='function')return !!rankAscentOpen()
  if(typeof rankPerk==='function')return !!rankPerk('ascent')
 }catch(err){console.error('ascent: rank check failed',err)}
 return (account.fame||0)>=10000
}
function ascPerk(key,fallback){
 try{if(typeof rankPerk==='function'){const v=rankPerk(key);if(v!==undefined&&v!==null)return v}}catch(err){}
 return fallback
}
// Degree of a sworn vow whose name matches re (0 without vows.js).
function ascVow(re){
 if(typeof vowDegree!=='function'||typeof vowDefs!=='object'||!vowDefs)return 0
 for(const id in vowDefs){const d=vowDefs[id];if(re.test((d&&d.name)||id))return vowDegree(id)||0}
 return 0
}
// Tuning of floor n, multiplied onto the values runTune had when the trial was sealed.
function ascTuneAt(n){
 return {foeHp:Math.pow(1.2,n),foeDmg:Math.pow(1.1,n),bossDmg:Math.pow(1.1,n),bossHp:Math.pow(1.15,n),
  foeSpeed:Math.min(1.24,1+.02*n),spawn:Math.min(1.5,1+.05*n),elites:Math.min(3,1+.2*n),storm:Math.min(2,1+.08*n)}
}
function ascShare(n){return Math.min(1.25,.5+.05*n)}
function ascKeep(){return ascS.descended?1:Math.max(.5,+ascPerk('fallKeep',.5)||.5)}
// The sealed trial's own reward, computed with game.js runBank's formulas (won).
function ascTrial(){
 const s=run.sealed||{kills,elites:run.elites,time}
 return {jade:jadeReward(),fame:Math.round((s.kills+50+s.elites*5)*runTune.fame),
  xp:Math.floor((s.time*1.2+s.kills*.3+150)*(1+.1*peril)*(p.heroXpMul||1)*runTune.heroXp)}
}
function ascNum(n){return String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g,' ')}
function ascPurseKept(){
 const k=ascKeep(),P=ascS.purse
 return {jade:Math.floor(P.jade*k),fame:Math.floor(P.fame*k),xp:Math.floor(P.xp*k)}
}
function ascLive(){return !!run&&ascS.run===run&&!!ascS.phase}
function ascOnNow(){return !!run&&ascS.run===run&&ascS.on}

// ---------- gifts ----------
// A gift changes the hero through its modifier list (mods, stats.js) and anything else through apply().
const ascGifts=[
 {id:'spring',name:'Mountain Spring',glyph:'泉',color:'#7fd3ff',desc:'Heal to full',
  ok:()=>runTune.heal>0&&ascVow(/empty bowl/i)<2,mods:[['hp','copy','max']]},
 {id:'breath',name:'Borrowed Breath',glyph:'息',color:'#ff9a8a',desc:'+1 revive',
  ok:()=>(p.lives||0)<=0&&ascS.n-ascS.breathAt>=3&&!ascVow(/single breath/i),mods:[['lives','+',1]],apply(){ascS.breathAt=ascS.n}},
 {id:'leaf',name:"Master's Leaf",glyph:'叶',color:'#9be37a',desc:'Two free level-ups now',ok:()=>true,
  apply(){runLevelUp();runLevelUp()}},
 {id:'peak',name:'Spirit of the Peak',glyph:'灵',color:'#86dfbd',desc:'One random shrine blessing',ok:()=>true,
  apply(){const b=evBlessings(1)[0];if(b){b.apply();toast('<b>'+b.name+'</b> · '+b.desc,b.color)}}},
 {id:'whet',name:'Whetstone of Clouds',glyph:'砺',color:'#ffd27a',desc:'+12% damage for the rest of the run',ok:()=>true,
  mods:[['dmgMul','*',1.12]]},
 {id:'iron',name:'Ironwood Core',glyph:'木',color:'#c9a46a',desc:'+40 maximum health and heal 40',ok:()=>true,
  mods:[['max','+',40]],apply(){heal(40)}},
 {id:'wind',name:'Tailwind Sutra',glyph:'风',color:'#a9e8ff',desc:'Wind Step recharges 15% faster',
  ok:()=>p.dashCharges>0&&ascVow(/still pond/i)<2,
  mods:[['dashCd','/',1.15],['dashCd','max',.4]],
  apply(){if(!ascS.picks.wind)statApply(p,[['dashCharges','+',1],['charges','+',1]],'ascent:wind first pick')}},
 {id:'abacus',name:'Jade Abacus',glyph:'算',color:'#7fe3b0',desc:'Each later floor pays 5% more of the trial’s Jade',ok:()=>true,
  apply(){ascS.bonusJ+=.05}},
 {id:'seal',name:'Chronicle Seal',glyph:'印',color:'#f2c46b',desc:'Each later floor pays 5% more of the trial’s Renown',ok:()=>true,
  apply(){ascS.bonusF+=.05}},
 {id:'wheel',name:'Turning Wheel',glyph:'轮',color:'#c7a8ff',desc:'+2 rerolls and +1 banish',ok:()=>true,
  mods:[['rerolls','+',2],['banishes','+',1]]}
]
// A gift's modifier list (stats.js) is applied first, then what its own apply() does beyond the numbers.
for(const g of ascGifts){
 const more=g.apply
 g.apply=function(){statApply(p,this.mods,'ascent:'+this.id);if(more)more.call(this)}
}
const ascGiftsAlways=['leaf','whet','iron','abacus','seal','wheel']
function ascResolveGift(g){
 if(g.id!=='peak')return g
 const b=evBlessings(1)[0]
 if(!b)return g
 return {id:g.id,name:b.name,glyph:b.glyph,color:b.color,desc:b.desc,tag:'Shrine blessing',
  apply(){b.apply();toast('<b>'+b.name+'</b> · '+b.desc,b.color)}}
}
function ascDeal(){
 const pool=ascGifts.filter(g=>(ascS.picks[g.id]||0)<3&&g.ok()),n=Math.max(3,Math.min(4,+ascPerk('gifts',3)||3)),out=[]
 while(out.length<n&&pool.length)out.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0])
 const more=ascGifts.filter(g=>ascGiftsAlways.includes(g.id)&&!out.includes(g))
 while(out.length<n&&more.length)out.push(more.splice(Math.floor(Math.random()*more.length),1)[0])
 return out.map(ascResolveGift)
}

// ---------- the win gate ----------
runWinGate=b=>{
 if(ascS.run===run&&ascS.phase){
  if(ascS.phase==='guardian'&&b===ascS.echo)ascFloorClear()
  return true
 }
 if(!ascOpen())return false
 ascBegin()
 return true
}
function ascReset(){
 Object.assign(ascS,{run:null,phase:'',on:false,n:0,cleared:0,t:0,guards:[],echo:null,purse:{jade:0,fame:0,xp:0},
  J0:0,F0:0,X0:0,picks:{},bonusJ:0,bonusF:0,breathAt:-9,descended:false,offer:[],life:false,f:{},start:false})
}
function ascClearField(){
 for(const e of foes)if(!e.dead)runVanish(e)
 hazards.length=0
 run.spawnIn=Math.max(run.spawnIn,1.8);run.nextElite=Math.max(run.nextElite,time+4);run.nextStorm=Math.max(run.nextStorm,time+4)
}
function ascBegin(){
 ascReset()
 ascS.run=run;ascS.phase='interlude';ascS.t=1.6
 run.bossAt=Infinity
 // Sealed at the fall: banking now pays exactly what the old victory paid.
 run.sealed={kills,elites:run.elites,jade:run.jade+40,time}
 if(run.ev)evFinish(run.ev,'boss')
 run.slots=[]
 ascClearField()
 p.inv=Math.max(p.inv,3)
}

// ---------- floors ----------
function ascTune(n){
 const t=ascTuneAt(n)
 for(const k of ascTuneKeys){runTune[k]=runTune[k]/(ascS.f[k]||1)*t[k];ascS.f[k]=t[k]}
}
function ascNextFloor(){
 const n=++ascS.n
 ascTune(n)
 ascS.phase='wave';ascS.t=0;ascS.guards=[];ascS.echo=null
 run.slots=[time+12]
 if(Object.keys(evDefs).every(id=>run.seen.has(id)))run.seen.clear()
 const g=(n-1)%3
 announce('Floor '+n+': '+(g===0?'the Gate Wardens bar the way':g===1?'echoes of rivals wait above':"the Master's Echo waits above"))
}
function ascGuardian(){
 const n=ascS.n,g=(n-1)%3
 if(run.ev)evFinish(run.ev,'boss')
 run.slots=[]
 ascS.phase='guardian'
 const list=ascS.guards=[]
 if(g===0){
  const count=Math.min(6,2+Math.floor(n/3)),off=Math.random()*Math.PI*2
  runMakeRoom(count)
  for(let i=0;i<count;i++){
   const a=off+i/count*Math.PI*2
   const e=spawn('guard',{x:p.x+Math.cos(a)*420,y:p.y+Math.sin(a)*420,elite:true,ev:'ascent'})
   if(!e)continue
   e.hp=e.max=e.max*3;e.ev='ascent';if(i<count-1)e.loot='guard'
   list.push(e)
  }
  announce('Gate Wardens close in')
 }else if(g===1){
  const count=n>=5?3:2,pool=evRivals.filter(r=>r.hero!==chosen),off=Math.random()*Math.PI*2
  runMakeRoom(count)
  for(let i=0;i<count&&pool.length;i++){
   const who=pool.splice(Math.floor(Math.random()*pool.length),1)[0],a=off+i/count*Math.PI*2
   sprites.rivals[who.hero]=sprites.rivals[who.hero]||sprite(avatar(who.hero))
   const e=spawn('rival',{x:p.x+Math.cos(a)*340,y:p.y+Math.sin(a)*340,ev:'ascent'})
   if(!e)continue
   Object.assign(e,{elite:true,name:'Echo of '+who.name,look:'rival'+who.hero,duel:{phase:'chase',t:1.5+i*.6}})
   e.hp=e.max=e.max*3;if(i)e.loot='guard'
   list.push(e)
  }
  announce('Echoes of rival duelists descend')
 }else{
  const b=ascEchoBoss(n)
  runMakeRoom(3)
  const e=spawn('master',{angle:Math.random()*Math.PI*2})
  if(e){
   Object.assign(e,{name:'Echo of '+b.name,look:b.look,special:b,charge:3,cast:b.every*.6,wind:0,echo:true})
   if(runLooks[b.look]?.fig!=null)runFig(runLooks[b.look].fig)
   boss=ascS.echo=e
   run.nextStorm=time+1
   if(n>=9)for(const a of [-.6,.6]){
    const g2=spawn('guard',{x:e.x+Math.cos(a)*80,y:e.y+Math.sin(a)*80,elite:true,ev:'ascent'})
    if(g2){g2.ev='ascent';g2.loot='guard'}
   }
   announce('Echo of '+b.name+' descends')
   gameEmit('boss',e)
  }
 }
 // A guardian the foe cap could not place comes back on the next tick.
 if(g<2&&!list.length)ascS.phase='wave',ascS.t=ascWave-.5
 if(g===2&&!ascS.echo)ascS.phase='wave',ascS.t=ascWave-.5
}
// The master whose echo guards floor n (an echo floor: n a multiple of 3).
function ascEchoBoss(n){return runBosses[(stage+Math.floor(n/3))%stages.length]||runBosses[0]}
// 3D: build the next echo's rig (and compile its shaders) during the rest, not on the first frame of its fight.
function ascPrebuildEcho(n){
 try{
  if(typeof r3On==='undefined'||!r3On||typeof r3bPrebuild!=='function'||typeof r3bPre==='undefined'||!runKinds.master)return
  const b=ascEchoBoss(n),s=runBosses.indexOf(b),key=r3bPreKey({boss:true,kind:'master',r:runKinds.master.r,look:b.look,special:b})
  if(s<0||r3bPre.some(r=>r.preKey===key))return
  const was=window.r3bPreRivals;window.r3bPreRivals=false
  try{r3bPrebuild(s)}finally{window.r3bPreRivals=was}
  if(typeof r3Prewarm==='function')r3Prewarm()
 }catch(err){console.error('ascent: echo prebuild',err)}
}
function ascFloorClear(){
 const n=ascS.n
 ascS.cleared=n;ascS.phase='cleared';ascS.t=1.4;ascS.guards=[];ascS.echo=null
 ascClearField()
 for(const o of drops)o.pull=true
 p.inv=Math.max(p.inv,2)
 heal(p.max*Math.max(.25,+ascPerk('restHeal',.25)||.25))
 const L=run.loot
 L.items.push(makeItem(tier()+Math.min(8,Math.floor(n/2)),p.luck,n>=6?3:2))
 L.shards[chosen]+=2+Math.floor(n/3);L.stones+=10+2*n
 if(n%3===0){const pg=nextPage(L.pages);if(pg)L.pages[pg]=(L.pages[pg]||0)+1}
 const s=ascShare(n),P=ascS.purse
 P.jade+=ascS.J0*(s+ascS.bonusJ);P.fame+=ascS.F0*(s+ascS.bonusF);P.xp+=ascS.X0*s
 announce('Floor '+n+' cleared')
}

gameOn('prestart',()=>{ascReset();ascS.rank0=rankIndex();ascS.open0=stages.map((_,i)=>stageUnlocked(i))})
gameOn('tick',dt=>{
 if(ascS.run!==run||!ascS.phase)return
 const ph=ascS.phase
 if(ph==='interlude'){
  if((ascS.t-=dt)<=0&&state==='running'){ascClearField();ascSummit()}
 }else if(ph==='wave'){
  if((ascS.t+=dt)>=ascWave)ascGuardian()
 }else if(ph==='guardian'){
  if(ascS.guards.length){
   let left=0
   for(const e of ascS.guards)if(!e.dead)left++
   if(!left)ascFloorClear()
  }
 }else if(ph==='cleared'){
  if((ascS.t-=dt)<=0&&state==='running'){ascClearField();ascRest(false)}
 }
})
// Closing the page mid-climb is a fall (the trial and half the purse; the bank listener keeps ascKeep()).
// Closing it at the Summit panel (or before it) banks the won trial: the master has fallen.
window.addEventListener('pagehide',()=>{if(ascLive()&&!run.banked)end(true,ascS.on)})

// ---------- panels (the HUD dialog in mode 'asc') ----------
function ascOpenPanel(head,body,actions){
 state='choosing';keys.clear();stick=null
 hudOpen('asc',head,body,actions)
 gameEmit('choice',{title:'Ascent',kicker:ascS.phase})
}
function ascTrialLine(t){
 return '◆ '+ascNum(t.jade)+' Jade · ✦ '+ascNum(t.fame)+' Renown · '+ascNum(t.xp)+' experience'
}
function ascTuneLine(n){
 const t=ascTuneAt(n)
 return 'Foes ×'+t.foeHp.toFixed(2)+' health, ×'+t.foeDmg.toFixed(2)+' damage'+(n%3===0?' · echo ×'+t.bossHp.toFixed(2)+' health':'')
}
// A button with its key shown (hidden on touch screens, w8.css).
function ascBtn(label,key,act,cls){
 const b=hudButton('',act,cls)
 b.innerHTML=label+' <kbd class="asc-key">'+key+'</kbd>'
 return b
}
function ascSummit(){
 ascS.phase='summit'
 const t=ascTrial(),best=ascBest()
 const head=hudHead('The master has fallen','The summit path opens')
 head.classList.add('asc-head')
 const body=hudEl('div','asc-panel')
 body.innerHTML=
  '<p class="asc-sealed"><span class="kicker">Yours whatever happens</span><b>'+ascTrialLine(t)+'</b><small>plus the master’s loot</small></p>'+
  '<p class="asc-rule">Descend at a rest and keep everything. Fall, and you keep the trial and half of what the floors paid.</p>'+
  '<div class="asc-two">'+
   '<div class="asc-opt"><h3>Bank the trial</h3><p>End the run now as an ordinary victory.</p></div>'+
   '<div class="asc-opt up"><h3>Ascend</h3><p>Endless floors: a 50 s wave, then a guardian. Each floor cleared adds '+
    Math.round(ascShare(1)*100)+'% or more of this reward to a purse. From here the mountain pays by the floor.</p>'+
    '<p class="asc-next">Floor 1 · Gate Wardens · '+ascTuneLine(1)+'</p></div>'+
  '</div>'+
  '<p class="asc-best">'+(best?'Best for '+stages[stage]+': floor '+best:'No floor of '+stages[stage]+' climbed yet')+'</p>'
 const actions=hudEl('footer','ov-actions asc-actions')
 actions.append(ascBtn('Bank the trial','B','ascBank','btn ghost'),ascBtn('Ascend','A','ascUp','btn primary'))
 ascOpenPanel(head,body,actions)
}
function ascRest(first){
 ascS.phase='rest';ascS.start=!!first
 const n=ascS.n
 if(!first&&!ascS.life&&ascPerk('ascLife',false)&&!ascVow(/single breath/i)){ascS.life=true;statApply(p,[['lives','+',1]],'ascent:peak revive');toast('The peak grants a revive','#ff9a8a')}
 ascS.offer=ascDeal()
 const P=ascS.purse,best=ascBest(),next=n+1,g=(next-1)%3
 const head=hudHead(first?'The climb begins':'Ascent · '+stages[stage],first?'A gift for the climb':'Floor '+n+' cleared')
 head.classList.add('asc-head')
 const body=hudEl('div','asc-panel')
 let html=''
 if(!first){
  const k=ascKeep()
  html+='<div class="asc-purse"><span class="kicker">Purse</span><b>◆ '+ascNum(P.jade)+' · ✦ '+ascNum(P.fame)+' · '+ascNum(P.xp)+' XP</b></div>'+
   '<p class="asc-line ok">Descend now: the trial and ◆ '+ascNum(P.jade)+' · ✦ '+ascNum(P.fame)+' · '+ascNum(P.xp)+' experience</p>'+
   '<p class="asc-line risk">If you fall: the trial and ◆ '+ascNum(P.jade*k)+' · ✦ '+ascNum(P.fame*k)+' · '+ascNum(P.xp*k)+' experience ('+Math.round(k*100)+'%)</p>'
 }
 html+='<p class="asc-next">Next: floor '+next+' · '+ascGuardNames[g]+' · '+ascTuneLine(next)+'</p>'+
  '<p class="asc-best">'+(best?'Best for '+stages[stage]+': floor '+best:'First climb of '+stages[stage])+'</p>'
 body.innerHTML=html
 const cards=hudEl('div','asc-gifts')
 ascS.offer.forEach((gf,i)=>{
  const b=hudButton('','ascGift','asc-gift');b.dataset.arg=i;b.style.setProperty('--c',gf.color)
  const desc=gf.id==='iron'&&!(runTune.heal>0)?'+40 maximum health':gf.desc,tk=ascS.picks[gf.id]||0
  const meta=[gf.tag,tk?'taken '+tk+(tk<3?'/3':''):''].filter(Boolean).join(' · ')
  b.innerHTML='<i>'+gf.glyph+'</i><b>'+gf.name+'</b><span>'+desc+'</span><small><kbd class="asc-key">'+(i+1)+'</kbd>'+
   (meta?'<span class="asc-sep"> · </span>'+meta:'')+'</small>'
  cards.append(b)
 })
 body.append(cards)
 const actions=hudEl('footer','ov-actions asc-actions')
 if(!first)actions.append(ascBtn('Descend and bank','D','ascDown','btn ghost'))
 actions.append(hudEl('p','ov-note','Pick a gift to climb to floor '+next+(first||!(runTune.heal>0)?'':' · health restored '+Math.round(Math.max(.25,+ascPerk('restHeal',.25)||.25)*runTune.heal*100)+'%')))
 ascOpenPanel(head,body,actions)
 if(next%3===0)setTimeout(()=>{if(ascS.phase==='rest'&&ascS.run===run)ascPrebuildEcho(next)},80)
}
function ascPick(i){
 if(ascS.phase!=='rest')return
 const g=ascS.offer[+i]
 if(!g)return
 g.apply()
 ascS.picks[g.id]=(ascS.picks[g.id]||0)+1
 gameEmit('picked','asc-'+g.id,'gift')
 ascS.offer=[]
 hudClose();resume()
 ascNextFloor()
}
function ascGo(){
 if(ascS.phase!=='summit')return
 const t=ascTrial()
 ascS.J0=t.jade;ascS.F0=t.fame;ascS.X0=t.xp;ascS.on=true
 run.sealed.reward=t.jade     // game.js jadeReward pays this frozen figure (Jade-find gained on the climb stays out)
 runTune.qi*=.6
 if(ascPerk('startGift',false)){ascRest(true);return}
 hudClose();resume()
 ascNextFloor()
}
function ascFinish(descend){
 if(descend)ascS.descended=true
 hudClose()
 end(true,false)       // nothing fell: the results open at once (no victory-pose wait)
}
hudActions.ascBank=()=>{if(ascS.phase==='summit')ascFinish(false)}
hudActions.ascUp=()=>ascGo()
hudActions.ascGift=arg=>ascPick(arg)
hudActions.ascDown=()=>{if(ascS.phase==='rest'&&!ascS.start)ascFinish(true)}
hudGrace.asc=400
window.addEventListener('keydown',e=>{
 if(!modal.open||hudUi.mode!=='asc'||e.repeat||performance.now()-hudUi.openedAt<300)return
 const k=e.key.toLowerCase()
 if(ascS.phase==='summit'){if(k==='b')hudActions.ascBank();else if(k==='a')ascGo()}
 else if(ascS.phase==='rest'){
  if(k>='1'&&k<='4')ascPick(+k-1)
  else if(k==='d')hudActions.ascDown()
 }
},true)

// ---------- banking, records ----------
gameOn('bank',(r,won)=>{
 if(!ascOnNow())return
 const P=ascS.purse,kept=ascPurseKept(),h=account.heroes[chosen]
 account.jade+=kept.jade;account.fame+=kept.fame;gainHeroXp(chosen,kept.xp)
 r.jade+=kept.jade;r.fame+=kept.fame;r.xp+=kept.xp
 r.levelAfter=h.level;r.capped=h.level>=levelCap(h)
 if(rankIndex()>ascS.rank0)r.rankUp=true
 if(ascS.open0)r.trialsOpened=stages.filter((_,i)=>!ascS.open0[i]&&stageUnlocked(i))
 const rec=ascRec(),n=ascS.cleared,oldBest=rec.best[stage]||0,oldHero=rec.hero[chosen]||0
 rec.climbs++;rec.floors+=n
 rec.best[stage]=Math.max(oldBest,n);rec.hero[chosen]=Math.max(oldHero,n)
 r.ascent={floor:n,fell:!ascS.descended,at:ascS.n,purse:{jade:Math.floor(P.jade),fame:Math.floor(P.fame),xp:Math.floor(P.xp)},
  kept,record:n>oldBest,heroRecord:n>oldHero}
})

// ---------- HUD ----------
function ascHudClock(){
 if(!ascLive())return null
 const c=ascS.clock,ph=ascS.phase,n=ascS.n
 if(!ascS.on){c.timer=clock(time);c.wave='MASTER DEFEATED';c.progress=1;c.final=false;return c}
 if(ph==='wave'){c.timer=clock(Math.max(0,ascWave-ascS.t));c.wave='FLOOR '+n+' · ASCENT';c.progress=ascS.t/ascWave;c.final=false}
 else if(ph==='guardian'){c.timer=clock(time);c.wave='FLOOR '+n+' · GUARDIAN';c.progress=1;c.final=true}
 else{c.timer=clock(time);c.wave='FLOOR '+ascS.cleared+' CLEARED';c.progress=1;c.final=false}
 return c
}
hudExt.chips.push(()=>{
 if(!ascOnNow())return ''
 const ph=ascS.phase,n=ascS.n
 let left=''
 if(ph==='guardian'&&ascS.guards.length){let k=0;for(const e of ascS.guards)if(!e.dead)k++;left=' '+k+' left'}
 // The HUD clock (ascHudClock) already shows the floor and its time: the chip adds only what it does not say.
 const P=ascS.purse
 return (left?'<span class="hud-chip asc-chip" style="--c:#ffd27a"><b>登</b>Guardians ·'+left+'</span>':'')+
  '<span class="hud-chip asc-chip" style="--c:#9fe0c0">◆ '+ascNum(P.jade)+' · ✦ '+ascNum(P.fame)+'</span>'
})
hudExt.pause.push(()=>{
 if(!ascOnNow())return ''
 const k=ascPurseKept()
 return '<h3>Ascent · floor '+ascS.n+'</h3><p class="asc-line risk">Ending the run here counts as a fall: you keep the trial and ◆ '+
  ascNum(k.jade)+' · ✦ '+ascNum(k.fame)+' · '+ascNum(k.xp)+' experience of the purse. Descend at a rest to keep all of it.</p>'
})
hudExt.results.push(r=>{
 const a=r&&r.ascent
 if(!a)return ''
 const pl=x=>'◆ '+ascNum(x.jade)+' · ✦ '+ascNum(x.fame)+' · '+ascNum(x.xp)+' XP'
 return '<h3>Ascent</h3><div class="asc-res"><p><b>'+(a.fell?'Fell on floor '+a.at+' · '+a.floor+' cleared':'Descended after floor '+a.floor)+'</b></p>'+
  '<p>Purse earned: '+pl(a.purse)+'</p><p>Purse kept'+(a.fell?' (fall)':'')+': '+pl(a.kept)+'</p>'+
  (a.record&&a.floor?'<p class="asc-rec">New record for '+stages[r.stage]+': floor '+a.floor+'</p>':'')+
  (!a.record&&a.heroRecord&&a.floor?'<p class="asc-rec">New best for '+heroes[r.hero].name+': floor '+a.floor+'</p>':'')+'</div>'
})

// ---------- lobby ----------
hallExt.court.push(()=>ascOpen()?hallBtn('<b>登</b> Ascent · '+(ascBest()?'best floor '+ascBest():'no climb yet'),'ascInfo','','chip'):
 hallBtn('<b>登</b> Ascent: reach Summit Seeker','ascInfo','','chip'))
hallExt.hero.push(i=>{
 const b=ascRec().hero[i]||0
 return b?'<h3>Ascent</h3><p>Best Ascent: floor '+b+'</p>':''
})
hallExt.records.push(()=>{
 const r=ascRec()
 if(!ascOpen()&&!r.climbs)return '<h3>Ascent</h3><p>Opens at the rank Summit Seeker (10,000 Renown).</p>'
 const trials=stages.map((s,i)=>'<li><span>'+s+'</span><b>'+(r.best[i]?'floor '+r.best[i]:'—')+'</b></li>').join('')
 const hs=heroes.map((h,i)=>r.hero[i]?'<li><span>'+h.name+'</span><b>floor '+r.hero[i]+'</b></li>':'').join('')
 return '<h3>Ascent</h3><p>'+r.climbs+' climb'+(r.climbs===1?'':'s')+' · '+r.floors+' floors cleared</p>'+
  '<ul class="asc-recs">'+trials+'</ul>'+(hs?'<h4>Best floor per wanderer</h4><ul class="asc-recs">'+hs+'</ul>':'')
})
hallActs.ascInfo=()=>{
 const open=ascOpen()
 hallDialog('Endless mode','The Ascent',
  '<p>'+(open?'When a trial’s master falls you may bank the trial, or ascend.':'Reach the rank Summit Seeker (10,000 Renown) to open it.')+'</p>'+
  '<p>Each floor is a 50 s wave and a guardian: Gate Wardens, a Duel of Echoes, or the echo of a master. Foes grow stronger every floor.</p>'+
  '<p>Every floor cleared adds a share of the trial’s reward to a purse. Descend at a rest and keep it all; fall, and you keep the trial and half the purse. Items, shards and stones found are always kept.</p>'+
  '<p>Best for '+stages[stage]+': '+(ascBest()?'floor '+ascBest():'none yet')+'</p>',[['Close',null,'primary']])
}
