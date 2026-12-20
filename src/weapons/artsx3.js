// artsx3.js - wave 8, Group 3: Lu Mo's new exclusive arts (W8-WEAPONS "Group 3"). Owner: weapons3. Prefix ax3.
// loop (Cinnabar Circle, second weapon), writ (Writ of Judgment, third weapon), inkstone (Never-Dry Inkstone,
// passive), inksea (Encircling Sea of Ink, brush+loop) and ledger (Ledger of Life and Death, brush+writ).
// Loads before game.js: everything game-side is only touched inside functions that run during a run.

// ---- Shared scratch (no allocation per tick) ----
const ax3PX=new Float64Array(64),ax3PY=new Float64Array(64),ax3In=[]
let ax3N=0,ax3CX=0,ax3CY=0,ax3Area=0,ax3Dashed=false,ax3Ign=0
const ax3Crit={crit:true}
const ax3Dash8=[7,9],ax3NoDash=[]

// ---- The cinnabar path (loop and inksea) ----
// State w: pts [{x,y,t,dash}] (oldest first), pool (spare point objects), d (units since the last point),
// hold (sampling paused after a closing), px/py (last position). Returns true when the newest segment closed a
// circle: the polygon is then in ax3PX/ax3PY[0..ax3N), its centre in ax3CX/ax3CY, its area in ax3Area.
function ax3PathStep(w,dt,life,maxPts){
 if(w.pts===undefined){w.pts=[];w.pool=[];w.d=0;w.hold=0;w.px=p.x;w.py=p.y}
 const pts=w.pts,mx=p.x-w.px,my=p.y-w.py,moved=Math.sqrt(mx*mx+my*my)
 w.px=p.x;w.py=p.y
 while(pts.length&&time-pts[0].t>life)w.pool.push(pts.shift())
 if(moved>240){ax3PathClear(w);return false}
 if(w.hold>0){w.hold-=dt;return false}
 if(moved<.01)return false
 w.d+=moved
 while(w.d>=26){
  w.d-=26
  const k=w.d/moved,q=w.pool.pop()||{x:0,y:0,t:0,dash:false}
  q.x=p.x-mx*k;q.y=p.y-my*k;q.t=time;q.dash=p.dash>-.02
  pts.push(q)
  if(pts.length>maxPts)w.pool.push(pts.shift())
  if(ax3Close(w)){ax3PathClear(w);w.hold=.25;return true}
 }
 return false
}
function ax3PathClear(w){
 while(w.pts.length)w.pool.push(w.pts.pop())
 w.d=0
}
// Does the newest segment cross an older one (all but the last 3)? Takes the oldest crossing (the largest loop).
// A loop under 3,000 square units is skipped and the path before it dropped, so small loops never pile up laps.
function ax3Close(w){
 const pts=w.pts,n=pts.length
 if(n<7)return false
 const a=pts[n-2],b=pts[n-1],rx=b.x-a.x,ry=b.y-a.y
 for(let i=0;i<=n-6;i++){
  const q=pts[i],q2=pts[i+1],sx=q2.x-q.x,sy=q2.y-q.y,den=rx*sy-ry*sx
  if(Math.abs(den)<1e-9)continue
  const ex=q.x-a.x,ey=q.y-a.y,t=(ex*sy-ey*sx)/den,u=(ex*ry-ey*rx)/den
  if(t<0||t>1||u<0||u>1)continue
  ax3PX[0]=a.x+rx*t;ax3PY[0]=a.y+ry*t;ax3N=1
  for(let j=i+1;j<=n-2&&ax3N<64;j++){ax3PX[ax3N]=pts[j].x;ax3PY[ax3N]=pts[j].y;ax3N++}
  ax3Dashed=b.dash
  ax3Shape()
  if(ax3Area>=3000)return true
  for(let j=0;j<=i;j++)w.pool.push(pts.shift())
  return false
 }
 return false
}
// Area and centre of the polygon (the box centre if the shape twists over itself).
function ax3Shape(){
 let a=0,cx=0,cy=0,x0=1e9,x1=-1e9,y0=1e9,y1=-1e9
 for(let i=0,j=ax3N-1;i<ax3N;j=i++){
  const cr=ax3PX[j]*ax3PY[i]-ax3PX[i]*ax3PY[j]
  a+=cr;cx+=(ax3PX[j]+ax3PX[i])*cr;cy+=(ax3PY[j]+ax3PY[i])*cr
  x0=Math.min(x0,ax3PX[i]);x1=Math.max(x1,ax3PX[i]);y0=Math.min(y0,ax3PY[i]);y1=Math.max(y1,ax3PY[i])
 }
 a/=2;ax3Area=Math.abs(a)
 if(ax3Area>1){ax3CX=cx/(6*a);ax3CY=cy/(6*a)}
 if(!(ax3Area>1)||ax3CX<x0||ax3CX>x1||ax3CY<y0||ax3CY>y1){ax3CX=(x0+x1)/2;ax3CY=(y0+y1)/2}
}
function ax3Inside(x,y){
 let inside=false
 for(let i=0,j=ax3N-1;i<ax3N;j=i++){
  const yi=ax3PY[i],yj=ax3PY[j]
  if((yi>y)!==(yj>y)&&x<(ax3PX[j]-ax3PX[i])*(y-yi)/(yj-yi)+ax3PX[i])inside=!inside
 }
 return inside
}
function ax3NearEdge(x,y,tol){
 const t2=tol*tol
 for(let i=0,j=ax3N-1;i<ax3N;j=i++){
  const ax=ax3PX[j],ay=ax3PY[j],dx=ax3PX[i]-ax,dy=ax3PY[i]-ay,l2=dx*dx+dy*dy
  const u=l2>0?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/l2)):0,ex=ax+dx*u-x,ey=ay+dy*u-y
  if(ex*ex+ey*ey<t2)return true
 }
 return false
}
// Fills ax3In with the living foes inside the polygon or within tol of its edge; returns how many.
function ax3Enclosed(tol){
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9
 for(let i=0;i<ax3N;i++){x0=Math.min(x0,ax3PX[i]);x1=Math.max(x1,ax3PX[i]);y0=Math.min(y0,ax3PY[i]);y1=Math.max(y1,ax3PY[i])}
 x0-=tol;x1+=tol;y0-=tol;y1+=tol
 ax3In.length=0
 for(const e of foes){
  if(!(e.hp>0)||e.x<x0||e.x>x1||e.y<y0||e.y>y1)continue
  if(ax3Inside(e.x,e.y)||ax3NearEdge(e.x,e.y,tol))ax3In.push(e)
 }
 return ax3In.length
}
function ax3PolyCopy(){
 const a=new Array(ax3N*2)
 for(let i=0;i<ax3N;i++){a[2*i]=ax3PX[i];a[2*i+1]=ax3PY[i]}
 return a
}
const ax3EdgeTol=()=>artFlag('inkWide')?20:14

// ---- Cinnabar Circle (loop) ----
function ax3Loop(w,lv,dt,awake){
 if(!ax3PathStep(w,dt,lv>=3?4.4:3.6,48))return
 const D=artBase('loop'),M=artStep(lv,[0,1,1.4,1.4,1.8,2.0])
 const n=ax3Enclosed(ax3EdgeTol())
 const fs=ax3Dashed&&p.hero===5&&p.stars>=3?1.5:1
 const dmg=D*3.6*M*(1+.05*Math.min(10,n))*(1+.1*p.count)*fs
 for(let i=0;i<ax3In.length;i++){
  const e=ax3In[i]
  if(!(e.hp>0))continue
  artDeal(e,dmg,'loop')
  if(e.hp>0){e.slow=Math.max(e.slow||0,1.5);if(lv>=4)e.stun=Math.max(e.stun||0,.5)}
 }
 ax3In.length=0
 if(lv>=5)p.cool-=1
 w.fire=true
 const pts=ax3PolyCopy(),x=ax3CX,y=ax3CY,r=Math.sqrt(ax3Area/Math.PI)
 artVfx({look:'loopseal',pts,x,y,r,life:.5})
 if(awake){
  artZone({x,y,r,life:3,every:.5,dmg:D*.5*M,src:'loop',look:'loopfire',burn:D*.4,pts,keep:true})
  const second=dmg*.5
  artLater(3,()=>{
   artBlast(x,y,r,second,'loop')
   artVfx({look:'loopseal',pts,x,y,r,life:.5,fire:true})
   if(artRun.ws.loop)artRun.ws.loop.fire=true
  })
 }
}

// ---- Writ of Judgment (writ) and the cases of the Ledger ----
function ax3CaseOpen(w,foe,T,need){
 const k=w.pool.pop()||{foe:null,t:0,T:0,need:0,hp0:0,now:false,slot:0}
 k.foe=foe;k.t=k.T=T;k.need=need;k.hp0=foe.hp;k.now=false
 w.cases.push(k)
 return k
}
function ax3CaseDrop(w,i){
 const k=w.cases[i]
 w.cases[i]=w.cases[w.cases.length-1];w.cases.pop()
 k.foe=null;w.pool.push(k)
}
function ax3Charged(w,e){
 for(let i=0;i<w.cases.length;i++)if(w.cases[i].foe===e)return true
 return false
}
// The accused: the master if within range, else the foe with the highest max health (ties: nearest).
// indicted: only foes carrying the Ledger's ink tag.
function ax3Accuse(w,range,indicted){
 const r2=range*range,boss=ax3Boss()
 if(boss&&boss.hp>0&&!ax3Charged(w,boss)&&(!indicted||boss.fx&&boss.fx.ind>time)){
  const dx=boss.x-p.x,dy=boss.y-p.y
  if(dx*dx+dy*dy<r2)return boss
 }
 let best=null,bm=0,bd=0
 for(const e of foes){
  if(!(e.hp>0)||e.dead)continue
  if(indicted&&!(e.fx&&e.fx.ind>time))continue
  const dx=e.x-p.x,dy=e.y-p.y,d=dx*dx+dy*dy
  if(d>=r2||(best&&(e.max<bm||e.max===bm&&d>=bd)))continue
  if(ax3Charged(w,e))continue
  best=e;bm=e.max;bd=d
 }
 return best
}
const ax3Boss=()=>typeof boss!=='undefined'?boss:null
function ax3WritEach(e){
 e.slow=Math.max(e.slow||0,1.5)
 if(ax3Ign>0)artIgnite(e,ax3Ign,3,'writ')
}
function ax3Writ(w,lv,dt,awake){
 if(w.cases===undefined){w.cases=[];w.pool=[];w.wait=0;w.streak=0}
 const D=artBase('writ'),M=artStep(lv,[0,1,1.25,1.25,1.25,1.5])
 for(let i=w.cases.length-1;i>=0;i--){
  const k=w.cases[i],e=k.foe
  k.t-=dt
  const dead=!(e.hp>0)||e.dead
  if(dead||k.hp0-e.hp>=k.need){
   const x=e.x,y=e.y,S=lv>=4?1+.1*Math.min(5,w.streak):1
   if(!dead)artDeal(e,D*4.5*M*S*(1+.1*p.count),'writ',ax3Crit)
   ax3Ign=awake?D*.4*M*S:0
   artBlast(x,y,130*p.area,D*2*M*S,'writ',ax3WritEach)
   ax3Ign=0
   artVfx({look:'verdict',x,y,r:130*p.area,life:.6,glyph:'判'})
   w.streak++;w.fire=true
   ax3CaseDrop(w,i);w.wait=lv>=5?1.5:2.5
  }else if(k.t<=0){
   artVfx({look:'acquit',x:e.x,y:e.y,r:e.r,life:.5})
   w.streak=0
   ax3CaseDrop(w,i);w.wait=lv>=5?1.5:2.5
  }
 }
 if((w.wait-=dt)>0)return
 w.wait=0
 const slots=awake?2:1
 while(w.cases.length<slots){
  const e=ax3Accuse(w,380,false)
  if(!e)break
  const big=e.boss||e===ax3Boss()
  let need=Math.min(e.max*.22,D*p.dmgMul*artTune('heroDmg')*(big?30:26))
  if(lv>=3)need*=.8
  ax3CaseOpen(w,e,4,need)
 }
}

// ---- Encircling Sea of Ink (inksea) and the Ledger: the awakened brush's trail and flick ----
function ax3Trail(w,dt){
 if(!artRun.ws.brush)artRun.ws.brush={t:0,n:0}     // Dragon-and-Snake Script's dot counter (the brush kit is gone)
 if(w.tx===undefined){w.tx=p.x;w.ty=p.y;w.td=0;w.still=0;w.heavy=0}
 const mx=p.x-w.tx,my=p.y-w.ty,moved=Math.sqrt(mx*mx+my*my)
 w.tx=p.x;w.ty=p.y;w.heavy-=dt
 if(moved>240)w.td=0
 else if(moved>.5&&w.heavy<=0){
  w.td+=moved
  while(w.td>=17){w.td-=17;const k=w.td/moved;artInkDot(p.x-mx*k,p.y-my*k,5,true,false)}
 }
 w.still=moved>.5?0:w.still+dt
 if(!artDue(w,dt))return
 const target=artNearest(p.x,p.y,320)
 if(!target)return
 w.t=(w.still>=.2?.3:.6)/p.haste
 artInkFlick(p,target,2+p.count,artHeroD()*2.2,true)
}
function ax3SeaTick(z){
 const target=artNearest(z.x,z.y,z.r+300)
 if(target)artVolley(z,artAngleTo(z,target),2,.18,{v:520,life:.7,r:9,dmg:z.drop,src:'inksea',pierce:1,look:'inkdot',
  burn:true,onHit:artInkHit})
}
function ax3Inksea(w,dt){
 ax3Trail(w,dt)
 // Forging floods a first sea around Lu Mo at once, so the union shows and works before the first circle closes.
 if(!w.seas){w.seas=[];ax3SeaFlood(w,p.x,p.y,110*p.area,null)}
 if(!ax3PathStep(w,dt,5,56))return
 const H=artHeroD(),n=ax3Enclosed(ax3EdgeTol()),dmg=H*7*(1+.05*Math.min(10,n))
 for(let i=0;i<ax3In.length;i++){
  const e=ax3In[i]
  if(!(e.hp>0))continue
  artDeal(e,dmg,'inksea')
  if(e.hp>0){e.slow=Math.max(e.slow||0,1.5);e.stun=Math.max(e.stun||0,.6)}
 }
 ax3In.length=0
 w.fire=true
 const pts=ax3PolyCopy(),x=ax3CX,y=ax3CY,r=Math.sqrt(ax3Area/Math.PI)
 artVfx({look:'loopseal',pts,x,y,r,life:.5,ink:true})
 ax3SeaFlood(w,x,y,r,pts)
}
function ax3SeaFlood(w,x,y,r,pts){
 if(!pts){pts=new Array(48);for(let i=0;i<24;i++){const a=i*artTau/24;pts[2*i]=x+Math.cos(a)*r;pts[2*i+1]=y+Math.sin(a)*r}}
 const H=artHeroD()
 // At most two seas: the oldest one drains when a third floods.
 for(let i=w.seas.length-1;i>=0;i--)if(!(w.seas[i].life>0))w.seas.splice(i,1)
 if(w.seas.length>=2){w.seas[0].life=0;w.seas.shift()}
 const final=ax3Dashed&&p.hero===5&&p.stars>=3
 w.seas.push(artZone({x,y,r,life:final?8:4,every:.5,dmg:H*1.4,src:'inksea',look:'inksea',burn:H*.5,slow:.8,
  drop:H*1.6,onTick:ax3SeaTick,pts,keep:true}))
}

// ---- Ledger of Life and Death (ledger) ----
function ax3Ledger(w,dt){
 ax3Trail(w,dt)
 if(w.cases===undefined){w.cases=[];w.pool=[];w.waits=[0,0,0];w.tally=0}
 const H=artHeroD()
 for(let i=w.cases.length-1;i>=0;i--){
  const k=w.cases[i],e=k.foe
  k.t-=dt
  const dead=!(e.hp>0)||e.dead
  if(dead||k.now||k.hp0-e.hp>=k.need){
   const x=e.x,y=e.y
   if(!dead)artDeal(e,H*8,'ledger',ax3Crit)
   artBlast(x,y,150*p.area,H*3.2,'ledger')
   // The guilty burst: a ring of five heavy dots where a convicted foe fell. A foe that survives its verdict (a
   // master, a tank) gets no ring, else every conviction would soak it in heavy ink and pay for the next one.
   if(!(e.hp>0))for(let j=0;j<5;j++){const a=j*artTau/5+time;artInkDot(x+Math.cos(a)*60,y+Math.sin(a)*60,5,true,true)}
   artVfx({look:'verdict',x,y,r:150*p.area,life:.6,glyph:'簿'})
   w.fire=true;w.waits[k.slot]=1
   ax3CaseDrop(w,i)
   if(++w.tally%5===0){
    artEach(p.x,p.y,520,ax3BookClose)
    artVfx({look:'bookclose',x:p.x,y:p.y,r:520,life:.7,follow:true})
   }
  }else if(k.t<=0){
   artVfx({look:'acquit',x:e.x,y:e.y,r:e.r,life:.5})
   w.waits[k.slot]=1
   ax3CaseDrop(w,i)
  }
 }
 for(let s=0;s<3;s++){
  if((w.waits[s]-=dt)>0)continue
  w.waits[s]=0
  let used=false
  for(let i=0;i<w.cases.length;i++)if(w.cases[i].slot===s)used=true
  if(used)continue
  // With no case open and nobody indicted in range (thin waves, the first seconds), the strongest foe is accused.
  const e=ax3Accuse(w,420,true)||(w.cases.length?null:ax3Accuse(w,420,false))
  if(!e)break
  const big=e.boss||e===ax3Boss()
  ax3CaseOpen(w,e,3.5,Math.min(e.max*.15,H*p.dmgMul*artTune('heroDmg')*(big?26:22))).slot=s
 }
}
function ax3BookClose(e){
 if(!(e.fx&&e.fx.ind>time))return
 artDeal(e,artHeroD()*5,'ledger')
 if(e.hp>0)e.stun=Math.max(e.stun||0,.6)
}
// Indictment: every hit of the brush's ink or the Ledger marks the foe for 4s.
function ax3Struck(e,dmg,crit,src){
 if(!p.fused.ledger||src!=='brush'&&src!=='ledger')return
 if(!e.fx)e.fx={}
 e.fx.ind=time+4
}

// ---- Final Stroke (three stars) carried into both unions: Wind Step lays nine heavy dots along 140 ----
function ax3Dash(){
 const id=p.fused.inksea?'inksea':p.fused.ledger?'ledger':null
 if(!id||p.hero!==5||!(p.stars>=3))return
 const w=artRun.ws[id]
 if(w)w.heavy=.2
 const dx=p.dx??1,dy=p.dy??0
 for(let i=1;i<=9;i++)artInkDot(p.x+dx*140*i/9,p.y+dy*140*i/9,5,true,true)
 // The Ledger: a charged foe the heavy stroke passes over is convicted at once.
 if(id==='ledger'&&w&&w.cases){
  const reach=28*p.area*1.25*(artFlag('inkWide')?1.2:1)*(1+.08*p.count)*1.3
  for(const k of w.cases){
   const e=k.foe;if(!(e.hp>0))continue
   const ex=e.x-p.x,ey=e.y-p.y,u=Math.max(0,Math.min(140,ex*dx+ey*dy)),qx=ex-dx*u,qy=ey-dy*u
   if(qx*qx+qy*qy<(reach+e.r)*(reach+e.r))k.now=true
  }
 }
}

// Never-Dry Inkstone: more damage to slowed foes.
function ax3Mul(e){
 const lv=p.passives.inkstone
 return lv&&e.slow>0?1+.05*lv:1
}

// ---- Classic 2D drawing ----
// The cinnabar line along the path, brighter toward the brush tip (four alpha bands, one stroke each).
function ax3DrawPath(pts){
 const n=pts.length
 if(!n)return
 c.lineCap='round';c.lineJoin='round'
 c.globalAlpha=.16;c.strokeStyle='#ff9a6a';c.lineWidth=7
 c.beginPath();c.moveTo(pts[0].x,pts[0].y);for(let i=1;i<n;i++)c.lineTo(pts[i].x,pts[i].y);c.lineTo(p.x,p.y);c.stroke()
 c.strokeStyle='#d8553a';c.lineWidth=2.5
 for(let b=0;b<4;b++){
  const i0=Math.floor(n*b/4),i1=b===3?n-1:Math.floor(n*(b+1)/4)
  if(i1<=i0&&b<3)continue
  c.beginPath();c.moveTo(pts[i0].x,pts[i0].y)
  for(let i=i0+1;i<=i1;i++)c.lineTo(pts[i].x,pts[i].y)
  if(b===3)c.lineTo(p.x,p.y)
  c.globalAlpha=.3+.23*b;c.stroke()
 }
 artGlow(p.x,p.y,10,'#ff6a3d',.55);c.globalAlpha=1;artDisc(p.x,p.y,3,'#ffe0c8')
}
// The accused: a ring filling with the damage dealt, a thin countdown arc and a tablet with the glyph.
function ax3DrawCases(cases,glyph){
 for(let i=0;i<cases.length;i++){
  const k=cases[i],e=k.foe
  if(!e||!(e.hp>0)||!artVisible(e.x,e.y,80))continue
  const r=e.r+12,f=Math.max(0,Math.min(1,(k.hp0-e.hp)/k.need)),top=-Math.PI/2
  c.globalAlpha=.45;artRing(e.x,e.y,r,'#2a1d14',5)
  c.globalAlpha=.95;c.beginPath();c.arc(e.x,e.y,r,top,top+artTau*f);c.strokeStyle='#e0402a';c.lineWidth=4;c.stroke()
  c.globalAlpha=.75;c.beginPath();c.arc(e.x,e.y,r+6,top,top+artTau*Math.max(0,k.t/k.T));c.strokeStyle='#f4e6b8';c.lineWidth=1.5;c.stroke()
  const ty=e.y-e.r-30+Math.sin(time*4+i)*2,hot=f>.75
  if(hot)artGlow(e.x,ty,20,'#e0402a',.5+.3*Math.sin(time*18))
  c.globalAlpha=1;c.fillStyle=hot?'#5a1a10':'#2a1d14';c.fillRect(e.x-9,ty-12,18,24)
  c.strokeStyle='#c9a86a';c.lineWidth=1.5;c.strokeRect(e.x-9,ty-12,18,24)
  c.fillStyle='#f4e6b8';c.font='bold 14px serif';c.textAlign='center';c.textBaseline='middle';c.fillText(glyph,e.x,ty+1)
 }
}
// Indicted foes carry a tiny ink tag (one batched path).
function ax3DrawTags(){
 c.beginPath()
 let any=false
 for(const e of foes){
  if(!(e.hp>0)||!(e.fx&&e.fx.ind>time)||!artVisible(e.x,e.y,40))continue
  const x=e.x+e.r*.55,y=e.y-e.r-9
  c.rect(x-2.5,y,5,9);any=true
 }
 if(!any)return
 c.globalAlpha=.9;c.fillStyle='#16120f';c.fill();c.globalAlpha=.8;c.strokeStyle='#f4e6b8';c.lineWidth=1;c.stroke()
}
function ax3DrawHeld(){
 const ws=artRun.ws
 if(p.weapons.loop&&ws.loop&&ws.loop.pts)ax3DrawPath(ws.loop.pts)
 if(p.fused.inksea&&ws.inksea&&ws.inksea.pts)ax3DrawPath(ws.inksea.pts)
 if(p.weapons.writ&&ws.writ&&ws.writ.cases)ax3DrawCases(ws.writ.cases,'判')
 if(p.fused.ledger&&ws.ledger){ax3DrawTags();if(ws.ledger.cases)ax3DrawCases(ws.ledger.cases,'簿')}
}
function ax3PolyPath(pts){
 c.beginPath();c.moveTo(pts[0],pts[1])
 for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
 c.closePath()
}
// A square seal stamp with a glyph (s = half size).
function ax3Seal(x,y,s,glyph,alpha){
 c.save();c.translate(x,y);c.rotate(.12);c.globalAlpha=alpha
 c.fillStyle='#b8321e';c.fillRect(-s,-s,2*s,2*s)
 c.strokeStyle='#f4e6b8';c.lineWidth=Math.max(1,s*.09);c.strokeRect(-s*.78,-s*.78,s*1.56,s*1.56)
 c.fillStyle='#f4e6b8';c.font='bold '+Math.round(s*1.15)+'px serif';c.textAlign='center';c.textBaseline='middle';c.fillText(glyph,0,s*.05)
 c.restore()
}
const ax3ZoneLooks={
 // The awakened circle: cinnabar fire filling the closed shape.
 loopfire(z,k){
  const a=Math.min(1,k*3),pts=z.pts
  artGlow(z.x,z.y,z.r*1.1,'#ff6a3d',.22*a)
  if(!pts){c.globalAlpha=.5*a;artRing(z.x,z.y,z.r,'#ff8a3a',3);return}
  ax3PolyPath(pts)
  c.globalAlpha=(.2+.07*Math.sin(time*11))*a;c.fillStyle='#c8321e';c.fill()
  c.globalAlpha=.85*a;c.strokeStyle='#ff8a3a';c.lineWidth=3;c.stroke()
  c.fillStyle='#ffb070';c.globalAlpha=.75*a;c.beginPath()
  for(let i=0;i<pts.length;i+=6){
   const x=pts[i],y=pts[i+1],h=9+6*Math.sin(time*12+i)
   c.moveTo(x-4,y);c.quadraticCurveTo(x+3,y-h*.6,x,y-h);c.quadraticCurveTo(x+1,y-h*.4,x+4,y)
  }
  c.fill()
 },
 // The Sea of Ink: dark ink filling the circle, edged in drifting red embers.
 inksea(z,k){
  const a=Math.min(1,k*3,(z.max-z.life)/.25),pts=z.pts
  if(!pts){c.globalAlpha=.5*a;artDisc(z.x,z.y,z.r,'#120f0d');return}
  ax3PolyPath(pts)
  c.globalAlpha=.6*a;c.fillStyle='#120f0d';c.fill()
  c.globalAlpha=.8*a;c.strokeStyle='#e0704a';c.lineWidth=2.5;c.setLineDash(ax3Dash8);c.lineDashOffset=-time*20;c.stroke()
  c.setLineDash(ax3NoDash)
  const ph=(time*.6+z.x*.003)%1
  c.globalAlpha=.35*a*(1-ph);artRing(z.x,z.y,z.r*(.2+.6*ph),'#5a4a40',2)
  c.fillStyle='#ff8a3a';c.beginPath()
  for(let i=0;i<pts.length;i+=4){
   const x=pts[i],y=pts[i+1]-((time*18+i*3)%14)
   c.moveTo(x+2,y);c.arc(x,y,1.8,0,artTau)
  }
  c.globalAlpha=(.6+.3*Math.sin(time*9))*a;c.fill()
 }
}
const ax3FxLooks={
 // A closed circle: the shape flashes cinnabar (ink: dark) with a seal stamped at its centre.
 loopseal(f,k){
  const pts=f.pts
  if(pts){
   ax3PolyPath(pts)
   c.globalAlpha=(f.ink?.35:.25)*Math.min(1,k*2);c.fillStyle=f.ink?'#2a120c':'#d8553a';c.fill()
   c.globalAlpha=k;c.strokeStyle=f.fire?'#ffb070':'#ff7a52';c.lineWidth=2+3*k;c.lineJoin='round';c.stroke()
  }
  const t=1-k
  artGlow(f.x,f.y,40,'#ff6a3d',.4*k)
  ax3Seal(f.x,f.y,(t<.15?1.7-t*4.7:1)*15,f.ink?'墨':'勾',Math.min(1,k*2))
 },
 // A conviction: a square cinnabar seal stamped on the ground and a ring out to the blast's reach.
 verdict(f,k){
  const t=1-k
  artGlow(f.x,f.y,f.r*.7,'#d8553a',.3*k)
  c.globalAlpha=k*.9;artRing(f.x,f.y,f.r*(.25+.75*Math.min(1,t*2.5)),'#e0402a',1+4*k)
  c.globalAlpha=k*.5;artRing(f.x,f.y,f.r*(.15+.75*Math.min(1,t*2.5)),'#f4e6b8',1.5)
  ax3Seal(f.x,f.y,(t<.15?1.8-t*5.3:1)*20,f.glyph||'判',Math.min(1,k*1.8))
 },
 // Acquitted: a grey puff.
 acquit(f,k){
  const t=1-k,r=(f.r||14)*(.6+1.2*t)
  c.globalAlpha=.6*k;c.fillStyle='#cfcac0';c.beginPath()
  for(let i=0;i<6;i++){const a=i*artTau/6+f.x*.01,x=f.x+Math.cos(a)*r*.7,y=f.y+Math.sin(a)*r*.5-12*t;c.moveTo(x+r*.45,y);c.arc(x,y,r*.45,0,artTau)}
  c.fill()
 },
 // Every fifth conviction: a pale page snaps shut over the hero; a faint ring marks the 520 reach.
 bookclose(f,k){
  const t=1-k,x=f.x,y=f.y-74,shut=Math.min(1,t/.35),w=32*Math.cos(shut*Math.PI/2)+3,h=40
  c.globalAlpha=.3*k;artRing(f.x,f.y,f.r*Math.min(1,.4+t*1.5),'#f4e6b8',3)
  artGlow(x,y,60,'#f4e6b8',.35*k)
  c.globalAlpha=Math.min(1,k*2);c.fillStyle='#f4e6b8';c.strokeStyle='#5a4630';c.lineWidth=2
  c.beginPath();c.moveTo(x,y-h/2);c.lineTo(x-w,y-h/2-6*(1-shut));c.lineTo(x-w,y+h/2-6*(1-shut));c.lineTo(x,y+h/2);c.closePath();c.fill();c.stroke()
  c.beginPath();c.moveTo(x,y-h/2);c.lineTo(x+w,y-h/2-6*(1-shut));c.lineTo(x+w,y+h/2-6*(1-shut));c.lineTo(x,y+h/2);c.closePath();c.fill();c.stroke()
  if(shut>=1){c.fillStyle='#b8321e';c.font='bold 18px serif';c.textAlign='center';c.textBaseline='middle';c.fillText('簿',x,y+1)}
 }
}

// ---- Registration (only with the wave-8 arsenal infra present) ----
if(typeof artX!=='undefined'){
 arts.loop=artWeapon('loop','Cinnabar Circle','勾','#d8553a',
  'A cinnabar line follows your steps; close it into a circle and every foe inside is condemned.',
  ['A cinnabar line follows your steps for 3.6s; close it into a circle and every foe inside is struck and slowed',
   '+25% damage','The line lasts 4.4s, so wider circles can close','+25% damage · condemned foes are stunned for 0.5s',
   'Closing a circle recharges Wind Step by 1s'],
  {name:'Sentence Without Appeal',desc:'The closed circle burns on for 3s as cinnabar fire, then strikes everything still inside a second time.',needs:'scholar'},
  {hero:5,unlock:{level:3},snd:'ink'})
 arts.writ=artWeapon('writ','Writ of Judgment','判','#c9a86a',
  'Charges the strongest foe nearby: deal enough damage in time and the verdict strikes it and all around it.',
  ['Charge the strongest foe nearby: deal enough damage to it within 4s and the verdict strikes it and everything around it',
   '+25% damage','Convictions need 20% less damage','Each conviction in a row adds 10% to the verdict, up to +50%',
   '+25% damage · the next charge comes 1s sooner'],
  {name:'Double Docket',desc:'Two foes are charged at once, and a verdict leaves everything it strikes burning in cinnabar for 3s.',needs:'inkstone'},
  {hero:5,unlock:{stars:2},snd:'blunt'})
 arts.inkstone=artPassive('inkstone','Never-Dry Inkstone','砚','#a39f96',
  'Deal more damage to slowed foes. Your ink slows everything it touches.',
  ['+5% damage to slowed foes','+10% damage to slowed foes','+15% damage to slowed foes','+20% damage to slowed foes','+25% damage to slowed foes'],
  {hero:5,unlock:{level:6}})
 fusions.push({id:'inksea',name:'Encircling Sea of Ink',glyph:'墨',color:'#e0704a',needs:['brush','loop'],hero:5,unlock:{level:10},snd:'ink',
  desc:'Ink that burns wherever you walk, and every circle you close floods with a sea of ink.'})
 fusions.push({id:'ledger',name:'Ledger of Life and Death',glyph:'簿',color:'#f4e6b8',needs:['brush','writ'],hero:5,unlock:{stars:4},snd:'paper',
  desc:'Ink indicts every foe it touches; the guilty burst, and every fifth conviction closes the book on all of them.'})
 artKits.loop=ax3Loop
 artKits.writ=ax3Writ
 artUnions.inksea=ax3Inksea
 artUnions.ledger=ax3Ledger
 artPassiveFx.inkstone=()=>{}
 Object.assign(artZoneLooks,ax3ZoneLooks)
 Object.assign(artFxLooks,ax3FxLooks)
 artX.mul.push(ax3Mul)
 artX.dash.push(ax3Dash)
 artX.struck.push(ax3Struck)
 artX.held.push(ax3DrawHeld)
}
