// artsx0.js - wave 8, Group 0 (owner weapons0, design W8-WEAPONS.md "Group 0"): Lin Yue's Heron's Needle and its
// union Heaven's Loom, Mei Lan's Plum-Rain Parasol and its union Blossom Rain Waltz.
// Loads after arts.js and before game.js. Every top-level name starts with ax0. Everything is registered into the
// arts.js tables in ONE guarded block at the end of the file.

// ---- Shared: threads that cut, without allocating per tick ----
// ax0Line() sets these, then artEachInLine calls ax0Cut for each foe on the segment.
let ax0CutW=null,ax0CutDmg=0,ax0CutKey='needle',ax0CutCd=.5,ax0CutSrc='needle'
function ax0Cut(e){
 if(!artCooled(e,ax0CutKey,ax0CutCd))return
 artDeal(e,ax0CutDmg,ax0CutSrc)
 ax0CutW.k=time
 ax0Spark(ax0CutW,e.x,e.y)
}
// A fixed ring of 16 cut sparks per weapon state (drawn for 0.2s where a thread cut).
function ax0Spark(w,x,y){
 if(!w.sp){w.sp=[];for(let i=0;i<16;i++)w.sp.push({x:0,y:0,t:-9});w.si=0}
 const s=w.sp[w.si=(w.si+1)%16];s.x=x;s.y=y;s.t=time
}
function ax0Line(w,x1,y1,x2,y2,width){
 const dx=x2-x1,dy=y2-y1,len=Math.sqrt(dx*dx+dy*dy)
 if(len<1)return
 ax0CutW=w
 artEachInLine(x1,y1,Math.atan2(dy,dx),len,width,ax0Cut)
}
// A pin flies home to the hero, cutting everything on the way.
function ax0Recall(pin,dmg,look,src,r){
 artShoot({x:pin.x,y:pin.y,a:Math.atan2(p.y-pin.y,p.x-pin.x),v:900,life:2,r,dmg,pierce:Infinity,out:0,
  steer:artReturning,look,src})
}
// Ages the pins; a pin whose life ends or that is beyond reach of the hero is recalled.
function ax0AgePins(pins,dt,reach,dmg,look,src,r){
 for(let i=pins.length-1;i>=0;i--){
  const pin=pins[i],dx=p.x-pin.x,dy=p.y-pin.y
  pin.t-=dt
  if(pin.t<=0||dx*dx+dy*dy>reach*reach){pins.splice(i,1);ax0Recall(pin,dmg,look,src,r)}
 }
}
const ax0M=[0,1,1.35,1.35,1.6,2.0]

// ---- Heron's Needle (Lin Yue, third weapon) ----
// State w: {pins:[{x,y,t,max}], idle, n, k (time of the last cut), tossT, sp/si (cut sparks)}.
function ax0NeedlePlant(w,x,y){
 const lv=p.weapons.needle
 if(!lv)return
 const awake=!!p.awake.needle,D=artBase('needle'),M=artStep(lv,ax0M),life=lv>=3?3.2:2.6
 const pins=w.pins||(w.pins=[]),max=awake?3:lv>=4?2:1
 while(pins.length>=max)ax0Recall(pins.shift(),D*1.6*M,'needle','needle',12)
 pins.push({x,y,t:life,max:life})
 w.idle=0;w.fire=true
 const r=46*p.area
 artBlast(x,y,r,D*M,'needle')
 artVfx({look:'needleplant',x,y,r,life:.45})
 // Lin Yue's Thousand Blades (three stars): every fourth needle also throws the ring of eight blades.
 if(p.hero===0&&p.stars>=3&&++w.n%4===0)
  for(let j=0;j<8;j++)artShoot({x,y,a:j*Math.PI/4,v:580,life:.9,r:10,dmg:D*1.2,src:'needle',pierce:2+p.pierce,look:'blade'})
}
// artX.dash: Wind Step plants a needle where the dash starts.
function ax0NeedleDash(){
 if(!p.weapons.needle)return
 const w=artRun.ws.needle
 if(w)ax0NeedlePlant(w,p.x,p.y)
}
function ax0Needle(w,lv,dt,awake){
 const pins=w.pins||(w.pins=[])
 const D=artBase('needle'),M=artStep(lv,ax0M),reach=420*p.area*(lv>=3?1.2:1)
 ax0AgePins(pins,dt,reach,D*1.6*M,'needle','needle',12)
 // Without dashing: 3.5s with no needle and a foe within 420 (x area) tosses one onto that foe.
 if(pins.length||time<(w.tossT||-9)+.1)w.idle=0
 else if((w.idle=(w.idle||0)+dt)>=3.5){
  const e=artNearest(p.x,p.y,420*p.area)
  if(e){
   const tx=e.x,ty=e.y
   w.idle=0;w.tossT=time+.25
   artVfx({look:'needletoss',x:p.x,y:p.y,x2:tx,y2:ty,life:.25})
   artLater(.25,()=>{if(p.weapons.needle&&artRun.ws.needle===w)ax0NeedlePlant(w,tx,ty)})
  }
 }
 if(!pins.length)return
 ax0CutDmg=D*1.1*M*(1+.1*p.count)*(awake?1.4:1);ax0CutKey='needle';ax0CutCd=.5;ax0CutSrc='needle'
 const width=10+3*p.pierce
 for(let i=0;i<pins.length;i++)ax0Line(w,pins[i].x,pins[i].y,p.x,p.y,width)
 // Heaven-Stitching Needle: threads also run from needle to needle.
 if(awake)for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++)
  ax0Line(w,pins[i].x,pins[i].y,pins[j].x,pins[j].y,width)
}

// ---- Heaven's Loom (union: sword + needle) ----
// State w: {pins:[{x,y,t,max}] (up to 12), n, k, sp/si}.
function ax0LoomPin(w,x,y,life){
 const pins=w.pins||(w.pins=[])
 while(pins.length>=12)ax0Recall(pins.shift(),artHeroD()*2.4,'shuttle','loom',13)
 pins.push({x,y,t:life,max:life})
}
// Shuttle steer: where a shuttle's flight ends, it plants as a pin.
function ax0ShuttleSteer(s){
 if(s.life>0||s.pinned)return
 s.pinned=true
 const w=artRun.ws.loom
 if(w&&p.fused.loom){ax0LoomPin(w,s.x,s.y,2.6);artVfx({look:'needleplant',x:s.x,y:s.y,r:26,life:.3,warm:true})}
}
function ax0Loom(w,dt){
 const H=artHeroD(),pins=w.pins||(w.pins=[])
 ax0AgePins(pins,dt,520*p.area,H*2.4,'shuttle','loom',13)
 if(pins.length){
  ax0CutDmg=H*1.7;ax0CutKey='loom';ax0CutCd=.3;ax0CutSrc='loom'
  const width=12+3*p.pierce
  for(let i=0;i<pins.length;i++)ax0Line(w,pins[i].x,pins[i].y,p.x,p.y,width)
 }
 if(!artDue(w,dt))return
 const e=artNearest(p.x,p.y,560)
 if(!e)return
 w.t=.9/p.haste
 artVolley(p,artAngleTo(p,e),3+p.count,.22,{v:640,life:.62,r:11,dmg:H*2.1,pierce:Infinity,look:'shuttle',src:'loom',
  steer:ax0ShuttleSteer})
 // Thousand Blades (three stars) carries over: every fourth volley plants a star of eight pins around her.
 if(p.hero===0&&p.stars>=3&&++w.n%4===0)
  for(let j=0;j<8;j++)ax0LoomPin(w,p.x+Math.cos(j*Math.PI/4)*210*p.area,p.y+Math.sin(j*Math.PI/4)*210*p.area,1.6)
}

// ---- Crowd picker (parasol, waltz) ----
// Samples 6 random foes within range, scores each by the foes within 110 (fixed) of it, and returns up to `want`
// points, best first, each at least `gap` from the others and at least `ad` from (ax, ay).
const ax0Score=[0,0,0,0,0,0]
function ax0Crowd(x,y,range,want,gap,ax,ay,ad){
 const cand=artRandomFoes(x,y,range,6),out=[]
 for(let i=0;i<cand.length;i++){
  const e=cand[i]
  let k=0
  for(const o of foes){
   if(!(o.hp>0))continue
   const dx=o.x-e.x,dy=o.y-e.y
   if(dx*dx+dy*dy<12100)k++
  }
  ax0Score[i]=k
 }
 while(out.length<want){
  let bi=-1
  for(let i=0;i<cand.length;i++){
   if(ax0Score[i]<0||bi>=0&&ax0Score[i]<=ax0Score[bi])continue
   const e=cand[i]
   if(ad&&(e.x-ax)*(e.x-ax)+(e.y-ay)*(e.y-ay)<ad*ad)continue
   if(out.some(o=>(o.x-e.x)*(o.x-e.x)+(o.y-e.y)*(o.y-e.y)<gap*gap))continue
   bi=i
  }
  if(bi<0)break
  out.push({x:cand[bi].x,y:cand[bi].y});ax0Score[bi]=-1
 }
 return out
}
// Pull every foe in reach toward (ax0PX, ax0PY) by ax0PF (artEach callback, no allocation).
let ax0PX=0,ax0PY=0,ax0PF=0
function ax0PullOne(e){artPull(e,ax0PX,ax0PY,ax0PF)}
function ax0Stun6(e){foeAfflict(e,'stun',.6)}
function ax0Stun5(e){foeAfflict(e,'stun',.5)}

// ---- Plum-Rain Parasol (Mei Lan, third weapon) ----
// State w: {t, n}. The open parasols are artRun.zones with look 'parasol' (z.rot, z.pull).
function ax0ParasolPull(z){
 ax0PX=z.x;ax0PY=z.y;ax0PF=z.pull
 artEach(z.x,z.y,z.r*1.25,ax0PullOne)
}
function ax0ParasolOpen(x,y,R,D,M,lv,awake){
 if(!artRun)return
 const slow=p.hero===1&&p.stars>=3?1.5:.4   // Crimson Wind (three stars)
 const z=artZone({x,y,r:R,life:2.2,every:.2,dmg:D*.15*M,src:'parasol',look:'parasol',slow,onTick:ax0ParasolPull,
  pull:lv>=3?24:18,rot:Math.random()*artTau})
 artLater(2.2,()=>ax0ParasolSnap(z,R,D,M,lv,awake))
}
function ax0ParasolSnap(z,R,D,M,lv,awake){
 artBlast(z.x,z.y,R*.8,D*2*M,'parasol',lv>=4?ax0Stun6:null)
 artVfx({look:'parasnap',x:z.x,y:z.y,r:R,rot:z.rot+z.max*2.4,life:.45})
 if(!awake)return
 // Blossoms After Rain: 8+C returning petals leave the parasol in a ring and fly home through the crowd.
 const n=8+p.count,back=artFlag('fanReturn')?1.3:1
 for(let i=0;i<n;i++){
  const a=i*artTau/n
  artShoot({x:z.x+Math.cos(a)*R*.5,y:z.y+Math.sin(a)*R*.5,a,v:580,life:2.4,r:11,dmg:D*.9*M,pierce:Infinity,out:.3,
   backMul:back,steer:artReturning,onHit:artPetalHit,bursts:0,look:'petal',src:'parasol'})
 }
}
function ax0Parasol(w,lv,dt,awake){
 if(!artDue(w,dt))return
 const picks=ax0Crowd(p.x,p.y,380,1+Math.floor(p.count/2),150)
 if(!picks.length)return
 w.t=(lv>=4?3.65:4.2)/p.haste
 const D=artBase('parasol'),M=artStep(lv,ax0M),R=(lv>=3?144:120)*p.area
 for(const at of picks){
  artVfx({look:'parasoltoss',x:p.x,y:p.y,x2:at.x,y2:at.y,r:R,life:.35})
  artLater(.35,()=>ax0ParasolOpen(at.x,at.y,R,D,M,lv,awake))
 }
}

// ---- Blossom Rain Waltz (union: fan + parasol) ----
// State w: {par:[{x,y,toss,fx,fy,tx,ty,rot},…×2], beat, turn, k (pull timer), rk (rain timer), odd, t (hop)}.
let ax0RainDmg=0,ax0RainSlow=.5
function ax0RainOne(e){
 if(!artCooled(e,'waltz',.22))return
 artDeal(e,ax0RainDmg,'waltz',artDotOpts)
 if(e.hp>0)foeAfflict(e,'slow',ax0RainSlow)
}
function ax0WaltzPetals(w,par,n,H,home){
 const d=Math.hypot(p.x-par.x,p.y-par.y)
 if(d<30)return
 if(home){
  // From the parasol to her: returning petals (Phoenix Ash, two blooms each), streaming side by side.
  const a=Math.atan2(p.y-par.y,p.x-par.x),nx=-Math.sin(a),ny=Math.cos(a),back=artFlag('fanReturn')?1.3:1
  for(let i=0;i<n;i++){
   const off=(i-(n-1)/2)*.16*60
   artShoot({x:par.x+nx*off,y:par.y+ny*off,a,v:580,life:2.4,r:11,dmg:H*1.7,pierce:Infinity,out:0,backMul:back,
    steer:artReturning,onHit:artPetalHit,bursts:2,look:'bloom',src:'waltz'})
  }
 }else artVolley(p,Math.atan2(par.y-p.y,par.x-p.x),n,.16,{v:580,life:d/580+.15,r:11,dmg:H*1.7,pierce:Infinity,
  onHit:artPetalHit,bursts:0,look:'bloom',src:'waltz'})
}
function ax0Waltz(w,dt){
 const H=artHeroD(),R=150*p.area
 if(!w.par){
  w.par=[]
  for(const s of [-1,1])w.par.push({x:p.x+s*80,y:p.y-20,toss:0,fx:0,fy:0,tx:0,ty:0,rot:Math.random()*artTau})
  w.beat=.5;w.turn=0;w.k=0;w.rk=0;w.odd=false
 }
 for(let i=0;i<2;i++){
  const par=w.par[i]
  par.rot+=dt*1.6
  if(!(par.toss>0))continue
  par.toss-=dt
  const t=Math.min(1,1-par.toss/.35)
  par.x=par.fx+(par.tx-par.fx)*t;par.y=par.fy+(par.ty-par.fy)*t
  if(par.toss<=0){
   par.x=par.tx;par.y=par.ty
   artBlast(par.x,par.y,110*p.area,H*3,'waltz',ax0Stun5)
   artVfx({look:'parasnap',x:par.x,y:par.y,r:110*p.area,rot:par.rot,life:.4,land:true})
  }
 }
 // The pull (every 0.2s) and the needle rain (every 0.25s) under each standing parasol.
 if((w.k-=dt)<=0){
  w.k+=.2;ax0PF=24
  for(let i=0;i<2;i++){const par=w.par[i];if(par.toss>0)continue;ax0PX=par.x;ax0PY=par.y;artEach(par.x,par.y,R,ax0PullOne)}
 }
 if((w.rk-=dt)<=0){
  w.rk+=.25;ax0RainDmg=H*.5;ax0RainSlow=p.hero===1&&p.stars>=3?1.5:.5
  for(let i=0;i<2;i++){const par=w.par[i];if(!(par.toss>0))artEach(par.x,par.y,R,ax0RainOne)}
 }
 // Petal exchange every 1.0s, the direction alternating.
 if((w.beat-=dt)<=0){
  w.beat+=1/p.haste;w.odd=!w.odd
  for(let i=0;i<2;i++)if(!(w.par[i].toss>0))ax0WaltzPetals(w,w.par[i],4+p.count,H,w.odd)
 }
 // Hop (the beat): the parasols in turn leap to the thickest crowd within 420, away from the other one.
 if(!artDue(w,dt))return
 const par=w.par[w.turn],other=w.par[1-w.turn]
 let at=ax0Crowd(p.x,p.y,420,1,0,other.x,other.y,120)[0]
 // No crowd, but she walked away from it: it comes back to her side.
 if(!at&&Math.hypot(par.x-p.x,par.y-p.y)>500)at={x:p.x+(w.turn?80:-80),y:p.y-20}
 if(!at)return
 w.t=2.6/p.haste;w.turn=1-w.turn
 par.fx=par.x;par.fy=par.y;par.tx=at.x;par.ty=at.y;par.toss=.35
 artVfx({look:'parasoltoss',x:par.x,y:par.y,x2:at.x,y2:at.y,r:R,life:.35})
}

// ---- Classic 2D drawing ----
// A top-down oil-paper parasol: scalloped rose canopy, dark ribs, a plum branch in blossom. sy squashes it shut.
function ax0DrawParasol(x,y,r,rot,sy,alpha){
 c.save();c.translate(x,y);c.rotate(rot);c.scale(1,Math.max(.04,sy));c.globalAlpha=alpha
 c.beginPath()
 for(let i=0;i<10;i++){
  const a0=i*artTau/10,a1=a0+artTau/10,am=a0+artTau/20
  if(!i)c.moveTo(Math.cos(a0)*r,Math.sin(a0)*r)
  c.quadraticCurveTo(Math.cos(am)*r*.88,Math.sin(am)*r*.88,Math.cos(a1)*r,Math.sin(a1)*r)
 }
 c.fillStyle='#f7a8b8';c.fill();c.strokeStyle='#7a2c3c';c.lineWidth=2;c.stroke()
 // Alternate panels a shade darker, an oiled sheen ring near the crown.
 c.fillStyle='#e07a92';c.globalAlpha=alpha*.35;c.beginPath()
 for(let i=0;i<10;i+=2){const a0=i*artTau/10,a1=a0+artTau/10;c.moveTo(0,0);c.lineTo(Math.cos(a0)*r*.95,Math.sin(a0)*r*.95);c.lineTo(Math.cos(a1)*r*.95,Math.sin(a1)*r*.95)}
 c.fill()
 c.globalAlpha=alpha*.5;artRing(0,0,r*.42,'#ffe3ea',2)
 c.globalAlpha=alpha
 c.strokeStyle='#6b2434';c.lineWidth=1;c.beginPath()
 for(let i=0;i<10;i++){const a=i*artTau/10;c.moveTo(0,0);c.lineTo(Math.cos(a)*r*.97,Math.sin(a)*r*.97)}
 c.stroke()
 // Plum branch with blossoms.
 c.strokeStyle='#4a2a22';c.lineWidth=Math.max(1.5,r*.04);c.beginPath()
 c.moveTo(-r*.78,r*.35);c.quadraticCurveTo(-r*.2,r*.1,r*.15,-r*.55);c.moveTo(-r*.3,r*.15);c.lineTo(-r*.1,r*.45)
 c.stroke()
 const b=Math.max(1.6,r*.055)
 for(let i=0;i<4;i++){
  const bx=[-r*.55,-r*.12,r*.08,-r*.1][i],by=[r*.24,r*.02,-r*.42,r*.43][i]
  c.fillStyle='#fff4f6'
  for(let j=0;j<5;j++){const a=j*artTau/5;c.beginPath();c.arc(bx+Math.cos(a)*b,by+Math.sin(a)*b,b,0,artTau);c.fill()}
  artDisc(bx,by,b*.7,'#d0344e')
 }
 artDisc(0,0,Math.max(2.5,r*.08),'#5a2430')
 c.restore()
}
// The rain of needles under a parasol: short pale strokes dropping onto the ground.
function ax0DrawRain(x,y,r,alpha,color){
 c.globalAlpha=alpha;c.strokeStyle=color;c.lineWidth=1.5;c.beginPath()
 for(let i=0;i<12;i++){
  const ph=time*2.4+i*.37,cyc=Math.floor(ph),f=ph-cyc,a=i*2.4+cyc*1.7,d=r*(.2+.75*((i*.61+cyc*.29)%1))
  const px=x+Math.cos(a)*d,py=y+Math.sin(a)*d-(1-f)*26
  c.moveTo(px-2,py-9);c.lineTo(px,py)
 }
 c.stroke()
}
function ax0DrawSwirl(x,y,r,alpha,color){
 c.globalAlpha=alpha*.18;artRing(x,y,r,color,1.5)
 c.globalAlpha=alpha*.4;c.strokeStyle=color;c.lineWidth=3
 for(let i=0;i<3;i++){const a=-time*2.2+i*artTau/3;c.beginPath();c.arc(x,y,r*.92,a,a+1.3);c.stroke()}
}
// A needle-sword standing point-down in the ground in a faint ring.
function ax0DrawPin(pin,warm){
 if(!artVisible(pin.x,pin.y))return
 const a=Math.min(1,pin.t/.3,(pin.max-pin.t)/.12+.3),x=pin.x,y=pin.y,sway=Math.sin(time*5+x)*1.5
 c.globalAlpha=.35*a;c.fillStyle='#07191c';c.beginPath();c.ellipse(x,y+1,9,3.5,0,0,artTau);c.fill()
 c.globalAlpha=.18*a;artDisc(x,y,18,warm?'#ffe7a0':'#81ffe1')
 c.globalAlpha=.6*a;artRing(x,y,18,warm?'#ffe7a0':'#c9f2dc',1.5)
 c.globalAlpha=a
 const top=y-(warm?30:38)
 c.fillStyle=warm?'#fffaf0':'#effff8';c.beginPath();c.moveTo(x,y);c.lineTo(x-3+sway*.3,top+8);c.lineTo(x+3+sway*.3,top+8);c.fill()
 c.strokeStyle=warm?'#e0b04a':'#4f9a80';c.lineWidth=1;c.stroke()
 c.fillStyle=warm?'#e0b04a':'#4f9a80';c.fillRect(x-6+sway*.4,top+5,12,3)
 c.fillStyle=warm?'#8a5a1a':'#2c5a50';c.fillRect(x-1.5+sway*.5,top-4,3,9)
 artDisc(x+sway*.5,top-5,2.2,warm?'#ffd98a':'#9fe7c8')
}
// All threads of a state in two batched strokes (glow, then core); brighter just after a cut.
function ax0DrawThreads(w,pins,between,glow,core){
 const flash=Math.max(0,1-(time-(w.k||-9))/.25)
 c.beginPath()
 for(let i=0;i<pins.length;i++){c.moveTo(pins[i].x,pins[i].y-6);c.lineTo(p.x,p.y-6)}
 if(between)for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++){c.moveTo(pins[i].x,pins[i].y-6);c.lineTo(pins[j].x,pins[j].y-6)}
 c.globalAlpha=.2+.25*flash;c.strokeStyle=glow;c.lineWidth=6;c.stroke()
 c.globalAlpha=.9;c.strokeStyle=core;c.lineWidth=1.5+flash;c.stroke()
 // Cut sparks: a small four-point star where a thread cut a foe.
 if(!w.sp)return
 c.strokeStyle='#ffffff';c.lineWidth=2;c.beginPath()
 for(let i=0;i<16;i++){
  const s=w.sp[i],age=time-s.t
  if(age<0||age>.2)continue
  const k=9*(1-age/.2)
  c.moveTo(s.x-k,s.y);c.lineTo(s.x+k,s.y);c.moveTo(s.x,s.y-k);c.lineTo(s.x,s.y+k)
 }
 c.globalAlpha=.9;c.stroke()
}
function ax0DrawHeld(){
 const ws=artRun.ws
 c.save()
 const nw=p.weapons.needle&&ws.needle
 if(nw&&nw.pins&&nw.pins.length){
  ax0DrawThreads(nw,nw.pins,!!p.awake.needle,'#81ffe1','#eafff6')
  for(let i=0;i<nw.pins.length;i++)ax0DrawPin(nw.pins[i],false)
 }
 // Parasol canopies ride above the crowd (over the foes); their swirl and shadow lie in the zone/aura layer.
 if(p.weapons.parasol||artRun.zones.length)for(let i=0;i<artRun.zones.length;i++){
  const z=artRun.zones[i]
  if(z.look!=='parasol'||!artVisible(z.x,z.y,z.r))continue
  const age=z.max-z.life,k=z.life/z.max
  ax0DrawRain(z.x,z.y,z.r*.85,.85*Math.min(1,k*4),'#ffe9f0')
  ax0DrawParasol(z.x,z.y-10,z.r*.55*(.6+.4*Math.min(1,age/.15)),z.rot+age*2.4,1,.88)
 }
 const ww=p.fused.waltz&&ws.waltz
 if(ww&&ww.par)for(let i=0;i<2;i++){
  const par=ww.par[i],R=150*p.area
  if(par.toss>0||!artVisible(par.x,par.y,R))continue
  ax0DrawRain(par.x,par.y,R*.85,.8,'#ffe9f0')
  ax0DrawParasol(par.x,par.y-10,R*.45,par.rot,1,.88)
 }
 const lw=p.fused.loom&&ws.loom
 if(lw&&lw.pins&&lw.pins.length){
  ax0DrawThreads(lw,lw.pins,false,'#ffd98a','#fffaf0')
  for(let i=0;i<lw.pins.length;i++)ax0DrawPin(lw.pins[i],true)
 }
 c.restore()
}
// The waltz's two parasols lie under the foes, like the parasol zone: corridor hints, swirl, rain, canopy.
function ax0DrawAuras(){
 const w=p.fused.waltz&&artRun.ws.waltz
 if(!w||!w.par)return
 c.save()
 const R=150*p.area
 c.globalAlpha=.16;c.strokeStyle='#ff8fb5';c.lineWidth=10;c.beginPath()
 for(let i=0;i<2;i++){c.moveTo(p.x,p.y);c.lineTo(w.par[i].x,w.par[i].y)}
 c.stroke()
 for(let i=0;i<2;i++){
  const par=w.par[i]
  if(par.toss>0||!artVisible(par.x,par.y,R))continue
  ax0DrawSwirl(par.x,par.y,R,1,'#ff8fb5')
  c.globalAlpha=.3;c.fillStyle='#2a0f18';c.beginPath();c.ellipse(par.x,par.y+6,R*.42,R*.16,0,0,artTau);c.fill()
 }
 c.restore()
}
const ax0ShotLooks={
 // A slim jade needle-sword flying home.
 needle(){
  artStreak(-52,-12,'#81ffe1',3,.4)
  c.fillStyle='#effff8';c.beginPath();c.moveTo(18,0);c.lineTo(-12,-2.2);c.lineTo(-12,2.2);c.fill()
  c.fillStyle='#4f9a80';c.fillRect(-14,-5,3,10);c.fillStyle='#2c5a50';c.fillRect(-22,-1.5,8,3)
 },
 // A loom shuttle: a slim gold-white blade.
 shuttle(){
  artStreak(-46,-10,'#ffd98a',3.5,.45)
  c.fillStyle='#fffaf0';c.beginPath();c.moveTo(17,0);c.lineTo(-10,-3);c.lineTo(-14,0);c.lineTo(-10,3);c.fill()
  c.strokeStyle='#e0b04a';c.lineWidth=1;c.stroke()
 }
}
const ax0ZoneLooks={
 parasol(z,k){
  const age=z.max-z.life,open=Math.min(1,age/.15)
  ax0DrawSwirl(z.x,z.y,z.r,Math.min(1,k*4),'#f7a8b8')
  c.globalAlpha=.3*Math.min(1,k*4);c.fillStyle='#2a0f18';c.beginPath();c.ellipse(z.x,z.y+6,z.r*.5*(.6+.4*open),z.r*.18,0,0,artTau);c.fill()
 }
}
// Arc point helper for tosses (no allocation: writes ax0AX/ax0AY).
let ax0AX=0,ax0AY=0
function ax0Arc(f,t,h){ax0AX=f.x+(f.x2-f.x)*t;ax0AY=f.y+(f.y2-f.y)*t-Math.sin(Math.PI*t)*h}
const ax0FxLooks={
 needleplant(f,k){
  const r=f.r*(.45+.65*(1-k)),col=f.warm?'#ffe7a0':'#c9f2dc'
  c.globalAlpha=k;artRing(f.x,f.y,r,col,3);artRing(f.x,f.y,r*.8,'#ffffff',1)
  c.globalAlpha=k*.7;c.strokeStyle='#ffffff';c.lineWidth=3;c.beginPath();c.moveTo(f.x,f.y);c.lineTo(f.x,f.y-50*k);c.stroke()
 },
 needletoss(f,k){
  const t=1-k
  c.globalAlpha=.5;c.fillStyle='#c9f2dc'
  for(let i=1;i<=5;i++){const u=t-i*.06;if(u<=0)break;ax0Arc(f,u,55);c.beginPath();c.arc(ax0AX,ax0AY,2,0,artTau);c.fill()}
  ax0Arc(f,t,55)
  const x=ax0AX,y=ax0AY
  ax0Arc(f,Math.min(1,t+.05),55)
  c.globalAlpha=1;c.translate(x,y);c.rotate(Math.atan2(ax0AY-y,ax0AX-x)||Math.PI/2)
  ax0ShotLooks.needle()
 },
 parasoltoss(f,k){
  const t=1-k
  c.globalAlpha=.3;c.fillStyle='#07191c';c.beginPath();c.ellipse(f.x+(f.x2-f.x)*t,f.y+(f.y2-f.y)*t,f.r*.4*t+6,f.r*.15*t+3,0,0,artTau);c.fill()
  ax0Arc(f,t,80)
  ax0DrawParasol(ax0AX,ax0AY,f.r*.55*(.4+.6*t),time*9,1,1)
 },
 parasnap(f,k){
  const t=1-k
  if(!f.land&&t<.45)ax0DrawParasol(f.x,f.y,f.r*.55,f.rot,1-t/.45,1)
  c.globalAlpha=k;artRing(f.x,f.y,f.r*.8*(.55+.6*t),'#ff8fb5',6*k+1);artRing(f.x,f.y,f.r*.8*(.45+.6*t),'#fff4f6',2)
  c.fillStyle='#ffd0da';c.beginPath()
  for(let i=0;i<10;i++){const a=i*artTau/10+f.rot,d=f.r*(.3+.7*t);c.moveTo(f.x+Math.cos(a)*d+3,f.y+Math.sin(a)*d);c.arc(f.x+Math.cos(a)*d,f.y+Math.sin(a)*d,3,0,artTau)}
  c.fill()
 }
}

// ---- Registration (W8-WEAPONS "How to register"): only with the wave-8 arsenal infra present ----
if(typeof artX!=='undefined'){
 arts.needle=artWeapon('needle','Heron’s Needle','针','#c9f2dc',
  'Wind Step leaves a jade needle behind; a thread of sword light ties it to you and cuts what it crosses.',
  ['Wind Step leaves a jade needle where you stood: for 2.6s a thread ties it to you and cuts what it crosses, then the needle flies home',
   '+35% damage','The thread lasts 3.2s and stretches 20% farther','+25% damage · two needles can stand at once','+40% damage'],
  {name:'Heaven-Stitching Needle',desc:'A third needle, threads run from needle to needle as well, and every thread cuts 40% harder.',needs:'swift'},
  {hero:0,unlock:{stars:2},snd:'blade'})
 arts.parasol=artWeapon('parasol','Plum-Rain Parasol','伞','#f7a8b8',
  'Tosses a spinning parasol into the crowd: it draws foes in under a rain of needles, then snaps shut.',
  ['Toss a spinning parasol into the thickest crowd every 4.2s: it draws foes in under a rain of needles for 2.2s, then snaps shut',
   '+35% damage','The parasol spins 20% wider and pulls harder','+25% damage · toss 15% more often · the snap stuns for 0.6s','+40% damage'],
  {name:'Blossoms After Rain',desc:'The closing parasol scatters eight petals that fly home to you through the crowd.',needs:'rhythm'},
  {hero:1,unlock:{stars:2},snd:'paper'})
 fusions.push({id:'loom',name:'Heaven’s Loom',glyph:'织',color:'#fff0b8',needs:['sword','needle'],hero:0,unlock:{stars:4},snd:'blade',
  desc:'Every blade you fire plants as a needle and stays tied to you: a web of sword light that cuts whatever you drag it through.'})
 fusions.push({id:'waltz',name:'Blossom Rain Waltz',glyph:'霖',color:'#ff8fb5',needs:['fan','parasol'],hero:1,unlock:{stars:4},snd:'paper',
  desc:'Two parasols dance from crowd to crowd while you and they throw petals back and forth through everything between.'})
 artKits.needle=ax0Needle
 artKits.parasol=ax0Parasol
 artUnions.loom=ax0Loom
 artUnions.waltz=ax0Waltz
 Object.assign(artShotLooks,ax0ShotLooks)
 Object.assign(artZoneLooks,ax0ZoneLooks)
 Object.assign(artFxLooks,ax0FxLooks)
 artX.dash.push(ax0NeedleDash)
 artX.held.push(ax0DrawHeld)
 artX.auras.push(ax0DrawAuras)
}
