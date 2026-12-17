// terrain.js - wave 8 (owner: terrain, prefix ter). Solid terrain and breakable objects: the simulation (runSolids)
// and the Classic 2D drawing. Design: W8-SYSTEMS.md section E. Data contract for r3terrain.js: "Terrain API" in
// W8-SPEC.md. Every top-level name starts with ter.
//
// The field is an endless grid of 240x240 cells. Each cell holds at most one solid OR one cluster of 1-3 breakables,
// chosen by a hash of (cell, run seed). Only the cells within 5 of the hero's cell are alive (ter.solids, ter.breaks).

const terCell=240,terReach=5,terSpan=terReach*2+1,terMaxSolids=36,terMaxBreaks=26,terClear=400,terInset=42
const terHeroR=14,terFoot=10,terSS=2
// share of cells holding a breakable cluster (fix-terrain: .10 left whole screens without one)
const terBShare=.14
// ter.on: switch the whole feature off (before start) for tests. ter.testSeed: a number gives a fixed field.
const ter={on:true,seed:0,stage:0,cell:terCell,rev:0,solids:[],breaks:[],gone:new Set(),pools:[],
 ci:NaN,cj:NaN,gi:0,gj:0,testSeed:null,steelT:0,mindT:0,native3d:false}
// The hash shared with r3terrain.js (and documented in W8-SYSTEMS.md): uniform in [0,1).
function terHash(i,j,s){
 let h=Math.imul(i,0x27d4eb2d)^Math.imul(j,0x165667b1)^Math.imul(s+1,0x9e3779b1)
 h=Math.imul(h^h>>>15,0x85ebca6b);h=Math.imul(h^h>>>13,0xc2b2ae35)
 return ((h^h>>>16)>>>0)/4294967296
}
function terKey(i,j){return (i+32768)*65536+(j+32768)}

// ---------- type definitions per trial ----------
// solid: {type,name,shape:0 circle|1 box,r (bounding radius),w,d (box footprint at rot 0; circle: 2r),h,weight,look}
// breakable: {type,name,size:0 small|1 medium|2 special,r,h,hp,effect,look}
function terS(type,name,shape,a,b,h,weight){
 return shape?{type,name,shape,w:a,d:b,r:Math.hypot(a/2,b/2),h,weight,look:type}:{type,name,shape,r:a,w:a*2,d:a*2,h,weight,look:type}
}
function terB(type,name,size,effect){return {type,name,size,r:[16,20,20][size],h:[34,40,74][size],hp:[8,30,45][size],effect:effect||'',look:type}}
const terTypes=[
 {share:.28,solids:[terS('lantern','Stone Lantern',0,18,0,118,18),terS('bamboo','Bamboo Clump',0,34,0,330,42),
  terS('boulder','Garden Boulder',0,40,0,95,20),terS('wall','Court Wall',1,150,36,80,20),terS('pavilion','Tea Pavilion',0,70,0,240,10)],
  breaks:[terB('clayjar','Clay Jar',0),terB('teacrate','Tea Crate',1),terB('lanternstand','Paper-Lantern Stand',2,'fire')]},
 {share:.28,solids:[terS('brazier','Iron Brazier',0,20,0,80,20),terS('basalt','Basalt Boulder',0,42,0,95,25),
  terS('cpine','Charred Pine',0,22,0,340,20),terS('palisade','Palisade',1,150,36,90,20),terS('banner','War Banner',0,12,0,180,15)],
  breaks:[terB('ashurn','Ash Urn',0),terB('supplycrate','Supply Crate',1),terB('weaponrack','Weapon Rack',2,'steel')]},
 {share:.28,solids:[terS('stele','Moon Stele',1,64,30,140,30),terS('lantern','Stone Lantern',0,18,0,118,18),
  terS('spine','Snow Pine',0,22,0,340,28),terS('swall','Shrine Wall',1,150,36,80,20),terS('mpav','Moon-Viewing Pavilion',0,70,0,240,15)],
  breaks:[terB('offerjar','Offering Jar',0),terB('offertable','Offering Table',1),terB('incense','Incense Burner',2,'mind')]},
 {share:.26,solids:[terS('perch','Cormorant Post',0,14,0,110,25),terS('sampan','Beached Sampan',1,148,44,60,25),
  terS('willow','Weeping Willow',0,24,0,300,20),terS('flamp','Ferry Lamp',0,16,0,160,15),terS('hut','Stilt Hut',1,110,100,200,15)],
  breaks:[terB('fishbasket','Fish Basket',0),terB('winecask','Rice-Wine Cask',1),terB('reedlantern','Reed Lantern Stand',2,'fire')]},
 {share:.28,solids:[terS('fpine','Frost Pine',0,22,0,360,25),terS('stupa','Snow Stupa',0,30,0,170,25),
  terS('flagpole','Prayer-Flag Pole',0,12,0,280,15),terS('fwall','Cloister Wall',1,150,36,120,20),terS('bellframe','Bell Frame',1,110,60,240,15)],
  breaks:[terB('frostjar','Frosted Jar',0),terB('sutrabox','Sutra Box',1),terB('handbell','Bronze Hand-Bell',2,'bell')]},
 {share:.28,solids:[terS('rampart','Rammed-Earth Rampart',1,150,40,150,25),terS('cheval','Spiked Barricade',1,120,40,60,20),
  terS('cart','Supply Cart',1,110,60,70,20),terS('cairn','Border Cairn',0,26,0,75,20),terS('poplar','Desert Poplar',0,20,0,280,15)],
  breaks:[terB('waterjar','Water Jar',0),terB('rationcrate','Ration Crate',1),terB('spearrack','Spear Rack',2,'steel')]}
]

// ---------- the active window ----------
const terLive=new Map()                 // id -> object, everything in ter.solids / ter.breaks
const terGrid=new Array(terSpan*terSpan).fill(null)       // solid of each window cell
const terBGrid=new Array(terSpan*terSpan*3).fill(null)    // breakables of each window cell (up to 3)
const terCandS=[],terCandB=[]
const terByDist=(a,b)=>a.terD-b.terD

function terMakeSolid(i,j,T,seed){
 const key=terKey(i,j),id=key*4+3
 const old=terLive.get(id)
 if(old&&(!old.shatterT||time-old.shatterT<.7))return old
 if(ter.gone.has(id))return null
 let sum=0;for(const d of T.solids)sum+=d.weight
 let u=terHash(i,j,seed+1)*sum,def=T.solids[T.solids.length-1]
 for(const d of T.solids){if((u-=d.weight)<0){def=d;break}}
 const rot=def.shape&&terHash(i,j,seed+2)<.5?Math.PI/2:0
 const hw=def.shape?(rot?def.d:def.w)/2:def.r,hh=def.shape?(rot?def.w:def.d)/2:def.r
 const slack=Math.max(0,terCell/2-terInset-def.r)
 const x=i*terCell+(terHash(i,j,seed+3)*2-1)*slack,y=j*terCell+(terHash(i,j,seed+4)*2-1)*slack
 if(x*x+y*y<terClear*terClear)return null
 return {id,key,type:def.type,def,shape:def.shape,x,y,r:def.r,hw,hh,rot,h:def.h,
  yaw:def.shape?rot:terHash(i,j,seed+5)*Math.PI*2,shatterT:0,terD:0}
}
function terMakeBreaks(i,j,T,seed,out){
 const key=terKey(i,j),cx=i*terCell,cy=j*terCell
 const u=terHash(i,j,seed+6),n=u<.6?1:u<.9?2:3,a0=terHash(i,j,seed+7)*Math.PI*2
 for(let k=0;k<n;k++){
  const id=key*4+k,old=terLive.get(id)
  if(old&&(!old.deadT||time-old.deadT<.7)){out.push(old);continue}
  if(ter.gone.has(id))continue
  const rad=n===1?terHash(i,j,seed+8)*50:28+terHash(i,j,seed+8+k)*30,a=a0+k*Math.PI*2/3
  const x=cx+Math.cos(a)*rad,y=cy+Math.sin(a)*rad
  if(x*x+y*y<terClear*terClear)continue
  const v=terHash(i,j,seed+12+k),def=T.breaks[v<.6?0:v<.9?1:2]
  out.push({id,key,n:k,type:def.type,def,size:def.size,x,y,r:def.r,h:def.h,hp:def.hp,max:def.hp,hitT:-9,deadT:0,terD:0})
 }
}
// Rebuilds the active lists around window cell (ci,cj). Allocates only for cells that just came into view.
function terRefresh(ci,cj){
 const T=terTypes[ter.stage]||terTypes[0],seed=ter.seed
 ter.ci=ci;ter.cj=cj;ter.gi=ci-terReach;ter.gj=cj-terReach
 terCandS.length=0;terCandB.length=0
 const hx=p?p.x:0,hy=p?p.y:0
 for(let i=ci-terReach;i<=ci+terReach;i++)for(let j=cj-terReach;j<=cj+terReach;j++){
  const u=terHash(i,j,seed)
  if(u<T.share){const s=terMakeSolid(i,j,T,seed);if(s)terCandS.push(s)}
  else if(u<T.share+terBShare)terMakeBreaks(i,j,T,seed,terCandB)
 }
 for(const o of terCandS)o.terD=(o.x-hx)**2+(o.y-hy)**2
 for(const o of terCandB)o.terD=(o.x-hx)**2+(o.y-hy)**2
 terCandS.sort(terByDist);terCandB.sort(terByDist)
 if(terCandS.length>terMaxSolids)terCandS.length=terMaxSolids
 if(terCandB.length>terMaxBreaks)terCandB.length=terMaxBreaks
 // removed / added, compared through a mark
 const mark=++ter.rev
 for(const o of terCandS)o.terMark=mark
 for(const o of terCandB)o.terMark=mark
 for(const [id,o] of terLive)if(o.terMark!==mark){terLive.delete(id);gameEmit('terrain','remove',o)}
 ter.solids.length=0;ter.breaks.length=0
 terGrid.fill(null);terBGrid.fill(null)
 for(const o of terCandS){
  ter.solids.push(o)
  terGrid[(Math.floor((o.x+terCell/2)/terCell)-ter.gi)*terSpan+Math.floor((o.y+terCell/2)/terCell)-ter.gj]=o
  if(!terLive.has(o.id)){terLive.set(o.id,o);gameEmit('terrain','add',o)}
 }
 for(const o of terCandB){
  ter.breaks.push(o)
  const g=((Math.floor((o.x+terCell/2)/terCell)-ter.gi)*terSpan+Math.floor((o.y+terCell/2)/terCell)-ter.gj)*3
  terBGrid[g+(terBGrid[g]?terBGrid[g+1]?2:1:0)]=o
  if(!terLive.has(o.id)){terLive.set(o.id,o);gameEmit('terrain','add',o)}
 }
}
// New field for a run (or a new Ascent floor): call with the trial index.
function terReset(st){
 for(const o of terLive.values())gameEmit('terrain','remove',o)
 terLive.clear();ter.gone.clear()
 ter.solids.length=0;ter.breaks.length=0;terGrid.fill(null);terBGrid.fill(null)
 for(const q of ter.pools)q.t=0
 ter.stage=st>=0&&st<terTypes.length?st|0:0
 ter.seed=ter.stage*7919+(ter.testSeed!=null?ter.testSeed|0:Math.floor(Math.random()*1e6))
 ter.ci=ter.cj=NaN;ter.rev++
 terHeroPX=terHeroPY=NaN
}
function terClearAll(){
 for(const o of terLive.values())gameEmit('terrain','remove',o)
 terLive.clear();ter.solids.length=0;ter.breaks.length=0;terGrid.fill(null);terBGrid.fill(null)
 for(const q of ter.pools)q.t=0
 ter.ci=ter.cj=NaN;ter.rev++
}
function terSolidAt(i,j){
 const a=i-ter.gi,b=j-ter.gj
 if(a<0||a>=terSpan||b<0||b>=terSpan)return null
 const s=terGrid[a*terSpan+b]
 return s&&!s.shatterT?s:null
}

// ---------- collision ----------
let terNX=0,terNY=0         // surface normal of the last push (no allocation)
// Pushes circle o (radius r) out of solid s. Returns true when it overlapped.
function terPushOne(o,r,s){
 if(!s.shape){
  let dx=o.x-s.x,dy=o.y-s.y
  const m=s.r+r,d2=dx*dx+dy*dy
  if(d2>=m*m)return false
  let d=Math.sqrt(d2)
  if(d<1e-6){dx=1;dy=0;d=1}
  terNX=dx/d;terNY=dy/d;o.x=s.x+terNX*m;o.y=s.y+terNY*m
  return true
 }
 const qx=Math.max(s.x-s.hw,Math.min(s.x+s.hw,o.x)),qy=Math.max(s.y-s.hh,Math.min(s.y+s.hh,o.y))
 const dx=o.x-qx,dy=o.y-qy,d2=dx*dx+dy*dy
 if(d2>=r*r)return false
 if(d2>1e-9){
  const d=Math.sqrt(d2);terNX=dx/d;terNY=dy/d;o.x=qx+terNX*r;o.y=qy+terNY*r
 }else{
  // centre inside the box: out through the nearest face
  const ox=o.x-s.x,oy=o.y-s.y
  if(s.hw-Math.abs(ox)<s.hh-Math.abs(oy)){terNX=ox<0?-1:1;terNY=0;o.x=s.x+terNX*(s.hw+r)}
  else{terNX=0;terNY=oy<0?-1:1;o.y=s.y+terNY*(s.hh+r)}
 }
 return true
}
function terOverlap(x,y,r,s){
 if(!s.shape){const dx=x-s.x,dy=y-s.y,m=s.r+r;return dx*dx+dy*dy<m*m}
 const dx=x-Math.max(s.x-s.hw,Math.min(s.x+s.hw,x)),dy=y-Math.max(s.y-s.hh,Math.min(s.y+s.hh,y))
 return dx*dx+dy*dy<r*r
}
// Pushes {x,y} out of the solids near it; returns the solid it touched (or null). Sets terNX/terNY.
function terPush(o,r){
 if(!ter.solids.length)return null
 const i0=Math.floor((o.x-r+terCell/2)/terCell),i1=Math.floor((o.x+r+terCell/2)/terCell)
 const j0=Math.floor((o.y-r+terCell/2)/terCell),j1=Math.floor((o.y+r+terCell/2)/terCell)
 let hit=null
 for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
  const s=terSolidAt(i,j)
  if(s&&terPushOne(o,r,s))hit=s
 }
 return hit
}
function terBlocked(x,y,r){
 if(!ter.solids.length)return false
 const i0=Math.floor((x-r+terCell/2)/terCell),i1=Math.floor((x+r+terCell/2)/terCell)
 const j0=Math.floor((y-r+terCell/2)/terCell),j1=Math.floor((y+r+terCell/2)/terCell)
 for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const s=terSolidAt(i,j);if(s&&terOverlap(x,y,r,s))return true}
 return false
}
// Nearest point where a circle of radius r fits (a new {x,y}; call it rarely).
function terFree(x,y,r=20){
 const o={x,y}
 for(let k=0;k<6&&terPush(o,r);k++);
 return o
}

// ---------- breakables ----------
const terHitOpts={proc:false,src:'terrain'}
function terDamage(b,dmg){
 if(b.deadT||!(dmg>0))return
 b.hp-=dmg;b.hitT=time
 gameEmit('terrain','hit',b)
 if(b.hp<=0)terBreak(b)
}
// Damages every breakable in the circle (once per breakable per tick).
function terStrike(x,y,r,dmg){
 if(!ter.on)return
 const B=ter.breaks
 for(let k=0;k<B.length;k++){
  const b=B[k]
  if(b.deadT||b.hitT===time)continue
  const dx=b.x-x,dy=b.y-y,m=r+b.r
  if(dx>m||dx<-m||dy>m||dy<-m||dx*dx+dy*dy>=m*m)continue
  terDamage(b,dmg)
 }
}
// One step of a hero projectile (arts.js artStepShot): each breakable it crosses is hit once by it.
function terShot(s){
 if(!ter.on)return
 const B=ter.breaks
 for(let k=0;k<B.length;k++){
  const b=B[k]
  if(b.deadT)continue
  const dx=b.x-s.x,dy=b.y-s.y,m=(s.r||10)+b.r
  if(dx>m||dx<-m||dy>m||dy<-m||dx*dx+dy*dy>=m*m||s.hits?.has(b))continue
  s.hits?.add(b);terDamage(b,s.dmg)
 }
}
function terRoll(b,table){
 let u=Math.random()
 for(const [type,chance,value] of table){
  const k=type==='shard'||type==='gear'?runTune.loot:1
  if((u-=chance*k)<0){runDrop(type,b.x,b.y,{value,spread:14});return}
 }
}
const terSmallDrops=[['jade',.28,3],['bun',.07],['stone',.06]]
const terMediumDrops=[['jade',.40,8],['bun',.12],['stone',.12],['vortex',.06],['talisman',.04],['shard',.03],['gear',.004]]
function terBreak(b){
 if(b.deadT)return
 b.hp=0;b.deadT=time||1e-3;ter.gone.add(b.id);ter.rev++
 runDrop('qi',b.x,b.y,{value:b.size===1?5:3,spread:10})
 terRoll(b,b.size===1?terMediumDrops:terSmallDrops)
 const L=terLooks[ter.stage]||terLooks[0]
 runFx({x:b.x,y:b.y,r:b.r*2.4,color:L.debris,life:.35,max:.35})
 const ef=b.def.effect
 if(ef==='fire'){
  let q=ter.pools.find(q=>q.t<=0)
  if(!q){q={x:0,y:0,r:70,t:0,tick:0};if(ter.pools.length<6)ter.pools.push(q);else q=ter.pools[0]}
  q.x=b.x;q.y=b.y;q.t=4;q.tick=.2
  float(b.x,b.y-40,'Fire pool','#ff9a4a')
 }else if(ef==='steel'){
  if(ter.steelT<=0)runTune.heroDmg*=1.25
  ter.steelT=10;float(b.x,b.y-40,'Borrowed Steel +25%','#ffcf7a')
 }else if(ef==='mind'){
  if(ter.mindT<=0)runTune.qi*=1.3
  ter.mindT=12;float(b.x,b.y-40,'Clear Mind +30% qi','#a9deff')
 }else if(ef==='bell'){
  for(const e of foes)if(!e.dead&&(e.x-b.x)**2+(e.y-b.y)**2<220*220)e.stun=Math.max(e.stun,1.2)
  burst(b,220,'#ffd88a');float(b.x,b.y-40,'The bell rings','#ffd88a')
 }
 gameEmit('terrain','break',b)
}
function terShatter(s){
 s.shatterT=time||1e-3;ter.gone.add(s.id);ter.rev++
 runShake(.18);burst(s,s.r+40,(terLooks[ter.stage]||terLooks[0]).debris)
 gameEmit('terrain','shatter',s)
}

// ---------- the tick (game.js slot) ----------
let terHeroPX=NaN,terHeroPY=NaN
const terStepPt={x:0,y:0}
runSolids=dt=>{
 if(!ter.on||!p)return
 // 1. the window follows the hero
 const ci=Math.floor((p.x+terCell/2)/terCell),cj=Math.floor((p.y+terCell/2)/terCell)
 if(ci!==ter.ci||cj!==ter.cj)terRefresh(ci,cj)
 // 2. the hero: swept in short steps from where it was, so a Wind Step can never pass through
 const mx=p.x-terHeroPX,my=p.y-terHeroPY,md=Math.hypot(mx,my)
 if(md>10&&md<400){
  const n=Math.ceil(md/10);terStepPt.x=terHeroPX;terStepPt.y=terHeroPY
  for(let k=0;k<n;k++){terStepPt.x+=mx/n;terStepPt.y+=my/n;terPush(terStepPt,terHeroR)}
  p.x=terStepPt.x;p.y=terStepPt.y
 }
 terPush(p,terHeroR)
 terHeroPX=p.x;terHeroPY=p.y
 // 3. foes: push out, slide along the surface toward the hero's side; masters smash through
 for(let k=0;k<foes.length;k++){
  const e=foes[k]
  if(e.dead)continue
  if(e.boss){terMaster(e);continue}
  if(e.kind==='rider'||e.kind==='warden'&&e.ring)continue
  if(!terPush(e,e.r))continue
  e.kx=e.ky=0
  const tx=-terNY,ty=terNX,hx=p.x-e.x,hy=p.y-e.y,hd=Math.hypot(hx,hy)||1,dot=(tx*hx+ty*hy)/hd
  const side=Math.abs(dot)<.1?(e.seed<4.5?1:-1):dot>0?1:-1
  const step=e.stun>0?0:.9*e.speed*dt*side
  if(step){e.x+=tx*step;e.y+=ty*step;terPush(e,e.r)}
 }
 // 4. enemy missiles stop at solids (cover)
 for(let k=0;k<hazards.length;k++){
  const h=hazards[k]
  if(h.type==='missile'&&h.life>0&&terBlocked(h.x,h.y,3)){
   runFx({x:h.x,y:h.y,spark:'#e8d8b0',life:.3,max:.3})
   h.life=0;h.x=h.y=1e9
  }
 }
 // 5. drops never rest inside a solid (checked once each)
 for(let k=0;k<drops.length;k++){
  const d=drops[k]
  if(d.terOk)continue
  d.terOk=1
  if(terBlocked(d.x,d.y,10))for(let q=0;q<6&&terPush(d,10);q++);
 }
 // 6. the hero breaks what it touches
 const B=ter.breaks
 for(let k=0;k<B.length;k++){
  const b=B[k]
  if(b.deadT)continue
  const dx=b.x-p.x,dy=b.y-p.y,m=b.r+terHeroR
  if(dx*dx+dy*dy<m*m)terBreak(b)
 }
 // 7. timed effects: fire pools, buffs
 for(let k=0;k<ter.pools.length;k++){
  const q=ter.pools[k]
  if(q.t<=0)continue
  q.t-=dt
  if((q.tick-=dt)<=0){
   q.tick=.5
   for(let f=0;f<foes.length;f++){
    const e=foes[f]
    if(e.dead||!(e.hp>0))continue
    const dx=e.x-q.x,dy=e.y-q.y,m=q.r+e.r
    if(dx*dx+dy*dy<m*m)hit(e,p.damage*.6,terHitOpts)
   }
  }
 }
 if(ter.steelT>0&&(ter.steelT-=dt)<=0){ter.steelT=0;runTune.heroDmg/=1.25}
 if(ter.mindT>0&&(ter.mindT-=dt)<=0){ter.mindT=0;runTune.qi/=1.3}
}
// A master shatters every solid it reaches and breaks what it walks over.
function terMaster(e){
 const r=e.r+6
 const i0=Math.floor((e.x-r+terCell/2)/terCell),i1=Math.floor((e.x+r+terCell/2)/terCell)
 const j0=Math.floor((e.y-r+terCell/2)/terCell),j1=Math.floor((e.y+r+terCell/2)/terCell)
 for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
  const s=terSolidAt(i,j)
  if(s&&terOverlap(e.x,e.y,r,s))terShatter(s)
 }
 terStrike(e.x,e.y,r,999)
}

// ---------- hooks ----------
gameOn('prestart',()=>{ter.steelT=ter.mindT=0;if(ter.on)terReset(stage);else terClearAll()})
gameOn('lobby',()=>{terClearAll();ter.steelT=ter.mindT=0})
// rule 2: a hero hit on a foe also lands on breakables within 60 of it
gameOn('hit',(e,dmg)=>{
 if(!ter.on||!ter.breaks.length||!e)return
 const B=ter.breaks
 for(let k=0;k<B.length;k++){
  const b=B[k]
  if(b.deadT||b.hitT===time)continue
  const dx=b.x-e.x,dy=b.y-e.y
  if(dx>60||dx<-60||dy>60||dy<-60||dx*dx+dy*dy>=3600)continue
  terDamage(b,dmg)
 }
})
gameOn('hazard',(type,h)=>{if(type==='storm'&&ter.on)terStrike(h.x,h.y,h.r,30)})
// Event spots (shrine, thief, rival) never sit inside a solid.
gameOn('event',(phase,s)=>{
 if(!ter.on||!s||!s.spot||phase==='finish')return
 const f=terFree(s.spot.x,s.spot.y,40);s.spot.x=f.x;s.spot.y=f.y
})

// ---------- Classic 2D drawing ----------
// Looks per trial: [stone, stone dark, wood, wood dark, roof, roof dark, leaf x3, accent, glow, snow, debris]
function terLook(stone,stoneD,wood,woodD,roof,roofD,leaf,accent,glow,snow,debris){return {stone,stoneD,wood,woodD,roof,roofD,leaf,accent,glow,snow,debris}}
const terLooks=[
 terLook('#8c9a8e','#55645c','#6a4630','#3e2a1e','#2c3f3e','#1a2828',['#234439','#386053','#608366'],'#c8402c','#ffae54',false,'#b8a88a'),
 terLook('#4a403c','#2a2220','#6a4a2c','#3a2a1a','#3a2a24','#221814',['#1e1816','#2e2624','#4a3a30'],'#9a2a20','#ff8a3a',false,'#8a6a50'),
 terLook('#a6abc0','#626884','#4a3a48','#2a2230','#2a2a48','#1a1a30',['#2e4038','#3e5448','#e8eef6'],'#8a2a40','#a9deff',true,'#c8cce0'),
 terLook('#6a7470','#3a4442','#5a4632','#2a2420','#8a7650','#5a4a30',['#3a5440','#567a58','#7a9a6a'],'#c8402c','#ffb070',false,'#a89060'),
 terLook('#c8d0dc','#7a8494','#4a2c24','#2a1814','#3a1a18','#22100e',['#2e4038','#3a5246','#e8eef6'],'#8a2a22','#ffcf8a',true,'#e8eef6'),
 terLook('#9a8a70','#5e5040','#7a5a38','#4a3420','#6a4a2c','#3a2a1a',['#6a7a3a','#8a9a48','#b0a860'],'#3aa89a','#ffb050',false,'#c8a870')
]
function terE(g,x,y,rx,ry,col){g.fillStyle=col;g.beginPath();g.ellipse(x,y,rx,ry,0,0,7);g.fill()}
function terR(g,x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
function terPoly(g,col,pts){g.fillStyle=col;g.beginPath();g.moveTo(pts[0],pts[1]);for(let k=2;k<pts.length;k+=2)g.lineTo(pts[k],pts[k+1]);g.closePath();g.fill()}
function terGlow(g,x,y,rad,col){const q=g.createRadialGradient(x,y,1,x,y,rad);q.addColorStop(0,col+'aa');q.addColorStop(1,col+'00');g.fillStyle=q;g.fillRect(x-rad,y-rad,rad*2,rad*2)}
// a box seen from the front-top: front face hs tall, top face d deep
function terPrism(g,w,d,hs,top,front,line){
 // a box running north-south (turned 90 degrees): a long cast shadow and a bevelled top so it reads as a wall seen
 // from above, not as a tall column
 if(d>w*1.3&&hs>20)terPoly(g,'#04121455',[w/2,-d/2-hs*.6,w/2+hs*.75,-d/2-hs*.1,w/2+hs*.75,d/2+hs*.25,w/2,d/2])
 terR(g,-w/2,d/2-hs,w,hs,front);terR(g,-w/2,-d/2-hs,w,d,top)
 if(d>w*1.3&&hs>20){terR(g,-w/2,-d/2-hs,w*.22,d,'#ffffff26');terR(g,w/2-w*.26,-d/2-hs,w*.26,d,'#00000040')}
 if(line){g.strokeStyle=line;g.lineWidth=1.5;g.strokeRect(-w/2,-d/2-hs,w,d+hs);g.beginPath();g.moveTo(-w/2,d/2-hs);g.lineTo(w/2,d/2-hs);g.stroke()}
}
// roof-tile coping along the long side of a wall top, with a dark eave line on the front
function terTiles(g,w,d,hs,L){
 terR(g,-w/2,d/2-hs,w,4,L.roofD);g.strokeStyle=L.roofD;g.lineWidth=1
 if(w>=d){for(let x=-w/2+6;x<w/2;x+=8){g.beginPath();g.moveTo(x,-d/2-hs+2);g.lineTo(x,d/2-hs-1);g.stroke()};terR(g,-w/2,-hs-2,w,3,L.stoneD)}
 else{for(let y=-d/2-hs+6;y<d/2-hs;y+=8){g.beginPath();g.moveTo(-w/2+2,y);g.lineTo(w/2-2,y);g.stroke()};terR(g,-2,-d/2-hs,3,d,L.stoneD)}
}
function terCyl(g,r,hs,body,top,y0=0){terE(g,0,y0,r,r*.45,body);terR(g,-r,y0-hs,r*2,hs,body);terE(g,0,y0-hs,r,r*.45,top)}
function terRoof(g,w,y,hgt,col,edge){
 g.fillStyle=col;g.beginPath();g.moveTo(-w/2-8,y-4);g.quadraticCurveTo(-w/4,y,-w*.22,y-hgt);g.lineTo(w*.22,y-hgt);g.quadraticCurveTo(w/4,y,w/2+8,y-4);g.lineTo(w/2,y+4);g.lineTo(-w/2,y+4);g.closePath();g.fill()
 terR(g,-w/2,y,w,4,edge)
}
function terPine(g,hs,w,L,snow){
 terR(g,-3,-hs*.25,6,hs*.25+2,L.woodD)
 for(let v=0;v<5;v++){
  const yy=-hs*.18-v*hs*.17,ww=w*(1-v*.16)
  terPoly(g,L.leaf[v%2],[-ww,yy,0,yy-hs*.26,ww,yy])
  if(snow)terPoly(g,'#eef2f8',[-ww*.75,yy-hs*.04,0,yy-hs*.26,ww*.75,yy-hs*.04])
 }
}
function terBlob(g,x,y,rx,ry,cols,n,seed){
 let s=seed
 const r=()=>(s=s*16807%2147483647)/2147483647
 for(let k=0;k<n;k++){const a=r()*6.28,d=r();terE(g,x+Math.cos(a)*rx*d*.7,y+Math.sin(a)*ry*d*.7,rx*(.35+r()*.3),ry*(.35+r()*.3),cols[k%cols.length])}
}
function terStone(g,r,hs,L,dark){
 terE(g,0,-hs*.4,r,hs*.55+r*.25,dark?L.stoneD:L.stone)
 terE(g,-r*.25,-hs*.6,r*.55,hs*.3,dark?L.stone+'66':'#ffffff22')
 terE(g,r*.2,-hs*.1,r*.7,hs*.2,'#00000033')
}
// Painters: (g, w, d, hs, L, def) with the ground centre at (0,0); hs = drawn height.
const terPaint={
 lantern(g,w,d,hs,L){
  terCyl(g,15,8,L.stoneD,L.stone);terR(g,-5,-hs*.45,10,hs*.45-6,L.stone)
  terR(g,-12,-hs*.78,24,hs*.34,L.stoneD);terGlow(g,0,-hs*.62,40,L.glow);terR(g,-7,-hs*.74,14,hs*.24,L.glow)
  terPoly(g,L.roof,[-22,-hs*.76,0,-hs*.98,22,-hs*.76]);terE(g,0,-hs,4,4,L.stone)
  if(L.snow)terPoly(g,'#eef2f8',[-18,-hs*.8,0,-hs*.98,18,-hs*.8])
 },
 bamboo(g,w,d,hs,L){
  for(let k=0;k<7;k++){
   const x=-26+k*8.5+(k%2)*3,top=-hs*(.7+.3*((k*37)%10)/10)
   terR(g,x-3,top,6,-top,L.leaf[k%2?0:1]);for(let y=-12;y>top;y-=22)terR(g,x-4,y,8,2,'#183537')
  }
  terBlob(g,0,-hs*.82,44,30,L.leaf,26,11)
 },
 boulder(g,w,d,hs,L){terStone(g,40,hs,L)},
 basalt(g,w,d,hs,L){
  terStone(g,42,hs,L,true)
  g.strokeStyle='#ff7a3a';g.lineWidth=1.5;g.beginPath();g.moveTo(-20,-hs*.3);g.lineTo(-6,-hs*.45);g.lineTo(4,-hs*.3);g.lineTo(18,-hs*.55);g.stroke()
 },
 wall(g,w,d,hs,L){terPrism(g,w,d,hs,L.roof,L.stone,L.stoneD);terTiles(g,w,d,hs,L)},
 swall(g,w,d,hs,L){terPrism(g,w,d,hs,L.roof,L.stone,L.stoneD);terTiles(g,w,d,hs,L);if(L.snow)terR(g,-w/2,-d/2-hs,w,5,'#eef2f8')},
 fwall(g,w,d,hs,L){terPrism(g,w,d,hs,L.roof,L.accent,L.roofD);terR(g,-w/2,-d/2-hs,w,d*.4,'#eef2f8');terR(g,-w/2,d/2-8,w,8,L.stoneD)},
 rampart(g,w,d,hs,L){
  terPrism(g,w,d,hs,L.stone,L.wood,L.woodD)
  g.strokeStyle=L.woodD;g.lineWidth=1.3
  for(let y=d/2-hs+10;y<d/2;y+=11){g.beginPath();g.moveTo(-w/2,y);g.lineTo(w/2,y);g.stroke()}
  for(let x=-w/2;x<w/2-6;x+=20)terR(g,x,-d/2-hs-8,10,8,L.stone)
 },
 pavilion(g,w,d,hs,L){
  terE(g,0,0,66,30,L.stoneD)
  for(const x of [-48,48])for(const y of [-14,14])terR(g,x-3,y-hs*.62,6,hs*.62,L.accent)
  terRoof(g,150,-hs*.6,hs*.4,L.roof,L.roofD);terE(g,0,-hs,5,5,L.glow)
 },
 mpav(g,w,d,hs,L){
  terE(g,0,0,66,30,L.stoneD)
  for(const x of [-48,48])for(const y of [-14,14])terR(g,x-3,y-hs*.62,6,hs*.62,L.wood)
  terE(g,0,-hs*.66,76,18,L.roof);terE(g,0,-hs*.78,50,26,L.roof);terE(g,0,-hs*.82,44,18,L.snow?'#e8eef6':L.roofD)
  terE(g,0,-hs*.98,10,10,L.glow)
 },
 brazier(g,w,d,hs,L){
  for(const x of [-14,0,14])terR(g,x-1.5,-hs*.5,3,hs*.5,L.woodD)
  terPoly(g,L.stoneD,[-22,-hs*.55,22,-hs*.55,14,-hs*.35,-14,-hs*.35]);terGlow(g,0,-hs*.7,50,L.glow)
  terPoly(g,'#ff8a3a',[-16,-hs*.55,-6,-hs*1.1,2,-hs*.7,8,-hs*1.2,16,-hs*.55]);terPoly(g,'#ffe0a0',[-7,-hs*.55,0,-hs*.85,6,-hs*.55])
 },
 cpine(g,w,d,hs,L){
  terR(g,-6,-hs,12,hs,'#1a1412');g.strokeStyle='#1a1412';g.lineWidth=4;g.lineCap='round'
  for(let k=0;k<6;k++){const y=-hs*(.4+k*.1),s=k%2?1:-1;g.beginPath();g.moveTo(0,y);g.lineTo(s*(30-k*3),y-18);g.stroke()}
  terE(g,0,-hs*.25,8,4,'#ff6a2a88')
 },
 palisade(g,w,d,hs,L){
  terR(g,-w/2,-d/2-6,w,d+6,L.woodD)
  const along=w>=d,n=Math.round((along?w:d)/12)
  for(let k=0;k<n;k++){
   const x=along?-w/2+6+k*12:0,y=along?0:-d/2+6+k*12
   terR(g,x-5,y-hs,10,hs,k%2?L.wood:'#7a5634');terPoly(g,L.wood,[x-5,y-hs,x,y-hs-10,x+5,y-hs])
  }
 },
 banner(g,w,d,hs,L){
  terR(g,-2,-hs,4,hs,L.woodD)
  terPoly(g,L.accent,[2,-hs+4,40,-hs+8,36,-hs*.55,26,-hs*.6,18,-hs*.52,2,-hs*.58]);terR(g,2,-hs+4,38,3,'#3aa89a')
 },
 stele(g,w,d,hs,L){
  terPrism(g,w,d,hs,L.stone,L.stoneD,L.roofD)
  g.strokeStyle=L.stone;g.lineWidth=1.2
  for(let k=0;k<4;k++){const x=(k-1.5)*Math.min(w,d+10)*.22;g.beginPath();g.moveTo(x,d/2-hs+12);g.lineTo(x,d/2-10);g.stroke()}
  terE(g,0,-d/2-hs+d/2,Math.min(w,20)*.5,6,L.glow+'88')
 },
 spine(g,w,d,hs,L){terPine(g,hs,36,L,true)},
 fpine(g,w,d,hs,L){terPine(g,hs,38,L,true)},
 perch(g,w,d,hs,L){
  terR(g,-4,-hs,8,hs,L.woodD);terE(g,4,-hs-8,12,7,'#1a1e20');terPoly(g,'#1a1e20',[10,-hs-10,24,-hs-14,12,-hs-6]);terE(g,-4,-hs-4,8,3,'#1a1e20')
 },
 sampan(g,w,d,hs,L){
  g.save();if(d>w)g.rotate(Math.PI/2)
  terE(g,0,0,76,24,'#1c2526');terE(g,0,-4,70,18,L.wood);terE(g,0,-6,60,12,L.woodD);g.restore()
  const aw=d>w?16:28;terPoly(g,L.roof,[-aw,-2,-aw*.6,-hs*1.3,aw*.6,-hs*1.3,aw,-2]);terR(g,-aw*.6,-hs*1.3,aw*1.2,3,L.roofD)
 },
 willow(g,w,d,hs,L){
  terR(g,-6,-hs*.6,12,hs*.6,L.woodD);terBlob(g,0,-hs*.78,48,30,L.leaf,20,7)
  g.strokeStyle=L.leaf[2];g.lineWidth=2
  for(let k=0;k<12;k++){const x=-44+k*8;g.beginPath();g.moveTo(x,-hs*.8);g.quadraticCurveTo(x+4,-hs*.5,x-2,-hs*.25);g.stroke()}
 },
 flamp(g,w,d,hs,L){
  terR(g,-3,-hs,6,hs,L.woodD);terR(g,-14,-hs,22,4,L.woodD);terGlow(g,-10,-hs*.8,46,L.glow)
  terE(g,-10,-hs*.8,9,12,L.accent);terE(g,-10,-hs*.8,4,8,'#ffd8a8')
 },
 hut(g,w,d,hs,L){
  for(const x of [-w/2+8,w/2-8])for(const y of [-d/2+8,d/2-8])terR(g,x-3,y-hs*.35,6,hs*.35,L.woodD)
  g.save();g.translate(0,-hs*.35);terPrism(g,w-6,d-6,hs*.35,L.wood,L.wood,L.woodD)
  terPoly(g,L.roof,[-w/2-8,-d/2-hs*.2,0,-d/2-hs*.65,w/2+8,-d/2-hs*.2,w/2+8,d/2-hs*.35,-w/2-8,d/2-hs*.35]);g.restore()
 },
 stupa(g,w,d,hs,L){
  terPrism(g,56,40,12,L.stone,L.stoneD)
  terE(g,0,-hs*.38,26,hs*.28,'#e8eef6');terE(g,-8,-hs*.45,8,hs*.15,'#ffffff')
  terR(g,-4,-hs*.95,8,hs*.35,L.accent);for(let k=0;k<5;k++)terR(g,-7+k*.6,-hs*.66-k*hs*.06,14-k*1.2,3,'#b08a40')
 },
 flagpole(g,w,d,hs,L){
  terR(g,-2.5,-hs,5,hs,L.woodD);const cols=['#c8402c','#e8c040','#3a8ad0','#e8eef6','#3aa86a']
  for(const s of [-1,1])for(let k=0;k<7;k++){const x=s*(8+k*9),y=-hs+6+k*k*1.6+k*4;terR(g,x-3,y,6,8,cols[k%5])}
  g.strokeStyle='#00000055';g.lineWidth=1;g.beginPath();g.moveTo(-70,-hs+90);g.quadraticCurveTo(0,-hs+10,70,-hs+90);g.stroke()
 },
 bellframe(g,w,d,hs,L){
  for(const x of [-w/2+8,w/2-8])terR(g,x-5,-hs*.8,10,hs*.8,L.accent)
  terR(g,-w/2,-hs*.82,w,8,L.woodD);terRoof(g,w+10,-hs*.86,hs*.2,L.roof,L.roofD)
  if(L.snow)terPoly(g,'#eef2f8',[-w*.35,-hs*.9,-w*.2,-hs*1.04,w*.2,-hs*1.04,w*.35,-hs*.9])
  terPoly(g,'#b08a40',[-14,-hs*.3,-10,-hs*.72,10,-hs*.72,14,-hs*.3]);terR(g,-14,-hs*.34,28,4,'#7a5a28')
 },
 cheval(g,w,d,hs,L){
  const along=w>=d,n=Math.round((along?w:d)/22)
  g.strokeStyle=L.woodD;g.lineWidth=5;g.lineCap='round'
  for(let k=0;k<n;k++){
   const x=along?-w/2+11+k*22:0,y=along?0:-d/2+11+k*22
   g.beginPath();g.moveTo(x-12,y+8);g.lineTo(x+10,y-hs);g.moveTo(x+12,y+8);g.lineTo(x-10,y-hs);g.stroke()
  }
  g.lineWidth=4;g.strokeStyle=L.wood;g.beginPath()
  if(along){g.moveTo(-w/2,-hs*.4);g.lineTo(w/2,-hs*.4)}else{g.moveTo(0,-d/2-hs*.4);g.lineTo(0,d/2-hs*.4)}
  g.stroke()
 },
 cart(g,w,d,hs,L){
  terPrism(g,w,d,hs*.5,L.wood,L.woodD,'#2a1a10')
  for(const x of [-w/2+18,w/2-18]){terE(g,x,d/2-4,12,12,'#2a1a10');terE(g,x,d/2-4,5,5,L.wood)}
  terBlob(g,0,-d/2-hs*.4,w*.4,d*.25,['#c8b080','#a89060','#d8c098'],8,5)
 },
 cairn(g,w,d,hs,L){for(let k=0;k<4;k++)terE(g,(k%2?4:-3),-k*hs*.24-6,24-k*5,9-k,k%2?L.stone:L.stoneD);terR(g,-2,-hs-8,4,10,L.accent)},
 poplar(g,w,d,hs,L){terR(g,-5,-hs*.45,10,hs*.45,L.stone);terBlob(g,0,-hs*.7,30,hs*.3,L.leaf,22,3)},
 // breakables: jars, crates and specials share a few shapes with per-trial colours
 jar(g,L,c1,c2){terE(g,0,-14,14,14,c1);terR(g,-6,-32,12,6,c2);terE(g,0,-32,8,3,c2);terE(g,-5,-18,4,7,'#ffffff30')},
 crate(g,L,c1,c2){terPrism(g,34,26,24,c1,c2,'#1a120c');g.strokeStyle='#1a120c';g.lineWidth=1.3;g.beginPath();g.moveTo(-17,-11);g.lineTo(17,13);g.stroke()},
 cask(g,L){terE(g,0,-16,18,17,L.wood);terR(g,-18,-22,36,3,'#2a1a10');terR(g,-18,-10,36,3,'#2a1a10');terE(g,0,-32,10,4,L.woodD)},
 basket(g,L){terE(g,0,-10,16,11,'#a89060');g.strokeStyle='#6a5a3a';g.lineWidth=1;for(let k=-12;k<=12;k+=5){g.beginPath();g.moveTo(k,-18);g.lineTo(k,-2);g.stroke()};terE(g,0,-19,14,4,'#5a4a30')},
 stand(g,L){terR(g,-2,-70,4,70,L.woodD);terR(g,-14,-70,28,3,L.woodD);terGlow(g,0,-52,34,L.glow);terE(g,0,-52,11,15,L.accent);terE(g,0,-52,5,10,'#ffe0b0')},
 rack(g,L,spear){
  terR(g,-18,-46,4,46,L.woodD);terR(g,14,-46,4,46,L.woodD);terR(g,-20,-40,40,4,L.wood)
  g.strokeStyle='#c8ccd4';g.lineWidth=2;for(let k=-12;k<=12;k+=8){g.beginPath();g.moveTo(k,-2);g.lineTo(k+(spear?0:3),spear?-74:-56);g.stroke()}
  if(spear)for(let k=-12;k<=12;k+=8)terPoly(g,'#c8402c',[k-3,-64,k+3,-64,k,-58])
 },
 burner(g,L){terCyl(g,16,16,'#8a6a30','#b08a40',-4);terR(g,-14,-26,28,4,'#6a4a20');for(let k=0;k<3;k++)terE(g,-4+k*4,-36-k*10,5,7,'#ffffff22')},
 bell(g,L){terR(g,-18,-60,4,60,L.accent);terR(g,14,-60,4,60,L.accent);terR(g,-20,-62,40,5,L.woodD);terPoly(g,'#b08a40',[-10,-18,-7,-50,7,-50,10,-18]);terR(g,-11,-20,22,3,'#7a5a28')}
}
// which breakable painter and colours per type
const terBreakArt={
 clayjar:['jar','#a8643c','#6a3a22'],teacrate:['crate','#8a6a40','#5a4028'],lanternstand:['stand'],
 ashurn:['jar','#5a504a','#2a2220'],supplycrate:['crate','#7a5634','#4a3420'],weaponrack:['rack'],
 offerjar:['jar','#d8d0c0','#8a2a40'],offertable:['crate','#5a2a30','#3a1a20'],incense:['burner'],
 fishbasket:['basket'],winecask:['cask'],reedlantern:['stand'],
 frostjar:['jar','#9ab0c8','#eef2f8'],sutrabox:['crate','#8a2a22','#5a1a14'],handbell:['bell'],
 waterjar:['jar','#b08058','#6a4a30'],rationcrate:['crate','#a08050','#6a5030'],spearrack:['rack',null,null,true]
}
const terSprites=new Map()
function terSprite(o){
 const def=o.def,breakable=o.size!==undefined,key=ter.stage+'|'+def.type+'|'+(o.rot?1:0)
 let sp=terSprites.get(key)
 if(sp)return sp
 const L=terLooks[ter.stage]||terLooks[0]
 const w=breakable?o.r*2:o.hw*2,d=breakable?o.r*2:o.hh*2,hs=breakable?def.h:Math.min(165,def.h*.46)
 const halfW=Math.max(w,d)/2+70,top=hs+60,bottom=d/2+24
 const cv=document.createElement('canvas')
 cv.width=Math.ceil(halfW*2*terSS);cv.height=Math.ceil((top+bottom)*terSS)
 const g=cv.getContext('2d')
 g.scale(terSS,terSS);g.translate(halfW,top)
 if(breakable){const a=terBreakArt[def.type]||['jar','#888','#444'];terPaint[a[0]](g,L,a[1],a[2],a[3])}
 else (terPaint[def.type]||terPaint.boulder)(g,w,d,hs,L,def)
 sp={cv,ox:halfW,oy:top,w:halfW*2,h:top+bottom,top:hs}
 terSprites.set(key,sp)
 return sp
}
let terPoolCv=null
function terPoolSprite(){
 if(terPoolCv)return terPoolCv
 terPoolCv=document.createElement('canvas');terPoolCv.width=terPoolCv.height=160
 const g=terPoolCv.getContext('2d'),q=g.createRadialGradient(80,80,4,80,80,78)
 q.addColorStop(0,'#ffe0a0cc');q.addColorStop(.45,'#ff8a3aaa');q.addColorStop(.85,'#c8402c55');q.addColorStop(1,'#c8402c00')
 g.fillStyle=q;g.fillRect(0,0,160,160)
 for(let k=0;k<14;k++){const a=k*2.4,r=20+(k*13)%50;g.fillStyle='#ffd27a88';g.beginPath();g.ellipse(80+Math.cos(a)*r,80+Math.sin(a)*r*.8,5,9,0,0,7);g.fill()}
 return terPoolCv
}
function terNative3dOn(){return !!(ter.native3d||self.terNative3d||typeof r3Native!=='undefined'&&r3Native.terrain)}
function terVisible(o,pad){return Math.abs(o.x-p.x)<W/2+pad&&Math.abs(o.y-p.y)<H/2+pad}
function terBlit(o,sp,alpha){
 const x=o.x-sp.ox,y=o.y+terFoot-sp.oy
 if(alpha<1){c.globalAlpha=alpha;c.drawImage(sp.cv,x,y,sp.w,sp.h);c.globalAlpha=1}
 else c.drawImage(sp.cv,x,y,sp.w,sp.h)
}
// Flying debris for 0.6 s after a break or a shatter (deterministic per object).
function terDebris(o,age,n,size,col){
 const f=age/.6,fy=o.y+terFoot
 c.globalAlpha=Math.max(0,1-f)
 c.fillStyle=col
 for(let k=0;k<n;k++){
  const a=k*2.399+o.id%7,sp=(40+(k*37)%50)*size
  const x=o.x+Math.cos(a)*sp*age*1.6,y=fy-o.r*.6+Math.sin(a)*sp*age*.6-140*age+330*age*age
  c.fillRect(x-3*size,Math.min(fy+6,y)-2*size,6*size,4*size)
 }
 c.beginPath();c.ellipse(o.x,fy,o.r*(1+f*1.4),o.r*(.5+f*.6),0,0,7);c.strokeStyle=col;c.lineWidth=2;c.stroke()
 c.globalAlpha=1
}
// Under the foes and the hero: fire pools, shadows, breakables, and every solid standing behind the hero.
function terDrawUnder(all){
 if(!ter.on||!p||(!ter.solids.length&&!ter.breaks.length))return
 const L=terLooks[ter.stage]||terLooks[0],pool=terPoolSprite()
 for(const q of ter.pools)if(q.t>0&&terVisible(q,80)){
  c.globalAlpha=Math.min(1,q.t*2)*(.8+.2*Math.sin(time*13+q.x));c.drawImage(pool,q.x-q.r-10,q.y-q.r*.85-10,q.r*2+20,q.r*1.7+20);c.globalAlpha=1
 }
 c.fillStyle='#04121466'
 for(const s of ter.solids){
  if(s.shatterT||!terVisible(s,90))continue
  c.beginPath()
  if(s.shape)c.rect(s.x-s.hw-4,s.y+terFoot-s.hh*.8,s.hw*2+8,s.hh*1.8)
  else c.ellipse(s.x+4,s.y+terFoot+2,s.r*1.1,s.r*.75,0,0,7)
  c.fill()
 }
 for(const b of ter.breaks){
  if(!terVisible(b,60))continue
  if(b.deadT){const age=time-b.deadT;if(age<.6)terDebris(b,age,7,.8,L.debris);continue}
  terE(c,b.x+2,b.y+terFoot+2,b.r*1.05,b.r*.55,'#04121466')
  const sp=terSprite(b),shake=time-b.hitT<.15?Math.sin(time*90)*2.5:0
  if(shake){b.x+=shake;terBlit(b,sp,1);b.x-=shake}else terBlit(b,sp,1)
 }
 for(const s of ter.solids){
  if(s.shatterT){const age=time-s.shatterT;if(age<.6&&terVisible(s,90))terDebris(s,age,12,1.6,L.debris);continue}
  if((all||s.y<p.y)&&terVisible(s,220))terBlit(s,terSprite(s),1)
 }
}
// Over the hero: solids standing in front of it, faded when the hero is behind them.
function terDrawOver(){
 if(!ter.on||!p||!ter.solids.length)return
 for(const s of ter.solids){
  if(s.shatterT||s.y<p.y||!terVisible(s,220))continue
  const sp=terSprite(s),x0=s.x-sp.ox,y0=s.y+terFoot-sp.oy
  const behind=p.x+18>x0+40&&p.x-18<x0+sp.w-40&&p.y+30>y0+40&&p.y-30<s.y+terFoot
  terBlit(s,sp,behind?.45:1)
 }
}
// 3D before r3terrain.js takes over: a plain fallback on the under paint plane (off once it sets r3Native.terrain).
if(typeof r3Paint==='function')r3Paint('under',()=>{if(!terNative3dOn()&&state!=='ready')terDrawUnder(true)})
