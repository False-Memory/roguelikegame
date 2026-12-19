// artsx4.js - wave 8, Group 4 (owner weapons4, design W8-WEAPONS.md "Group 4"): Yan Zhaoxue's Road-Opening Charge
// (ram), Road-Barring Guard (parry), Escort Banner (passive), and the unions Nine Rings Open the Road (gallop,
// broadsword + ram) and One Blade Holds the Pass (gate, broadsword + parry).
// Loads after arts.js and before game.js. Every top-level name starts with ax4. Everything is registered into the
// arts.js tables in ONE guarded block at the end of the file. No allocation per tick in the kits: the trample and
// the Wind Step cut pass their parameters through ax4T to top-level callbacks.

const ax4M=[0,1,1.25,1.25,1.25,1.5]           // levels 2 and 5 add 25%
const ax4T={dmg:0,src:'ram',key:'ram',cd:.6,hx:1,hy:0,push:0,stun:0,n:0,col:'#e6f2c8'}

// Per-run shared state: the move speed each piece has added (taken off exactly when it ends) and the banner's
// damage factor. artRun is replaced every run, so this is too.
function ax4St(){
 return artRun.ax4||(artRun.ax4={spd:{ram:0,banner:0,gallop:0},dmgF:1})
}
// Adds frac × the base move speed for `key` (the artRhythm pattern: only the difference is applied).
function ax4Speed(key,frac){
 const s=ax4St().spd,cur=s[key]
 if(!cur&&!(frac>0))return
 const want=frac>0?frac*(p.speed-s.ram-s.banner-s.gallop):0
 if(want===cur)return
 p.speed+=want-cur;s[key]=want
}
// Ring lighting on the broadsword (ram, parry): "Light n rings".
function ax4LightSword(n){
 const r=artRun.ws.ringdao
 if(r&&p.weapons.ringdao)r.rings=Math.min(9,(r.rings||0)+n)
}
// Unbroken Escort (Yan Zhaoxue, three stars): a roar heals 2 per foe struck, up to 14.
function ax4Escort(n){if(n&&p.hero===6&&p.stars>=3)heal(Math.min(14,2*n))}

// ---- Momentum (ram and gallop) ----
// Real displacement, not p.moving (which stays true while walking into a wall). Heading eases toward (p.dx,p.dy).
function ax4Momentum(w,dt,fill,spill){
 if(w.hx===undefined){w.m=w.m||0;w.hx=p.dx??1;w.hy=p.dy??0;w.hold=w.hold||0;w.hits=0;w.lit=false;w.spd=0;w.lx=p.x;w.ly=p.y;w.mv=0;w.beat=0}
 const mx=p.x-w.lx,my=p.y-w.ly
 w.lx=p.x;w.ly=p.y;w.mv=Math.hypot(mx,my)
 if(w.hold>0)w.hold-=dt
 const moved=dt>0&&w.mv/dt>20,dx=p.dx??1,dy=p.dy??0
 if(moved){
  if(dx*w.hx+dy*w.hy<.64){
   // A sharp turn spills momentum once and the heading snaps (not while a Wind Step hold lasts, never awakened).
   if(spill&&!(w.hold>0))w.m*=.4
   w.hx=dx;w.hy=dy
  }else{
   const k=Math.min(1,6*dt),hx=w.hx+(dx-w.hx)*k,hy=w.hy+(dy-w.hy)*k,l=Math.hypot(hx,hy)||1
   w.hx=hx/l;w.hy=hy/l
  }
  w.m=Math.min(1,w.m+dt/fill)
 }else if(!(w.hold>0))w.m=Math.max(0,w.m-dt/.5)
}
// Trample one foe (artEach callback): only foes ahead, once per ax4T.cd each, pushed forward and aside, stunned.
function ax4Trample(e){
 const T=ax4T
 if((e.x-p.x)*T.hx+(e.y-p.y)*T.hy<=-8)return
 if(!artCooled(e,T.key,T.cd))return
 T.n++
 artDeal(e,T.dmg,T.src)
 if(e.hp>0){knock(e,p.x-T.hx*40,p.y-T.hy*40,T.push);e.stun=Math.max(e.stun||0,T.stun)}
 if(T.n<=8&&artVisible(e.x,e.y,40))artVfx({look:'ramhit',x:e.x,y:e.y,a:Math.atan2(T.hy,T.hx),life:.25,color:T.col})
}
function ax4TrampleAll(w,R,dmg,src,cd,stun,col){
 const T=ax4T
 T.dmg=dmg;T.src=src;T.key=src;T.cd=cd;T.hx=w.hx;T.hy=w.hy;T.push=60+80*w.m;T.stun=stun;T.n=0;T.col=col
 artEach(p.x,p.y,R,ax4Trample)
 if(T.n&&time>=w.beat){w.fire=true;w.beat=time+cd}
 return T.n
}
function ax4RamR(m,lv,awake){return (26+10*m)*(lv>=3?1.25:1)*(awake&&m>=.95?2:1)*p.area}
function ax4GallopR(m){return (30+12*m)*(m>=.95?2:1)*p.area}

// ---- ram · Road-Opening Charge ----
function ax4Ram(w,lv,dt,awake){
 ax4Momentum(w,dt,lv>=3?1.28:1.6,!awake)
 const m=w.m,full=m>=.95
 if(m<.5){w.lit=false;w.hits=0}else if(!full)w.hits=0
 w.spd=lv>=4&&full?.12:0
 ax4Speed('ram',w.spd)
 if(m<.5)return
 const n=ax4TrampleAll(w,ax4RamR(m,lv,awake),(artBase('ram')*(1.2+1.8*m)+4*p.count)*ax4M[lv],'ram',.6,.35,'#e6f2c8')
 // A full-speed charge that tramples three foes lights one ring, once per charge.
 if(n&&full){w.hits+=n;if(!w.lit&&w.hits>=3){w.lit=true;ax4LightSword(1)}}
}

// ---- parry · Road-Barring Guard ----
function ax4ParryCd(lv){return Math.max(4,(lv>=4?7:9)/p.haste)}
function ax4Parry(w,lv,dt,awake){
 // The guard is up as soon as the weapon is taken, then returns t seconds after each time it breaks.
 if(w.up===undefined){w.up=false;w.left=0}
 if(!w.up){
  w.t-=dt
  if(w.t<=0){w.t=0;w.up=true;w.left=awake?2:1}
 }
 if(w.up&&!p.ward)p.ward=true   // also during immunity: under constant contact p.inv is never 0 when kits run
}
function ax4ParryHit(e){e.stun=Math.max(e.stun||0,.5);knock(e,p.x,p.y,90)}
function ax4ParryHitAw(e){ax4ParryHit(e);artRoarHit(e)}
function ax4Riposte(w){
 const lv=p.weapons.parry,awake=!!p.awake.parry
 const R=150*p.area*(lv>=3?1.2:1)*(awake?1.15*(artFlag('ringRoar')?1.3:1):1)
 const n=artBlast(p.x,p.y,R,artBase('parry')*4.5*ax4M[lv]+4*p.count,'parry',awake?ax4ParryHitAw:ax4ParryHit)
 ax4LightSword(lv>=5?3:2)
 if(lv>=3)heal(4)
 if(awake){ax4Escort(n);artRun.roared=time}
 artVfx({look:'riposte',x:p.x,y:p.y,r:R,life:.42,follow:true})
 if(awake)artVfx({look:'roar',x:p.x,y:p.y,r:R,life:.45,follow:true})
 w.fire=true
 if(--w.left<=0){w.up=false;w.t=ax4ParryCd(lv)}
}

// ---- banner · Escort Banner (artX.tick) ----
// Also takes off a ram speed bonus left behind when ram is forged away.
function ax4Tick(dt){
 const s=ax4St()
 if(s.spd.ram&&!p.weapons.ram)ax4Speed('ram',0)
 const lv=p.passives.banner||0
 const on=lv>0&&time-(artRun.roared??-9)<4
 const f=on?1+.06*lv:1
 if(f!==s.dmgF){p.dmgMul*=f/s.dmgF;s.dmgF=f}
 ax4Speed('banner',on?.03*lv:0)
}

// ---- Shared by the unions ----
function ax4Cleave(a,half,reach,dmg,src,push){
 artRun.ringCrit=false
 let n=0
 for(const e of foes){
  if(!(e.hp>0)||!artInArc(e,p.x,p.y,reach,a,half))continue
  n++;artDeal(e,dmg,src)
  if(e.hp>0)knock(e,p.x,p.y,push)
 }
 artVfx({look:'cleave',x:p.x,y:p.y,a,half,r:reach,life:.2,follow:true})
 return n
}
const ax4CritRing=()=>artRun.ringCrit&&artFlag('ringCrit')?2:1
function ax4Cut(e){
 if(!artCooled(e,'ringDash',.3))return
 ax4T.n++;artDeal(e,ax4T.dmg,ax4T.src)
}
function ax4DashCut(dmg,src){
 ax4T.dmg=dmg;ax4T.src=src;ax4T.n=0
 artEachInLine(p.x,p.y,Math.atan2(p.dy??0,p.dx??1),150,28,ax4Cut)
 return ax4T.n
}
function ax4Stun7(e){e.stun=Math.max(e.stun||0,.7);artRoarHit(e)}
function ax4Stun8(e){e.stun=Math.max(e.stun||0,.8);artRoarHit(e)}

// ---- gallop · Nine Rings Open the Road (ringdao + ram) ----
function ax4Gallop(w,dt){
 ax4Momentum(w,dt,1.1,false)
 if(w.rings===undefined){w.rings=0;w.dist=0;w.surge=0}
 const m=w.m,full=m>=.95,hd=artHeroD()
 if(w.surge>0)w.surge-=dt
 w.spd=w.surge>0?.15:full?.12:0
 ax4Speed('gallop',w.spd)
 // Distance itself lights rings at full momentum.
 if(full){w.dist+=w.mv;while(w.dist>=110){w.dist-=110;w.rings=Math.min(9,w.rings+1)}}
 if(m>=.5)ax4TrampleAll(w,ax4GallopR(m),hd*(2+2.6*m)+4*p.count,'gallop',.5,.4,'#f2ffc0')
 if(w.rings>=6)ax4GallopRoar(w,hd)
 if(!artDue(w,dt))return
 const reach=150*p.area,target=artNearest(p.x,p.y,reach)
 if(!target)return
 w.t=.8/p.haste
 if(ax4Cleave(artAngleTo(p,target),Math.PI/2,reach,hd*5.2,'gallop',55))w.rings=Math.min(9,w.rings+ax4CritRing())
 if(w.rings>=6)ax4GallopRoar(w,hd)
}
function ax4GallopRoar(w,hd){
 const R=195*p.area*(artFlag('ringRoar')?1.3:1)
 ax4Escort(artBlast(p.x,p.y,R,hd*9,'gallop',ax4Stun7))
 const a0=Math.atan2(w.hy,w.hx)
 for(let i=0;i<9;i++)artShoot({x:p.x,y:p.y,a:a0+i*artTau/9,v:520,life:.6,r:22,dmg:hd*2.8,pierce:Infinity,look:'crescent',src:'gallop'})
 w.m=1;w.hold=2;w.surge=2;w.rings=0;w.fire=true
 artRun.roared=time
 artVfx({look:'roar',x:p.x,y:p.y,r:R,life:.45,follow:true})
}

// ---- gate · One Blade Holds the Pass (ringdao + parry) ----
function ax4GateLight(w,n){
 for(let i=0;i<n;i++){
  w.rings=Math.min(9,w.rings+1)
  if(++w.lit%3===0)w.g=Math.min(2,w.g+1)
 }
}
function ax4GateCleave(w,a,mul,light){
 const hd=artHeroD(),reach=150*p.area
 const n=ax4Cleave(a,85*Math.PI/180,reach,hd*5.6*mul,'gate',55)
 artShoot({x:p.x,y:p.y,a,v:520,life:.5,r:22,dmg:hd*2.6*mul,pierce:Infinity,look:'crescent',src:'gate'})
 if(light&&n)ax4GateLight(w,ax4CritRing())
}
function ax4Gate(w,dt){
 if(w.rings===undefined){w.rings=0;w.g=0;w.fury=0;w.lit=0;w.echo=0;w.ea=0}
 if(w.fury>0)w.fury-=dt
 if(w.g>0&&!p.ward)p.ward=true
 // Fury: each cleave is followed 0.15s later by a second at 60%.
 if(w.echo>0&&(w.echo-=dt)<=0){w.echo=0;ax4GateCleave(w,w.ea,.6,false);w.fire=true}
 if(w.rings>=9)ax4GateRoar(w)
 if(!artDue(w,dt))return
 const target=artNearest(p.x,p.y,150*p.area)
 if(!target)return
 w.t=.85/p.haste
 const a=artAngleTo(p,target)
 ax4GateCleave(w,a,1,true)
 if(w.fury>0){w.echo=.15;w.ea=a}
 if(w.rings>=9)ax4GateRoar(w)
}
// The great roar at nine rings.
function ax4GateRoar(w){
 const R=230*p.area*(artFlag('ringRoar')?1.3:1)
 ax4Escort(artBlast(p.x,p.y,R,artHeroD()*11,'gate',ax4Stun8))
 w.rings=0;w.fire=true;artRun.roared=time
 artVfx({look:'roar',x:p.x,y:p.y,r:R,life:.5,follow:true})
}
// A spent guard: the counter-roar.
function ax4GateCounter(w){
 w.g--
 const R=200*p.area*(artFlag('ringRoar')?1.3:1)
 ax4Escort(artBlast(p.x,p.y,R,artHeroD()*8,'gate',ax4Stun7))
 artRun.roared=time;w.fury=3;w.fire=true
 artVfx({look:'riposte',x:p.x,y:p.y,r:R,life:.42,follow:true})
 artVfx({look:'roar',x:p.x,y:p.y,r:R,life:.45,follow:true})
}

// ---- artX handlers ----
function ax4Init(){artRun.roared=-9;artRun.ax4={spd:{ram:0,banner:0,gallop:0},dmgF:1}}
function ax4Ward(){
 const w=artRun.ws.parry
 if(p.weapons.parry&&w&&w.up)ax4Riposte(w)
 const g=artRun.ws.gate
 if(p.fused.gate&&g&&g.g>0)ax4GateCounter(g)
}
function ax4Dash(){
 const r=artRun.ws.ram
 if(p.weapons.ram&&r){r.m=1;r.hold=.6}
 const g=artRun.ws.gallop
 if(p.fused.gallop&&g){
  g.m=1;g.hold=Math.max(g.hold||0,.6)
  if(ax4DashCut(artHeroD()*4.4,'gallop')&&g.rings!==undefined)g.rings=Math.min(9,g.rings+1)
 }
 const q=artRun.ws.gate
 if(p.fused.gate&&q&&ax4DashCut(artHeroD()*4.7,'gate')&&q.rings!==undefined)ax4GateLight(q,1)
}

// ---- Classic 2D drawing ----
// The momentum wedge ahead (size = m) and three speed streaks behind.
function ax4DrawWedge(w,R,fill,edge){
 const m=w.m
 if(!(m>.05))return
 const hx=w.hx,hy=w.hy,nx=-hy,ny=hx,r=R*(.45+.55*m)+8,tip=r+16
 c.globalAlpha=.14+.3*m;c.fillStyle=fill
 c.beginPath();c.moveTo(p.x+hx*tip,p.y+hy*tip)
 c.quadraticCurveTo(p.x+hx*r*.6+nx*r,p.y+hy*r*.6+ny*r,p.x-hx*6+nx*r*.8,p.y-hy*6+ny*r*.8)
 c.lineTo(p.x-hx*6-nx*r*.8,p.y-hy*6-ny*r*.8)
 c.quadraticCurveTo(p.x+hx*r*.6-nx*r,p.y+hy*r*.6-ny*r,p.x+hx*tip,p.y+hy*tip)
 c.fill()
 c.globalAlpha=.4+.55*m;c.strokeStyle=edge;c.lineWidth=3;c.stroke()
 if(m<.2)return
 c.globalAlpha=.8*m;c.strokeStyle='#eef6dc';c.lineWidth=3;c.beginPath()
 for(let i=-1;i<=1;i++){
  const len=16+38*m*(i?.75:1)+6*Math.sin(time*23+i*2),bx=p.x-hx*14+nx*i*9,by=p.y-hy*14+ny*i*9
  c.moveTo(bx,by);c.lineTo(bx-hx*len,by-hy*len)
 }
 c.stroke()
}
// Escort Banner: a small green pennant streaming behind her while the surge lasts.
function ax4DrawBanner(){
 const left=4-(time-artRun.roared)
 if(!(left>0)||!p.passives.banner)return
 const k=Math.min(1,left*2),dx=p.dx??1,dy=p.dy??0,bx=p.x-dx*14,by=p.y-dy*8+4,top=by-44
 c.globalAlpha=.45*k;c.strokeStyle='#8fbf4a';c.lineWidth=5;c.beginPath();c.moveTo(bx,top+6);c.lineTo(bx-dx*34,top+10+Math.sin(time*9)*3);c.stroke()
 c.globalAlpha=.95*k;c.strokeStyle='#5b4a2f';c.lineWidth=2;c.beginPath();c.moveTo(bx,by);c.lineTo(bx,top);c.stroke()
 const wave=Math.sin(time*11)*4,sx=dx>=0?-1:1
 c.fillStyle='#8fbf4a';c.beginPath();c.moveTo(bx,top);c.quadraticCurveTo(bx+sx*12,top+3+wave,bx+sx*24,top+7+wave*.5);c.lineTo(bx,top+15);c.fill()
 c.strokeStyle='#e4f5c0';c.lineWidth=1;c.stroke()
}
function ax4DrawAuras(){
 const ws=artRun.ws
 c.save()
 if(p.weapons.ram&&ws.ram&&ws.ram.m!==undefined)ax4DrawWedge(ws.ram,ax4RamR(ws.ram.m,p.weapons.ram,!!p.awake.ram),'#a8c95a','#dff0b0')
 if(p.fused.gallop&&ws.gallop&&ws.gallop.m!==undefined)ax4DrawWedge(ws.gallop,ax4GallopR(ws.gallop.m),'#d4f07a','#f4ffd0')
 ax4DrawBanner()
 c.restore()
}
// The guard arc held before her (toward p.dx,p.dy); two arcs while two blocks are left.
function ax4DrawGuard(n){
 const a=Math.atan2(p.dy??0,p.dx??1),pulse=.75+.25*Math.sin(time*6)
 artGlow(p.x+Math.cos(a)*24,p.y+Math.sin(a)*24,30,'#d9e6a8',.35*pulse)
 for(let i=0;i<n;i++){
  const r=27+i*7
  c.globalAlpha=.9*pulse;c.strokeStyle='#d9e6a8';c.lineWidth=6;c.beginPath();c.arc(p.x,p.y,r,a-.85,a+.85);c.stroke()
  c.globalAlpha=1;c.strokeStyle='#fbfff0';c.lineWidth=2;c.stroke()
 }
}
// Lit rings as a small row of iron rings under her feet.
function ax4DrawRings(lit,total){
 const y=p.y+26,x0=p.x-(total-1)*3.5
 c.globalAlpha=.85;c.lineWidth=1.5
 for(let i=0;i<total;i++){
  c.strokeStyle=i<lit?'#f4ffc8':'#5d6b45';c.beginPath();c.arc(x0+i*7,y,2.6,0,artTau);c.stroke()
 }
}
function ax4DrawHeld(){
 const ws=artRun.ws
 c.save()
 if(p.weapons.parry&&ws.parry&&ws.parry.up)ax4DrawGuard(Math.max(1,ws.parry.left))
 const g=p.fused.gate&&ws.gate
 if(g&&g.rings!==undefined){
  // Up to two bronze ring-shields orbiting her, one per guard.
  for(let i=0;i<g.g;i++){
   const b=time*2.4+i*Math.PI,x=p.x+Math.cos(b)*38,y=p.y+Math.sin(b)*24-6
   c.globalAlpha=1;artGlow(x,y,18,'#e3c58a',.5);c.globalAlpha=1
   artDisc(x,y,10,'#8a6a3a');artRing(x,y,10,'#f0d9a6',2.5);artDisc(x,y,3.5,'#2b2218');artRing(x,y,6.5,'#b9d6a0',1.5)
  }
  ax4DrawRings(g.rings,9)
 }
 const q=p.fused.gallop&&ws.gallop
 if(q&&q.rings!==undefined)ax4DrawRings(q.rings,6)
 c.restore()
}
// vfx: the riposte (a full bright ring with nine small ring glints) and a trample chevron.
function ax4FxRiposte(f,k){
 const r=f.r*(1.05-k*.3)
 artGlow(f.x,f.y,r,'#d9e6a8',.25*k)
 c.globalAlpha=k;artRing(f.x,f.y,r,'#fbfff0',1+6*k);artRing(f.x,f.y,r*.9,'#8fbf4a',2)
 c.strokeStyle='#f6f0c8';c.lineWidth=2;c.beginPath()
 for(let i=0;i<9;i++){const b=i*artTau/9-(1-k)*2,x=f.x+Math.cos(b)*r*.78,y=f.y+Math.sin(b)*r*.78;c.moveTo(x+5,y);c.arc(x,y,5,0,artTau)}
 c.stroke()
 c.globalAlpha=k*k;c.fillStyle='#ffffff';c.beginPath()
 for(let i=0;i<9;i++){const b=i*artTau/9-(1-k)*2,x=f.x+Math.cos(b)*r*.78,y=f.y+Math.sin(b)*r*.78;c.moveTo(x+2,y);c.arc(x,y,2,0,artTau)}
 c.fill()
}
function ax4FxRamHit(f,k){
 const s=1+(1-k)*.7
 c.translate(f.x,f.y);c.rotate(f.a)
 c.globalAlpha=k;c.strokeStyle=f.color||'#e6f2c8';c.lineWidth=3;c.beginPath()
 c.moveTo(-8*s,-9*s);c.lineTo(2*s,0);c.lineTo(-8*s,9*s);c.moveTo(1*s,-9*s);c.lineTo(11*s,0);c.lineTo(1*s,9*s);c.stroke()
}

// ---- Registration ----
if(typeof artX!=='undefined'){
 arts.ram=artWeapon('ram','Road-Opening Charge','冲','#a8c95a','Run straight to build momentum; at speed you trample foes aside.',
  ['Run in a straight line to build momentum (full in 1.6s; Wind Step fills it at once): at speed you trample foes aside and stun them briefly',
   '+25% damage','Momentum builds 25% faster · a wider trample','At full momentum you move 12% faster','+25% damage'],
  {name:'Thousand-Li Road',desc:'Turning no longer spills momentum, and at full speed a wedge of wind doubles the width of your trample.',needs:'swift'},
  {hero:6,unlock:{level:3},snd:'blunt',sound:'blunt'})
 arts.parry=artWeapon('parry','Road-Barring Guard','守','#d9e6a8','Raises a guard that blocks one hit and answers with a stunning riposte.',
  ['Raise a guard every 9s: it blocks the next hit and answers with a riposte that strikes and stuns all around you and lights two rings',
   '+25% damage','The riposte reaches 20% farther and restores 4 health','Guard returns in 7s','+25% damage · the riposte lights three rings'],
  {name:'Wall of Nine Rings',desc:'The guard blocks two hits before it breaks, and the riposte is a roar: Thunder of Nine Rings and Unbroken Escort apply.',needs:'banner'},
  {hero:6,unlock:{stars:2},snd:'bell',sound:'bell'})
 arts.banner=artPassive('banner','Escort Banner','旗','#8fbf4a','After the nine-ring roar you strike harder and move faster for 4 seconds.',
  ['+6% damage and +3% move speed for 4s after a roar','+12% damage · +6% move speed','+18% damage · +9% move speed',
   '+24% damage · +12% move speed','+30% damage · +15% move speed'],{hero:6,unlock:{level:6}})
 fusions.push({id:'gallop',name:'Nine Rings Open the Road',glyph:'驰',color:'#d4f07a',needs:['ringdao','ram'],hero:6,unlock:{level:10},snd:'blade',sound:'blade',
  desc:'Charging lights the rings: trample, cleave, and at six rings a roar that hurls nine crescents and carries you on.'})
 fusions.push({id:'gate',name:'One Blade Holds the Pass',glyph:'镇',color:'#b9d6a0',needs:['ringdao','parry'],hero:6,unlock:{stars:4},snd:'bell',sound:'bell',
  desc:'Lit rings become guards: every blocked hit is answered with a roar, and nine rings bring the great one.'})
 artKits.ram=ax4Ram
 artKits.parry=ax4Parry
 artPassiveFx.banner=()=>{}
 artUnions.gallop=ax4Gallop
 artUnions.gate=ax4Gate
 artFxLooks.riposte=ax4FxRiposte
 artFxLooks.ramhit=ax4FxRamHit
 artX.init.push(ax4Init)
 artX.tick.push(ax4Tick)
 artX.ward.push(ax4Ward)
 artX.dash.push(ax4Dash)
 artX.auras.push(ax4DrawAuras)
 artX.held.push(ax4DrawHeld)
}
