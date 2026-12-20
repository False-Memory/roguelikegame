// The run: state machine, input, enemies, events, drops, banking and the arena canvas.
// Weapons live in arts.js, figures in figures.js, every DOM panel in hud.js / hall.js.
const runLength=180
const keys=new Set()
// hero: Image of the chosen wanderer, foe: Image of the bandit figure, rivals: Images per hero index,
// tints: pre-tinted offscreen canvases keyed by look (no per-unit canvas filters while drawing).
const sprites={hero:null,foe:null,rivals:[],figs:[],tints:{}}
let chosen=0,stage=0,peril=0,state='ready',time=0,kills=0
let p=null,foes=[],drops=[],effects=[],hazards=[],boss=null,run=null,diff={hp:1,dmg:1},stick=null
// The trial's modifiers (data.js stageMods), fixed at start().
let runMod=stageMods[0]

// ---------- wave-8 hooks (W8-SPEC.md): event bus, run tuning, slots ----------
// gameOn(name, fn) → unsubscribe function. A listener stays for good (across runs).
// gameEmit(name, a, b, c, d) never allocates and never throws: lists are replaced, not changed, on (un)subscribe,
// and a listener that throws is logged once and skipped, so it cannot break the run.
const gameBus={}
const gameBad=new WeakSet()
function gameOn(name,fn){
 if(typeof fn!=='function')return ()=>{}
 gameBus[name]=(gameBus[name]||[]).concat(fn)
 return ()=>{const l=gameBus[name];if(l)gameBus[name]=l.filter(f=>f!==fn)}
}
function gameEmit(name,a,b,c,d){
 const l=gameBus[name]
 if(!l)return
 for(let i=0;i<l.length;i++){
  try{l[i](a,b,c,d)}
  catch(err){if(!gameBad.has(l[i])){gameBad.add(l[i]);console.error('gameEmit: a "'+name+'" listener failed',err)}}
 }
}
// Run tuning: multipliers (1 = unchanged) that features write in 'prestart' or during the run and the game reads
// where each is used. Reset to 1 just before 'prestart' and whenever the lobby is shown.
const runTune={foeHp:1,foeSpeed:1,foeDmg:1,bossHp:1,bossDmg:1,spawn:1,elites:1,storm:1,
 heroDmg:1,heroSpeed:1,heal:1,qi:1,loot:1,jade:1,fame:1,heroXp:1}
function runTuneReset(){for(const k in runTune)runTune[k]=1}
// terrain.js sets runSolids(dt): called every tick after the hero and the foes moved, before hazards and weapons.
let runSolids=null
// ascent.js sets runWinGate(boss): called when the master falls. Returning true keeps the run going: the win is
// kept (run.won), boss becomes null and the gate decides when the next master comes (run.bossAt).
let runWinGate=null
// A slot that throws is switched off for good instead of freezing the run.
function runSlot(name,fn,a){
 try{return fn(a)}catch(err){
  console.error(name+' failed and was switched off',err)
  if(name==='runSolids')runSolids=null;else runWinGate=null
 }
}

const runFoeCap=220      // hard cap on live enemies, events included
const runSpawnCap=160    // the ambient spawner stops here, leaving room for event surges
const runDropCap=380
const runEffectCap=420

// ---------- small shared helpers ----------
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function clock(t){return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')}
function tier(){return 1+stage*2+peril}
function jadeReward(){
 if(!run||!p)return 0
 // run.sealed (ascent.js): the trial was sealed when the Ascent began; its reward reads the sealed numbers, and once
 // the climb starts it is the figure frozen then (run.sealed.reward), so Jade-find won on the climb does not raise it.
 if(run.sealed&&Number.isFinite(run.sealed.reward))return run.sealed.reward
 return Math.floor((run.sealed?run.sealed.jade:run.jade)*(1+stage*.25+peril*.15)*(1+p.jadeFind)*(p.uniques.has('toad')?1.4:1)*(run.elder?1.1:1)*runTune.jade)
}
function circle(x,y,r,color,width=0){
 c.beginPath();c.arc(x,y,Math.max(0,r),0,Math.PI*2)
 if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}else{c.fillStyle=color;c.fill()}
}

// ---------- state machine ----------
function runFresh(){
 return {jade:0,elites:0,events:0,hits:0,dmg:{},event:null,
  loot:{items:[],stones:0,shards:heroes.map(()=>0),pages:{}},
  // private
  spawnIn:0,nextElite:45,nextStorm:25,queue:[],slots:evTimeline(),seen:new Set(),ev:null,calm:0,
  shake:0,hurtT:0,banked:false,dragonT:0,gust:null,nextGust:20,
  // bossAt: when the master arrives · won: the master already fell and runWinGate kept the run going
  bossAt:runLength,won:false,
  // balance: damage-total samples once a second (runDps30) · mercy bun / rooted storm memory
  dpsRing:new Float64Array(32),dpsN:0,dpsAt:0,mercyT:-99,stormX:1e9,stormY:1e9,stormT:-99}
}
function runClear(){
 time=kills=0;boss=stick=null
 foes=[];drops=[];effects=[];hazards=[];keys.clear()
 run=runFresh()
}
// The 2D court (land.js makeCourt) for a trial. Trials 3-5 use land.js's own courts (landLook); if one is missing they
// borrow the nearest older court (water → Bamboo Court, snow → Moon Shrine, desert → Ember Pass).
function runCourtFor(s){
 return s<3?s:(typeof landLook!=='undefined'&&landLook[s]?s:[0,2,1][s-3]??0)
}
function ready(){
 runClear()
 if(!sprites.foe)sprites.foe=sprite(fighter(true))
 p=buildHero(chosen)
 state='ready'
 runTuneReset()
 hudReset();hallShow()
}
// ---------- difficulty curve (W8 balance, W8-SYSTEMS A) ----------
// Tribulation n: foe health ×1.40^n, damage ×1.22^n (T10: ×28.9 / ×7.30).
function runPerilHp(n){return Math.pow(1.4,n||0)}
function runPerilDmg(n){return Math.pow(1.22,n||0)}
// Soft opening: contact damage of a foe spawned at time t is ×0.5 at 0:00 rising to ×1 at 1:30.
function runRamp(){return .5+.5*Math.min(1,time/90)}
function runDmgTotal(){let s=0;for(const k in run.dmg)s+=run.dmg[k];return s}
// Hero damage per second over the last 30 s (ring of whole-second samples, filled in tick()).
function runDps30(){
 const r=run.dpsRing,n=run.dpsN
 if(!r||n<2)return time>0?runDmgTotal()/time:0
 const span=Math.min(30,n-1)
 return (r[(n-1)%32]-r[(n-1-span)%32])/span
}
// Master health: T = 2300 × trial × 1.5^n × hero's enemyHp, raised to 14 × D30 but at most T × min(2, 1.5+0.05n).
// (Design said 12 × D30; bots showed T10 masters falling in under 20 s. The low cap keeps T0 kind to fresh heroes.)
function runMasterHp(){
 const n=peril||0,T=runKinds.master.hp*runMod.hp*Math.pow(1.5,n)*(p.enemyHp||1)
 return Math.max(T,Math.min(14*runDps30(),T*Math.min(2,1.5+.05*n)))*runTune.bossHp
}
function start(){
 if(state!=='ready'||!isUnlocked(chosen))return
 runClear()
 p=buildHero(chosen)
 // 'prestart': features set runTune and may change the fresh hero (p) and run here, before anything reads them.
 runTuneReset()
 gameEmit('prestart')
 run.nextElite/=runTune.elites;run.nextStorm/=runTune.storm
 Object.assign(p,{inv:0,dash:0,cool:0,charges:p.dashCharges,xp:0,level:1,goal:5,moving:false,
  ward:p.wardCd>0,wardT:p.wardCd,regenAcc:0,dashInvAt:-9})
 runMod=stageMods[stage]||stageMods[0]
 // Sect Elder (realms[6]): +10% Jade from every run, fixed for the run at its start.
 run.elder=rankIndex()>=6
 diff={hp:runMod.hp*runPerilHp(peril)*(p.enemyHp||1),dmg:runMod.dmg*runPerilDmg(peril)}
 makeCourt(runCourtFor(stage));resize()
 sprites.hero=sprite(avatar(chosen))
 artInit(p)
 for(let i=0;i<p.startLevel;i++)runLevelUp()
 for(const a of [-.48,0,.48]){spawn('bandit',{angle:a,near:true});spawn('bandit',{angle:Math.PI+a,near:true})}
 state='running'
 hallHide();hudStart()
 const touch=window.matchMedia?.('(pointer: coarse)').matches
 announce(touch?'Drag anywhere to move  ·  tap 风 to dash':'Move · WASD or drag    /    Wind Step · Space')
 gameEmit('start')
}
function pauseGame(){
 if(state!=='running')return
 state='paused';keys.clear();stick=null
 hudPause()
 gameEmit('pause')
}
function resume(){
 if(state!=='paused'&&state!=='choosing')return
 const from=state
 state='running'
 hudClose()
 gameEmit('resume',from)
}
// Choices (level-ups, chests, blessings) queue up and open one at a time, only while running.
function runQueue(opts){run.queue.push(opts)}
function runNextChoice(){
 while(state==='running'&&run.queue.length){
  const opts=run.queue.shift()
  if(typeof hudTryAutoChoice==='function'&&hudTryAutoChoice(opts))continue
  state='choosing';keys.clear();stick=null
  hudChoices(opts)
  gameEmit('choice',opts)
  return
 }
}
function runLevelUp(){
 p.level++;p.goal+=5
 heal(5)
 runQueue({title:'Choose an art',kicker:'LEVEL '+p.level+' · THIS RUN ONLY'})
 gameEmit('levelup',p.level)
}

// ---------- input ----------
const runMoveKeys=['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']
window.addEventListener('keydown',e=>{
 if(state!=='running'||modal.open)return
 const k=e.key.toLowerCase()
 if(runMoveKeys.includes(k)){e.preventDefault();if(!e.repeat)keys.delete(k);keys.add(k)}
 else if(k===' '){e.preventDefault();if(!e.repeat)dash()}
 else if(k==='escape'||k==='p'){e.preventDefault();pauseGame()}
})
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
function runOnUnfocus(){
 keys.clear();stick=null
 if(typeof hudPrefs!=='object'||hudPrefs.pauseOnUnfocus!==false)pauseGame()
}
window.addEventListener('blur',runOnUnfocus)
document.addEventListener('visibilitychange',()=>{if(document.hidden)runOnUnfocus()})
// A drag anywhere on the canvas is a virtual joystick (runs only; the lobby never starts a run).
canvas.addEventListener('pointerdown',e=>{
 if(state!=='running'||stick||modal.open)return
 canvas.setPointerCapture(e.pointerId)
 stick={id:e.pointerId,x:e.offsetX/scale,y:e.offsetY/scale,dx:0,dy:0}
})
canvas.addEventListener('pointermove',e=>{
 if(stick&&stick.id===e.pointerId){stick.dx=e.offsetX/scale-stick.x;stick.dy=e.offsetY/scale-stick.y}
})
canvas.addEventListener('lostpointercapture',e=>{if(stick&&stick.id===e.pointerId)stick=null})

// ---------- enemies ----------
// hp grows ×(1+time/170) except for fixed kinds; speed grows by growth per second survived.
// dmg = contact damage, qi = qi orb value, jade = always pays one Jade, solid = pushes other foes.
const runKinds={
 bandit:{hp:13,r:18,speed:74,growth:.36,dmg:10,qi:1,ai:'chase',solid:true},
 scout:{hp:9,r:14,speed:166,growth:.32,dmg:10,qi:1,ai:'chase',solid:true},
 guard:{hp:45,r:24,speed:53,growth:.23,dmg:16,qi:3,ai:'chase',solid:true,jade:true},
 archer:{hp:11,r:16,speed:92,growth:.2,dmg:10,qi:1,ai:'archer',solid:true},
 rider:{hp:16,r:17,speed:340,growth:.3,dmg:12,qi:1,ai:'rider'},
 warden:{hp:60,r:26,speed:48,growth:.12,dmg:15,qi:3,ai:'warden',solid:true,jade:true},
 thief:{hp:220,r:18,speed:165,growth:0,dmg:0,qi:0,ai:'thief'},
 rival:{hp:380,r:24,speed:124,growth:0,dmg:18,qi:12,ai:'rival',solid:true,jade:true},
 master:{hp:2300,r:36,speed:106,growth:0,dmg:24,qi:0,ai:'master',solid:true,fixed:true,boss:true}
}
// One final boss per stage, each with its own special attack on top of the charge.
const runBosses=[
 {name:'Summit Master Qing',attack:'volley',every:5,look:'boss0',color:'#9be37a'},
 {name:'Ember Warlord Chiyan',attack:'quake',every:6,look:'boss1',color:'#ff8a4a'},
 {name:'Moonveil Abbess',attack:'blink',every:6.5,look:'boss2',color:'#9cdcff'},
 {name:'Lotus Tide Mistress Wan',attack:'whirl',every:6,look:'boss3',color:'#ff8fc8'},
 {name:'Frostbell Abbot Huiyan',attack:'cross',every:6.5,look:'boss4',color:'#a98bff'},
 {name:'Iron Banner Marshal Yan Tieshan',attack:'cavalry',every:7,enrage:.7,look:'boss5',color:'#40e8d0'}
]

function runPickKind(){
 const roll=Math.random(),m=runMod.mix
 return time>40&&roll<m[0]?'guard':time>(runMod.archerAt||65)&&roll<m[0]+m[1]?'archer':time>15&&roll>1-m[2]?'scout':'bandit'
}
// spawn(kind, {angle, near, spread, x, y, elite, ev}) → enemy, or null when the cap cannot make room.
// Without x/y the foe appears just outside the view along angle (near: inside the view edge).
// The fight's own view, in world units: where foes enter, how far they may stray, what a screen-wide item reaches.
// Fixed, so that every window size plays the same fight (the screen size W, H is only for drawing). 1280 x 720 is
// the size the recorded fights were played at.
const runViewW=1280,runViewH=720
function spawn(kind='',o={}){
 if(foes.length>=runFoeCap&&!runCull())return null
 kind=kind||runPickKind()
 const k=runKinds[kind],elite=!!o.elite
 let x=o.x,y=o.y
 if(x===undefined||y===undefined){
  const a=o.angle??Math.random()*Math.PI*2,dx=Math.cos(a),dy=Math.sin(a)
  const edge=Math.min(runViewW/2/Math.abs(dx),runViewH/2/Math.abs(dy))
  const d=o.near?edge*.75:edge+45+Math.random()*(o.spread||0)
  x=p.x+dx*d;y=p.y+dy*d
 }
 // Growth clock stops at runLength (past it, only runTune grows foes). Masters: runMasterHp().
 const g=Math.min(time,runLength)
 const hp=Math.max(1,Math.ceil(k.boss?runMasterHp():k.hp*(k.fixed?1:1+g/170)*diff.hp*(elite?8:1)*runTune.foeHp))
 const e={kind,elite,boss:!!k.boss,x,y,r:k.r*(elite?1.45:1),hp,max:hp,
  speed:(k.speed+g*k.growth)*(elite?.85:1)*runMod.speed*(k.boss?1:runTune.foeSpeed),
  hit:0,stun:0,slow:0,kx:0,ky:0,dead:false,fx:{},sepN:0,sepK:-1,
  dmg:k.dmg*(elite?1.5:1)*(k.boss?1:runRamp()),qi:k.qi,loot:elite?'elite':kind,ev:o.ev||null,cd:1.5+Math.random()*2,seed:Math.random()*9}
 foes.push(e)
 gameEmit('spawn',e)
 if(elite)gameEmit('elite',e)
 return e
}
// Removes the farthest ordinary foe (never bosses, elites or event units) to make room.
function runCull(){
 let worst=-1,far=0
 foes.forEach((e,i)=>{
  if(e.boss||e.elite||e.ev||e.dead)return
  const d=dist(e,p);if(d>far){far=d;worst=i}
 })
 if(worst<0)return false
 runVanish(foes[worst]);foes.splice(worst,1);runSep.cuts++;return true
}
function runMakeRoom(n){
 for(let over=foes.length+n-runFoeCap;over>0&&runCull();over--);
}
// Leaves the field without dying: no kill, no drops, ignored by every hp>0 check.
function runVanish(e){e.gone=e.dead=true;e.hp=0}

// Ambient spawns, elites, hazard storms and the boss arrival.
function runDirector(dt){
 if(time>=run.bossAt&&!boss)runSummonBoss()
 // An elite never arrives during an event warning, so the two announcements do not collide.
 if(!boss&&time>=run.nextElite&&run.ev?.phase!=='warn'){
  run.nextElite+=Math.max(24,40-peril*2)/runTune.elites
  if(spawn(time>90?'guard':'bandit',{elite:true}))announce('An elite foe appears')
 }
 if(time>=run.nextStorm)runStorm()
 if(runMod.gust)runGust(dt)
 if((run.spawnIn-=dt)<=0){
  run.spawnIn=Math.max(.16,.85-time*.0045)/(1+peril*.05)/(evMoon()?1.6:1)/runTune.spawn
  // The second spawn phases in between 0:45 and 1:45.
  if(foes.length<runSpawnCap){spawn();if(!boss&&time>45&&(time>=105||Math.random()<(time-45)/60))spawn()}
 }
}
function runSummonBoss(){
 if(run.ev)evFinish(run.ev,'boss')
 run.slots=[]
 const b=runBosses[stage]||runBosses[0]
 boss=spawn('master',{angle:0})
 if(!boss)return
 Object.assign(boss,{name:b.name,look:b.look,special:b,charge:3,cast:b.every*.6,wind:0})
 if(runLooks[b.look]?.fig!=null)runFig(runLooks[b.look].fig)
 run.nextStorm=time+1
 announce(b.name+' approaches')
 gameEmit('boss',boss)
}
// Returns mortar shell 3D position {x, y (world z), h (altitude), vx, vy, vh, u} for a 'storm' hazard.
// Parabolic gravity descent: crests near u=0.07 at peak height, then accelerates steeply down to (h.x, h.y, 0) at u=1.
const runStormP={},runStormP2={}
function runStormPos(h,out,uOverride){
 const u=uOverride!==undefined?uOverride:Math.max(0,Math.min(1,1-h.life/(h.max||1.35)))
 const inv=1-u,ox=h.ox||0,oy=h.oy||0,peak=h.peak||440
 const o=out||{}
 o.x=h.x+ox*inv;o.y=h.y+oy*inv
 o.h=Math.max(0,peak*inv*(1+1.15*u))
 o.vx=-ox;o.vy=-oy;o.vh=peak*(.15-2.3*u);o.u=u
 return o
}
// Each trial lays its storm out its own way (stageMods.storm.pattern); each strike drops as a falling mortar blast.
// spiral: around and on you · ring: around you, the centre is safe (one on you in the boss fight) ·
// line: a wall across your path, keep moving along it · rain: where you are heading, plus a scatter.
function runStorm(){
 const st=runMod.storm,look=st.look
 // +4% storm rate per tribulation, and ×0.7 interval in the last minute before the master (not in his fight).
 run.nextStorm=time+(boss?3:st.every/(1+.04*peril)*(time>=run.bossAt-60?.7:1))/runTune.storm
 gameEmit('storm')
 // Bias the volley's incoming angle into the upper hemisphere (-Z / +-X) so shells visibly arc across the view.
 // Derived deterministically from time and target coordinates so gameplay RNG order stays untouched.
 const vh=Math.sin(time*17.3+run.nextStorm*3.7)*43758.5453
 const volleyA=-Math.PI*.5+(vh-Math.floor(vh)-.5)*2.2
 let idx=0
 const at=(x,y)=>{
  const s1=Math.sin(x*.037+y*.051+idx*12.9898+time*7.13)*43758.5453,f1=s1-Math.floor(s1)
  const s2=Math.sin(x*.071-y*.029+idx*78.233+time*3.91)*43758.5453,f2=s2-Math.floor(s2)
  const s3=Math.sin(x*.019+y*.083+idx*41.17+time*5.47)*43758.5453,f3=s3-Math.floor(s3)
  idx++
  const a=volleyA+(f1-.5)*.32,drift=150+f2*90,peak=410+f3*85
  hazards.push({type:'storm',x,y,ox:Math.cos(a)*drift,oy:Math.sin(a)*drift,peak,life:1.35,max:1.35,r:st.r,look})
 }
 if(st.pattern==='ring'){
  const n=boss?Math.max(3,st.n-2):st.n
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2+time;at(p.x+Math.cos(a)*110,p.y+Math.sin(a)*110)}
  if(boss)at(p.x,p.y)
 }else if(st.pattern==='line'){
  const dx=p.dx??1,dy=p.dy??0,cx=p.x+dx*60,cy=p.y+dy*60
  for(let i=0;i<st.n;i++){const o=(i-(st.n-1)/2)*120;at(cx-dy*o,cy+dx*o)}
 }else if(st.pattern==='rain'){
  const lead=p.moving?p.speed*runTune.heroSpeed*.9:0
  at(p.x+(p.dx||0)*lead,p.y+(p.dy||0)*lead)
  for(let i=1,n=boss?8:st.n;i<n;i++){const a=Math.random()*Math.PI*2,r=60+Math.random()*240;at(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r)}
 }else{
  for(let i=0,n=boss?8:st.n;i<n;i++){const a=i*2.4+time,r=i===0?0:90+i*24;at(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r)}
 }
}

// Jade Gate twist: every 28 s from 20 s the desert wind pushes you along one direction for 5 s (not while dashing).
function runGust(dt){
 const g=run.gust
 if(g){
  if((g.t-=dt)<=0)run.gust=null
  else if(p.dash<=0){p.x+=g.dx*55*dt;p.y+=g.dy*55*dt}
  return
 }
 if(time<run.nextGust||run.ev?.phase==='warn')return
 run.nextGust=time+28
 const a=Math.random()*Math.PI*2
 run.gust={dx:Math.cos(a),dy:Math.sin(a),t:5}
 announce('The desert wind rises')
}
// Moves e toward (tx,ty) by speed*dt, without overshooting.
function runStep(e,tx,ty,speed,dt){
 const dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy)
 if(d<1e-3)return
 const s=Math.min(d,speed*dt)
 e.x+=dx/d*s;e.y+=dy/d*s
}
// Per-behaviour movement. pace folds in stun (0), slow (.65) and the Blood Moon frenzy.
const runAi={
 chase(e,d,dt,pace){runStep(e,p.x,p.y,e.speed*pace,dt)},
 archer(e,d,dt,pace){
  // Archers keep their distance and loose arrows.
  const dir=d>340?1:d<250?-.7:0
  e.x+=(p.x-e.x)/d*e.speed*dir*pace*dt;e.y+=(p.y-e.y)/d*e.speed*dir*pace*dt
  if(pace&&(e.cd-=dt)<=0&&d<560){
   e.cd=2.6
   e.arrowAt=time
   runShoot(e.x,e.y,Math.atan2(p.y-e.y,p.x-e.x),310,(e.elite?14:8)*runTune.foeDmg,'arrow')
  }
 },
 rider(e,d,dt,pace){
  e.x+=e.lane.dx*e.speed*pace*dt;e.y+=e.lane.dy*e.speed*pace*dt
  if((e.life-=dt)<=0)runVanish(e)
 },
 warden(e,d,dt,pace){
  const ring=e.ring
  if(!ring){runAi.chase(e,d,dt,pace);return}
  // Hold formation on the shrinking circle.
  runStep(e,ring.s.cx+Math.cos(ring.a)*ring.s.R,ring.s.cy+Math.sin(ring.a)*ring.s.R,Math.max(e.speed,130)*pace,dt)
 },
 thief(e,d,dt,pace){
  // Wind Step through the thief trips and staggers him, shaking loose bonus Jade and buying extra time.
  if(p.dash>0&&d<e.r+38&&!foeHas(e,'stun')&&time>=(e.tripCd||0)){
   foeAfflict(e,'stun',1.35);e.tripCd=time+3;e.scoot=0
   knock(e,p.x,p.y,45)
   burst(e,95,'#ffd27a');runShake(.12)
   float(e.x,e.y,'Tripped!','#ffe9a0')
   if((e.trips=(e.trips||0)+1)<=2)runDrop('jade',e.x,e.y,{value:5,spread:28})
   if(run.ev?.id==='thief'&&run.ev.phase==='active')run.ev.t=Math.min(run.ev.len,run.ev.t+1.5)
   return
  }
  if(!pace)return
  const away=Math.atan2(e.y-p.y,e.x-p.x)
  if((e.jukeT=(e.jukeT??2.4)-dt)<=0){e.juke=-(e.juke||1);e.jukeT=2+Math.random()*1.2}
  let dir,speed
  if(e.scoot>0){
   e.scoot-=dt
   dir=away+(e.juke||1)*1.15
   speed=240*pace
  }else if(d>380){
   // Far away: slow down and circle sideways while taunting so he stays within reach.
   dir=away+(e.juke||1)*1.35
   speed=42*pace
   if((e.tauntT=(e.tauntT??1.2)-dt)<=0){
    e.tauntT=3.4+Math.random()
    burst(e,64,'#ffd27a')
    float(e.x,e.y,pick(['Too slow!','Over here!','Catch me!']),'#ffd27a')
   }
  }else{
   // Close chase: curve sideways around the hero at 82% of hero speed so every hero can close in.
   dir=away+(e.juke||1)*.55+Math.sin(time*3+e.seed)*.35
   speed=Math.min(p.speed*runTune.heroSpeed*.82,e.speed)*pace
  }
  e.x+=Math.cos(dir)*speed*dt;e.y+=Math.sin(dir)*speed*dt
  if(Math.random()<dt*16)runFx({x:e.x+(Math.random()-.5)*22,y:e.y+10,spark:'#ffd27a',life:.55,max:.55})
  // Drop a breadcrumb trail of small Jade coins while sprinting so chasing his path pays off.
  if(speed>70&&d<620&&(e.trailN||0)<6&&(e.trailT=(e.trailT??1.4)-dt)<=0){
   e.trailT=1.9;e.trailN=(e.trailN||0)+1
   runDrop('jade',e.x,e.y,{value:2,spread:10})
  }
 },
 rival(e,d,dt,pace){
  const u=e.duel
  if(pace)u.t-=dt
  if(u.phase==='chase'){
   runStep(e,p.x,p.y,e.speed*pace,dt)
   if(u.t<=0&&d<480){u.phase='aim';u.t=.75;u.ax=(p.x-e.x)/d;u.ay=(p.y-e.y)/d}
  }else if(u.phase==='aim'){if(u.t<=0){u.phase='dash';u.t=.5}}
  else if(u.phase==='dash'){
   // A stun breaks the dash; slows (and the Blood Moon) scale it.
   if(!pace){u.phase='rest';u.t=.6;return}
   e.x+=u.ax*780*pace*dt;e.y+=u.ay*780*pace*dt
   if(Math.random()<dt*30)runFx({x:e.x,y:e.y,ghost:e.look,face:u.ax<0?-1:1,r:e.r,life:.3,max:.3})
   if(u.t<=0){u.phase='rest';u.t=.6}
  }else if(u.t<=0){u.phase='chase';u.t=2.2+Math.random()}
 },
 master(e,d,dt,pace){
  e.speed=(d>Math.min(runViewW,runViewH)*.47?p.speed*runTune.heroSpeed+85:106)*runMod.speed
  if(e.wind>0){runBossCast(e,dt);return}
  e.charge-=dt
  if(e.charge<=0){e.charge=3;e.vx=(p.x-e.x)/d;e.vy=(p.y-e.y)/d}
  if(e.charge>2.55&&e.vx!==undefined){e.x+=e.vx*520*pace*dt;e.y+=e.vy*520*pace*dt}
  else runStep(e,p.x,p.y,e.speed*pace,dt)
  if((e.cast-=dt)<=0&&e.charge<2.4&&e.charge>.8)runBossWind(e)
 }
}
// Boss specials: a telegraphed wind-up (the boss stands still), then the attack.
const runBossMoves={
 volley:{wind:.6,start(e){e.aim=Math.atan2(p.y-e.y,p.x-e.x)},
  fire(e){for(let i=-3;i<=3;i++)runShoot(e.x,e.y,e.aim+i*.15,300,12*runTune.bossDmg,'leaf')}},
 quake:{wind:.8,start(){},
  fire(e){runHazard({type:'quake',x:e.x,y:e.y,r:e.r,speed:360,max:560,dmg:18*runTune.bossDmg,done:false});runShake(.35)}},
 blink:{wind:.9,start(e){const a=Math.random()*Math.PI*2;e.to={x:p.x+Math.cos(a)*170,y:p.y+Math.sin(a)*170}},
  fire(e){
   runPuff(e);e.x=e.to.x;e.y=e.to.y;e.vx=undefined;runPuff(e)
   for(let i=0;i<12;i++)runShoot(e.x,e.y,i*Math.PI/6,230,10*runTune.bossDmg,'shard')
  }},
 // Mistress Wan: a whirlpool locks onto where you stood; it drags you in (always escapable on foot) and its core bites.
 whirl:{wind:1,start(e){e.to={x:p.x,y:p.y}},
  fire(e){
   runHazard({type:'whirl',x:e.to.x,y:e.to.y,r:150,core:46,life:2.4,max:2.4,pull:130,dmg:8*runTune.bossDmg,tick:0,color:e.special.color})
   runShake(.2);delete e.to
  }},
 // Abbot Huiyan: four frost fissures through you, then four more between them 0.7 s later.
 cross:{wind:1.1,start(e){e.aim=Math.atan2(p.y-e.y,p.x-e.x);e.org={x:e.x,y:e.y}},
  fire(e){
   const o=e.org||e,color=e.special.color,dmg=18*runTune.bossDmg
   hazards.push({type:'fissure',x:o.x,y:o.y,a:e.aim,n:4,len:620,w:30,delay:0,life:.3,max:.3,dmg,done:false,color},
    {type:'fissure',x:o.x,y:o.y,a:e.aim+Math.PI/4,n:4,len:620,w:30,delay:.7,wait:.7,life:.3,max:.3,dmg,done:false,color})
   runShake(.3);delete e.org
  }},
 // Marshal Yan: spectral riders charge down lanes across the field, one lane always through you.
 cavalry:{wind:1.3,start(e){
   const a=Math.atan2(p.y-e.y,p.x-e.x)+(Math.random()<.5?1:-1)*Math.PI/2
   const side=[-2,-1,1,2].sort(()=>Math.random()-.5).slice(0,peril>=3?3:2)
   e.lanes=evLanesAt(a,[0,...side]);e.drum=0
  },
  tick(e,k){if(e.drum<1&&k>=.5||e.drum<2&&k>=.85){e.drum++;runShake(.08)}},
  fire(e){
   const pack=4+Math.floor(peril/3),lanes=e.lanes||[]
   runMakeRoom(pack*lanes.length)
   for(const lane of lanes)for(let i=0;i<pack;i++){
    const back=i*36,side=(i%2?1:-1)*14
    const r=spawn('rider',{x:lane.x-lane.dx*back-lane.dy*side,y:lane.y-lane.dy*back+lane.dx*side,ev:'cavalry'})
    if(r){r.lane=lane;r.life=(lane.len+back)/r.speed+.5}
   }
   runShake(.25);delete e.lanes
  }}
}
function runBossWind(e){
 const move=runBossMoves[e.special.attack]
 e.wind=move.wind;e.windMax=move.wind;move.start(e)
 gameEmit('cast',e)
}
function runBossCast(e,dt){
 const move=runBossMoves[e.special.attack]
 if((e.wind-=dt)>0){move.tick?.(e,1-e.wind/e.windMax);return}
 move.fire(e)
 // An enraged master (below half health) casts more often.
 e.cast=e.special.every*(e.special.enrage&&e.hp<e.max*.5?e.special.enrage:1)
}

function runMoveFoes(dt){
 const far=Math.hypot(runViewW,runViewH)*.8+160,frenzy=evMoon()?1.2:1
 runSepStart()
 for(const e of foes){
  if(e.dead)continue
  const d=dist(e,p)||.01
  if(d>far&&!e.boss&&!e.elite&&!e.ev){runVanish(e);continue}
  e.hit-=dt
  // Bosses ignore stun and knockback and shake off slows twice as fast.
  if(e.boss)e.kx=e.ky=0
  foeStatusTick(e,dt)
  const pace=foeHas(e,'stun')?0:(foeHas(e,'slow')?.65:1)*(e.boss?1:frenzy)
  runAi[runKinds[e.kind].ai](e,d,dt,pace)
  if(e.kx||e.ky){
   e.x+=e.kx*dt;e.y+=e.ky*dt
   const f=Math.exp(-10*dt);e.kx*=f;e.ky*=f
   if(Math.abs(e.kx)+Math.abs(e.ky)<4)e.kx=e.ky=0
  }
  if(runKinds[e.kind].solid)runSeparate(e)
  const touch=e.duel?.phase==='dash'?26:e.dmg
  if(touch&&!foeHas(e,'stun')&&dist(e,p)<e.r+14)hurt(touch*(e.boss?runTune.bossDmg:runTune.foeDmg))
 }
 runSep.on=false
}
// Solid foes push apart pairwise (each pair once: only against foes earlier in the list).
// runSeparateAll is the plain scan over every earlier foe. runSeparate does the same through a grid of the solid foes
// already moved this sub-step (runMoveFoes): it tests only the foes in the cells around e, in list order, so every
// pair that can touch is tested in the same order with the same arithmetic and the result is identical. Whenever
// that guarantee could break (a cull spliced the list, e was pushed further than the margin, a huge query) it
// falls back to the plain scan, exactly.
function runSeparateAll(e){
 for(const o of foes){
  if(o===e)break
  runSepPair(e,o)
 }
}
function runSepPair(e,o){
 if(o.dead||!runKinds[o.kind].solid)return
 const gap=e.r+o.r,ax=e.x-o.x,ay=e.y-o.y
 if(Math.abs(ax)>=gap||Math.abs(ay)>=gap)return
 const len=Math.hypot(ax,ay)||1
 if(len<gap){
  const force=(gap-len)*.3/len
  e.x+=ax*force;e.y+=ay*force;o.x-=ax*force;o.y-=ay*force
  if(runSep.on&&o.sepN>=runSep.base){const k=runSepKey(o.x,o.y);if(k!==o.sepK)runSepMove(o,k)}
 }
}
// The grid: one linked list of slots per cell, in typed arrays (slot = insertion order this sub-step), so nothing is
// allocated per sub-step. It wraps around every 64 cells (a 3072-unit square): far foes may share a cell, which only
// adds candidates that the exact test then rejects. A query spans fewer than 64 cells, so no cell is visited twice.
const runSepCell=48,runSepMargin=12,runSepCap=1024
const runSep={on:false,n:0,base:0,count:0,maxR:0,cuts:0,cut0:0,head:new Int32Array(4096).fill(-1),
 next:new Int32Array(runSepCap),items:new Array(runSepCap).fill(null),near:new Int32Array(runSepCap)}
function runSepKey(x,y){return (Math.floor(x/runSepCell)&63)*64+(Math.floor(y/runSepCell)&63)}
function runSepPut(i,k){const S=runSep;S.next[i]=S.head[k];S.head[k]=i;S.items[i].sepK=k}
// A pushed foe that crossed into another cell is unlinked from the old cell and linked into the new one.
function runSepMove(o,k){
 const S=runSep,i=o.sepN-S.base
 let j=S.head[o.sepK]
 if(j===i)S.head[o.sepK]=S.next[i]
 else{while(j>=0&&S.next[j]!==i)j=S.next[j];if(j>=0)S.next[j]=S.next[i]}
 runSepPut(i,k)
}
function runSepStart(){
 const S=runSep
 S.head.fill(-1)
 for(let i=0;i<S.count;i++)S.items[i]=null
 S.on=true;S.base=S.n+1;S.count=0;S.maxR=0;S.cut0=S.cuts
}
function runSeparate(e){
 const S=runSep
 if(!S.on||S.cuts!==S.cut0||S.count>=runSepCap){S.on=false;runSeparateAll(e);return}
 const R=e.r+S.maxR+runSepMargin,x0=e.x,y0=e.y
 const cx0=Math.floor((x0-R)/runSepCell),cx1=Math.floor((x0+R)/runSepCell)
 const cy0=Math.floor((y0-R)/runSepCell),cy1=Math.floor((y0+R)/runSepCell)
 if(!(cx1-cx0<63&&cy1-cy0<63)){S.on=false;runSeparateAll(e);return}
 // Candidates: the foes of the cells around e that are within reach of e's square (only a candidate moves while e
 // is pushed, and e stays within the margin), sorted back into list order (slot order = list order).
 const near=S.near,reach=e.r+runSepMargin+1
 let nn=0
 for(let cx=cx0;cx<=cx1;cx++)for(let cy=cy0;cy<=cy1;cy++){
  for(let i=S.head[(cx&63)*64+(cy&63)];i>=0;i=S.next[i]){
   const o=S.items[i]
   if(Math.abs(o.x-x0)>=reach+o.r||Math.abs(o.y-y0)>=reach+o.r)continue
   let j=nn++
   while(j>0&&near[j-1]>i){near[j]=near[j-1];j--}
   near[j]=i
  }
 }
 for(let k=0;k<nn;k++){
  const o=S.items[near[k]]
  runSepPair(e,o)
  if(Math.abs(e.x-x0)>runSepMargin||Math.abs(e.y-y0)>runSepMargin){
   // e was pushed out of the searched square: the earlier foes after o by the plain scan.
   const last=o.sepN
   for(const q of foes){
    if(q===e)break
    if(!(q.sepN>=S.base&&q.sepN<=last))runSepPair(e,q)
   }
   break
  }
 }
 if(e.r>S.maxR)S.maxR=e.r
 e.sepN=++S.n
 const i=S.count++
 S.items[i]=e
 runSepPut(i,runSepKey(e.x,e.y))
}

// ---------- hazards: storms, quake rings and enemy missiles ----------
function runShoot(x,y,a,speed,dmg,look){
 runHazard({type:'missile',look,x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,life:2.4,dmg})
}
// Adds a hazard that is dangerous at once (a missile loosed, a quake ring, a whirlpool) and says so ('hazard').
// Storms and delayed fissures are pushed quietly and emit 'hazard' when they burst / crack.
function runHazard(h){hazards.push(h);gameEmit('hazard',h.type,h)}
// A storm burst on the hero: at least 12% (T0) to 22% (T10) of max health before armour, never less than 15.
// It ignores the grace of an ordinary hit (not dash i-frames, a ward, a revive or another storm), and a burst within
// 80 units of where the previous one caught the hero, less than 20 s ago, deals double (rooted).
function runStormHit(h){
 if(p.inv>0&&time+p.inv<=(p.hitInv??-9)+1e-4&&time-(p.dashInvAt??-9)>=.32)p.inv=0
 if(p.inv>0)return
 if(typeof ax2CatchStorm==='function'&&ax2CatchStorm(h))return
 const rooted=Math.hypot(p.x-run.stormX,p.y-run.stormY)<80&&time-run.stormT<20
 run.stormX=p.x;run.stormY=p.y;run.stormT=time
 hurt(Math.max(15,(.12+.01*peril)*p.max/diff.dmg)*(rooted?2:1)*runTune.foeDmg)
 p.hitInv=-9
}
const runHazardKinds={
 storm(h,dt){
  const prevLife=h.life
  h.life-=dt
  if(typeof ax2InterceptMortar==='function'&&ax2InterceptMortar(h,prevLife))return false
  if(h.life>0)return true
  runStormBurst(h)
  gameEmit('hazard','storm',h)
  if(dist(h,p)<h.r)runStormHit(h)
  return false
 },
 quake(h,dt){
  h.r+=h.speed*dt
  // The fire ring hurts once as its front passes you; a dash slips through it.
  if(!h.done&&Math.abs(dist(h,p)-h.r)<18&&p.inv<=0){h.done=true;hurt(h.dmg)}
  return h.r<h.max
 },
 missile(h,dt){
  h.x+=h.vx*dt;h.y+=h.vy*dt;h.life-=dt
  if(dist(h,p)<16){hurt(h.dmg);return false}
  return h.life>0
 },
 // Pulls you toward the centre, faster near the core (52 u/s at the rim, 130 near the core); a dash ignores it.
 whirl(h,dt){
  h.life-=dt
  const dx=h.x-p.x,dy=h.y-p.y,d=Math.hypot(dx,dy)
  if(d<h.r&&d>.5&&p.dash<=0){
   const s=Math.min(d,h.pull*dt*(.4+.6*(1-d/h.r)))
   p.x+=dx/d*s;p.y+=dy/d*s
  }
  if(d<h.core&&(h.tick-=dt)<=0){hurt(h.dmg);h.tick=.5}
  return h.life>0
 },
 // n frost cracks from (x,y); waits `delay`, then hurts once for `life` seconds along any of them.
 fissure(h,dt){
  if(h.delay>0){h.delay-=dt;return true}
  if(!h.done&&p.inv<=0){
   const dx=p.x-h.x,dy=p.y-h.y
   for(let j=0;j<h.n;j++){
    const a=h.a+j*Math.PI*2/h.n,ca=Math.cos(a),sa=Math.sin(a),t=dx*ca+dy*sa
    if(t>0&&t<h.len&&Math.abs(dy*ca-dx*sa)<h.w+10){h.done=true;hurt(h.dmg);break}
   }
  }
  if(!h.hit){h.hit=true;runShake(.12);gameEmit('hazard','fissure',h)}
  return (h.life-=dt)>0
 }
}
// The storm's burst in the trial's flavour: fire mortar, water bomb, icefall or arrow volley.
function runStormBurst(h){
 const look=h.look
 if(look==='spout'){
  runFx({x:h.x,y:h.y,r:h.r,color:'#dff4ff',life:.42,max:.42,mortar:'spout'})
  for(let i=0;i<6;i++){const a=i*1.05+Math.random()*.5,r=h.r*(.3+Math.random()*.6);runFx({x:h.x+Math.cos(a)*r,y:h.y+Math.sin(a)*r,spark:'#bfe8ff',life:.5,max:.5})}
 }else if(look==='ice'){
  runFx({x:h.x,y:h.y,r:h.r,color:'#eef6ff',life:.42,max:.42,mortar:'ice'})
  for(let i=0;i<5;i++){const a=Math.random()*Math.PI*2,r=Math.random()*h.r*.8;runFx({x:h.x+Math.cos(a)*r,y:h.y+Math.sin(a)*r,spark:'#ffffff',life:.45,max:.45})}
 }else if(look==='arrows'){
  runFx({x:h.x,y:h.y,r:h.r,color:'#d8b880',life:.42,max:.42,mortar:'arrows'})
  for(let i=0;i<8;i++){const a=Math.random()*Math.PI*2,r=Math.random()*h.r*.85;runFx({x:h.x+Math.cos(a)*r,y:h.y+Math.sin(a)*r,spark:'#5a4630',life:.6,max:.6})}
 }else{
  runFx({x:h.x,y:h.y,r:h.r,color:'#ff784e',life:.42,max:.42,mortar:'fire'})
  for(let i=0;i<5;i++){const a=i*1.2566+h.x*.03,r=h.r*(.35+(i%3)*.2);runFx({x:h.x+Math.cos(a)*r,y:h.y+Math.sin(a)*r,spark:'#ffae4a',life:.45,max:.45})}
 }
}
function runHazards(dt){
 hazards=hazards.filter(h=>runHazardKinds[h.type](h,dt))
}

// ---------- the player ----------
function runPlayer(dt){
 let dx=0,dy=0
 // Iterate held keys in press order so opposing keys (A+D / W+S) favor the most recently pressed one.
 for(const k of keys){
  if(k==='a'||k==='arrowleft')dx=-1
  else if(k==='d'||k==='arrowright')dx=1
  else if(k==='w'||k==='arrowup')dy=-1
  else if(k==='s'||k==='arrowdown')dy=1
 }
 if(stick&&Math.hypot(stick.dx,stick.dy)>6){dx=stick.dx;dy=stick.dy}
 if(typeof autoDodgeSteer==='function'){
  const ad=autoDodgeSteer(dx,dy,dt)
  if(ad){dx=ad.dx;dy=ad.dy}
 }
 const mag=Math.hypot(dx,dy)
 if(mag&&p.dash<=0){p.dx=dx/mag;p.dy=dy/mag;if(dx)p.face=Math.sign(dx)}
 p.moving=mag>0
 const step=dt*(p.dash>0?820:mag?p.speed*runTune.heroSpeed:0)
 p.x+=step*p.dx;p.y+=step*p.dy
 p.inv-=dt;p.dash-=dt
 runRecharge(dt)
 if(p.regen>0){
  p.regenAcc+=p.regen*dt
  if(p.regenAcc>=1){const n=Math.floor(p.regenAcc);p.regenAcc-=n;heal(n)}
 }
 if(p.wardCd>0&&!p.ward&&(p.wardT-=dt)<=0)p.ward=true
}
// Wind Step charges refill one at a time; p.cool is the time left on the charge being refilled.
function runRecharge(dt){
 if(p.charges>=p.dashCharges){p.cool=0;return}
 if((p.cool-=dt)<=0){p.charges++;p.cool=p.charges<p.dashCharges?p.cool+p.dashCd:0}
}
function dash(){
 if(state!=='running'||!(p.charges>0))return
 if(p.charges>=p.dashCharges)p.cool=p.dashCd
 p.charges--
 p.dash=.17
 // Dash i-frames (0.32s) never chain: a new window needs 0.4s (the cooldown floor) since the last one,
 // whatever refilled the charge (extra charges, Ghost Step refunds), so spamming always leaves gaps.
 // The window is only stamped when it actually grants i-frames (not while a ward's immunity is longer),
 // so a dash under other immunity cannot lock out the next dash's window.
 if(p.inv<.32&&time-(p.dashInvAt??-9)>=.4-1e-6){p.inv=.32;p.dashInvAt=time}
 artOnDash()
 if(p.uniques.has('cloud')){
  burst(p,150,'#bfe4ff')
  for(const e of foesWithin(p,150))hit(e,p.damage*1.5,{proc:false,src:'gear'})
 }
 gameEmit('dash')
}
function hurt(n){
 if(p.inv>0||!(n>0))return
 if(p.ward){p.ward=false;p.wardT=p.wardCd;p.inv=.4;burst(p,70,'#9fe7ff');gameEmit('ward');return}
 n=Math.max(1,Math.round(n*diff.dmg*(1-Math.min(60,Math.max(0,p.armor))/100)))
 p.hp=Math.max(0,p.hp-n);p.inv=.62;p.hitInv=time+.62;run.hurtT=.3
 gameEmit('hurt',n)
 if(!p.hp&&p.lives>0){
  p.lives--;p.hp=Math.round(p.max*.5);p.inv=2
  announce('Second Wind!');burst(p,320,'#ffd27a');runShake(.4)
  for(const e of foesWithin(p,320))hit(e,p.damage*3,{proc:false,src:'revive'})
  gameEmit('revive')
 }
}
// 'heal' carries the health really gained (after runTune.heal and the cap); nothing is emitted at full health.
function heal(n){
 if(!(n>0)||!(p.hp>0))return   // a fallen hero is not healed back later in the same tick
 const before=p.hp
 p.hp=Math.min(p.max,p.hp+n*runTune.heal)
 if(p.hp>before)gameEmit('heal',p.hp-before)
}

// ---------- combat (shared with arts.js) ----------
// hit(e, n, {src, proc, crit, quiet}) → damage dealt. See the combat contract for the re-entrancy rule.
function hit(e,n,opts={}){
 if(!e||e.dead||!(e.hp>0)||!(n>0))return 0
 const crit=opts.crit??Math.random()<Math.min(.75,p.crit)
 const raw=n*p.dmgMul*(crit?p.critDmg:1)*(e.fx?.vuln||1),tune=runTune.heroDmg
 const dmg=Math.max(1,Math.round(raw*tune))
 const src=opts.src||'other'
 run.dmg[src]=(run.dmg[src]||0)+Math.min(dmg,e.hp)
 e.hp-=dmg;e.hit=.11
 if(!opts.quiet)runNumber(e,dmg,crit)
 if(opts.proc!==false){
  // Inscriptions work from the damage before runTune.heroDmg: their own hits pass through here and get it then.
  artOnHit(e,tune===1?dmg:Math.max(1,Math.round(raw)),crit,src)
  // Dragon Whisker Tassel: the 8th proc hit calls lightning, at most once every 1.5s.
  if(p.uniques.has('dragon')&&++run.hits>=8&&time>=(run.dragonT||0)){run.hits=0;run.dragonT=time+1.5;lightning(3,p.damage*1.2,'gear')}
 }
 gameEmit('hit',e,dmg,crit,src)
 if(e.hp<=0)kill(e,crit,src)
 return dmg
}
function kill(e,crit=false,src){
 if(!e||e.dead)return
 e.dead=true;e.hp=Math.min(0,e.hp);kills++
 if(kills%4===1||runKinds[e.kind].jade)run.jade++
 if(!e.boss){
  if(e.qi)runDrop('qi',e.x,e.y,{value:e.qi*(evMoon()?2:1)})
  runRollDrops(e)
  if(e.elite){run.elites++;run.jade+=6;burst(e,120,'#ffd27a')}
  // Mercy bun (Tribulation 0): under 40% health, a kill drops a bun, at most once every 20 s.
  if(!peril&&p.hp>0&&p.hp<p.max*.4&&time-run.mercyT>=20){run.mercyT=time;runDrop('bun',e.x,e.y)}
 }
 artOnKill(e,crit,src)
 if(p.uniques.has('ember')&&!e.boss&&Math.random()<.15){
  burst(e,80,'#ff8a4a')
  for(const o of foesWithin(e,80))hit(o,p.damage*.8,{proc:false,src:'gear'})
 }
 gameEmit('kill',e,crit,src)
 if(e.boss)gameEmit('bossdown',e)
}
// force ≈ how far the foe slides, in world units (over about a third of a second).
function knock(e,fromX,fromY,force){
 if(!e||e.boss||e.dead||!(force>0))return
 const dx=e.x-fromX,dy=e.y-fromY,d=Math.hypot(dx,dy)||1,v=force*10*(e.elite?.5:1)
 e.kx=Math.max(-3000,Math.min(3000,e.kx+dx/d*v));e.ky=Math.max(-3000,Math.min(3000,e.ky+dy/d*v))
}
function nearestFoe(pos,maxDist=Infinity){
 let best,bestD=maxDist
 for(const e of foes){
  if(!(e.hp>0)||e.dead)continue
  const d=dist(e,pos)
  if(d<=bestD){bestD=d;best=e}
 }
 return best
}
// A new array each call (callers keep it), built without a closure.
function foesWithin(pos,r){
 const out=[]
 for(let i=0;i<foes.length;i++){const e=foes[i];if(e.hp>0&&!e.dead&&dist(e,pos)-e.r<=r)out.push(e)}
 return out
}
function randomFoe(maxDist=520){
 let chosenFoe,seen=0
 for(const e of foes){
  if(!(e.hp>0)||e.dead||dist(e,p)>maxDist)continue
  if(Math.random()*++seen<1)chosenFoe=e
 }
 return chosenFoe
}
function lightning(n,dmg,src){
 const near=foes.filter(e=>e.hp>0&&!e.dead&&dist(e,p)<520)
 for(let i=0;i<n&&near.length;i++){
  const e=near.splice(Math.floor(Math.random()*near.length),1)[0]
  runFx({x:e.x,y:e.y,bolt:true,life:.25,max:.25})
  hit(e,dmg,{proc:false,src})
 }
}
function burst(pos,r,color){runFx({x:pos.x,y:pos.y,r,color,life:.4,max:.4})}
function float(x,y,text,color){runFx({x,y,text,color,life:1.3,max:1.3},true)}
function runNumber(e,n,crit){
 if(crit||effects.length<runEffectCap*.6)runFx({x:e.x+(Math.random()-.5)*16,y:e.y,damage:n,crit,life:.5,max:.5})
}
function runPuff(pos){runFx({x:pos.x,y:pos.y,puff:true,life:.6,max:.6},true)}
function runShake(n){run.shake=Math.max(run.shake,n)}
// Effects are purely visual; past the cap, only the important ones still get through.
function runFx(f,important=false){
 if(effects.length<runEffectCap||important&&effects.length<runEffectCap*1.5)effects.push(f)
}

// ---------- drops ----------
// Per-kill rolls [type, chance, opts?], each entry independent, chance ×(1+luck) (×3 under the Blood
// Moon unless guaranteed). opts: {min} gear rarity floor, {value} Jade in a pouch (default 3).
// Base rates are tuned for ~1 gear piece per 1000-kill run from regular foes.
const runBaseDrops=[['gear',.001],['shard',.002],['page',.0003],['jade',.01],['stone',.014],
 ['bun',.002],['vortex',.001],['talisman',.0012]]
const runScaled=m=>runBaseDrops.map(([type,chance])=>[type,chance*m])
const dropTables={
 bandit:runScaled(1),
 scout:runScaled(.9),
 archer:runScaled(1.2),
 rider:runScaled(.8),
 guard:runScaled(2.5),
 warden:runScaled(2.5),
 elite:[['chest',1],['jade',.6],['stone',.5],['shard',.15],['gear',.04]],
 rival:[['chest',1],['jade',1],['jade',1],['stone',1],['shard',.4],['gear',.3]],
 thief:[['gear',1,{min:1}],['jade',1,{value:8}],['jade',1,{value:8}],['jade',1,{value:8}],
  ['stone',1],['stone',1],['stone',1],['shard',.5]],
 master:[]
}
// runTune.loot scales the gear, chest, shard and page rolls; a certain drop (chance 1) stays certain unless loot < 1.
const runLootKinds=new Set(['gear','chest','shard','page'])
function runRollDrops(e){
 const luck=1+Math.max(0,p.luck),frenzy=evMoon()?3:1
 for(const [type,chance,opts] of dropTables[e.loot]||[]){
  const k=runLootKinds.has(type)?runTune.loot:1
  if(Math.random()<(chance>=1?Math.min(1,k):chance*luck*frenzy*k))runDrop(type,e.x,e.y,{...opts,spread:e.loot==='thief'?60:22})
 }
}
function runDrop(type,x,y,o={}){
 if(type==='qi'&&drops.length>=runDropCap){
  // Too many orbs on the ground: fold the qi into an existing orb instead.
  const orb=drops.findLast(d=>d.type==='qi');if(orb){orb.value+=o.value;return}
 }
 const s=o.spread||0,d={type,x:x+(Math.random()-.5)*s*2,y:y+(Math.random()-.5)*s*2,value:o.value||(type==='jade'?3:1)}
 if(type==='gear')d.item=makeItem(tier(),p.luck,o.min||0)
 if(type==='shard')d.hero=Math.random()<.6?chosen:randomShardHero()
 drops.push(d)
}
// Valuables drift toward you inside pickup range; the qi vortex pulls them from anywhere.
const runValuable=new Set(['qi','gear','shard','page','jade','stone'])
const runPickups={
 qi(o){
  p.xp+=o.value*(p.xpMul||1)*runTune.qi
  if(p.uniques.has('moon')&&Math.random()<.1)heal(2)
 },
 gear(o){runGainItem(o.item)},
 shard(o){
  run.loot.shards[o.hero]+=1
  toast('+1 '+heroes[o.hero].name+' shard',heroes[o.hero].color)
 },
 page(o){
  const id=nextPage(run.loot.pages)
  if(!id){runPickups.jade({...o,value:5});return}  // every manual already complete
  run.loot.pages[id]=(run.loot.pages[id]||0)+1
  toast('Manual page · '+(arts[id]?.name||id),'#f4d48f')
 },
 jade(o){run.jade+=o.value;float(o.x,o.y,'+'+o.value+' ◆','#86dfbd')},
 stone(o){
  const n=(1+Math.floor(stage/2+peril/3))*(p.uniques.has('toad')?2:1)
  run.loot.stones+=n;float(o.x,o.y,'+'+n+' ◈','#bfe4ff')
 },
 bun(o){heal(30);float(o.x,o.y,'+30 health','#ff9a8a')},
 vortex(){
  for(const d of drops)if(runValuable.has(d.type))d.pull=true
  burst(p,400,'#7ffed6')
 },
 talisman(){
  burst(p,Math.max(W,H)*.6,'#ff6b4a');runShake(.3)
  for(const e of foes)if(Math.abs(e.x-p.x)<runViewW/2&&Math.abs(e.y-p.y)<runViewH/2)hit(e,40+p.damage*2,{proc:false,src:'item'})
 },
 chest(o){runOpenChest(o)}
}
function runGainItem(item){
 run.loot.items.push(item)
 const r=rarities[item.rarity]
 toast('<b>'+item.name+'</b> · '+r[0],r[1])
}
function runOpenChest(o){
 runChestLoot(o)
 runQueue({title:'Treasure chest',kicker:'A FREE ART FROM THE ELITE’S HOARD'})
 gameEmit('chest',o)
}
// A chest's goods (gear, shards, maybe a page) without the free art pick; the victory sweep uses it alone.
function runChestLoot(o){
 runGainItem(makeItem(tier(),p.luck,1))
 const n=1+Math.floor(Math.random()*2+peril/4),who=Math.random()<.6?chosen:randomShardHero()
 run.loot.shards[who]+=n;toast('+'+n+' '+heroes[who].name+' shards',heroes[who].color)
 if(Math.random()<.35*runTune.loot){
  const page=nextPage(run.loot.pages)
  if(page){run.loot.pages[page]=(run.loot.pages[page]||0)+1;toast('Manual page · '+(arts[page]?.name||page),'#f4d48f')}
 }
 burst(o,160,'#ffd27a')
}
// The list is filtered in place and the picked-up drops gathered in one reused array (its length is never cut back,
// so it does not reallocate: no garbage per tick).
const runGot=[]
function runCollect(dt){
 const got=runGot
 let n=0,g=0
 for(let i=0;i<drops.length;i++){
  const o=drops[i],d=dist(o,p)
  if(d<24){got[g++]=o;continue}
  if(o.pull||d<p.pickup){const s=Math.min(d,460*dt);o.x+=(p.x-o.x)/d*s;o.y+=(p.y-o.y)/d*s}
  if(d<2100||o.type!=='qi')drops[n++]=o
 }
 drops.length=n
 // Applied after filtering: a thunder talisman's kills drop new loot into the list.
 for(let i=0;i<g;i++){const o=got[i];got[i]=null;runPickups[o.type](o);gameEmit('pickup',o.type,o)}
}
// In-place filter: keeps, in order, the items for which keep(item) is true (no new array per tick).
function runKeep(list,keep){
 let n=0
 for(let i=0;i<list.length;i++){const x=list[i];if(keep(x))list[n++]=x}
 list.length=n
}
function runAlive(e){return !e.dead}
function runAgeFx(dt){
 let n=0
 for(let i=0;i<effects.length;i++){const f=effects[i];if((f.life-=dt)>0)effects[n++]=f}
 effects.length=n
}
function runBossLoot(){
 const minimum=peril>=6?3:2
 for(let i=0;i<2+(peril>=3);i++)run.loot.items.push(makeItem(tier()+1,p.luck,minimum))
 run.loot.shards[chosen]+=5+peril;run.loot.stones+=20+peril*5
 const page=nextPage(run.loot.pages)
 if(page)run.loot.pages[page]=(run.loot.pages[page]||0)+1
}
// After a victory, valuables still lying on the field are gathered too (chests give their goods, no art pick).
function runSweepField(){
 for(const o of drops){
  if(o.type==='chest')runChestLoot(o)
  else if(['gear','shard','page','jade','stone'].includes(o.type))runPickups[o.type](o)
 }
 drops=[]
}

// ---------- events ----------
// A timeline of slots; each slot draws an event not yet seen this run. Every event has a warning
// phase (announce + banner + canvas telegraph) and then an active phase with its own clock.
// Hooks: warn(s) on announce, fire(s) when it starts, tick(s,dt) → true once resolved early,
// finish(s,why) on cleanup (why: 'done' | 'timeout' | 'boss'), draw(s) world telegraphs, screen(s).
// Every event resolves on its own clock and is wound up when the boss arrives, so none can stall a run.
const evWarn=3
function evTimeline(){
 return peril>=5?[35,60,85,110,135,160]:peril>=2?[40,70,100,130,160]:[50,85,125,160]
}
const evDefs={
 ambush:{name:'Ambush',color:'#df705a',dur:12,warnText:'Ambush! Foes close in from every side',
  warnDesc:'Steel glints at every edge',desc:'Hold out against the flood',
  fire(s){s.size=Math.min(45,30+2*peril+Math.round(time/20));s.band=[];s.wave=0;s.next=0},
  tick(s,dt){
   if(s.wave<3&&(s.next-=dt)<=0){evAmbushWave(s);s.wave++;s.next=.35}
   return s.wave>=3&&s.band.filter(e=>!e.dead).length<=s.size*.25
  },
  finish(s,why){
   for(const e of s.band||[])e.ev=null
   if(why==='done'){announce('The ambush is broken!');run.jade+=5}
  },
  draw(s){if(s.phase==='warn')evDrawChevrons(s)},
  screen(s){if(s.phase==='warn')evDrawEdges('#ff3a22',.25+.35*evPulse(10))}},
 stampede:{name:'Stampede',color:'#e0a050',dur:10.5,warnText:'Stampede! Stay out of the marked lanes',
  warnDesc:'Hooves thunder in the distance',desc:'Dodge the charging packs',
  warn(s){s.lanes=evLanes();s.laneT=evWarn;s.volleys=0},
  warnTick(s,dt){s.laneT-=dt},
  fire(s){evVolley(s)},
  tick(s,dt){if(s.lanes&&(s.laneT-=dt)<=0)evVolley(s)},
  draw(s){if(s.lanes)evDrawLanes(s)}},
 encircle:{name:'Encirclement',color:'#b07cff',dur:12,warnText:'Encirclement! Break out before the ring closes',
  warnDesc:'Heavy footsteps all around',desc:'Break through the ring',
  fire(s){
   s.cx=p.x;s.cy=p.y;s.R=360;s.ring=[]
   const n=Math.min(22,16+peril);runMakeRoom(n)
   for(let i=0;i<n;i++){
    const a=i/n*Math.PI*2,e=spawn('warden',{x:s.cx+Math.cos(a)*s.R,y:s.cy+Math.sin(a)*s.R,ev:'encircle'})
    if(e){e.ring={a,s};s.ring.push(e)}
   }
  },
  tick(s,dt){
   s.R=Math.max(90,s.R-30*dt)
   if(s.ring.every(e=>e.dead)){announce('The ring is shattered!');run.jade+=8;return true}
   if(Math.hypot(p.x-s.cx,p.y-s.cy)>s.R+60){announce('You broke free!');run.jade+=4;return true}
  },
  finish(s){for(const e of s.ring||[]){e.ring=null;e.ev=null}},
  draw(s){evDrawRing(s)}},
 thief:{name:'Jade Thief',color:'#ffd27a',dur:16,warnText:'A Jade Thief is near! Follow the golden glint',
  warnDesc:'Follow the golden glint!',desc:'Hit him to spill Jade · Wind Step through to trip him',
  warn(s){
   const a=Math.atan2(p.dy||0,p.dx||1)+(Math.random()-.5)*1.8
   s.spot={x:p.x+Math.cos(a)*240,y:p.y+Math.sin(a)*240};s.spilled=0
  },
  fire(s){
   const e=s.thief=spawn('thief',{x:s.spot.x,y:s.spot.y,ev:'thief'})
   if(!e)return
   Object.assign(e,{name:'Jade Thief',tiers:3,juke:Math.random()<.5?1:-1,jukeT:2.4,trailT:1.4,tauntT:1.4,trips:0,trailN:0})
   burst(e,110,'#ffd27a');float(e.x,e.y,'Catch me!','#ffe9a0')
  },
  tick(s){
   const e=s.thief
   if(!e)return true
   evThiefSpill(s)
   if(e.dead){
    burst(e,180,'#ffd27a');runShake(.22);float(e.x,e.y,'JACKPOT!','#ffe9a0')
    announce('Jackpot! The thief drops his hoard');return true
   }
   s.desc=foeHas(e,'stun')?'Tripped! Finish him!':s.t<4?'Almost gone — hurry!':'Hit him to spill Jade · Wind Step to trip'
  },
  finish(s,why){
   if(why==='done'||!s.thief||s.thief.dead)return
   runPuff(s.thief);float(s.thief.x,s.thief.y,'Vanished!','#ffd27a');runVanish(s.thief)
   announce(s.spilled?'The thief escaped, leaving dropped loot behind':'The thief slipped away')
  },
  draw(s){
   if(s.phase==='warn'){
    const k=evPulse(8)
    circle(s.spot.x,s.spot.y,44*(.85+.15*k),'#ffd27a28')
    circle(s.spot.x,s.spot.y,44*(.85+.15*k),'#ffd27a',2.5)
    evDrawGlint(s.spot,'#ffd27a')
   }else if(s.thief&&!s.thief.dead){
    const e=s.thief,R=e.r+18+Math.sin(time*8)*3,stun=foeHas(e,'stun')
    circle(e.x,e.y,R,stun?'#fff3b033':'#ffd27a22')
    c.setLineDash(runDashShort);circle(e.x,e.y,R,stun?'#ffffff':'#ffd27a',2.5);c.setLineDash(runNoDash)
   }
  },
  screen(s){
   if(s.phase==='warn')evPointer(s.spot,'#ffd27a')
   else if(s.thief&&!s.thief.dead)evPointer(s.thief,'#ffd27a')
  }},
 shrine:{name:'Spirit Shrine',color:'#86dfbd',dur:18,warnText:'A Spirit Shrine rises nearby',
  warnDesc:'Spirit qi gathers',desc:'Stand in the shrine circle for 3s',
  warn(s){
   const a=Math.atan2(p.dy,p.dx)+(Math.random()-.5)*1.6
   s.spot={x:p.x+Math.cos(a)*260,y:p.y+Math.sin(a)*260};s.hold=0
  },
  fire(){},
  tick(s,dt){
   const inside=dist(p,s.spot)<evShrineR
   s.hold=inside?s.hold+dt:Math.max(0,s.hold-dt*.5)
   s.desc=s.hold>0?'Channelling '+Math.min(3,s.hold).toFixed(1)+' / 3s':''
   if(s.hold<3)return false
   announce('The shrine grants a blessing');burst(s.spot,220,'#86dfbd')
   runQueue({title:'Spirit Shrine',kicker:'CHOOSE A BLESSING · LASTS THIS RUN',choices:evBlessings(3)})
   return true
  },
  finish(s,why){if(why==='timeout')announce('The shrine fades into the mist')},
  draw(s){evDrawShrine(s)},
  screen(s){if(s.phase==='active')evPointer(s.spot,'#86dfbd')}},
 moon:{name:'Blood Moon',color:'#ff5a4a',dur:20,warnText:'The Blood Moon rises',
  warnDesc:'The sky bleeds red',desc:'Frenzied foes · double qi · more loot',
  fire(){},
  finish(s,why){if(why!=='boss')announce('The Blood Moon sets')},
  screen(s){evDrawMoon(s)}},
 rival:{name:'Rival Duelist',color:'#ff7a6a',dur:35,warnText:'',warnDesc:'A challenger approaches',desc:'',
  warn(s){
   s.who=pick(evRivals.filter(r=>r.hero!==chosen))
   s.text=s.who.name+' challenges you to a duel!';s.desc='Defeat '+s.who.name
   s.spot=evNearby(340)
   sprites.rivals[s.who.hero]=sprites.rivals[s.who.hero]||sprite(avatar(s.who.hero))
  },
  fire(s){
   const e=s.rival=spawn('rival',{x:s.spot.x,y:s.spot.y,ev:'rival'})
   if(!e)return
   Object.assign(e,{elite:true,name:s.who.name,look:'rival'+s.who.hero,duel:{phase:'chase',t:1.5}})
  },
  tick(s){
   if(!s.rival)return true
   if(s.rival.dead){announce(s.rival.name+' is defeated!');return true}
  },
  finish(s,why){
   if(why==='done'||!s.rival||s.rival.dead)return
   runPuff(s.rival);runVanish(s.rival);announce(s.rival.name+' withdraws into the mist')
  },
  draw(s){if(s.phase==='warn')evDrawGlint(s.spot,'#ff7a6a');else if(s.rival&&!s.rival.dead)evDrawDuel(s.rival)},
  screen(s){if(s.rival&&!s.rival.dead)evPointer(s.rival,'#ff7a6a')}}
}
const evShrineR=95
const evRivals=[{name:'Wandering Blade Qiao',hero:0},{name:'Crimson Fan Su Ling',hero:1},
 {name:'Iron Staff Bao',hero:2},{name:'Night Heron Xiao',hero:3},{name:'Cold Strings Wen',hero:4},
 {name:'Black Ink Du',hero:5},{name:'Iron Rings Hong',hero:6}]
// Shrine blessings: run-long boons offered as kind:'blessing' choices. Each is a modifier list (stats.js).
const evBoons=[
 {id:'tiger',name:'Tiger Spirit',glyph:'虎',color:'#ff9a5a',desc:'+15% damage for the rest of the run',mods:[['dmgMul','*',1.15]]},
 // Additive like every other haste source: Dancer's Rhythm adds and later removes its own bonus on p.haste.
 {id:'crane',name:'Crane Spirit',glyph:'鹤',color:'#bfe4ff',desc:'Weapons recover 12% faster',mods:[['haste','+',.12]]},
 {id:'tortoise',name:'Tortoise Spirit',glyph:'龟',color:'#86dfbd',desc:'+30 max health and a full heal',mods:[['max','+',30],['hp','copy','max']]},
 {id:'dragon',name:'Dragon Spirit',glyph:'龙',color:'#f4d48f',desc:'+20% area and reach',mods:[['area','*',1.2]]},
 {id:'serpent',name:'Serpent Spirit',glyph:'蛇',color:'#9be37a',desc:'+8% crit chance and +25% crit damage',mods:[['crit','+',.08],['critDmg','+',.25]]},
 {id:'swallow',name:'Swallow Spirit',glyph:'燕',color:'#a7fbe0',desc:'+1 Wind Step charge and 10% faster movement',
  mods:[['dashCharges','+',1],['charges','+',1],['speed','*',1.1]]},
 {id:'carp',name:'Golden Carp',glyph:'鲤',color:'#ffd27a',desc:'+30% Jade from this run',mods:[['jadeFind','+',.3]]},
 {id:'rabbit',name:'Jade Rabbit',glyph:'兔',color:'#d8f5e8',desc:'+25% qi and +60 pickup range',mods:[['xpMul','*',1.25],['pickup','+',60]]},
 {id:'ox',name:'Ox Spirit',glyph:'牛',color:'#d9b27a',desc:'+10% damage reduction and +1 health per second',mods:[['armor','+',10],['regen','+',1]]},
 {id:'phoenix',name:'Phoenix Spirit',glyph:'凤',color:'#ff7a4e',desc:'One extra revive this run',mods:[['lives','+',1]]}
]
// Every boon is its modifier list (stats.js), applied to the hero.
for(const b of evBoons)b.apply=function(){statApply(p,this.mods,'boon:'+this.id)}
function evBlessings(n){
 const pool=evBoons.slice(),out=[]
 while(out.length<n&&pool.length){
  const b=pool.splice(Math.floor(Math.random()*pool.length),1)[0]
  out.push({id:'bless-'+b.id,kind:'blessing',name:b.name,glyph:b.glyph,color:b.color,desc:b.desc,
   isNew:true,tag:'Blessing',apply(){b.apply();burst(p,180,b.color)}})
 }
 return out
}
function evMoon(){return !!run&&run.ev?.id==='moon'&&run.ev.phase==='active'}
// Each 25% HP chunk knocked off the Jade Thief rips open his sack, spilling Jade (+ a Spirit Stone at 50%) and
// triggering a cheeky smoke sidestep. Also fires on a one-shot kill so fast bursts never miss spill loot.
function evThiefSpill(s){
 const e=s.thief
 if(!e)return
 let spilled=0
 while(e.tiers>0&&e.hp/e.max<=e.tiers*.25){
  e.tiers--;spilled++;s.spilled=(s.spilled||0)+1
  runDrop('jade',e.x,e.y,{value:4,spread:36})
  if(e.tiers===1)runDrop('stone',e.x,e.y,{spread:36})
 }
 if(!spilled)return
 burst(e,80,'#ffd27a')
 for(let i=0;i<6;i++)runFx({x:e.x+(Math.random()-.5)*28,y:e.y+(Math.random()-.5)*20,spark:'#ffd27a',life:.55,max:.55})
 if(!e.dead){
  e.juke=-(e.juke||1);e.scoot=.32
  runPuff(e)
  float(e.x,e.y,pick(['My jade!','Hands off!','Too close!']),'#ffe9a0')
 }
}
// A point at distance d from you, in a random direction.
function evNearby(d){
 const a=Math.random()*Math.PI*2
 return {x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d}
}
function evAmbushWave(s){
 const each=Math.round(s.size/3),n=s.wave<2?each:s.size-2*each,off=Math.random()*Math.PI*2
 runMakeRoom(n)
 for(let i=0;i<n;i++){
  const roll=Math.random(),kind=time>60&&roll<.12?'guard':roll<.32?'scout':'bandit'
  const e=spawn(kind,{angle:off+i/n*Math.PI*2,spread:70,ev:'ambush'})
  if(e)s.band.push(e)
 }
 runShake(.5)
}
// Parallel lanes across the whole view through (or beside) you; a few of five offsets stay safe.
function evLanes(){
 return evLanesAt(Math.random()*Math.PI*2,[-2,-1,0,1,2].sort(()=>Math.random()-.5).slice(0,peril>=3?4:3))
}
// Lanes along angle a, offset sideways from you by offsets[i]*120.
function evLanesAt(a,offsets){
 const dx=Math.cos(a),dy=Math.sin(a),len=Math.hypot(runViewW,runViewH)+400
 return offsets.map(o=>({x:p.x-dx*len/2-dy*o*120,y:p.y-dy*len/2+dx*o*120,dx,dy,len}))
}
function evVolley(s){
 const pack=5+Math.floor(peril/2)
 runMakeRoom(pack*s.lanes.length)
 for(const lane of s.lanes)for(let i=0;i<pack;i++){
  const back=i*36,side=(i%2?1:-1)*14
  const e=spawn('rider',{x:lane.x-lane.dx*back-lane.dy*side,y:lane.y-lane.dy*back+lane.dx*side,ev:'stampede'})
  if(e){e.lane=lane;e.life=(lane.len+back)/e.speed+.5}
 }
 s.volleys++
 s.lanes=s.volleys<3?evLanes():null;s.laneT=3
}

function evTick(dt){
 const s=run.ev
 if(!s){
  if(run.slots.length&&time>=run.slots[0]&&time>=run.calm&&!boss){
   run.slots.shift()
   const id=time<run.bossAt-15&&evPick()
   if(id)evBegin(id)
  }
  return
 }
 s.t-=dt
 if(s.phase==='warn'){
  s.def.warnTick?.(s,dt)
  if(s.t<=0)evFire(s)
 }else if(s.def.tick?.(s,dt))evFinish(s,'done')
 else if(s.t<=0)evFinish(s,'timeout')
 if(run.ev===s)evBanner(s)
}
function evPick(){
 const open=Object.keys(evDefs).filter(id=>!run.seen.has(id))
 return open.length?pick(open):null
}
function evBegin(id){
 const def=evDefs[id],s={id,def,phase:'warn',t:evWarn,len:evWarn}
 run.seen.add(id);run.ev=s
 def.warn?.(s)
 announce(s.text||def.warnText)
 evBanner(s)
 gameEmit('event','warn',s)
}
function evFire(s){
 s.phase='active';s.t=s.len=s.def.dur
 run.events++
 s.def.fire(s)
 gameEmit('event','begin',s)
}
function evFinish(s,why){
 s.def.finish?.(s,why)
 run.ev=null;run.event=null;run.calm=time+6
 gameEmit('event','finish',s,why)
}
// run.event drives the HUD banner: {name, desc, color, t, total}.
function evBanner(s){
 const d=s.def
 run.event={name:d.name,desc:s.phase==='warn'?d.warnDesc:s.desc||d.desc,color:d.color,t:Math.max(0,s.t),total:s.len}
}

// ---------- the tick ----------
function tick(dt){
 if(state!=='running')return
 time+=dt
 if(time>=run.dpsAt){run.dpsAt=Math.floor(time)+1;run.dpsRing[run.dpsN++%32]=runDmgTotal()}
 run.shake=Math.max(0,run.shake-dt);run.hurtT-=dt
 runDirector(dt)
 evTick(dt)
 runPlayer(dt)
 runMoveFoes(dt)
 if(runSolids)runSlot('runSolids',runSolids,dt)
 runHazards(dt)
 artTick(dt)
 runKeep(foes,runAlive)
 if(boss&&boss.dead){
  // The win gate (Ascent) may keep the run going past the master; the victory is then banked when the run ends.
  if(runWinGate&&runSlot('runWinGate',runWinGate,boss)===true){run.won=true;if(boss&&boss.dead)boss=null}
  else{end(true,true);return}
 }
 if(p.hp<=0){end(false,true);return}
 runCollect(dt)
 runAgeFx(dt)
 if(p.xp>=p.goal){p.xp-=p.goal;runLevelUp()}
 runNextChoice()
 gameEmit('tick',dt)
}

// ---------- the end of a run ----------
// Banks exactly once (state guard + run.banked) and never throws: each stage is isolated, and the
// result object always reaches hudResults with whatever was banked.
// fell: the run ended in play (the master or the hero fell), so the 3D results wait for the pose (hud.js).
function end(won=false,fell=false){
 if(!['running','paused','choosing'].includes(state)||!run||run.banked)return
 won=won||!!run.won       // a master that fell before the win gate kept the run going still counts
 state='over';run.banked=true;run.event=null;run.queue=[];keys.clear();stick=null
 const result={won:!!won,hero:chosen,stage,peril,time,kills,elites:run.elites,events:run.events,
  jade:0,fame:0,stones:0,xp:0,levelBefore:0,levelAfter:0,capped:false,shards:[],pages:{},learned:[],
  items:[],salvaged:[],salvageStones:0,perilUnlocked:false,rankUp:false,trialsOpened:[],dmg:run.dmg,build:null,fell:!!fell}
 try{runBank(!!won,result)}catch(err){console.error('Banking failed',err)}
 try{result.build=artSummary()}catch(err){console.error(err)}
 // 'end': the run is banked and result is complete. Listeners may add fields to it, and what they change on
 // account is saved right after.
 gameEmit('end',result)
 try{save()}catch(err){console.error('Save failed',err)}
 try{hudResults(result)}catch(err){console.error(err)}
}
function runBank(won,r){
 const l=run.loot,h=account.heroes[chosen],wasOpen=stages.map((_,i)=>stageUnlocked(i))
 if(won){run.jade+=40;account.wins++;account.totals.bosses++;runBossLoot();runSweepField()}
 Object.assign(r,{shards:l.shards.slice(),pages:{...l.pages},items:l.items.slice(),stones:l.stones})
 const oldRank=rankIndex()
 const s=run.sealed||{kills,elites:run.elites,time}   // ascent.js: the sealed trial pays, not the climb
 r.fame=Math.round((s.kills+(won?50:0)+s.elites*5)*runTune.fame)
 account.fame+=r.fame
 r.jade=jadeReward();account.jade+=r.jade
 account.best=Math.max(account.best,Math.floor(time))
 r.levelBefore=h.level
 r.xp=Math.floor((s.time*1.2+s.kills*.3+(won?150:0))*(1+.1*peril)*(p.heroXpMul||1)*runTune.heroXp)
 gainHeroXp(chosen,r.xp)
 r.levelAfter=h.level;r.capped=h.level>=levelCap(h)
 if(won&&peril>=(account.peril[stage]||0)&&peril<10){account.peril[stage]=peril+1;r.perilUnlocked=true}
 // With a full bag storeItem pays salvage stones straight into the account; show them in the result.
 const stonesBefore=account.stones
 r.salvaged=l.items.filter(it=>!storeItem(it))
 r.salvageStones=Math.max(0,account.stones-stonesBefore);r.stones=l.stones+r.salvageStones
 account.stones+=l.stones
 l.shards.forEach((n,i)=>{if(account.heroes[i])account.heroes[i].shards+=n})
 for(const [id,n] of Object.entries(l.pages)){
  const was=learned(id)
  account.pages[id]=(account.pages[id]||0)+n
  if(!was&&learned(id))r.learned.push(arts[id]?.name||id)
 }
 const t=account.totals
 Object.assign(t,{runs:t.runs+1,kills:t.kills+kills,elites:t.elites+run.elites,items:t.items+l.items.length})
 r.rankUp=rankIndex()>oldRank
 // Trials this run opened (a master's first defeat, or a new rank).
 r.trialsOpened=stages.filter((_,i)=>!wasOpen[i]&&stageUnlocked(i))
 runTrack(won,l)
 // 'bank': the account has been credited (not saved yet). Features bank their own rewards here.
 gameEmit('bank',r,won)
}
function runTrack(won,l){
 const stats=[['kills',kills],['elites',run.elites],['seconds',time],['items',l.items.length],['level',p.level],
  ['events',run.events],['awakens',Object.keys(p.awake||{}).length],['unions',Object.keys(p.fused||{}).length]]
 if(won)stats.push(['wins',1])
 for(const [stat,n] of stats)track(stat,n)
}

// ---------- drawing ----------
function draw(){
 if(state==='ready'||!p){if(runR3())r3End();vista();return}
 if(runR3()&&r3Wanted()&&(r3On||r3Begin(stage))){runDraw3d();return}
 if(runR3()&&r3On)r3End()
 const sx=Math.sin(time*83)*run.shake*14,sy=Math.cos(time*71)*run.shake*14
 const view={x:p.x-sx,y:p.y-sy}
 c.save();c.translate(W/2-view.x,H/2-view.y)
 court(view)
 if(typeof terDrawUnder==='function')terDrawUnder()
 for(const h of hazards)if(h.type!=='missile')runDrawHazard[h.type](h)
 if(boss&&boss.wind>0)runDrawBossCast(boss)
 run.ev?.def.draw?.(run.ev)
 artDrawUnder()
 for(const o of drops)if(runOnScreen(o,40))runDrawDrop(o)
 for(const e of foes)if(runOnScreen(e,e.r*3))runDrawFoe(e)
 runDrawHero()
 if(typeof terDrawOver==='function')terDrawOver()
 for(const h of hazards)if(h.type==='missile')runDrawHazard.missile(h)
 artDrawOver()
 if(typeof autoDodgeDraw2d==='function')autoDodgeDraw2d()
 runDrawEffects()
 c.restore()
 runDrawVignette()
 leaves(22)
 run.ev?.def.screen?.(run.ev)
 runDrawStick()
}
// ---------- 3D view glue (r3core.js renders; this feeds it the 2D art it does not draw natively yet) ----------
function runR3(){return typeof r3Frame==='function'}
// The kind of a game.js effect, as used by r3Native.effects.
function runFxKind(f){return f.damage?'number':f.text?'text':f.bolt?'bolt':f.puff?'puff':f.spark?'spark':f.ghost?'ghost':'ring'}
let runR3Painted=false
function runR3Painters(){
 if(runR3Painted)return
 runR3Painted=true
 r3Paint('under',()=>{
  for(const h of hazards)if(h.type!=='missile'&&!r3Native.hazards.has(h.type))runDrawHazard[h.type](h)
  if(boss&&boss.wind>0&&!r3Native.casts?.has(boss.special?.attack))runDrawBossCast(boss)
  if(run.ev&&!r3Native.events?.has(run.ev.id))run.ev.def.draw?.(run.ev)
  artDrawUnder({auras:!r3Native.auras,zones:!r3Native.zones,fx:!r3Native.artfx})
  if(!r3Native.drops)for(const o of drops)if(runOnScreen(o,40))runDrawDrop(o)
  for(const e of foes)if(!(e.boss||e.kind==='rival'?r3Native.bosses:r3Native.foes)&&runOnScreen(e,e.r*3))runDrawFoe(e)
  if(!r3Native.hero)runDrawHero()
 })
 r3Paint('over',()=>{
  for(const h of hazards)if(h.type==='missile'&&!r3Native.hazards.has('missile'))runDrawHazard.missile(h)
  artDrawOver({held:!r3Native.held,shots:!r3Native.shots,status:!r3Native.status,fx:!r3Native.artfx})
  runDrawEffects(f=>{const k=runFxKind(f);return k!=='number'&&k!=='text'&&!r3Native.effects.has(k)})
 })
}
function runDraw3d(){
 runR3Painters()
 r3Frame()
 runAutoQuality()
 // The 2D canvas is a transparent overlay in 3D: only screen-space things are drawn on it.
 c.clearRect(0,0,W,H)
 runDrawOverlay3d()
 runDrawVignette()
 run.ev?.def.screen?.(run.ev)
 runDrawStick()
}
// Auto quality (wave 8): replaced by the adaptive governor in r3core.js (r3Gov: render scale, post, shadow updates,
// with hysteresis), which never changes the player's saved quality. The old step-down lowered the SAVED quality once
// per slow run start and never raised it again. Kept as a no-op so callers and test scripts that set runAuto still work.
const runAuto={run:null,t:0,n:0,last:0,done:true}
function runAutoQuality(){}
// World point (x, y, height) → overlay coordinates (the 2D canvas works in W×H units), or null off screen.
function runOverlayAt(x,y,h){
 const s=r3Project(x,y,h)
 return s.on?{x:s.x/scale,y:s.y/scale}:null
}
function runText(t,x,y,fill){
 c.lineWidth=3.5;c.lineJoin='round';c.strokeStyle='#061416e6';c.strokeText(t,x,y)
 c.fillStyle=fill;c.fillText(t,x,y)
}
function runDrawOverlay3d(){
 // The tilted camera sees further up the screen than the 2D view did, so cull by distance, not by the 2D frame.
 const reach=Math.max(W,H)*1.1
 for(const e of foes){
  if(e.dead||Math.abs(e.x-p.x)>reach||Math.abs(e.y-p.y)>reach)continue
  const size=e.r*(e.boss?3.8:3.2),thief=e.kind==='thief'
  const at=(!e.boss&&(e.hp<e.max||e.elite||thief))||(e.name&&!e.boss)?runOverlayAt(e.x,e.y,size*1.05):null
  if(!at)continue
  if(!e.boss&&(e.hp<e.max||e.elite||thief)){
   const bw=e.elite?70:thief?64:40
   runBar(at.x,at.y,bw,e.hp/e.max,e.kind==='rival'?'#ff7a6a':thief?'#ffd27a':e.elite?'#ffc65a':'#ff8a64')
   if(thief)runBarNotches(at.x,at.y,bw,4)
  }
  if(e.name&&!e.boss){
   c.font='bold 13px Georgia';c.textAlign='center'
   runText(thief?'◆ '+e.name+' ◆':e.name,at.x,at.y-8,thief?'#ffe9a0':'#ffd9c9')
   if(thief)runThiefPin(at.x,at.y-28)
   c.textAlign='left'
  }
 }
 const me=runOverlayAt(p.x,p.y,86)
 if(me)runBar(me.x,me.y,64,p.hp/p.max,'#80efd1')
 for(const f of effects){
  if(!f.damage&&!f.text)continue
  const k=f.life/f.max,at=runOverlayAt(f.x,f.y,f.damage?52:36)
  if(!at)continue
  c.globalAlpha=Math.min(1,f.life/.4)
  if(f.damage){
   c.font=(f.crit?'bold 26px':'bold 20px')+' Georgia';c.textAlign='center'
   runText(f.damage+(f.crit?'!':''),at.x,at.y-16+k*30,f.crit?'#ffb14a':'#fff1b7');c.textAlign='left'
  }else{
   c.font='bold 17px Georgia';c.textAlign='center'
   runText(f.text,at.x,at.y-(1-k)*52,f.color);c.textAlign='left'
  }
  c.globalAlpha=1
 }
 if(typeof autoDodgeDraw3d==='function')autoDodgeDraw3d()
}
function runOnScreen(o,pad){return Math.abs(o.x-p.x)<W/2+pad&&Math.abs(o.y-p.y)<H/2+pad}
function runReady(img){return !!img&&img.complete&&img.naturalWidth>0}

// Pre-tinted enemy figures: one offscreen canvas per look, built the first time it is drawn.
const runLooks={
 bandit:{},
 scout:{filter:'hue-rotate(35deg) brightness(1.5)'},
 guard:{filter:'hue-rotate(300deg)'},
 archer:{filter:'hue-rotate(140deg) brightness(1.1)'},
 rider:{filter:'sepia(.7) saturate(2.4) hue-rotate(-20deg) brightness(.95)'},
 warden:{filter:'grayscale(.6) sepia(.4) hue-rotate(185deg) brightness(.85)'},
 thief:{filter:'hue-rotate(65deg) saturate(1.8) brightness(1.3)'},
 elite:{filter:'sepia(1) saturate(3) brightness(1.15)'},
 boss0:{filter:'saturate(.35) brightness(1.75)'},
 boss1:{filter:'sepia(1) saturate(5) hue-rotate(-30deg)'},
 boss2:{filter:'hue-rotate(190deg) saturate(.7) brightness(1.35)'},
 // Masters of trials 3-5 have their own figures (figures.js figBoss): ferrywoman, abbot, marshal.
 boss3:{fig:3},
 boss4:{fig:4},
 boss5:{fig:5},
 rival:{filter:'saturate(1.3) brightness(.85)',wash:['#3a0b0b',.28]}
}
// Ordinary foes also take the trial's wash (stageMods.wash); elites, rivals and masters keep their own look.
// Washed figures live in their own cache, rebuilt when the trial changes (no per-frame key strings).
const runWashed=new Set(['bandit','scout','guard','archer','rider','warden','thief'])
let runStageTints={},runStageTintsAt=null
function runTint(look,flash){
 const sw=runMod.wash&&runWashed.has(look)?runMod.wash:null
 if(sw&&runStageTintsAt!==runMod){runStageTints={};runStageTintsAt=runMod}
 const key=flash?look+'!':look,cache=sw?runStageTints:sprites.tints
 if(cache[key])return cache[key]
 const rival=look.startsWith('rival'),spec=runLooks[rival?'rival':look]||{}
 const img=rival?sprites.rivals[+look.slice(5)]:spec.fig!=null?runFig(spec.fig):sprites.foe
 if(!runReady(img))return null
 const cv=document.createElement('canvas')
 cv.width=240;cv.height=200
 const g=cv.getContext('2d')
 g.filter=spec.filter||'none'
 g.drawImage(img,0,0,240,200)
 g.filter='none'
 g.globalCompositeOperation='source-atop'
 if(sw){g.globalAlpha=sw[1];g.fillStyle=sw[0];g.fillRect(0,0,240,200)}
 const wash=flash?runFlashWash:spec.wash
 if(wash){g.globalAlpha=wash[1];g.fillStyle=wash[0];g.fillRect(0,0,240,200)}
 return cache[key]=cv
}
// A master's own figure (figures.js figBoss), loaded once; falls back to the plain foe if figures.js predates it.
function runFig(n){
 if(typeof figBoss!=='function')return sprites.foe
 return sprites.figs[n]||(sprites.figs[n]=sprite(figBoss(n)))
}
// Soft round glows, cached per colour.
const runFlashWash=['#ffffff',.85]
const runGlows={}
function runGlow(x,y,r,color){
 let cv=runGlows[color]
 if(!cv){
  cv=runGlows[color]=document.createElement('canvas');cv.width=cv.height=128
  const g=cv.getContext('2d'),grad=g.createRadialGradient(64,64,4,64,64,64)
  grad.addColorStop(0,color+'99');grad.addColorStop(1,color+'00')
  g.fillStyle=grad;g.fillRect(0,0,128,128)
 }
 c.drawImage(cv,x-r,y-r,r*2,r*2)
}
function runBar(x,y,w,frac,color){
 c.fillStyle='#0c2424';c.fillRect(x-w/2-1,y-1,w+2,6)
 c.fillStyle=color;c.fillRect(x-w/2,y,w*Math.max(0,Math.min(1,frac)),4)
}
function runBarNotches(x,y,w,parts){
 c.fillStyle='#0c2424'
 for(let i=1;i<parts;i++)c.fillRect(x-w/2+w*i/parts-.5,y,1,4)
}
function runThiefPin(x,y){
 const bob=Math.sin(time*7)*4
 c.save();c.translate(x,y+bob)
 c.fillStyle='#ffd27a';c.strokeStyle='#061416';c.lineWidth=2
 c.beginPath();c.moveTo(0,8);c.lineTo(-7,-3);c.lineTo(0,-1);c.lineTo(7,-3);c.closePath();c.fill();c.stroke()
 c.restore()
}
function runDrawFoe(e){
 const size=e.r*(e.boss?3.8:3.2)
 c.fillStyle='#07191c66';c.beginPath();c.ellipse(e.x,e.y+size*.38,size*.4,size*.1,0,0,7);c.fill()
 if(e.boss)runGlow(e.x,e.y,size*.9,e.special.color)
 else if(e.kind==='rival')runGlow(e.x,e.y,size*.8,'#ff7a6a')
 else if(e.kind==='thief')runGlow(e.x,e.y,size*.8,'#ffd27a')
 else if(e.elite)runGlow(e.x,e.y,size*.75,'#ffd27a')
 if(e.boss&&e.charge<.6&&!(e.wind>0))circle(e.x,e.y,55,'#ff955d',4)
 const face=e.lane?Math.sign(e.lane.dx)||1:e.kind==='thief'?Math.sign(e.x-p.x)||1:Math.sign(p.x-e.x)||1
 const img=runTint(e.look||(e.elite?'elite':e.kind),e.hit>0),bob=Math.sin(time*15+e.seed*7)*2
 c.save();c.translate(e.x,e.y);c.scale(face,1)
 if(img)c.drawImage(img,-size*.6,-size*.58+bob,size*1.2,size)
 else circle(0,0,e.r,'#662d29')
 if(e.kind==='archer'){
  c.strokeStyle='#d9b27a';c.lineWidth=3;c.beginPath();c.arc(size*.35,0,size*.32,-1.2,1.2);c.stroke()
  c.strokeStyle='#f3e6c8';c.lineWidth=1;c.beginPath();c.moveTo(size*.47,-size*.3);c.lineTo(size*.47,size*.3);c.stroke()
 }else if(e.kind==='thief'){
  circle(-size*.3,-size*.05+bob,size*.2,'#b8862e');circle(-size*.3,-size*.05+bob,size*.13,'#ffd27a')
 }else if(e.kind==='warden'){
  c.fillStyle='#55657a';c.fillRect(size*.18,-size*.3,size*.16,size*.5)
  c.fillStyle='#c9d6e8';c.fillRect(size*.2,-size*.27,size*.04,size*.44)
 }
 c.restore()
 if(foeHas(e,'stun'))for(let j=0;j<3;j++)circle(e.x+Math.cos(time*6+j*2.1)*14,e.y-size*.55+Math.sin(time*6+j*2.1)*4,3,'#fff1a0')
 if(!e.boss&&(e.hp<e.max||e.elite||e.kind==='thief')){
  const thief=e.kind==='thief',w=e.elite?70:thief?64:40
  runBar(e.x,e.y-size*.65,w,e.hp/e.max,e.kind==='rival'?'#ff7a6a':thief?'#ffd27a':e.elite?'#ffc65a':'#ff8a64')
  if(thief)runBarNotches(e.x,e.y-size*.65,w,4)
 }
 if(e.name&&!e.boss){
  const thief=e.kind==='thief'
  c.font='bold 13px Georgia';c.textAlign='center';c.fillStyle=thief?'#ffe9a0':'#ffd9c9'
  c.fillText(thief?'◆ '+e.name+' ◆':e.name,e.x,e.y-size*.65-8)
  if(thief)runThiefPin(e.x,e.y-size*.65-28)
  c.textAlign='left'
 }
}
function runDrawHero(){
 const size=76,hero=heroes[chosen]
 c.fillStyle='#07191c66';c.beginPath();c.ellipse(p.x,p.y+size*.38,size*.4,size*.1,0,0,7);c.fill()
 if(p.awake&&Object.keys(p.awake).length)for(let j=0;j<7;j++){
  const a=time*2+j*Math.PI*2/7
  circle(p.x+Math.sin(a)*46,p.y+Math.cos(a)*17+20,3,hero.color)
 }
 circle(p.x,p.y+size*.32,30,'#9dffdfaa',2)
 if(p.ward)circle(p.x,p.y,46,'#9fe7ffaa',2)
 if(p.inv>0)circle(p.x,p.y,42,'#c8ffedbb',3)
 if(runReady(sprites.hero)){
  const bob=p.moving?Math.sin(time*15)*2:0
  c.save();c.translate(p.x,p.y);c.scale(p.face,1)
  c.drawImage(sprites.hero,-size*.6,-size*.58+bob,size*1.2,size)
  c.restore()
 }else circle(p.x,p.y,16,hero.color)
 runBar(p.x,p.y-size*.65,64,p.hp/p.max,'#80efd1')
}
const runDrawHazard={
 storm(h){
  const k=Math.max(0,Math.min(1,1-h.life/(h.max||1.35)))
  if(runR3()&&r3On){
   // 3D: the paint plane sits on lit ground, so keep the telegraph a thin salmon ring with a light fill.
   circle(h.x,h.y,h.r,'#ff7a5c2e')
   circle(h.x,h.y,h.r,'#ff7a5c',3)
   circle(h.x,h.y,h.r*k,'#ff7a5cb0',2)
   return
  }
  circle(h.x,h.y,h.r,'#e43a273d')
  circle(h.x,h.y,h.r,'#ff8e6b',2)
  circle(h.x,h.y,h.r*k,'#ffcc7b',3)
  // Classic 2D: draw the falling mortar shell arcing down into the target circle.
  const pos=runStormPos(h,runStormP),sy=pos.y-pos.h*.72
  const tailCol=h.look==='spout'?'#7be0ff':h.look==='ice'?'#c8ecff':h.look==='arrows'?'#e0b870':'#ff8a3d'
  const coreCol=h.look==='spout'?'#e6fbff':h.look==='ice'?'#ffffff':h.look==='arrows'?'#fff0c2':'#ffe599'
  const shellCol=h.look==='spout'?'#237e8f':h.look==='ice'?'#a8d8ff':h.look==='arrows'?'#6e4c2a':'#34221d'
  // Ground shadow converging on the target
  c.fillStyle='rgba(7,25,28,'+(.15+.4*k).toFixed(2)+')'
  c.beginPath();c.ellipse(pos.x,pos.y,6+8*(1-k),3+4*(1-k),0,0,7);c.fill()
  // Curved smoke & ember trail along the arc
  c.strokeStyle=tailCol;c.lineCap='round'
  let px=pos.x,py=sy
  for(let i=1;i<=4;i++){
   const pu=Math.max(0,k-i*.055)
   const q=runStormPos(h,runStormP2,pu),qy=q.y-q.h*.72
   c.globalAlpha=(1-i/5)*.7;c.lineWidth=Math.max(1.5,8-i*1.6)
   c.beginPath();c.moveTo(px,py);c.lineTo(q.x,qy);c.stroke()
   px=q.x;py=qy
  }
  c.globalAlpha=1
  // Mortar shell body + glowing core
  circle(pos.x,sy,13,tailCol+'66')
  circle(pos.x,sy,8,shellCol)
  circle(pos.x,sy,4.5,coreCol)
 },
 quake(h){
  c.globalAlpha=Math.max(0,1-h.r/h.max)
  if(runR3()&&r3On){circle(h.x,h.y,h.r,'#ff7a5c',5);circle(h.x,h.y,h.r,'#ffb09c',1.5)}
  else{circle(h.x,h.y,h.r,'#ff8a4a',10);circle(h.x,h.y,h.r,'#ffe0a0',3)}
  c.globalAlpha=1
 },
 whirl(h){
  const col=h.color||'#ff8fc8',x=h.x,y=h.y
  c.globalAlpha=Math.max(0,Math.min(1,h.life/.4))
  circle(x,y,h.r,runCol(col,'1c'))
  circle(x,y,h.r,runCol(col,'99'),2)
  circle(x,y,h.r*(.9+.1*Math.sin(time*8)),'#ffffffaa',2)
  c.strokeStyle=col;c.lineWidth=3
  for(let j=0;j<3;j++){
   const a0=time*5+j*2.094
   c.beginPath()
   for(let i=0;i<=10;i++){const u=i/10,r=h.r-(h.r-h.core*.5)*u,a=a0+u*2.4;if(i)c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);else c.moveTo(x+Math.cos(a)*r,y+Math.sin(a)*r)}
   c.stroke()
  }
  circle(x,y,h.core,runCol(col,'40'));circle(x,y,h.core,'#ffe6f2',2)
  c.globalAlpha=1
 },
 fissure(h){
  const col=h.color||'#a98bff'
  if(h.delay>0){
   // The follow-up wave: dashed lines that fill in as it comes.
   const k=1-h.delay/(h.wait||1)
   for(let j=0;j<h.n;j++){
    const a=h.a+j*Math.PI*2/h.n,ex=h.x+Math.cos(a)*h.len,ey=h.y+Math.sin(a)*h.len
    c.strokeStyle=runCol(col,'44');c.lineWidth=Math.max(1,(h.w*2)*k)
    c.beginPath();c.moveTo(h.x,h.y);c.lineTo(ex,ey);c.stroke()
    c.setLineDash(runDashLong);c.strokeStyle=runCol(col,'aa');c.lineWidth=2
    c.beginPath();c.moveTo(h.x,h.y);c.lineTo(ex,ey);c.stroke();c.setLineDash(runNoDash)
   }
   return
  }
  const f=Math.max(0,h.life/h.max),step=h.len/(runZig.length-1)
  c.globalAlpha=.4+.6*f
  for(let j=0;j<h.n;j++){
   const a=h.a+j*Math.PI*2/h.n,ca=Math.cos(a),sa=Math.sin(a)
   for(let pass=0;pass<2;pass++){
    c.strokeStyle=pass?'#f4f8ff':col;c.lineWidth=pass?3:10
    c.beginPath()
    for(let i=0;i<runZig.length;i++){const t=i*step,o=runZig[i];if(i)c.lineTo(h.x+ca*t-sa*o,h.y+sa*t+ca*o);else c.moveTo(h.x+ca*t-sa*o,h.y+sa*t+ca*o)}
    c.stroke()
   }
   // Ice spikes every 60 u, shrinking as the crack closes.
   c.fillStyle='#e8f2ff'
   for(let t=40;t<h.len;t+=60){
    const s=14*f,px=h.x+ca*t,py=h.y+sa*t
    c.beginPath();c.moveTo(px-sa*s*.5,py+ca*s*.5-s);c.lineTo(px-ca*s*.4,py-sa*s*.4);c.lineTo(px+ca*s*.4,py+sa*s*.4);c.fill()
   }
  }
  c.globalAlpha=1
 },
 missile(h){
  c.save();c.translate(h.x,h.y);c.rotate(Math.atan2(h.vy,h.vx))
  if(h.look==='leaf'){
   c.fillStyle='#9be37a';c.beginPath();c.ellipse(0,0,11,3.5,0,0,7);c.fill()
  }else if(h.look==='shard'){
   c.shadowColor='#9cdcff';c.shadowBlur=10;c.fillStyle='#e6f6ff'
   c.beginPath();c.moveTo(10,0);c.lineTo(-6,4);c.lineTo(-6,-4);c.fill()
  }else{
   c.strokeStyle='#ffd6a0';c.lineWidth=2;c.beginPath();c.moveTo(-14,0);c.lineTo(8,0);c.stroke()
   c.fillStyle='#ff7a4e';c.beginPath();c.moveTo(12,0);c.lineTo(5,-4);c.lineTo(5,4);c.fill()
  }
  c.restore()
 }
}
// The boss stands still while winding up a special; each special shows where it will land.
function runDrawBossCast(e){
 const k=1-e.wind/e.windMax,attack=e.special.attack
 if(attack==='volley'){
  c.strokeStyle='#9be37a'+(k>.6?'cc':'66');c.lineWidth=2
  for(let i=-3;i<=3;i++){
   const a=e.aim+i*.15
   c.beginPath();c.moveTo(e.x,e.y);c.lineTo(e.x+Math.cos(a)*420,e.y+Math.sin(a)*420);c.stroke()
  }
 }else if(attack==='quake'){
  circle(e.x,e.y,e.r+40*k,'#ff8a4a55');circle(e.x,e.y,e.r+60,'#ffb070',3)
 }else if(attack==='whirl'){
  if(!e.to)return
  const x=e.to.x,y=e.to.y,col=e.special.color
  circle(x,y,150,runCol(col,'22'))
  if(k<=.7)c.setLineDash(runDashLong)
  circle(x,y,150,col,k>.7?3:2)
  c.setLineDash(runDashShort);circle(x,y,46,runCol(col,'cc'),2);c.setLineDash(runNoDash)
  c.strokeStyle=runCol(col,'aa');c.lineWidth=2.5
  for(let j=0;j<3;j++){
   const a0=time*4+j*2.094
   c.beginPath()
   for(let i=0;i<=8;i++){const u=i/8,r=150-120*u,a=a0+u*(.9+1.6*k);if(i)c.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);else c.moveTo(x+Math.cos(a)*r,y+Math.sin(a)*r)}
   c.stroke()
  }
 }else if(attack==='cross'){
  const o=e.org||e,col=e.special.color
  for(let j=0;j<4;j++){
   const a=e.aim+j*Math.PI/2,ex=o.x+Math.cos(a)*620,ey=o.y+Math.sin(a)*620
   c.strokeStyle=runCol(col,'55');c.lineWidth=Math.max(1,52*k)
   c.beginPath();c.moveTo(o.x,o.y);c.lineTo(ex,ey);c.stroke()
   c.strokeStyle=col;c.lineWidth=2;c.beginPath();c.moveTo(o.x,o.y);c.lineTo(ex,ey);c.stroke()
  }
  c.setLineDash(runDashLong);c.strokeStyle=runCol(col,'66');c.lineWidth=2
  for(let j=0;j<4;j++){
   const a=e.aim+Math.PI/4+j*Math.PI/2
   c.beginPath();c.moveTo(o.x,o.y);c.lineTo(o.x+Math.cos(a)*620,o.y+Math.sin(a)*620);c.stroke()
  }
  c.setLineDash(runNoDash)
 }else if(attack==='cavalry'){
  if(e.lanes)runDrawCavalryLanes(e.lanes,k,e.special.color)
 }else if(e.to){
  circle(e.to.x,e.to.y,50,'#9cdcff33');circle(e.to.x,e.to.y,50*k,'#e6f6ff',2);circle(e.to.x,e.to.y,50,'#9cdcff',2)
 }
}
// '#rrggbb' + alpha suffix, cached so telegraphs build no strings per frame.
const runAlphas={}
function runCol(col,aa){const m=runAlphas[col]||(runAlphas[col]={});return m[aa]||(m[aa]=col+aa)}
// Line dash patterns, made once (setLineDash copies them, so these never change).
const runDashLong=[14,10],runDashShort=[6,6],runNoDash=[]
// Marshal Yan's cavalry lanes: the stampede look in his colour, brightening as the riders come.
function runDrawCavalryLanes(lanes,k,col){
 for(const l of lanes){
  const ex=l.x+l.dx*l.len,ey=l.y+l.dy*l.len
  c.globalAlpha=.5+.5*k;c.strokeStyle=runCol(col,'1f');c.lineWidth=60
  c.beginPath();c.moveTo(l.x,l.y);c.lineTo(ex,ey);c.stroke()
  c.globalAlpha=.35+.65*k;c.fillStyle=col
  const a=Math.atan2(l.dy,l.dx)
  for(let d=(time*320)%140;d<l.len;d+=140){
   c.save();c.translate(l.x+l.dx*d,l.y+l.dy*d);c.rotate(a)
   c.beginPath();c.moveTo(16,0);c.lineTo(-10,14);c.lineTo(-4,0);c.lineTo(-10,-14);c.fill()
   c.restore()
  }
 }
 c.globalAlpha=1
}
// Fixed zig-zag of a frost crack (perpendicular offsets at 13 points along a ray).
const runZig=[0,8,-6,7,-8,5,-7,8,-5,6,-8,7,0]

// Ground loot: qi, gear (rarity glow, a light pillar from Rare up), shards, pages, Jade, stones,
// consumables and chests.
const runDropArt={
 qi(){
  c.rotate(.785);circle(0,0,13,'#60ffcd22');c.fillStyle='#58dfb3';c.fillRect(-5,-5,10,10)
  c.fillStyle='#dcffed';c.fillRect(-4,-4,5,5)
 },
 gear(o){
  const rarity=o.item.rarity,color=rarities[rarity][1]
  if(rarity>=2){
   const beam=c.createLinearGradient(0,-150,0,0)
   beam.addColorStop(0,color+'00');beam.addColorStop(1,color+'88')
   c.fillStyle=beam;c.fillRect(-8-rarity,-150,16+rarity*2,150)
  }
  runGlow(0,0,34+rarity*5+Math.sin(time*5)*5,color)
  if(rarity>=3)circle(0,0,18+((time*30)%14),color+'88',2)
  c.fillStyle='#14282b';c.fillRect(-14,-14,28,28)
  c.strokeStyle=color;c.lineWidth=2.5;c.strokeRect(-14,-14,28,28)
  c.fillStyle=color;c.font='bold 18px serif';c.textAlign='center';c.fillText(slotOf(o.item.slot)?.glyph||'器',0,7)
 },
 shard(o){
  const color=heroes[o.hero].color
  runGlow(0,0,22,color)
  c.fillStyle=color;c.beginPath();c.moveTo(0,-13);c.lineTo(7,0);c.lineTo(0,13);c.lineTo(-7,0);c.fill()
  c.fillStyle='#ffffffaa';c.beginPath();c.moveTo(0,-10);c.lineTo(3,-1);c.lineTo(0,2);c.fill()
 },
 page(){
  runGlow(0,0,24,'#f4d48f')
  c.fillStyle='#efe2bf';c.fillRect(-9,-12,18,24)
  c.fillStyle='#8b5a2b';c.fillRect(-11,-14,22,4);c.fillRect(-11,10,22,4)
  c.fillStyle='#5a3a1a';c.fillRect(-5,-6,10,1.5);c.fillRect(-5,-2,10,1.5);c.fillRect(-5,2,7,1.5)
 },
 jade(){
  circle(0,0,15,'#86dfbd22');circle(0,3,10,'#2f6f55');circle(0,3,8,'#4fae86')
  c.fillStyle='#2f6f55';c.fillRect(-4,-9,8,5)
  c.fillStyle='#e9fff4';c.font='bold 10px serif';c.textAlign='center';c.fillText('◆',0,7)
 },
 stone(){
  c.rotate(.785);circle(0,0,12,'#9fd8ff2a')
  c.fillStyle='#8fc8ff';c.fillRect(-6,-6,12,12);c.fillStyle='#eaf6ff';c.fillRect(-5,-5,5,5)
 },
 bun(){
  circle(0,0,15,'#fff3d322');circle(0,2,10,'#f4ead4');circle(0,0,9,'#fff8ea')
  c.strokeStyle='#d8c19c';c.lineWidth=1.5;c.beginPath();c.arc(0,-3,4,0,Math.PI);c.stroke()
 },
 vortex(){
  for(let j=0;j<3;j++)circle(0,0,5+j*4,'#7ffed6',2)
  circle(Math.cos(time*6)*9,Math.sin(time*6)*9,3,'#e2fff4')
 },
 talisman(){
  c.rotate(Math.sin(time*3)*.15)
  c.fillStyle='#c33a2a';c.fillRect(-9,-13,18,26);c.fillStyle='#f6d27e';c.fillRect(-7,-11,14,22)
  c.fillStyle='#8a1c12';c.font='bold 14px serif';c.textAlign='center';c.fillText('雷',0,5)
 },
 chest(){
  runGlow(0,0,44+Math.sin(time*5)*6,'#ffd27a')
  c.fillStyle='#5b2c1c';c.fillRect(-16,-10,32,22)
  c.fillStyle='#8a4526';c.fillRect(-16,-16,32,9)
  c.fillStyle='#e8bf62';c.fillRect(-16,-8,32,3);c.fillRect(-3,-9,6,9);c.fillRect(-17,-16,3,28);c.fillRect(14,-16,3,28)
 }
}
function runDrawDrop(o){
 c.save();c.translate(o.x,o.y+Math.sin(time*4+o.x)*2)
 runDropArt[o.type](o)
 c.restore()
}
// filter(f) → false skips an effect (the 3D view draws some natively and the text ones on its overlay).
function runDrawEffects(filter){
 for(const f of effects){
  if(filter&&!filter(f))continue
  const k=f.life/f.max
  c.globalAlpha=Math.min(1,f.life/.4)
  if(f.damage){
   c.fillStyle=f.crit?'#ffb14a':'#fff1b7';c.font=(f.crit?'bold 24px':'bold 18px')+' Georgia'
   c.fillText(f.damage+(f.crit?'!':''),f.x-7,f.y-68+k*45)
  }else if(f.text){
   c.fillStyle=f.color;c.font='bold 17px Georgia';c.textAlign='center'
   c.fillText(f.text,f.x,f.y-40-(1-k)*52);c.textAlign='left'
  }else if(f.bolt){
   c.strokeStyle='#d6ecff';c.lineWidth=3;c.shadowColor='#8fc8ff';c.shadowBlur=16
   c.beginPath();c.moveTo(f.x+20,f.y-420)
   for(let j=1;j<=6;j++)c.lineTo(f.x+(j<6?Math.sin(j*7+f.x)*22:0),f.y-420+j*70)
   c.stroke();c.shadowBlur=0
  }else if(f.puff){
   for(let j=0;j<6;j++)circle(f.x+Math.cos(j*1.05)*(1-k)*40,f.y+Math.sin(j*1.05)*(1-k)*30,12*k+4,'#d8e4dc55')
  }else if(f.spark){
   circle(f.x,f.y-(1-k)*20,2.5,f.spark)
  }else if(f.ghost){
   const img=runTint(f.ghost,false),size=f.r*3.2
   c.globalAlpha=k*.45
   if(img){c.save();c.translate(f.x,f.y);c.scale(f.face,1);c.drawImage(img,-size*.6,-size*.58,size*1.2,size);c.restore()}
  }else{
   const radius=f.r*(1-k)
   circle(f.x,f.y,radius,f.color||'#a7fbe0',5)
   circle(f.x,f.y,radius*.91,'#fffacc',1)
  }
  c.globalAlpha=1
 }
 c.textAlign='left'
}
function runDrawVignette(){
 const g=c.createRadialGradient(W/2,H/2,Math.min(W,H)*.22,W/2,H/2,Math.hypot(W,H)*.54)
 g.addColorStop(0,'#031d1d00');g.addColorStop(1,run.hurtT>0?(runR3()&&r3On?(runMod.vig||'#ff5a4a7a'):'#9e271caa'):'#001419b5')
 c.fillStyle=g;c.fillRect(0,0,W,H)
}
function runDrawStick(){
 if(!stick)return
 const f=Math.max(1,Math.hypot(stick.dx,stick.dy)/44)
 circle(stick.x,stick.y,50,'#ffffff77',2);circle(stick.x+stick.dx/f,stick.y+stick.dy/f,19,'#ffffff88')
}

// Event telegraphs (world space unless noted).
function evPulse(speed=6){return .55+.45*Math.sin(time*speed)}
function evDrawChevrons(s){
 // Ambush warning: arrows on every side of the view, pointing in.
 const k=1-s.t/evWarn,R=Math.min(W,H)*.46
 c.globalAlpha=.35+.5*evPulse(10)
 c.fillStyle='#ff6a4a'
 for(let i=0;i<20;i++){
  const a=i/20*Math.PI*2+time*.2,r=R+(1-k)*60
  c.save();c.translate(p.x+Math.cos(a)*r,p.y+Math.sin(a)*r);c.rotate(a+Math.PI)
  c.beginPath();c.moveTo(26,0);c.lineTo(-14,18);c.lineTo(-5,0);c.lineTo(-14,-18);c.fill()
  c.restore()
 }
 c.globalAlpha=1
}
// Screen space: a coloured glow along every edge of the view.
function evDrawEdges(color,alpha){
 const g=c.createRadialGradient(W/2,H/2,Math.min(W,H)*.35,W/2,H/2,Math.hypot(W,H)*.55)
 g.addColorStop(0,color+'00');g.addColorStop(1,color)
 c.globalAlpha=Math.max(0,Math.min(1,alpha));c.fillStyle=g;c.fillRect(0,0,W,H);c.globalAlpha=1
}
function evDrawLanes(s){
 const k=1-Math.max(0,s.laneT)/3
 for(const l of s.lanes){
  const ex=l.x+l.dx*l.len,ey=l.y+l.dy*l.len
  c.strokeStyle='rgba(224,160,80,'+(.12+.22*k)+')';c.lineWidth=70
  c.beginPath();c.moveTo(l.x,l.y);c.lineTo(ex,ey);c.stroke()
  c.fillStyle='rgba(255,210,140,'+(.35+.5*k*evPulse(12))+')'
  const a=Math.atan2(l.dy,l.dx)
  for(let d=(time*260)%140;d<l.len;d+=140){
   c.save();c.translate(l.x+l.dx*d,l.y+l.dy*d);c.rotate(a)
   c.beginPath();c.moveTo(16,0);c.lineTo(-10,14);c.lineTo(-4,0);c.lineTo(-10,-14);c.fill()
   c.restore()
  }
 }
}
function evDrawRing(s){
 if(s.phase==='warn'){
  // Where the ring will stand: marks around you that lock in place when it fires.
  c.globalAlpha=.4+.5*evPulse(9)
  for(let i=0;i<16;i++){const a=i/16*Math.PI*2;circle(p.x+Math.cos(a)*360,p.y+Math.sin(a)*360,16,'#b07cff',3)}
  c.globalAlpha=1
  return
 }
 c.setLineDash([14,12]);circle(s.cx,s.cy,s.R,'#b07cff99',3);c.setLineDash([])
}
function evDrawGlint(pos,color){
 const k=evPulse(8)
 runGlow(pos.x,pos.y,40+20*k,color)
 c.strokeStyle=color;c.lineWidth=2
 c.beginPath();c.moveTo(pos.x-18*k,pos.y);c.lineTo(pos.x+18*k,pos.y);c.moveTo(pos.x,pos.y-26*k);c.lineTo(pos.x,pos.y+26*k);c.stroke()
}
function evDrawShrine(s){
 const {x,y}=s.spot,warn=s.phase==='warn',rise=warn?1-s.t/evWarn:1
 circle(x,y,evShrineR,'#86dfbd'+(warn?'14':'26'))
 circle(x,y,evShrineR,'#86dfbd',2)
 if(!warn&&s.hold>0){
  c.strokeStyle='#e9fff4';c.lineWidth=6;c.beginPath()
  c.arc(x,y,evShrineR-6,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(1,s.hold/3));c.stroke()
 }
 // A small stone lantern rising out of the ground.
 c.save();c.translate(x,y);c.globalAlpha=rise
 runGlow(0,-30,50+8*evPulse(4),'#86dfbd')
 c.fillStyle='#2a3d3b';c.fillRect(-16,-6,32,10);c.fillRect(-7,-40*rise,14,40*rise)
 c.fillStyle='#3c5753';c.beginPath();c.moveTo(-22,-40*rise);c.lineTo(0,-58*rise);c.lineTo(22,-40*rise);c.fill()
 c.fillStyle='#c9ffe9';c.fillRect(-4,-34*rise,8,10*rise)
 c.restore()
}
function evDrawDuel(e){
 const u=e.duel
 if(u.phase!=='aim')return
 const len=390,k=1-u.t/.75
 c.strokeStyle='rgba(255,90,70,'+(.18+.4*k)+')';c.lineWidth=e.r*2
 c.beginPath();c.moveTo(e.x,e.y);c.lineTo(e.x+u.ax*len,e.y+u.ay*len);c.stroke()
 c.strokeStyle='#ffd0c4';c.lineWidth=2
 c.beginPath();c.moveTo(e.x,e.y);c.lineTo(e.x+u.ax*len*k,e.y+u.ay*len*k);c.stroke()
}
// Screen space: an arrow on the view edge pointing at something off screen.
function evPointer(target,color){
 let dx=target.x-p.x,dy=target.y-p.y
 if(runR3()&&r3On){
  // 3D: the view is tilted, so judge by where the target projects on screen and point along the projected direction.
  const s=r3Project(target.x,target.y,0)
  if(s.on&&s.x>20*scale&&s.y>20*scale&&s.x<W*scale-20*scale&&s.y<H*scale-20*scale)return
  const a0=r3Project(p.x,p.y,0),len=Math.hypot(dx,dy)||1,b0=r3Project(p.x+dx/len*300,p.y+dy/len*300,0)
  dx=b0.x-a0.x;dy=b0.y-a0.y
  if(!dx&&!dy)return
 }else if(Math.abs(dx)<W/2-20&&Math.abs(dy)<H/2-20)return
 const a=Math.atan2(dy,dx),edge=Math.min((W/2-34)/Math.abs(Math.cos(a)),(H/2-34)/Math.abs(Math.sin(a)))
 c.save();c.translate(W/2+Math.cos(a)*edge,H/2+Math.sin(a)*edge);c.rotate(a)
 c.globalAlpha=.75+.25*evPulse(8);c.fillStyle=color;c.strokeStyle='#061416';c.lineWidth=2.5;c.lineJoin='round'
 c.beginPath();c.moveTo(20,0);c.lineTo(-11,14);c.lineTo(-4,0);c.lineTo(-11,-14);c.closePath();c.fill();c.stroke()
 c.restore();c.globalAlpha=1
}
function evDrawMoon(s){
 const k=s.phase==='warn'?1-s.t/evWarn:Math.min(1,s.t/1.5)
 c.fillStyle='rgba(120,12,8,'+(.24*k)+')';c.fillRect(0,0,W,H)
 evDrawEdges('#c0140a',.5*k)
 const x=W-90,y=86
 runGlow(x,y,110,'#ff3a2a')
 c.globalAlpha=k;circle(x,y,34,'#c8321f');circle(x-8,y-6,26,'#e2553a');c.globalAlpha=1
}

// ---------- main loop ----------
// runNow: the rAF time of the frame being drawn, the one clock every animation uses (r3core.js r3PaceClock).
let runLast=0,runHudAt=0,runNow=0
function runFrame(now){
 // Schedule first so one faulty hook cannot stop the loop.
 requestAnimationFrame(runFrame)
 // Frame pacing (r3core.js r3PaceGate): only every Nth display refresh renders, so frames are evenly spaced; a
 // skipped refresh does nothing else. tick() below takes whatever real time passed since the last rendered frame.
 if(typeof r3PaceGate==='function'&&!r3PaceGate(now))return
 const t0=performance.now();runNow=now
 let left=Math.min(.06,Math.max(0,(now-runLast)/1000));runLast=now
 while(left>1e-6&&state==='running'){const step=Math.min(left,1/60);tick(step);left-=step}
 draw()
 if(now-runHudAt>90){runHudAt=now;hud()}
 if(typeof r3PaceDone==='function')r3PaceDone(now,performance.now()-t0)
}
window.addEventListener('load',()=>{ready();runLast=performance.now();requestAnimationFrame(runFrame)})
