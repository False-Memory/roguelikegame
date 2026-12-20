// artsx2.js - wave 8, Group 2: Su Wanqing (hero 4). Held Chord (chord), Dome of Silence (hush), Quiet Mind (calm),
// and the unions High Mountain, Flowing Water (duet = guqin + chord) and Hall of Echoes (echo = guqin + hush).
// Design: W8-WEAPONS.md "Group 2". Every top-level name starts with ax2. Loads after arts.js, before game.js:
// game.js globals (hazards, time, knock, ...) are only touched inside functions that run during a run.

// ---- Shared movement tracker (artX.tick, Su Wanqing only) ----
// "Moving" = real displacement faster than 20 units/s (walking into a wall is not moving).
// still = seconds since she last moved, move = seconds of continuous movement, dashT = time of the last Wind Step.
const ax2DomeH=.45                      // dome height / radius (matches r3x2DomeH in r3artx2.js)
const ax2S={on:false,x:0,y:0,still:0,move:0,moving:false,dashT:-9,stormBlockT:-9,blockX:0,blockY:0,blockR:0,blockH:0}
const ax2MP={}
function ax2Step(dt){
 if(!p||p.hero!==4||!(dt>0))return
 const S=ax2S
 if(!S.on){S.on=true;S.x=p.x;S.y=p.y;S.still=0;S.move=0;S.moving=false}
 const dx=p.x-S.x,dy=p.y-S.y,d=Math.sqrt(dx*dx+dy*dy)
 S.x=p.x;S.y=p.y
 // A jump of more than 300 units in one tick is a teleport (a new floor, a reset), not a step.
 S.moving=d/dt>20&&d<300
 if(S.moving){S.move+=dt;S.still=0}else{S.still+=dt;S.move=0}
 // Quiet Mind: stillness lingers 0.25s per level after she moves; +4% damage per level while still.
 const lv=p.passives.calm||0
 if(lv){
  if(S.still>=.5)artRun.calm=.25*lv;else artRun.calm=Math.max(0,(artRun.calm||0)-dt)
 }
 const want=lv&&(S.still>=.5||artRun.calm>0)?1+.04*lv:1,had=artRun.ax2Calm||1
 if(want!==had){p.dmgMul*=want/had;artRun.ax2Calm=want}
}
// "Still" for the guqin's faster play, Still Water and the unions' plucking: 0.5s still, or Quiet Mind lingering.
const ax2Still=()=>ax2S.still>=.5||artRun.calm>0
function ax2Init(){ax2S.on=false;ax2S.dashT=-9;ax2S.stormBlockT=-9;ax2S.blockR=0}
function ax2Dash(){ax2S.dashT=time}

// ---- Shared hit helpers (module state instead of per-call closures) ----
const ax2K={x:0,y:0,f:0,stun:0}          // blast push: knock away from (x,y) by f, then stun
function ax2Push(e){
 knock(e,ax2K.x,ax2K.y,ax2K.f)
 if(ax2K.stun)e.stun=Math.max(e.stun||0,ax2K.stun)
}
function ax2Blast(x,y,r,dmg,src,push,stun,opts){
 ax2K.x=x;ax2K.y=y;ax2K.f=push;ax2K.stun=stun
 return artBlast(x,y,r,dmg,src,ax2Push,opts)
}
const ax2D={dmg:0,src:'',slow:0}            // dome tick: DoT damage and slow
function ax2DomeHit(e){
 artDeal(e,ax2D.dmg,ax2D.src,artDotOpts)
 if(e.hp>0)e.slow=Math.max(e.slow||0,ax2D.slow)
}
function ax2Dome(x,y,R,dmg,src,slow){
 ax2D.dmg=dmg;ax2D.src=src;ax2D.slow=slow
 artEach(x,y,R,ax2DomeHit)
}
// Missiles of foes inside the dome dissolve; at most 8 pop effects a second (w.pops is the token bucket).
function ax2Dissolve(w,x,y,R,dt){
 w.pops=Math.min(8,(w.pops||0)+dt*8)
 if(typeof hazards==='undefined')return
 const R2=R*R
 for(let i=0;i<hazards.length;i++){
  const h=hazards[i]
  if(h.type!=='missile'||!(h.life>0))continue
  const dx=h.x-x,dy=h.y-y
  if(dx*dx+dy*dy>R2)continue
  h.life=0;h.dmg=0
  if(w.pops>=1){w.pops--;artVfx({look:'hushpop',x:h.x,y:h.y,life:.3})}
 }
}
function ax2PullHit(e){artPull(e,p.x,p.y,30)}
// Flowing Water rings credited to the union that plays them (artQinRings books its hits as 'guqin').
function ax2QinRings(x,y,dmg,src){
 for(let i=0;i<4;i++){const R=(60+60*i)*p.area;artLater(i*.1,()=>ax2QinRing(x,y,R,dmg,src))}
 artVfx({look:'qinring',x,y,r:240*p.area,life:.4})
}
function ax2QinRing(x,y,R,dmg,src){
 const inner=R-60*p.area
 artEach(x,y,R,(e,d)=>{
  if(d<inner||!artCooled(e,'qinRing',.5))return
  artDeal(e,dmg,src)
  if(e.hp>0)e.slow=Math.max(e.slow||0,1.5)
 })
}
function ax2StillWater(dt){
 if(artFlag('qinStill')&&p.hp>0&&ax2Still())p.hp=Math.min(p.max,p.hp+dt*artTune('heal'))
}
const ax2M=lv=>artStep(lv,[0,1,1.25,1.25,1.25,1.5])

// ---- Held Chord: charge while moving, ring out the moment she stops ----
// State {c,n}: c = charge 0..1, n = chords rung (Mountain Echo counts every fourth).
function ax2Chord(w,lv,dt,awake){
 if(w.c===undefined)w.c=0
 if(ax2S.moving){w.c=Math.min(1,w.c+dt*p.haste/(lv>=3?2:2.4));return}
 if(ax2S.still<.12||w.c<.25)return
 const c=w.c,full=c>=1,x=p.x,y=p.y
 w.c=0;w.fire=true
 const R=(110+130*c)*(lv>=3?1.15:1)*p.area
 const dmg=artBase('chord')*(.15+1.15*c*c)*ax2M(lv)*(1+.1*p.count),push=30+60*c
 ax2Blast(x,y,R,dmg,'chord',push,full&&lv>=4?.8:0)
 artVfx({look:'chordring',x,y,r:R,c,life:.38})
 if(full&&lv>=4)artLater(.3,()=>{ax2Blast(x,y,R,dmg*.5,'chord',push*.5,0);artVfx({look:'chordring',x,y,r:R,c:.7,life:.32})})
 // High Mountain: a full chord keeps sounding: four fading echoes, 0.5s apart.
 if(awake&&full)for(let i=0;i<4;i++){
  const m=.5-.1*i
  artLater(.5*(i+1),()=>{ax2Blast(x,y,R,dmg*m,'chord',push*m,0,artNoProc);artVfx({look:'chordring',x,y,r:R,c:m,echo:true,life:.34})})
 }
 // Mountain Echo (three stars): every fourth chord returns as a contracting ring that pulls foes toward her.
 if(p.hero===4&&p.stars>=3&&(w.n=(w.n||0)+1)%4===0)artLater(.4,()=>{
  artBlast(x,y,R,dmg*.6,'chord',ax2PullHit)
  artVfx({look:'chordring',x,y,r:R,c:1,inv:true,life:.34})
 })
}

// ---- Dome of Silence: grows while she stands, shatters outward when she moves or an overhead strike smashes it ----
// State {r,R,x,y,k,n,brk}: r = growth 0..1, R = radius, k = dome tick timer, n = shatters (Mountain Echo),
// brk = brief recovery pause after an overhead storm smashes the dome.
function ax2Hush(w,lv,dt,awake){
 if(w.r===undefined){w.r=0;w.R=0;w.k=0;w.n=0;w.brk=0;w.x=p.x;w.y=p.y}
 if(w.brk>0){w.brk=Math.max(0,w.brk-dt);w.r=0;w.R=0;return}
 // Silence Before Thunder: for 0.3s after Wind Step movement is ignored (the dome follows her through the step).
 const moving=ax2S.moving&&!(awake&&time-ax2S.dashT<.3)
 if(moving){if(w.r>0)ax2HushBreak(w,lv,awake);w.r=0;w.R=0;return}
 w.x=p.x;w.y=p.y
 w.r=Math.min(1,w.r+dt*p.haste/(lv>=3?2.5:3))
 w.R=(70+120*w.r)*(lv>=3?1.15:1)*p.area
 if((w.k-=dt)<=0){w.k=.5;ax2Dome(w.x,w.y,w.R,artBase('hush')*.2*ax2M(lv)*(awake?1.6:1),'hush',.6)}
 ax2Dissolve(w,w.x,w.y,w.R*.95,dt)
}
function ax2HushBreak(w,lv,awake,smashed,hit){
 const r=w.r,x=w.x,y=w.y,R=w.R
 if(r<.3){
  artVfx({look:'hushbreak',x,y,r:smashed?R*1.2:R,weak:!smashed,smashed:!!smashed,ix:hit?hit.x:x,iy:hit?hit.y:y,ih:hit?hit.h:Math.max(24,R*ax2DomeH),noWaves:true,life:smashed?.4:.3,spin:Math.random()*artTau})
  if(smashed)w.fire=true
  return
 }
 const M=ax2M(lv),D=artBase('hush')
 ax2Blast(x,y,R*1.2,D*(.3+2.2*r*r)*M*(1+.1*p.count),'hush',40+90*r,lv>=4&&r>=1?.8:0)
 artVfx({look:'hushbreak',x,y,r:R*1.2,life:.45,spin:Math.random()*artTau,smashed:!!smashed,ix:hit?hit.x:x,iy:hit?hit.y:y,ih:hit?hit.h:Math.max(24,R*ax2DomeH)})
 w.fire=true
 const echo=p.hero===4&&p.stars>=3&&++w.n%4===0
 if(!awake)return
 const n=8+p.count,turn=Math.random()*artTau
 for(let i=0;i<n;i++)artShoot({x,y,a:turn+i*artTau/n,v:400,life:echo?1.5:.7,r:16,grow:80,dmg:D*M,src:'hush',pierce:Infinity,
  look:'wave',out:.55,backMul:.6,steer:echo?artWaveEcho:artWaveGrow,onHit:artWavePush})
}
// Falling mortar blasts (fire mortars, water bombs, icefalls, arrow volleys) physically intersect Su Wanqing's 3D
// Dome of Silence or Hall of Echoes canopy in mid-air, shattering the dome at the impact point before the mortar can
// reach the ground. Other mortars from the same volley hitting the dome footprint within 0.25s are caught together.
function ax2InterceptMortar(h,prevLife){
 if(!artRun||!artRun.ws||!p||typeof runStormPos!=='function')return false
 const ws=artRun.ws
 const echo=p.fused?.echo&&ws.echo&&ws.echo.r>0?ws.echo:null
 const hush=!echo&&p.weapons?.hush&&ws.hush&&ws.hush.r>0?ws.hush:null
 const w=echo||hush
 const grace=!w&&time-ax2S.stormBlockT<.25&&ax2S.blockR>0
 if(!w&&!grace)return false
 const cx=w?w.x:ax2S.blockX,cy=w?w.y:ax2S.blockY
 const R=w?w.R:ax2S.blockR,H=w?Math.max(24,R*ax2DomeH):ax2S.blockH
 const reach=R+320
 if(Math.abs(h.x-cx)>reach||Math.abs(h.y-cy)>reach)return false
 const max=h.max||1.35
 const u0=Math.max(0,Math.min(1,1-prevLife/max)),u1=Math.max(0,Math.min(1,1-h.life/max))
 const rLim=R+14,hLim=H+12
 let hit=false
 for(let s=1;s<=8;s++){
  const u=u0+(u1-u0)*(s/8)
  runStormPos(h,ax2MP,u)
  const dx=(ax2MP.x-cx)/rLim,dy=(ax2MP.y-cy)/rLim,dh=ax2MP.h/hLim
  if(dx*dx+dy*dy+dh*dh<=1){hit=true;break}
 }
 if(!hit)return false
 const ix=ax2MP.x,iy=ax2MP.y,ih=Math.max(10,ax2MP.h)
 if(w){
  ax2S.stormBlockT=time;ax2S.blockX=cx;ax2S.blockY=cy;ax2S.blockR=R;ax2S.blockH=H
  const pt={x:ix,y:iy,h:ih}
  if(echo){
   ax2EchoBreak(w,artHeroD(),true,pt)
   w.r=0;w.R=0;w.mv=0;w.brk=1.2
  }else{
   ax2HushBreak(w,p.weapons.hush,!!p.awake.hush,true,pt)
   w.r=0;w.R=0;w.brk=1.2
  }
  if(typeof runShake==='function')runShake(.18)
 }
 artVfx({look:'mortarcatch',x:ix,y:iy,h:ih,lookKind:h.look||'fire',r:Math.max(34,(h.r||72)*.68),life:.42,spin:Math.random()*artTau})
 if(typeof gameEmit==='function')gameEmit('hazard','stormCatch',h)
 return true
}
// Ground-shockwave fallback: if a mortar lands just outside a tiny dome and its blast radius still clips the hero
// inside her dome (or during the 0.25s volley-absorption window), the dome absorbs the blast instead of hurting her.
function ax2CatchStorm(h){
 if(!artRun||!artRun.ws||!p)return false
 if(time-ax2S.stormBlockT<.25){
  if(h)artVfx({look:'mortarcatch',x:h.x,y:h.y,h:24,lookKind:h.look||'fire',r:Math.max(30,(h.r||72)*.55),life:.36,spin:Math.random()*artTau})
  return true
 }
 const ws=artRun.ws
 const echo=p.fused?.echo&&ws.echo&&ws.echo.r>0?ws.echo:null
 const hush=!echo&&p.weapons?.hush&&ws.hush&&ws.hush.r>0?ws.hush:null
 const w=echo||hush
 if(!w)return false
 const dx=p.x-w.x,dy=p.y-w.y,lim=w.R+16
 if(dx*dx+dy*dy>lim*lim)return false
 const H=Math.max(24,w.R*ax2DomeH)
 ax2S.stormBlockT=time;ax2S.blockX=w.x;ax2S.blockY=w.y;ax2S.blockR=w.R;ax2S.blockH=H
 if(echo){
  ax2EchoBreak(w,artHeroD(),true)
  w.r=0;w.R=0;w.mv=0;w.brk=1.2
 }else{
  ax2HushBreak(w,p.weapons.hush,!!p.awake.hush,true)
  w.r=0;w.R=0;w.brk=1.2
 }
 if(h)artVfx({look:'mortarcatch',x:h.x,y:h.y,h:Math.max(24,H*.6),lookKind:h.look||'fire',r:Math.max(32,(h.r||72)*.6),life:.38,spin:Math.random()*artTau})
 if(typeof runShake==='function')runShake(.18)
 if(typeof gameEmit==='function')gameEmit('hazard','stormCatch',h)
 return true
}

// ---- High Mountain, Flowing Water (guqin + chord) ----
// State {notes,m,n,wn}: notes gathered while walking; m = plucks (every third rings); wn = burst waves (Mountain Echo).
function ax2Duet(w,dt){
 if(w.notes===undefined){w.notes=0;w.m=0;w.wn=0}
 const H=artHeroD()
 if(ax2S.moving){w.notes=Math.min(12+2*p.count,w.notes+dt*3.4*p.haste);return}
 ax2StillWater(dt)
 if(ax2S.still>=.12&&w.notes>=3){ax2DuetBurst(w,H);return}
 if(!ax2Still()||!artDue(w,dt))return
 const target=artNearest(p.x,p.y,320)
 if(!target)return
 w.t=.5/(p.haste*1.3)
 artVolley(p,artAngleTo(p,target),3+p.count,.3,{v:400,life:.8,r:16,grow:80,dmg:H*2.2,src:'duet',pierce:Infinity,
  look:'wave',steer:artWaveGrow,onHit:artWavePush})
 if(++w.m%3===0)ax2QinRings(p.x,p.y,H*2.6,'duet')
}
function ax2DuetBurst(w,H){
 const n=Math.floor(w.notes),target=artNearest(p.x,p.y,420)
 const gap=target?Math.min(.22,artTau/n):artTau/n,a=target?artAngleTo(p,target):Math.random()*artTau
 const star=p.hero===4&&p.stars>=3
 for(let i=0;i<n;i++){
  const echo=star&&++w.wn%4===0
  artShoot({x:p.x,y:p.y,a:a+Math.ceil(i/2)*(i%2?1:-1)*gap,v:420,life:echo?1.7:.9,r:18,grow:90,dmg:H*2.6,pierce:Infinity,
   look:'wave',out:.55,backMul:.6,steer:echo?artWaveEcho:artWaveGrow,onHit:artWavePush,src:'duet'})
 }
 const R=(140+14*n)*p.area
 ax2Blast(p.x,p.y,R,H*(1+.45*n),'duet',100,n>=12?.8:0)
 artVfx({look:'chordring',x:p.x,y:p.y,r:R,c:1,gold:true,life:.42})
 w.notes=0;w.fire=true
}

// ---- Hall of Echoes (guqin + hush) ----
// State {r,R,x,y,n,k,mv}: dome growth/radius/centre, plucks (Mountain Echo), dome tick, seconds of real walking.
function ax2Echo(w,dt){
 if(w.r===undefined){w.r=0;w.R=0;w.k=0;w.n=0;w.mv=0;w.brk=0;w.x=p.x;w.y=p.y}
 const H=artHeroD(),calm=artRun.calm>0
 // Short steps and Wind Step carry the dome along; walking on for more than 0.35s shatters it.
 if(!ax2S.moving)w.mv=0
 else if(!calm&&time-ax2S.dashT>=.3)w.mv+=dt
 w.x=p.x;w.y=p.y
 if(w.brk>0){w.brk=Math.max(0,w.brk-dt);w.r=0;w.mv=0}
 else if(w.mv>.35){if(w.r>0)ax2EchoBreak(w,H);w.r=0}
 else if(!ax2S.moving||calm)w.r=Math.min(1,w.r+dt/1.6)
 w.R=w.r>0?(110+110*w.r)*p.area:0
 if(w.r>0){
  if((w.k-=dt)<=0){w.k=.5;ax2Dome(w.x,w.y,w.R,H*.8,'echo',.8)}
  ax2Dissolve(w,w.x,w.y,w.R,dt)
 }
 ax2StillWater(dt)
 if(!artDue(w,dt))return
 const target=artNearest(p.x,p.y,320)
 if(!target)return
 w.t=.62/(p.haste*(ax2Still()?1.3:1))
 const bmax=p.hero===4&&p.stars>=3&&++w.n%4===0?5:3
 artVolley(p,artAngleTo(p,target),2+p.count,.35,{v:400,life:.8,r:16,grow:80,dmg:H*1.9,pierce:Infinity,look:'wave',
  onHit:artWavePush,steer:ax2Rebound,bn:0,bmax,src:'echo'})
}
function ax2EchoBreak(w,H,smashed,hit){
 const ix=hit?hit.x:w.x,iy=hit?hit.y:w.y,ih=hit?hit.h:Math.max(24,w.R*ax2DomeH)
 if(w.r<.5){
  artVfx({look:'hushbreak',x:w.x,y:w.y,r:smashed?w.R*1.2:w.R,weak:!smashed,big:true,smashed:!!smashed,ix,iy,ih,life:smashed?.45:.3,spin:Math.random()*artTau})
  if(smashed)w.fire=true
  return
 }
 ax2Blast(w.x,w.y,w.R*1.3,H*5*w.r,'echo',120,.6)
 artVfx({look:'hushbreak',x:w.x,y:w.y,r:w.R*1.3,big:true,smashed:!!smashed,ix,iy,ih,life:.55,spin:Math.random()*artTau})
 for(const s of artRun.shots)if(s.src==='echo')s.bn=99
 w.fire=true
}
// A wave widens as it flies (only for its first 0.8s, so rebounding waves keep a guqin wave's size); while the dome
// stands (r >= 0.5) a wave leaving it turns back inside, up to bmax times, losing 20% each time.
function ax2Rebound(s,dt){
 if(s.age<.8)artWaveGrow(s,dt)
 const w=artRun.ws.echo
 if(!w||w.r<.5||s.bn>=s.bmax)return
 const dx=s.x-w.x,dy=s.y-w.y
 if(dx*dx+dy*dy<=w.R*w.R||dx*Math.cos(s.a)+dy*Math.sin(s.a)<=0)return
 const n=Math.atan2(dy,dx)
 s.a=2*n+Math.PI-s.a;s.hits.clear();s.bn++;s.life+=.5;s.dmg*=.8;s.back=true
 artVfx({look:'echoflash',x:w.x,y:w.y,r:w.R,a:n,life:.25})
}

// ---- Classic 2D drawing ----
const ax2Arc=(x,y,r,a0,a1,stroke,width)=>{c.beginPath();c.arc(x,y,Math.max(0,r),a0,a1);c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
// A dome: very faint fill, a pale rim that brightens as it grows and slow ripples drifting outward.
function ax2DrawDome(x,y,R,r,rim,fill,big){
 if(!(R>0)||!artVisible(x,y,R))return
 c.globalAlpha=.06+.04*r;artDisc(x,y,R,fill)
 c.globalAlpha=.25+.45*r;artRing(x,y,R,rim,big?2.5:2)
 c.globalAlpha=.12+.2*r;artRing(x,y,R-5,'#ffffff',1)
 c.lineWidth=1.5;c.strokeStyle=rim
 for(let i=0;i<3;i++){
  const t=(time*.35+i/3)%1
  c.globalAlpha=(1-t)*.3*r;c.beginPath();c.arc(x,y,R*(.2+.8*t),0,artTau);c.stroke()
 }
 if(r>=1){c.globalAlpha=.25+.15*Math.sin(time*5);artRing(x,y,R+3,'#ffffff',1)}
}
function ax2DrawAuras(){
 const ws=artRun.ws
 c.save()
 if(p.passives.calm&&(ax2S.still>=.5||artRun.calm>0)){
  const k=ax2S.still>=.5?1:Math.min(1,artRun.calm/.25)
  c.globalAlpha=.32*k;artRing(p.x,p.y+4,44,'#b8d0ee',1.5)
  c.globalAlpha=.16*k;artRing(p.x,p.y+4,50,'#e8f1ff',1)
 }
 if(p.weapons.hush&&ws.hush&&ws.hush.r>0)ax2DrawDome(ws.hush.x,ws.hush.y,ws.hush.R,ws.hush.r,'#cfe0f5','#cfe0f5',false)
 if(p.fused.echo&&ws.echo&&ws.echo.r>0)ax2DrawDome(ws.echo.x,ws.echo.y,ws.echo.R,ws.echo.r,'#e0ecff','#bcd4ff',true)
 // Held Chord: an arc at her feet fills as she walks (blue, gold when full).
 if(p.weapons.chord&&ws.chord&&ws.chord.c>0){
  const ch=ws.chord.c,full=ch>=1,col=full?'#ffd36b':'#7fb0ff'
  c.globalAlpha=.2;artRing(p.x,p.y+4,34,'#7fb0ff',3)
  c.globalAlpha=full?.75+.25*Math.sin(time*12):.85;c.lineCap='round'
  ax2Arc(p.x,p.y+4,34,-Math.PI/2,-Math.PI/2+artTau*ch,col,full?4:3)
  if(full)artGlow(p.x,p.y+4,46,'#ffd36b',.18)
 }
 c.restore()
}
// Duet: the stored notes circle her as small pale-blue crescents.
function ax2DrawHeld(){
 const w=p.fused.duet&&artRun.ws.duet
 if(!w||!(w.notes>=1))return
 const n=Math.floor(w.notes),R=40+n*1.5
 c.save()
 for(let i=0;i<n;i++){
  const a=time*2.6+i*artTau/n,x=p.x+Math.cos(a)*R,y=p.y-6+Math.sin(a)*R*.75
  c.globalAlpha=.9;c.fillStyle=n>=12?'#ffe9a0':'#a8ccff'
  c.beginPath();c.arc(x,y,6,a-1.9,a+1.9);c.arc(x-Math.cos(a)*3,y-Math.sin(a)*3,5,a+1.6,a-1.6,true);c.fill()
 }
 c.restore()
}
const ax2Fx={
 // One sharp pale ring racing out to r with seven short string lines on it (inv: contracting, Mountain Echo).
 chordring(f,k){
  const t=1-k,e=1-(1-t)*(1-t),r=f.inv?f.r*(1-.8*e):f.r*(.2+.8*e),col=f.gold?'#ffd36b':'#7fb0ff',a=f.echo?.6:1
  c.globalAlpha=.35*k*a;artRing(f.x,f.y,r,col,7)
  c.globalAlpha=k*a;artRing(f.x,f.y,r,f.gold?'#fff4d0':'#eef5ff',2.5)
  c.strokeStyle=f.gold?'#fff1c0':'#dce9ff';c.lineWidth=1.5;c.beginPath()
  for(let i=0;i<7;i++){const b=i*artTau/7+f.x*.013,r1=r-16,r2=r+6;c.moveTo(f.x+Math.cos(b)*r1,f.y+Math.sin(b)*r1);c.lineTo(f.x+Math.cos(b)*r2,f.y+Math.sin(b)*r2)}
  c.stroke()
 },
 // The dome shatters: its rim flies outward as twelve pale shards.
 hushbreak(f,k){
  const t=1-k,col=f.big?'#e0ecff':'#cfe0f5'
  if(f.weak){c.globalAlpha=.35*k;artRing(f.x,f.y,f.r*(1+.15*t),col,1.5);return}
  c.globalAlpha=.5*k;artRing(f.x,f.y,f.r*(.8+.3*t),'#ffffff',2)
  const r=f.r*(.85+.45*t),sp=f.spin||0
  c.fillStyle=col;c.strokeStyle='#ffffff';c.lineWidth=1;c.globalAlpha=k;c.beginPath()
  for(let i=0;i<12;i++){
   const b=sp+i*artTau/12,w=.13,x=f.x+Math.cos(b)*r,y=f.y+Math.sin(b)*r,ox=Math.cos(b)*14,oy=Math.sin(b)*14
   c.moveTo(f.x+Math.cos(b-w)*r,f.y+Math.sin(b-w)*r);c.lineTo(x+ox,y+oy);c.lineTo(f.x+Math.cos(b+w)*r,f.y+Math.sin(b+w)*r);c.lineTo(x-ox*.4,y-oy*.4);c.closePath()
  }
  c.fill();c.stroke()
  if(f.smashed){
   c.globalAlpha=.85*k;artRing(f.x,f.y,f.r*(.15+.55*t),'#ffffff',3.5*k+1)
   c.globalAlpha=.35*k;artDisc(f.x,f.y,f.r*(.28*(1-t)+.08),'#eef5ff')
  }
 },
 // An arrow dissolving in the dome: a small white puff.
 hushpop(f,k){
  const r=5+14*(1-k)
  c.globalAlpha=k;artRing(f.x,f.y,r,'#ffffff',1.5)
  c.globalAlpha=.5*k;artDisc(f.x,f.y,r*.5,'#cfe0f5')
 },
 // A falling mortar caught mid-air by the dome canopy: expanding deflection ring + scattered sparks.
 mortarcatch(f,k){
  const t=1-k,sy=f.y-(f.h||40)*.72,R=(f.r||48)*(.35+.85*t)
  const col=f.lookKind==='spout'?'#8ee6ff':f.lookKind==='ice'?'#d8f0ff':f.lookKind==='arrows'?'#e6c07b':'#ff8a42'
  c.globalAlpha=.85*k;artRing(f.x,sy,R,'#ffffff',3*k+1)
  c.globalAlpha=.55*k;artRing(f.x,sy,R*.78,col,2.5*k+1)
  c.globalAlpha=.3*k;artDisc(f.x,sy,R*.4*(1-t)+8,'#eef5ff')
  const sp=f.spin||0
  c.strokeStyle=col;c.lineWidth=2;c.globalAlpha=.85*k;c.beginPath()
  for(let i=0;i<8;i++){
   const a=sp+i*artTau/8,r1=R*.35,r2=R*(.7+.45*t)
   c.moveTo(f.x+Math.cos(a)*r1,sy+Math.sin(a)*r1);c.lineTo(f.x+Math.cos(a)*r2,sy+Math.sin(a)*r2)
  }
  c.stroke()
 },
 // A wave rebounds off the echo dome: its rim flashes there.
 echoflash(f,k){
  c.globalAlpha=k;c.lineCap='round';ax2Arc(f.x,f.y,f.r,f.a-.28,f.a+.28,'#ffffff',4)
  c.globalAlpha=.4*k;ax2Arc(f.x,f.y,f.r+5,f.a-.4,f.a+.4,'#bcd4ff',3)
 }
}

// ---- Registration (only when weapons-infra's extension points exist) ----
if(typeof artX!=='undefined'&&typeof arts!=='undefined'){
 arts.chord=artWeapon('chord','Held Chord','弦','#7fb0ff','Charges while you move; the moment you stop it rings out around you.',
  ['Charge a chord while you move (full in 2.4s); the moment you stop it rings out around you, harder and wider the longer it was held',
   '+25% damage','Charges 20% faster · rings reach 15% farther','A full chord stuns for 0.8s and rings a second time','+25% damage'],
  {name:'High Mountain',desc:'A full chord keeps sounding where it was struck: four fading echoes roll out after it.',needs:'giant'},
  {hero:4,unlock:{level:3},snd:'string'})
 arts.hush=artWeapon('hush','Dome of Silence','寂','#cfe0f5',
  'Stand still to raise a dome of silence that slows foes and dissolves arrows; moving or an overhead strike shatters it.',
  ['Stand still to raise a dome of silence (full in 3s): slows foes, dissolves arrows, and blocks overhead strikes by shattering',
   '+25% damage','The dome grows 20% faster and 15% wider','A full dome stuns for 0.8s when it shatters','+25% damage'],
  {name:'Silence Before Thunder',desc:'Wind Step no longer breaks the dome, and the shattering dome hurls eight sound waves outward.',needs:'calm'},
  {hero:4,unlock:{stars:2},snd:'wind'})
 arts.calm=artPassive('calm','Quiet Mind','静','#b8d0ee','Stillness lingers after you move, and you strike harder while it lasts.',
  ['Stillness lingers 0.25s after you move · +4% damage while still','Lingers 0.5s · +8% damage while still',
   'Lingers 0.75s · +12% damage while still','Lingers 1s · +16% damage while still','Lingers 1.25s · +20% damage while still'],
  {hero:4,unlock:{level:6}})
 fusions.push({id:'duet',name:'High Mountain, Flowing Water',glyph:'韵',color:'#a8ccff',needs:['guqin','chord'],hero:4,
  unlock:{level:10},snd:'string',desc:'Notes gather around you as you walk and all fly when you stop; standing still, every third note is a ring.'})
 fusions.push({id:'echo',name:'Hall of Echoes',glyph:'堂',color:'#e0ecff',needs:['guqin','hush'],hero:4,
  unlock:{stars:4},snd:'string',desc:'A dome that never falls silent: your sound waves rebound inside it, and overhead strikes smash the dome instead of you.'})
 artKits.chord=ax2Chord
 artKits.hush=ax2Hush
 artPassiveFx.calm=()=>{}
 artUnions.duet=ax2Duet
 artUnions.echo=ax2Echo
 Object.assign(artFxLooks,ax2Fx)
 artUnderFx.add('chordring')
 artX.init.push(ax2Init)
 artX.tick.push(ax2Step)
 artX.dash.push(ax2Dash)
 artX.auras.push(ax2DrawAuras)
 artX.held.push(ax2DrawHeld)
}
