// autododge.js — Dev bullet-hell auto-dodge steering and optional hazard-path overlay.
// Predicts trajectories of missiles, foes, storms, fissures, quakes, whirlpools, boss telegraphs,
// stampede/cavalry lanes and terrain solids, then selects minimal-motion safe paths (and timed
// Wind Steps when an impact cannot be walked out of). 100% deterministic, zero per-tick allocations.

const adPrefKey='mistbound.prefs.v1'
const adState={
 on:false,
 paths:false,
 prevDx:0,
 prevDy:0,
 active:false,
 danger:0,
 dashedAt:-9,
 targetX:0,
 targetY:0,
 moveN:0,
 circN:0,
 rayN:0,
 ringN:0
}

// Load saved dev toggle preferences (default: both off).
;(function adLoadPrefs(){
 try{
  const o=JSON.parse(localStorage.getItem(adPrefKey)||'{}')
  if(o&&typeof o==='object'){
   if(typeof o.devAutoDodge==='boolean')adState.on=o.devAutoDodge
   if(typeof o.devDodgePaths==='boolean')adState.paths=o.devDodgePaths
  }
 }catch{}
})()

function adSavePrefs(){
 try{
  let o={};try{o=JSON.parse(localStorage.getItem(adPrefKey)||'{}')||{}}catch{}
  if(!o||typeof o!=='object'||Array.isArray(o))o={}
  o.devAutoDodge=adState.on
  o.devDodgePaths=adState.paths
  localStorage.setItem(adPrefKey,JSON.stringify(o))
 }catch{}
}

// Only enabled for verified developer players (#0–10) online, or offline local dev builds without cloud auth.
function autoDodgeAllowed(){
 if(typeof cloud==='object'&&cloud.number!=null){
  return Number.isInteger(cloud.number)&&cloud.number>=0&&cloud.number<=10
 }
 if(typeof location==='object'&&(location.protocol==='file:'||location.hostname==='localhost'||location.hostname==='127.0.0.1')){
  return !(typeof cloud==='object'&&cloud.ready)
 }
 return false
}

function autoDodgeSet(on){
 const next=!!on&&autoDodgeAllowed()
 if(adState.on===next)return
 adState.on=next
 adState.prevDx=0;adState.prevDy=0;adState.active=false;adState.danger=0
 if(autoDodgeAllowed())adSavePrefs()
 if(typeof hudUi==='object'&&hudUi.live){hudUi.chipN=0;if(typeof hudChips==='function')hudChips()}
 if(typeof hudUi==='object'&&hudUi.mode==='pause'&&typeof hudSetSync==='function')hudSetSync(modal)
}

function autoDodgePathsSet(on){
 const next=!!on&&autoDodgeAllowed()
 if(adState.paths===next)return
 adState.paths=next
 if(autoDodgeAllowed())adSavePrefs()
 if(typeof hudUi==='object'&&hudUi.mode==='pause'&&typeof hudSetSync==='function')hudSetSync(modal)
}

function adReset(){
 adState.prevDx=0;adState.prevDy=0;adState.active=false;adState.danger=0
 adState.dashedAt=-9;adState.moveN=adState.circN=adState.rayN=adState.ringN=0
}

// ---------- preallocated threat pools & trajectory scratch buffers ----------
const AD_MAX_MOVE=128,AD_MAX_CIRC=48,AD_MAX_RAY=48,AD_MAX_RING=8
const AD_HORIZON=0.92
const AD_T=[0,0.08,0.18,0.32,0.50,0.72,0.92]
const AD_SEGS=AD_T.length-1
const AD_DIRS=24

const adDirX=new Float64Array(AD_DIRS)
const adDirY=new Float64Array(AD_DIRS)
for(let i=0;i<AD_DIRS;i++){
 const a=i*Math.PI*2/AD_DIRS
 adDirX[i]=Math.cos(a);adDirY[i]=Math.sin(a)
}
const AD_DASH_DIRS=16
const adDashX=new Float64Array(AD_DASH_DIRS)
const adDashY=new Float64Array(AD_DASH_DIRS)
for(let i=0;i<AD_DASH_DIRS;i++){
 const a=i*Math.PI*2/AD_DASH_DIRS
 adDashX[i]=Math.cos(a);adDashY[i]=Math.sin(a)
}

// Moving circles: missiles, riders, foes, dashing rivals, charging boss, predicted shots.
const adMove=Array.from({length:AD_MAX_MOVE},()=>({
 x:0,y:0,vx:0,vy:0,rHit:0,rPad:0,t0:0,t1:0,w:1,homeGrow:0,kind:0
}))
// Timed / static circles: storms, whirlpool core/pull, boss blink/whirl telegraphs.
const adCirc=Array.from({length:AD_MAX_CIRC},()=>({
 x:0,y:0,rHit:0,rPad:0,t0:0,t1:0,w:1,isStorm:false,isWhirl:false,pull:0,pullR:0
}))
// Corridors / rays: fissures, boss cross, stampede/cavalry lanes, rival aim, boss charge telegraph.
const adRay=Array.from({length:AD_MAX_RAY},()=>({
 x:0,y:0,dx:1,dy:0,len:0,wHit:0,wPad:0,t0:0,t1:0,w:1
}))
// Expanding rings: quake hazards and boss quake wind-up.
const adRing=Array.from({length:AD_MAX_RING},()=>({
 x:0,y:0,r0:0,speed:0,rMax:0,halfW:0,padW:0,t0:0,tEnd:0,w:1
}))

// Crowd points for open-space tie-breaking (nearby foes).
const AD_MAX_CROWD=96
const adCrowdX=new Float64Array(AD_MAX_CROWD)
const adCrowdY=new Float64Array(AD_MAX_CROWD)
let adCrowdN=0,adNearFoes=0,adClosestFoe=1e9

// Candidate trajectory scratch arrays (7 points along [0..AD_HORIZON]).
const adPathX=new Float64Array(AD_SEGS+1)
const adPathY=new Float64Array(AD_SEGS+1)
const adBestX=new Float64Array(AD_SEGS+1)
const adBestY=new Float64Array(AD_SEGS+1)
const adPt={x:0,y:0}
const adOut={dx:0,dy:0}

function adPushMove(x,y,vx,vy,rHit,rPad,t0,t1,w,homeGrow,kind){
 if(adState.moveN>=AD_MAX_MOVE||t1<=t0)return
 const m=adMove[adState.moveN++]
 m.x=x;m.y=y;m.vx=vx;m.vy=vy;m.rHit=rHit;m.rPad=rPad
 m.t0=t0;m.t1=t1;m.w=w;m.homeGrow=homeGrow;m.kind=kind
}
function adPushCirc(x,y,rHit,rPad,t0,t1,w,isStorm,isWhirl,pull,pullR){
 if(adState.circN>=AD_MAX_CIRC)return
 const c=adCirc[adState.circN++]
 c.x=x;c.y=y;c.rHit=rHit;c.rPad=rPad;c.t0=t0;c.t1=t1;c.w=w
 c.isStorm=!!isStorm;c.isWhirl=!!isWhirl;c.pull=pull||0;c.pullR=pullR||0
}
function adPushRay(x,y,dx,dy,len,wHit,wPad,t0,t1,w){
 if(adState.rayN>=AD_MAX_RAY)return
 const r=adRay[adState.rayN++]
 r.x=x;r.y=y;r.dx=dx;r.dy=dy;r.len=len;r.wHit=wHit;r.wPad=wPad;r.t0=t0;r.t1=t1;r.w=w
}
function adPushRing(x,y,r0,speed,rMax,halfW,padW,t0,w){
 if(adState.ringN>=AD_MAX_RING||speed<=0||r0>=rMax)return
 const g=adRing[adState.ringN++]
 g.x=x;g.y=y;g.r0=r0;g.speed=speed;g.rMax=rMax;g.halfW=halfW;g.padW=padW
 g.t0=t0;g.tEnd=t0+(rMax-r0)/speed;g.w=w
}

// ---------- threat collection ----------
function adCollectThreats(){
 adState.moveN=adState.circN=adState.rayN=adState.ringN=0
 adCrowdN=0;adNearFoes=0;adClosestFoe=1e9
 const hx=p.x,hy=p.y
 const frenzy=typeof evMoon==='function'&&evMoon()?1.2:1

 // 1. Active hazards (missiles, storms, quakes, whirlpools, fissures)
 for(let i=0;i<hazards.length;i++){
  const h=hazards[i]
  if(h.type==='missile'){
   if(h.life<=0)continue
   const dx=h.x-hx,dy=h.y-hy
   if(dx*dx+dy*dy>720*720)continue
   // Skip missiles clearly moving away and already outside danger radius.
   const d2=dx*dx+dy*dy
   if(d2>64*64&&dx*h.vx+dy*h.vy>0)continue
   adPushMove(h.x,h.y,h.vx,h.vy,18,32,0,Math.min(h.life,1.15),1.7,0,1)
  }else if(h.type==='storm'){
   if(h.life<=0)continue
   const dx=h.x-hx,dy=h.y-hy,reach=h.r+260
   if(dx*dx+dy*dy>reach*reach)continue
   const rooted=run&&Math.hypot(hx-run.stormX,hy-run.stormY)<80&&time-run.stormT<20
   adPushCirc(h.x,h.y,h.r+4,h.r+20,Math.max(0,h.life),Math.max(0,h.life)+0.05,rooted?2.8:2.2,true,false,0,0)
  }else if(h.type==='quake'){
   if(h.done||h.r>=h.max)continue
   const dx=h.x-hx,dy=h.y-hy,reach=h.max+180
   if(dx*dx+dy*dy>reach*reach)continue
   adPushRing(h.x,h.y,h.r,h.speed,h.max,20,38,0,2.3)
  }else if(h.type==='whirl'){
   if(h.life<=0)continue
   const dx=h.x-hx,dy=h.y-hy,reach=h.r+220
   if(dx*dx+dy*dy>reach*reach)continue
   adPushCirc(h.x,h.y,h.core+8,h.core+30,0,Math.min(h.life,1.2),1.9,false,true,h.pull,h.r)
  }else if(h.type==='fissure'){
   if(h.done)continue
   const dx=h.x-hx,dy=h.y-hy,reach=h.len+180
   if(dx*dx+dy*dy>reach*reach)continue
   const t0=Math.max(0,h.delay||0),t1=t0+Math.max(0.05,h.life)
   const wHit=(h.w||30)+12,wPad=wHit+20
   for(let j=0;j<h.n;j++){
    const a=h.a+j*Math.PI*2/h.n
    adPushRay(h.x,h.y,Math.cos(a),Math.sin(a),h.len,wHit,wPad,t0,t1,2.2)
   }
  }
 }

 // 2. Live foes
 for(let i=0;i<foes.length;i++){
  const e=foes[i]
  if(e.dead)continue
  const kind=e.kind
  if(kind==='thief')continue
  const dx=e.x-hx,dy=e.y-hy,d2=dx*dx+dy*dy
  const fast=kind==='rider'||kind==='rival'||e.boss
  const maxD=fast?720:420
  if(d2>maxD*maxD)continue
  const d=Math.sqrt(d2)||1

  // Crowd pressure tracking (non-rider nearby foes)
  if(kind!=='rider'&&d<360){
   if(adCrowdN<AD_MAX_CROWD){adCrowdX[adCrowdN]=e.x;adCrowdY[adCrowdN]=e.y;adCrowdN++}
   if(d<195)adNearFoes++
   const edgeD=d-e.r-14
   if(edgeD<adClosestFoe)adClosestFoe=edgeD
  }

  const pace=foeHas(e,'stun')?0:(foeHas(e,'slow')?0.65:1)*(e.boss?1:frenzy)
  const tStart=foeHas(e,'stun')?e.stun:0
  if(tStart>AD_HORIZON)continue

  const touch=e.duel?.phase==='dash'?26:e.dmg
  if(!touch)continue

  const rHit=e.r+16
  let rPad=e.r+36
  let vx=0,vy=0,homeGrow=0,tEnd=AD_HORIZON,w=e.boss?1.9:e.elite?1.5:1.15,mk=2

  if(kind==='rider'&&e.lane){
   const spd=e.speed*pace
   vx=e.lane.dx*spd;vy=e.lane.dy*spd
   tEnd=Math.min(e.life||1.2,1.15)
   // Skip riders already past us and moving away
   if(d>rPad+30&&dx*vx+dy*vy>0)continue
   w=1.65;mk=1
  }else if(kind==='rival'&&e.duel){
   const u=e.duel
   if(u.phase==='dash'){
    vx=u.ax*780*pace;vy=u.ay*780*pace
    tEnd=Math.min(u.t||0.5,0.6)
    w=2.1;mk=1
   }else if(u.phase==='aim'){
    // Telegraph corridor for the imminent 780 u/s dash
    const t0=Math.max(0,u.t-0.05)
    adPushRay(e.x,e.y,u.ax,u.ay,410,e.r+18,e.r+38,t0,u.t+0.5,2.1)
    vx=0;vy=0;w=1.3
   }else if(u.phase==='chase'){
    const spd=e.speed*pace
    vx=-dx/d*spd;vy=-dy/d*spd;homeGrow=spd*0.35
   }
  }else if(e.boss){
   if(e.wind>0){
    vx=0;vy=0
   }else if(e.charge>2.55&&e.vx!==undefined){
    vx=e.vx*520*pace;vy=e.vy*520*pace
    tEnd=Math.min(e.charge-2.55,0.5)
    w=2.2;mk=1
   }else{
    const spd=e.speed*pace
    vx=-dx/d*spd;vy=-dy/d*spd;homeGrow=spd*0.35
    // Boss charge wind-up (charge < 0.75): boss re-aims until charge hits 0, so widen spacing
    // cushion to keep room to sidestep the 520 u/s lunge on foot without burning a Wind Step.
    if(e.charge<0.75){
     rPad=Math.max(rPad,e.r+135)
     w=1.8
    }
    // Final moment before charge locks: model the 520 u/s lunge so close-range wrap frames never clip.
    if(e.charge<0.14){
     const t0=Math.max(0,e.charge)
     adPushMove(e.x,e.y,-dx/d*520*pace,-dy/d*520*pace,rHit,e.r+50,t0,t0+0.45,2.2,0,1)
    }
   }
  }else if(kind==='archer'){
   const dir=d>340?1:d<250?-0.7:0
   const spd=e.speed*dir*pace
   vx=-dx/d*spd;vy=-dy/d*spd
   // Anticipate imminent arrow release
   if(pace>0&&e.cd<0.35&&d<560){
    const t0=Math.max(0,e.cd)
    adPushMove(e.x,e.y,-dx/d*310,-dy/d*310,18,32,t0,Math.min(t0+1.1,1.2),1.45,0,3)
   }
  }else if(kind==='warden'&&e.ring){
   const tx=e.ring.s.cx+Math.cos(e.ring.a)*e.ring.s.R
   const ty=e.ring.s.cy+Math.sin(e.ring.a)*e.ring.s.R
   const rx=tx-e.x,ry=ty-e.y,rd=Math.hypot(rx,ry)
   if(rd>1){const spd=Math.max(e.speed,130)*pace;vx=rx/rd*spd;vy=ry/rd*spd}
   homeGrow=20
  }else{
   const spd=e.speed*pace
   vx=-dx/d*spd;vy=-dy/d*spd
   homeGrow=spd*0.35
  }

  // Account for knockback impulse (decays as exp(-10*t))
  if(e.kx||e.ky){vx+=e.kx*0.32;vy+=e.ky*0.32}

  adPushMove(e.x,e.y,vx,vy,rHit,rPad,tStart,tEnd,w,homeGrow,mk)
 }

 // 3. Boss special attack telegraphs (wind > 0)
 if(boss&&!boss.dead&&boss.wind>0&&boss.special){
  const atk=boss.special.attack,wt=Math.max(0,boss.wind)
  if(atk==='volley'&&boss.aim!==undefined){
   for(let i=-3;i<=3;i++){
    const a=boss.aim+i*0.15
    adPushMove(boss.x,boss.y,Math.cos(a)*300,Math.sin(a)*300,18,32,wt,Math.min(wt+1.3,1.6),1.65,0,3)
   }
  }else if(atk==='quake'){
   adPushRing(boss.x,boss.y,boss.r,360,560,20,36,wt,1.7)
  }else if(atk==='blink'&&boss.to){
   const bx=boss.to.x,by=boss.to.y
   adPushCirc(bx,by,boss.r+22,boss.r+48,Math.max(0,wt-0.1),wt+0.5,2.0,false,false,0,0)
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    adPushMove(bx,by,Math.cos(a)*230,Math.sin(a)*230,18,30,wt,Math.min(wt+1.2,1.5),1.45,0,3)
   }
  }else if(atk==='whirl'&&boss.to){
   adPushCirc(boss.to.x,boss.to.y,54,155,wt,wt+2.4,1.8,false,false,0,0)
  }else if(atk==='cross'){
   const o=boss.org||boss
   for(let j=0;j<4;j++){
    const a=boss.aim+j*Math.PI/2
    adPushRay(o.x,o.y,Math.cos(a),Math.sin(a),620,42,62,wt,wt+0.3,2.2)
   }
   for(let j=0;j<4;j++){
    const a=boss.aim+Math.PI/4+j*Math.PI/2
    adPushRay(o.x,o.y,Math.cos(a),Math.sin(a),620,40,56,wt+0.7,wt+1.0,0.9)
   }
  }else if(atk==='cavalry'&&boss.lanes){
   for(let i=0;i<boss.lanes.length;i++){
    const l=boss.lanes[i]
    adPushRay(l.x,l.y,l.dx,l.dy,l.len,46,60,Math.max(0,wt-0.1),wt+1.4,1.8)
   }
  }
 }

 // 4. Event telegraphs (Stampede marked lanes)
 if(run&&run.ev&&run.ev.id==='stampede'&&run.ev.lanes){
  const lt=Math.max(0,run.ev.laneT||0)
  for(let i=0;i<run.ev.lanes.length;i++){
   const l=run.ev.lanes[i]
   adPushRay(l.x,l.y,l.dx,l.dy,l.len,46,60,Math.max(0,lt-0.1),lt+1.4,1.8)
  }
 }
}

// ---------- trajectory simulation & scoring ----------
function adHasTerrain(){
 return typeof ter==='object'&&ter&&ter.on&&ter.solids.length>0&&typeof terPush==='function'
}

// Simulates candidate velocity (hvx, hvy) over AD_T[0..AD_SEGS], applying desert gust,
// whirlpool pull, and solid terrain collision. Returns total terrain push-back distance.
function adSimPath(hvx,hvy,useTer){
 const gust=run&&run.gust?run.gust:null
 let cx=p.x,cy=p.y,blocked=0
 adPathX[0]=cx;adPathY[0]=cy
 for(let s=0;s<AD_SEGS;s++){
  const t0=AD_T[s],t1=AD_T[s+1],dt=t1-t0
  let nx=cx+hvx*dt,ny=cy+hvy*dt
  if(gust&&t0<gust.t){
   const gdt=Math.min(dt,gust.t-t0)
   nx+=gust.dx*55*gdt;ny+=gust.dy*55*gdt
  }
  for(let j=0;j<adState.circN;j++){
   const c=adCirc[j]
   if(!c.isWhirl||t0>=c.t1)continue
   const wx=c.x-cx,wy=c.y-cy,wd=Math.hypot(wx,wy)
   if(wd<c.pullR&&wd>0.5){
    const ps=Math.min(wd,c.pull*dt*(0.4+0.6*(1-wd/c.pullR)))
    nx+=wx/wd*ps;ny+=wy/wd*ps
   }
  }
  if(useTer){
   adPt.x=nx;adPt.y=ny
   if(terPush(adPt,terHeroR)){
    blocked+=Math.hypot(adPt.x-nx,adPt.y-ny)
    nx=adPt.x;ny=adPt.y
   }
  }
  cx=nx;cy=ny
  adPathX[s+1]=cx;adPathY[s+1]=cy
 }
 return blocked
}

// Interpolates simulated hero path at time t ∈ [0, AD_HORIZON]. Writes into adPt.
function adSampleAt(t){
 if(t<=0){adPt.x=adPathX[0];adPt.y=adPathY[0];return}
 if(t>=AD_HORIZON){adPt.x=adPathX[AD_SEGS];adPt.y=adPathY[AD_SEGS];return}
 for(let s=0;s<AD_SEGS;s++){
  const t0=AD_T[s],t1=AD_T[s+1]
  if(t<=t1){
   const u=(t-t0)/(t1-t0)
   adPt.x=adPathX[s]+(adPathX[s+1]-adPathX[s])*u
   adPt.y=adPathY[s]+(adPathY[s+1]-adPathY[s])*u
   return
  }
 }
 adPt.x=adPathX[AD_SEGS];adPt.y=adPathY[AD_SEGS]
}

// Evaluates threat cost along the current adPathX/adPathY buffer.
// Writes detailed flags into adEvalRes so caller knows imminent collision & storm status.
const adEvalRes={cost:0,threat:0,imminent:0,imminentStorm:0}

function adEvalPath(heroSpeed){
 let cost=0,threat=0,imminent=0,imminentStorm=0
 const mN=adState.moveN,cN=adState.circN,rN=adState.rayN,gN=adState.ringN

 // 1. Moving circles: exact Closest Point of Approach per sub-segment (zero tunneling!)
 for(let i=0;i<mN;i++){
  const m=adMove[i]
  let bestHitPen=0,bestPadPen=0
  for(let s=0;s<AD_SEGS;s++){
   const t0=AD_T[s],t1=AD_T[s+1]
   if(t1<=m.t0||t0>=m.t1)continue
   const a=t0>m.t0?t0:m.t0
   const b=t1<m.t1?t1:m.t1
   const invDt=1/(t1-t0)
   const svx=(adPathX[s+1]-adPathX[s])*invDt
   const svy=(adPathY[s+1]-adPathY[s])*invDt
   const hxA=adPathX[s]+svx*(a-t0),hyA=adPathY[s]+svy*(a-t0)
   const txA=m.x+m.vx*(a-m.t0),tyA=m.y+m.vy*(a-m.t0)
   const rx=hxA-txA,ry=hyA-tyA
   const rvx=svx-m.vx,rvy=svy-m.vy
   const span=b-a,vv=rvx*rvx+rvy*rvy
   let u=0
   if(vv>1e-6){
    u=-(rx*rvx+ry*rvy)/vv
    if(u<0)u=0;else if(u>span)u=span
   }
   const dx=rx+rvx*u,dy=ry+rvy*u
   const tHit=a+u
   const rEff=m.rHit+(m.homeGrow?m.homeGrow*(tHit<0.45?tHit:0.45):0)
   const rPad=m.rPad>rEff+10?m.rPad:rEff+16
   const d2=dx*dx+dy*dy
   if(d2>=rPad*rPad)continue
   const d=Math.sqrt(d2)
   if(d<rEff){
    const pen=m.w*(1800+(rEff-d)*48)/(0.10+tHit)
    if(pen>bestHitPen)bestHitPen=pen
    if(tHit<=0.16)imminent+=pen
   }else{
    const f=(rPad-d)/(rPad-rEff)
    const pen=m.w*260*f*f/(0.14+tHit)
    if(pen>bestPadPen)bestPadPen=pen
   }
  }
  const add=bestHitPen>bestPadPen?bestHitPen:bestPadPen
  if(add>0){cost+=add;threat+=add}
 }

 // 2. Timed circles (storms, whirlpools, blink/whirl telegraphs)
 for(let i=0;i<cN;i++){
  const c=adCirc[i]
  if(c.isStorm){
   const tEval=c.t0<AD_HORIZON?c.t0:AD_HORIZON
   adSampleAt(tEval)
   const d=Math.hypot(adPt.x-c.x,adPt.y-c.y)
   const rem=c.t0>tEval?c.t0-tEval:0
   const need=c.rHit-d
   const canWalk=heroSpeed*(rem>0.05?rem-0.05:0)
   if(need>canWalk){
    const pen=c.w*(2400+(need-canWalk)*55)/(0.10+c.t0)
    cost+=pen;threat+=pen
    // Cannot walk out before detonation and burst is imminent -> dash!
    if(c.t0<=0.18&&c.rHit-Math.hypot(adPathX[0]-c.x,adPathY[0]-c.y)>heroSpeed*Math.max(0,c.t0-0.03)){
     imminentStorm+=pen
    }
   }else if(d<c.rPad){
    const f=(c.rPad-d)/(c.rPad||1)
    const pen=c.w*(340*f+700*f*f)/(0.20+c.t0)
    cost+=pen;threat+=pen
   }
  }else{
   let bestPen=0
   for(let s=0;s<AD_SEGS;s++){
    const t0=AD_T[s],t1=AD_T[s+1]
    if(t1<=c.t0||t0>=c.t1)continue
    const a=t0>c.t0?t0:c.t0,b=t1<c.t1?t1:c.t1
    const invDt=1/(t1-t0)
    const svx=(adPathX[s+1]-adPathX[s])*invDt,svy=(adPathY[s+1]-adPathY[s])*invDt
    const rx=adPathX[s]+svx*(a-t0)-c.x,ry=adPathY[s]+svy*(a-t0)-c.y
    const span=b-a,vv=svx*svx+svy*svy
    let u=0
    if(vv>1e-6){u=-(rx*svx+ry*svy)/vv;if(u<0)u=0;else if(u>span)u=span}
    const d=Math.hypot(rx+svx*u,ry+svy*u),tHit=a+u
    if(d<c.rHit){
     const pen=c.w*(2000+(c.rHit-d)*48)/(0.10+tHit)
     if(pen>bestPen)bestPen=pen
     if(tHit<=0.16)imminent+=pen
    }else if(d<c.rPad){
     const f=(c.rPad-d)/(c.rPad-c.rHit)
     const pen=c.w*260*f*f/(0.14+tHit)
     if(pen>bestPen)bestPen=pen
    }else if(c.isWhirl&&d<c.pullR){
     const f=(c.pullR-d)/(c.pullR-c.rPad+1)
     const pen=70*f*f
     if(pen>bestPen)bestPen=pen
    }
   }
   if(bestPen>0){cost+=bestPen;threat+=bestPen}
  }
 }

 // 3. Corridors / rays (fissures, boss cross, stampede/cavalry lanes, rival aim)
 for(let i=0;i<rN;i++){
  const r=adRay[i]
  let bestPen=0
  // Evaluate at activation time (or end of horizon if activation is just past horizon)
  const tEval=r.t0<AD_HORIZON?r.t0:AD_HORIZON
  const checkCount=r.t0>=AD_HORIZON?1:3
  for(let k=0;k<checkCount;k++){
   const t=k===0?tEval:k===1?Math.min(AD_HORIZON,(tEval+Math.min(r.t1,AD_HORIZON))*0.5):Math.min(r.t1,AD_HORIZON)
   adSampleAt(t)
   const rx=adPt.x-r.x,ry=adPt.y-r.y
   const proj=rx*r.dx+ry*r.dy
   if(proj<-24||proj>r.len+24)continue
   const perp=Math.abs(ry*r.dx-rx*r.dy)
   if(perp>=r.wPad)continue
   const rem=r.t0>t?r.t0-t:0
   const tEff=t>r.t0?t:r.t0
   if(perp<r.wHit){
    const need=r.wHit-perp
    const canWalk=heroSpeed*(rem>0.06?rem-0.06:0)
    if(need>canWalk){
     const pen=r.w*(2100+(need-canWalk)*46)/(0.10+tEff)
     if(pen>bestPen)bestPen=pen
     if(r.t0<=0.16&&t<=0.16)imminent+=pen
    }else{
     const f=need/(r.wHit||1)
     const pen=r.w*(300*f+520*f*f)/(0.22+tEff)
     if(pen>bestPen)bestPen=pen
    }
   }else{
    const f=(r.wPad-perp)/(r.wPad-r.wHit)
    const pen=r.w*280*f*f/(0.16+tEff)
    if(pen>bestPen)bestPen=pen
   }
  }
  if(bestPen>0){cost+=bestPen;threat+=bestPen}
 }

 // 4. Expanding rings (quake)
 for(let i=0;i<gN;i++){
  const g=adRing[i]
  let bestPen=0
  for(let s=0;s<AD_SEGS;s++){
   const t0=AD_T[s],t1=AD_T[s+1]
   if(t1<=g.t0||t0>=g.tEnd)continue
   const a=t0>g.t0?t0:g.t0,b=t1<g.tEnd?t1:g.tEnd
   for(let sub=0;sub<3;sub++){
    const t=sub===0?a:sub===1?(a+b)*0.5:b
    const ringR=g.r0+g.speed*(t-g.t0)
    if(ringR>=g.rMax)continue
    adSampleAt(t)
    const d=Math.hypot(adPt.x-g.x,adPt.y-g.y)
    const band=Math.abs(d-ringR)
    if(band<g.halfW){
     const pen=g.w*(2300+(g.halfW-band)*52)/(0.10+t)
     if(pen>bestPen)bestPen=pen
     if(t<=0.15)imminent+=pen
    }else if(band<g.padW){
     const f=(g.padW-band)/(g.padW-g.halfW)
     const pen=g.w*240*f*f/(0.14+t)
     if(pen>bestPen)bestPen=pen
    }
   }
  }
  if(bestPen>0){cost+=bestPen;threat+=bestPen}
 }

 adEvalRes.cost=cost
 adEvalRes.threat=threat
 adEvalRes.imminent=imminent
 adEvalRes.imminentStorm=imminentStorm
}

// Soft tactical open-space score at the candidate's lookahead position (prevents cornering into hordes).
function adSpaceCost(ex,ey){
 let sum=0
 for(let i=0;i<adCrowdN;i++){
  const dx=ex-adCrowdX[i],dy=ey-adCrowdY[i]
  const d2=dx*dx+dy*dy
  sum+=1/(1+d2/14400)
 }
 // Encirclement ring breakout bias: prefer escaping past the shrinking warden ring.
 if(run&&run.ev&&run.ev.id==='encircle'&&run.ev.phase==='active'){
  const ev=run.ev
  const curD=Math.hypot(p.x-ev.cx,p.y-ev.cy)
  if(curD<ev.R+55){
   const endD=Math.hypot(ex-ev.cx,ey-ev.cy)
   sum-=(endD-curD)*0.025
  }
 }
 return sum
}

// Evaluates a 0.17s Wind Step dash along (ddx, ddy) and scores landing safety at t = 0.25..0.60s.
function adScoreDash(ddx,ddy,useTer){
 const dashDist=820*0.17,steps=6
 let cx=p.x,cy=p.y,blocked=0
 for(let k=0;k<steps;k++){
  const nx=cx+ddx*(dashDist/steps),ny=cy+ddy*(dashDist/steps)
  if(useTer){
   adPt.x=nx;adPt.y=ny
   if(terPush(adPt,terHeroR)){blocked+=Math.hypot(adPt.x-nx,adPt.y-ny);cx=adPt.x;cy=adPt.y}
   else{cx=nx;cy=ny}
  }else{cx=nx;cy=ny}
 }
 // Landing safety when dash i-frames end (t = 0.30..0.55)
 let score=blocked*12+adSpaceCost(cx,cy)*45
 const tLand=0.32
 for(let i=0;i<adState.moveN;i++){
  const m=adMove[i]
  if(tLand<m.t0||tLand>m.t1)continue
  const tx=m.x+m.vx*(tLand-m.t0),ty=m.y+m.vy*(tLand-m.t0)
  const d=Math.hypot(cx-tx,cy-ty)
  const rSafe=m.rPad+16
  if(d<m.rHit)score+=3000*m.w
  else if(d<rSafe)score+=400*m.w*(rSafe-d)/(rSafe-m.rHit)
 }
 for(let i=0;i<adState.circN;i++){
  const c=adCirc[i]
  const d=Math.hypot(cx-c.x,cy-c.y)
  if(c.isStorm){
   if(c.t0>0.26&&d<c.rPad)score+=2200*c.w*(c.rPad-d)/(c.rPad||1)
  }else if(tLand>=c.t0&&tLand<=c.t1&&d<c.rPad){
   score+=(d<c.rHit?2400:400)*c.w
  }
 }
 for(let i=0;i<adState.rayN;i++){
  const r=adRay[i]
  if(r.t1<0.24)continue
  const rx=cx-r.x,ry=cy-r.y,proj=rx*r.dx+ry*r.dy
  if(proj>-24&&proj<r.len+24){
   const perp=Math.abs(ry*r.dx-rx*r.dy)
   if(perp<r.wPad)score+=(perp<r.wHit?2200:350)*r.w
  }
 }
 for(let i=0;i<adState.ringN;i++){
  const g=adRing[i]
  for(let k=0;k<2;k++){
   const tC=k===0?0.33:0.44
   const ringR=g.r0+g.speed*(tC-g.t0)
   if(tC>=g.t0&&ringR<g.rMax){
    const band=Math.abs(Math.hypot(cx-g.x,cy-g.y)-ringR)
    if(band<g.padW)score+=(band<g.halfW?2400:400)*g.w
   }
  }
 }
 // Avoid dashing into point-blank boss charge range when a boss is alive
 if(boss&&!boss.dead){
  const bd=Math.hypot(cx-boss.x,cy-boss.y)
  const want=boss.r+145
  if(bd<want)score+=(want-bd)*8
 }
 return score
}

function adTryQuakeDash(heroSpeed,useTer){
 if(!(p.charges>0)||p.dash>0||p.inv>0.05)return false
 for(let i=0;i<hazards.length;i++){
  const h=hazards[i]
  if(h.type!=='quake'||h.done)continue
  const dx=p.x-h.x,dy=p.y-h.y,d=Math.hypot(dx,dy)
  if(d>=h.max-14)continue
  const gap=d-h.r
  // Ring front approaching within ~0.13s
  if(gap>-8&&gap<48){
   const tReach=Math.max(0,gap)/h.speed
   if(d+heroSpeed*tReach>=h.max+18)continue // can walk outside max radius without spending a dash
   // Pick safest dash direction that lets the ring sweep past during i-frames (prefer oblique/tangent,
   // not straight into the boss, and never racing outward along the expanding front).
   let bestScore=Infinity,bx=0,by=0
   const nx=d>1?-dx/d:1,ny=d>1?-dy/d:0
   for(let k=0;k<AD_DASH_DIRS;k++){
    const ddx=adDashX[k],ddy=adDashY[k]
    const dotIn=ddx*nx+ddy*ny
    // Penalize dashing outward (dotIn < -0.1) where the ring catches up after i-frames end
    let s=adScoreDash(ddx,ddy,useTer)+(dotIn<-0.1?(-dotIn)*650:0)-Math.min(0.35,Math.max(0,dotIn))*120
    if(s<bestScore){bestScore=s;bx=ddx;by=ddy}
   }
   p.dx=bx;p.dy=by;if(bx)p.face=Math.sign(bx)
   adState.prevDx=bx;adState.prevDy=by;adState.dashedAt=time
   dash()
   return true
  }
 }
 return false
}

function adTriggerEmergencyDash(useTer,inDx,inDy){
 if(!(p.charges>0)||p.dash>0)return false
 let bestScore=Infinity,bx=0,by=0
 const hasIn=inDx||inDy
 const inMag=hasIn?Math.hypot(inDx,inDy):1
 const ix=hasIn?inDx/inMag:0,iy=hasIn?inDy/inMag:0
 for(let k=0;k<AD_DASH_DIRS;k++){
  const ddx=adDashX[k],ddy=adDashY[k]
  let s=adScoreDash(ddx,ddy,useTer)
  if(hasIn)s-=(ddx*ix+ddy*iy)*35
  if(s<bestScore){bestScore=s;bx=ddx;by=ddy}
 }
 p.dx=bx;p.dy=by;if(bx)p.face=Math.sign(bx)
 adState.prevDx=bx;adState.prevDy=by;adState.dashedAt=time
 dash()
 return true
}

// ---------- main steering entry point (called from game.js runPlayer) ----------
function autoDodgeSteer(inDx,inDy,dt){
 if(!autoDodgeAllowed())return null
 if(!adState.on&&!adState.paths)return null
 if(!p||state!=='running')return null

 adCollectThreats()

 // Paths-only mode (Auto-dodge off, Hazard paths on): don't touch player movement.
 if(!adState.on){
  adState.active=false
  adState.danger=0
  return null
 }
 // While already in a Wind Step dash, let the dash finish cleanly.
 if(p.dash>0){
  adState.active=true
  return null
 }

 const heroSpeed=p.speed*runTune.heroSpeed
 const useTer=adHasTerrain()

 // 1. Priority Wind Step through unavoidable expanding quake rings.
 if(adTryQuakeDash(heroSpeed,useTer)){
  adState.active=true;adState.danger=1
  adOut.dx=p.dx;adOut.dy=p.dy
  return adOut
 }

 const hasManual=Math.hypot(inDx,inDy)>1e-4
 const mMag=hasManual?Math.hypot(inDx,inDy):1
 const mx=hasManual?inDx/mMag:0,my=hasManual?inDy/mMag:0

 // Determine if crowd pressure warrants proactive open-space steering.
 const encircleOn=!!(run&&run.ev&&run.ev.id==='encircle'&&run.ev.phase==='active')
 const crowdPressure=adNearFoes>=3||adClosestFoe<105||encircleOn
 const spaceWeight=crowdPressure?28:0

 // 2. Evaluate Candidate 0: Stand Still (or manual direction if player is holding keys).
 const standBlock=adSimPath(0,0,useTer)
 adEvalPath(heroSpeed)
 const standThreat=adEvalRes.threat
 const standImminent=adEvalRes.imminent
 const standImmStorm=adEvalRes.imminentStorm
 const standSpace=spaceWeight?adSpaceCost(adPathX[AD_SEGS],adPathY[AD_SEGS])*spaceWeight:0

 // If manual input is held and completely safe, obey the player directly.
 if(hasManual){
  const manBlock=adSimPath(mx*heroSpeed,my*heroSpeed,useTer)
  adEvalPath(heroSpeed)
  if(adEvalRes.threat<12){
   adState.active=false;adState.danger=0
   adState.prevDx=mx;adState.prevDy=my
   adState.targetX=adPathX[3];adState.targetY=adPathY[3]
   for(let s=0;s<=AD_SEGS;s++){adBestX[s]=adPathX[s];adBestY[s]=adPathY[s]}
   adOut.dx=mx;adOut.dy=my
   return adOut
  }
 }

 // If standing still is completely safe and no crowd is closing in, stay calm and still.
 if(!hasManual&&standThreat<8&&!crowdPressure){
  adState.active=false;adState.danger=0
  adState.prevDx=0;adState.prevDy=0
  adState.targetX=p.x;adState.targetY=p.y
  for(let s=0;s<=AD_SEGS;s++){adBestX[s]=p.x;adBestY[s]=p.y}
  adOut.dx=0;adOut.dy=0
  return adOut
 }

 // 3. Sample all candidate trajectories (Stand Still + 24 directions + optional manual dir).
 let bestCost=standThreat+standSpace+standBlock*2.5-(hasManual?0:10)
 let bestThreat=standThreat,bestImminent=standImminent,bestImmStorm=standImmStorm
 let bestDx=0,bestDy=0
 adSimPath(0,0,useTer)
 for(let s=0;s<=AD_SEGS;s++){adBestX[s]=adPathX[s];adBestY[s]=adPathY[s]}

 const hasPrev=adState.prevDx!==0||adState.prevDy!==0
 const totalCands=hasManual?AD_DIRS+1:AD_DIRS

 for(let k=0;k<totalCands;k++){
  const ddx=k<AD_DIRS?adDirX[k]:mx
  const ddy=k<AD_DIRS?adDirY[k]:my
  const blocked=adSimPath(ddx*heroSpeed,ddy*heroSpeed,useTer)
  adEvalPath(heroSpeed)
  let c=adEvalRes.cost
  if(spaceWeight||adEvalRes.threat>0){
   c+=adSpaceCost(adPathX[AD_SEGS],adPathY[AD_SEGS])*(spaceWeight||14)
  }
  // Penalize slamming into solid terrain walls (stronger when avoiding threats).
  if(blocked>2)c+=blocked*(adEvalRes.threat>20?4.5:1.5)
  // Directional persistence (prevents left/right jitter on symmetric patterns).
  if(hasPrev)c-=(ddx*adState.prevDx+ddy*adState.prevDy)*18
  // Respect player's manual movement direction among equally safe dodge lanes.
  if(hasManual)c-=(ddx*mx+ddy*my)*48

  if(c<bestCost){
   bestCost=c
   bestThreat=adEvalRes.threat
   bestImminent=adEvalRes.imminent
   bestImmStorm=adEvalRes.imminentStorm
   bestDx=ddx;bestDy=ddy
   for(let s=0;s<=AD_SEGS;s++){adBestX[s]=adPathX[s];adBestY[s]=adPathY[s]}
  }
 }

 // 4. Emergency Wind Step if even the best walking path suffers an unavoidable imminent hit.
 const needStormDash=bestImmStorm>0&&time-(p.dashInvAt??-9)>=0.30
 const needHitDash=bestImminent>0&&p.inv<=0.04
 if((needStormDash||needHitDash)&&adTriggerEmergencyDash(useTer,inDx,inDy)){
  adState.active=true;adState.danger=1
  adOut.dx=p.dx;adOut.dy=p.dy
  return adOut
 }

 adState.active=bestDx!==0||bestDy!==0
 adState.danger=Math.min(1,bestThreat/1200)
 adState.prevDx=bestDx;adState.prevDy=bestDy
 adState.targetX=adBestX[3];adState.targetY=adBestY[3]
 adOut.dx=bestDx;adOut.dy=bestDy
 return adOut
}

// ---------- optional dev visualization: oncoming hazard paths & chosen dodge vector ----------
function adDrawLine2d(x1,y1,x2,y2,color,width,dash){
 c.strokeStyle=color;c.lineWidth=width
 if(dash)c.setLineDash(dash)
 c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()
 if(dash)c.setLineDash(runNoDash)
}

function autoDodgeDraw2d(){
 if(!autoDodgeAllowed()||!adState.paths||!p||state!=='running')return
 c.save()
 // 1. Oncoming linear trajectories (missiles, riders, dashing rivals, boss charge, predicted shots)
 for(let i=0;i<adState.moveN;i++){
  const m=adMove[i]
  if(m.kind===2&&Math.hypot(m.vx,m.vy)<120)continue
  const span=Math.min(m.t1-m.t0,0.95)
  if(span<=0.02)continue
  const ex=m.x+m.vx*span,ey=m.y+m.vy*span
  const col=m.kind===3?'rgba(255,204,110,0.45)':'rgba(255,96,74,0.62)'
  adDrawLine2d(m.x,m.y,ex,ey,col,m.kind===1?2.5:1.8,runDashShort)
  circle(ex,ey,m.rHit,'rgba(255,96,74,0.28)',1.5)
 }
 // 2. Planned hero dodge path & safe target
 if(adState.on&&adState.active){
  c.strokeStyle='#7ffed6cc';c.lineWidth=3
  c.beginPath()
  for(let s=0;s<=AD_SEGS;s++){
   if(s)c.lineTo(adBestX[s],adBestY[s]);else c.moveTo(adBestX[s],adBestY[s])
  }
  c.stroke()
  circle(adState.targetX,adState.targetY,9,'#7ffed6dd',2)
  circle(adState.targetX,adState.targetY,3,'#eafff8')
 }
 c.restore()
}

function autoDodgeDraw3d(){
 if(!autoDodgeAllowed()||!adState.paths||!p||state!=='running'||typeof runOverlayAt!=='function')return
 c.save()
 // 1. Project oncoming hazard trajectories onto the 3D overlay canvas
 for(let i=0;i<adState.moveN;i++){
  const m=adMove[i]
  if(m.kind===2&&Math.hypot(m.vx,m.vy)<120)continue
  const span=Math.min(m.t1-m.t0,0.95)
  if(span<=0.02)continue
  const a=runOverlayAt(m.x,m.y,14),b=runOverlayAt(m.x+m.vx*span,m.y+m.vy*span,14)
  if(!a||!b)continue
  const col=m.kind===3?'rgba(255,204,110,0.5)':'rgba(255,96,74,0.68)'
  adDrawLine2d(a.x,a.y,b.x,b.y,col,m.kind===1?2.5:1.8,runDashShort)
  circle(b.x,b.y,5,col,1.5)
 }
 // 2. Project hero's planned dodge trajectory
 if(adState.on&&adState.active){
  c.strokeStyle='#7ffed6dd';c.lineWidth=2.5
  c.beginPath()
  let started=false
  for(let s=0;s<=AD_SEGS;s++){
   const pt=runOverlayAt(adBestX[s],adBestY[s],8)
   if(!pt)continue
   if(started)c.lineTo(pt.x,pt.y);else{c.moveTo(pt.x,pt.y);started=true}
  }
  if(started)c.stroke()
  const tp=runOverlayAt(adState.targetX,adState.targetY,8)
  if(tp){circle(tp.x,tp.y,7,'#7ffed6ee',2);circle(tp.x,tp.y,2.5,'#eafff8')}
 }
 c.restore()
}

// ---------- hooks: lifecycle, HUD chip, and pause-menu Dev settings ----------
if(typeof gameOn==='function'){
 gameOn('start',adReset)
 gameOn('lobby',adReset)
}
if(typeof hudActions==='object'){
 hudActions.autoDodgeOff=()=>{
  autoDodgeSet(false)
  if(typeof toast==='function')toast('Auto-dodge off · manual movement restored','#deb978')
 }
}
if(typeof hudExt==='object'){
 hudExt.chips.push(()=>{
  if(!adState.on||!autoDodgeAllowed())return ''
  return '<button type="button" class="hud-chip hud-auto-chip" data-act="autoDodgeOff" tabindex="-1" style="--c:#7ffed6"'+
   ' title="Dev auto-dodge active · click to turn off"><b>闪</b>Auto-dodge<span class="hud-auto-x" aria-hidden="true">×</span></button>'
 })
 hudExt.settings.push(
  {id:'devAutoDodge',dev:true,when:autoDodgeAllowed,label:'Auto-dodge',kind:'toggle',get:()=>adState.on,set:v=>autoDodgeSet(v)},
  {id:'devDodgePaths',dev:true,when:autoDodgeAllowed,label:'Hazard paths',kind:'toggle',get:()=>adState.paths,set:v=>autoDodgePathsSet(v)}
 )
}
