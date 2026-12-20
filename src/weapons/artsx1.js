// artsx1.js - wave 8, group 1 (W8-WEAPONS "Group 1"): Shen Wu's Iron Lantern + Daybreak Vanguard union,
// Gu Feng's Shrike's Thorns + Night of Thorns union. Every top-level name starts with ax1.
// Loads after arts.js and before game.js: game globals (p, foes, time, knock, heal, c) are only used inside
// functions that run during a run. Registered in one guarded block at the end of the file.

const ax1Quiet={quiet:true}                 // beam ticks: procs and crits as usual, no damage-number spam
const ax1Deg=Math.PI/180
const ax1PickE=[],ax1PickD=[]              // reused target lists (no allocation per throw)

// ---- Shared: the facing beam (lantern, dawn) ----
// Turns w.a toward the hero's facing at 5 rad/s the short way; keeps its direction while he stands.
function ax1Face(w,dt){
 const want=Math.atan2(p.dy,p.dx)
 if(typeof w.a!=='number'||!(w.a===w.a))w.a=want
 const d=artAngleDiff(w.a,want),step=5*dt
 w.a+=d>step?step:d<-step?-step:d
 if(w.a>Math.PI)w.a-=artTau;else if(w.a<-Math.PI)w.a+=artTau
}
// Stamps a foe as standing in the light: e.fx.lit counts consecutive beam ticks (gap > 0.45s resets it).
function ax1Light(e){
 const fx=e.fx||(e.fx={})
 if(!(fx.litT>=time-.45))fx.lit=0
 fx.lit++;fx.litT=time
 return fx.lit
}

// ---- Iron Lantern (Shen Wu, third weapon) ----
// State {a,half,r,n,k,lit} (+ flash, fl, beatT): a = beam angle, k = tick timer, lit = foes lit by the last tick.
function ax1Lantern(w,lv,dt,awake){
 ax1Face(w,dt)
 w.r=(lv>=3?265:230)*p.area
 w.half=(lv>=3?38:32)*ax1Deg*(awake?2:1)
 w.fl=Math.min(6,(w.fl??6)+6*dt)
 if(w.flash>0)w.flash-=dt
 if((w.k=(w.k||0)-dt)>0)return
 w.k=Math.max(0,w.k+.3/p.haste)
 const M=artStep(lv,[0,1,1.25,1.25,1.25,1.5]),D=artBase('lantern'),dmg=D*.34*M*(1+.1*p.count)
 // Shen Wu's Quaking Step (three stars): every ninth tick the beam flashes and stuns.
 const flash=p.hero===2&&p.stars>=3&&++w.n%9===0
 let lit=0
 for(const e of foes){
  if(!(e.hp>0)||!artInArc(e,p.x,p.y,w.r,w.a,w.half))continue
  lit++
  const n=ax1Light(e)
  artDeal(e,dmg,'lantern',ax1Quiet)
  if(!(e.hp>0))continue
  e.slow=Math.max(e.slow||0,.4)
  if(flash)e.stun=Math.max(e.stun||0,.5)
  if(lv>=4&&n>=4)artIgnite(e,D*.45*M,2,'lantern')
 }
 w.lit=lit
 if(flash){w.flash=.3;w.fire=true;if(lit&&artFlag('staffHeal'))heal(1)}
 else if(lit&&!(w.beatT>time)){w.beatT=time+1.2;w.fire=true}
}
// Dawn Lantern (awakened): a foe that dies in the light bursts into a flare (at most 6 a second).
function ax1LanternKill(e){
 if(!p.weapons.lantern||!p.awake.lantern)return
 const w=artRun.ws.lantern
 if(!w||!(w.fl>=1)||!(e.fx&&e.fx.litT>time-.45))return
 w.fl--
 const lv=p.weapons.lantern,M=artStep(lv,[0,1,1.25,1.25,1.25,1.5]),r=70*p.area
 artVfx({look:'lanternflare',x:e.x,y:e.y,r,life:.35})
 artBlast(e.x,e.y,r,artBase('lantern')*1.2*M,'lantern',null,artNoProc)
}

// ---- Daybreak Vanguard (union: staff + lantern) ----
// State {a,half,r,n,k} (+ fl, sr, sh): a broad burning beam and a front half-disc sweep every 0.62s.
function ax1Dawn(w,dt){
 ax1Face(w,dt)
 const H=artHeroD(),S=H+8+3*p.count
 w.half=55*ax1Deg;w.r=320*p.area;w.sr=190*p.area;w.sh=100*ax1Deg
 w.fl=Math.min(8,(w.fl??8)+8*dt)
 if((w.k=(w.k||0)-dt)<=0){
  w.k=Math.max(0,w.k+.25/p.haste)
  for(const e of foes){
   if(!(e.hp>0)||!artInArc(e,p.x,p.y,w.r,w.a,w.half))continue
   ax1Light(e)
   artDeal(e,S*.9,'dawn',ax1Quiet)
   if(!(e.hp>0))continue
   e.slow=Math.max(e.slow||0,.5)
   artIgnite(e,H*.6,2,'dawn')
  }
 }
 if(!artDue(w,dt))return
 let any=false
 for(const e of foes)if(e.hp>0&&artInArc(e,p.x,p.y,w.sr,w.a,w.sh)){any=true;break}
 if(!any)return
 w.t=.62/p.haste
 // Quaking Step (three stars): every third sweep stuns 0.8s.
 const stun=p.hero===2&&p.stars>=3&&++w.n%3===0
 let n=0
 for(const e of foes){
  if(!(e.hp>0)||!artInArc(e,p.x,p.y,w.sr,w.a,w.sh))continue
  n++
  artDeal(e,S*2.4,'dawn')
  if(!(e.hp>0))continue
  knock(e,p.x,p.y,90)
  if(stun)e.stun=Math.max(e.stun||0,.8)
 }
 if(typeof terStrike==='function')terStrike(p.x+Math.cos(w.a)*w.sr*.5,p.y+Math.sin(w.a)*w.sr*.5,w.sr*.5,S*2.4)
 artVfx({look:'dawnsweep',x:p.x,y:p.y,a:w.a,half:w.sh,r:w.sr,stun,life:.3,follow:true})
 if(n&&artFlag('staffHeal'))heal(1)
}
// Foes that die in the dawn beam flare (at most 8 a second).
function ax1DawnKill(e){
 if(!p.fused.dawn)return
 const w=artRun.ws.dawn
 if(!w||!(w.fl>=1)||!(e.fx&&e.fx.litT>time-.3))return
 w.fl--
 const r=80*p.area
 artVfx({look:'lanternflare',x:e.x,y:e.y,r,life:.35,dawn:true})
 artBlast(e.x,e.y,r,artHeroD()*2,'dawn',null,artNoProc)
}

// ---- Shrike's Thorns (Gu Feng, third weapon) ----
// Fills ax1PickE with the n nearest living foes within maxD, unpinned foes first; returns how many.
function ax1Pick(n,maxD){
 let k=0
 const lim=maxD*maxD
 for(const e of foes){
  if(!(e.hp>0))continue
  const dx=e.x-p.x,dy=e.y-p.y,d2=dx*dx+dy*dy
  if(d2>=lim)continue
  const s=d2+(e.fx&&e.fx.pinNo>time?1e9:0)
  if(k===n&&s>=ax1PickD[k-1])continue
  let i=k<n?k++:k-1
  while(i>0&&ax1PickD[i-1]>s){ax1PickD[i]=ax1PickD[i-1];ax1PickE[i]=ax1PickE[i-1];i--}
  ax1PickD[i]=s;ax1PickE[i]=e
 }
 for(let i=k;i<ax1PickE.length;i++)ax1PickE[i]=null
 return k
}
function ax1Thorn(w,lv,dt,awake){
 if(!artDue(w,dt))return
 const n=ax1Pick(2+(lv>=3)+p.count+(awake?1:0),300)
 if(!n)return
 w.t=(lv>=4?2.26:2.6)/p.haste
 const dmg=artBase('thorn')*1.2*artStep(lv,[0,1,1.25,1.25,1.25,1.5]),dur=lv>=4?1.8:1.2
 for(let i=0;i<n;i++){
  const e=ax1PickE[i]
  ax1ThornShot(p.x,p.y,e,dmg,dmg,dur,awake?2:0,false,'thorn')
 }
}
function ax1ThornShot(x,y,e,dmg,base,dur,leaps,fresh,src){
 return artShoot({x,y,a:Math.atan2(e.y-y,e.x-x),v:900,life:.45,r:9,dmg,base,dur,leaps,fresh,src,target:e,turn:12,
  steer:artHoming,boom:ax1ThornHit,look:'thorn'})
}
// Pins a foe for dur seconds (elites half; bosses never) unless it was pinned in the last 2.5s (fresh ignores that).
function ax1Pin(e,dur,fresh){
 const fx=e.fx||(e.fx={})
 if(!(e.hp>0)||e.boss||!fresh&&fx.pinNo>time)return false
 const d=e.elite?dur/2:dur
 e.stun=Math.max(e.stun||0,d)
 fx.pinNo=time+d+2.5;fx.pinT=time+d
 artVfx({look:'thornpin',foe:e,x:e.x,y:e.y,r:e.r,life:d})
 return true
}
function ax1ThornHit(s,e){
 const fx=e.fx||(e.fx={})
 fx.openT=Math.max(fx.openT||0,time+s.dur+.6)   // exposed first, so the thorn's own hit is critical
 if(s.leaps>0){fx.thornL=s.leaps;fx.thornD=s.base;fx.thornDur=s.dur}
 artDeal(e,s.dmg,s.src)
 ax1Pin(e,s.dur,s.fresh)
}
// Shrike's Larder (awakened): the thorn of a pinned or exposed foe that dies leaps to the nearest foe within 200.
function ax1ThornKill(e){
 if(!p.weapons.thorn||!p.awake.thorn)return
 const fx=e.fx
 if(!fx||!(fx.thornL>0)||!(fx.pinT>time||fx.openT>time))return
 const left=fx.thornL
 fx.thornL=0
 const t=artNearest(e.x,e.y,200)
 if(t)ax1ThornShot(e.x,e.y,t,fx.thornD*.6,fx.thornD,fx.thornDur||1.2,left-1,true,'thorn')
}

// ---- Night of Thorns (union: daggers + thorn) ----
// State {t,n,stk,fl,gc}: stk = foes carrying thorns (for the stack marks), fl = burst-blade budget (36 a second).
function ax1Briar(w,dt){
 const H=artHeroD()
 w.fl=Math.min(36,(w.fl??36)+36*dt)
 if(!w.stk)w.stk=new Set()
 if((w.gc=(w.gc||0)-dt)<=0){w.gc=1;for(const e of w.stk)if(!(e.hp>0)||!(e.fx&&e.fx.th>0))w.stk.delete(e)}
 if(!artDue(w,dt))return
 const t=artNearest(p.x,p.y,420)
 if(!t)return
 w.t=.26/p.haste
 const a=artAngleTo(p,t),n=4+p.count
 for(let i=0;i<n;i++){
  const off=Math.ceil(i/2)*(i%2?1:-1)*.14
  artShoot({x:p.x,y:p.y,a:a+off,v:680,life:.7,r:10,dmg:H,src:'briar',look:'thorn',onHit:ax1Stack})
 }
}
// Every briar hit leaves a thorn (up to 6); at 3 a foe is pinned 1.2s (thorn's immunity rule) and exposed 2s.
function ax1Stack(s,e){
 if(!(e.hp>0))return
 const fx=e.fx||(e.fx={})
 fx.th=Math.min(6,(fx.th||0)+1)
 const w=artRun.ws.briar
 if(w&&w.stk&&w.stk.size<300)w.stk.add(e)
 if(fx.th<3)return
 fx.openT=Math.max(fx.openT||0,time+2)
 ax1Pin(e,1.2,false)
}
// A riddled foe that dies bursts: 2 blades per thorn (at most 12) fly out in a ring.
function ax1BriarKill(e){
 if(!p.fused.briar)return
 const fx=e.fx,w=artRun.ws.briar
 if(!fx||!(fx.th>0)||!w)return
 const n=Math.min(12,2*fx.th,Math.floor(w.fl||0))
 fx.th=0
 if(n<=0)return
 w.fl-=n
 const H=artHeroD(),a0=Math.random()*artTau
 for(let i=0;i<n;i++)
  artShoot({x:e.x,y:e.y,a:a0+i*artTau/n,v:620,life:.45,r:10,dmg:H*1.3,pierce:1,crit:1,src:'briar',look:'thorn',onHit:ax1Stack})
 artVfx({look:'briarburst',x:e.x,y:e.y,r:60,n,a:a0,life:.4})
}

function ax1Kill(e,crit,src){
 if(p.weapons.lantern)ax1LanternKill(e)
 else if(p.fused.dawn)ax1DawnKill(e)
 if(p.weapons.thorn)ax1ThornKill(e)
 else if(p.fused.briar)ax1BriarKill(e)
}

// ---- Classic 2D drawing ----
const ax1Grads={}
// Cached radial gradient (centred at 0,0) for a beam of radius r; rebuilt only when r changes.
function ax1Grad(key,r,inner,mid,outer){
 const g=ax1Grads[key]
 if(g&&g.r===r)return g.g
 const gr=c.createRadialGradient(0,0,0,0,0,r)
 gr.addColorStop(0,inner);gr.addColorStop(.55,mid);gr.addColorStop(1,outer)
 ax1Grads[key]={r,g:gr}
 return gr
}
// A beam cone from the hero: gradient fill, bright edges and rim, drifting dust motes.
function ax1DrawBeam(w,key,alpha,inner,mid,outer,edge,mote){
 const r=w.r,h=w.half,fl=w.flash>0?w.flash/.3:0
 c.save();c.translate(p.x,p.y);c.rotate(w.a)
 c.globalAlpha=Math.min(1,alpha*(1+2.5*fl))
 c.fillStyle=ax1Grad(key,r,inner,mid,outer)
 c.beginPath();c.moveTo(0,0);c.arc(0,0,r,-h,h);c.closePath();c.fill()
 const ch=Math.cos(h),sh=Math.sin(h)
 c.globalAlpha=.55+.4*fl;c.strokeStyle=edge;c.lineWidth=2
 c.beginPath();c.moveTo(ch*16,-sh*16);c.lineTo(ch*r,-sh*r);c.moveTo(ch*16,sh*16);c.lineTo(ch*r,sh*r);c.stroke()
 c.globalAlpha=.3+.4*fl;c.lineWidth=3;c.beginPath();c.arc(0,0,r,-h,h);c.stroke()
 c.globalAlpha=.75;c.fillStyle=mote;c.beginPath()
 for(let i=0;i<14;i++){
  const f=(time*.22+i*.137)%1,d=24+f*(r-30),b=Math.sin(i*12.9898)*h*.85+Math.sin(time*1.3+i)*.04
  const x=Math.cos(b)*d,y=Math.sin(b)*d,s=1.2+(i%3)*.6
  c.moveTo(x+s,y);c.arc(x,y,s,0,artTau)
 }
 c.fill()
 c.restore()
}
function ax1Auras(){
 const ws=artRun.ws
 if(p.weapons.lantern&&ws.lantern&&ws.lantern.r)
  ax1DrawBeam(ws.lantern,'lantern',.3,'#fff2c4','#ffb347aa','#ff8a2a00','#ffd27a','#fff6d8')
 if(p.fused.dawn&&ws.dawn&&ws.dawn.r)
  ax1DrawBeam(ws.dawn,'dawn',.32,'#fffaf0','#ffd9a0b0','#ffcf4a00','#fff1c0','#ffffff')
}
// The iron lantern at Shen Wu's side, swinging on its chain.
function ax1DrawLantern(w,dawn){
 const a=w.a,sw=Math.sin(time*5)*.18,x=p.x+Math.cos(a)*6-Math.sin(a)*20,y=p.y+Math.sin(a)*6+Math.cos(a)*20-14
 artGlow(x,y+10,dawn?30:24,dawn?'#ffe9b0':'#ffb347',.55)
 c.globalAlpha=1;c.save();c.translate(x,y);c.rotate(sw)
 c.strokeStyle='#3a3836';c.lineWidth=1.5;c.beginPath();c.moveTo(0,-6);c.lineTo(0,2);c.stroke()
 c.fillStyle='#2b2a2e';c.beginPath();c.moveTo(-6,4);c.lineTo(0,1);c.lineTo(6,4);c.fill()
 c.fillRect(-6,4,12,14)
 c.fillStyle=dawn?'#fff4d0':'#ffd27a';c.fillRect(-4,6,8,10)
 c.fillStyle='#2b2a2e';c.fillRect(-.7,6,1.4,10);c.fillRect(-6,18,12,2.5)
 c.restore()
}
function ax1Held(){
 const ws=artRun.ws
 if(p.weapons.lantern&&ws.lantern&&ws.lantern.r)ax1DrawLantern(ws.lantern,false)
 if(p.fused.dawn&&ws.dawn&&ws.dawn.r)ax1DrawLantern(ws.dawn,true)
 // Night of Thorns: one small thorn mark per stack above each riddled foe (one batched path).
 if(p.fused.briar&&ws.briar&&ws.briar.stk&&ws.briar.stk.size){
  c.save();c.beginPath()
  for(const e of ws.briar.stk){
   if(!(e.hp>0)||!e.fx||!(e.fx.th>0)||!artVisible(e.x,e.y,40))continue
   const n=e.fx.th,y=e.y-e.r-10,x0=e.x-(n-1)*4.5
   for(let i=0;i<n;i++){const x=x0+i*9;c.moveTo(x-3,y);c.lineTo(x,y-10);c.lineTo(x+3,y);c.closePath()}
  }
  c.globalAlpha=.95;c.fillStyle='#d08cff';c.fill();c.strokeStyle='#1a1024';c.lineWidth=1;c.stroke()
  c.restore()
 }
}
// Shot: a thin dark iron dart with a violet glint (Night of Thorns: violet).
function ax1ShotThorn(s){
 const briar=s.src==='briar'
 artStreak(-26,-6,briar?'#d08cff':'#7f8fb8',briar?3:2,.5)
 if(briar){artGlow(0,0,14,'#d08cff',.35);c.globalAlpha=1}
 c.fillStyle=briar?'#3a1f52':'#16141c';c.beginPath();c.moveTo(14,0);c.lineTo(-12,2.6);c.lineTo(-12,-2.6);c.fill()
 c.strokeStyle=briar?'#ecd2ff':'#b9c4e6';c.lineWidth=1;c.beginPath();c.moveTo(12,0);c.lineTo(-4,-1.2);c.stroke()
}
// Vfx: a flare where a lit foe died (dawn: paler).
function ax1FxFlare(f,k){
 const r=f.r*(1.15-k*.6),hot=f.dawn?'#fff4d8':'#ffe2a0',warm=f.dawn?'#ffd9a0':'#ff9a3c'
 artGlow(f.x,f.y,r*1.2,warm,.55*k);c.globalAlpha=k;artRing(f.x,f.y,r,hot,3)
 c.strokeStyle=hot;c.lineWidth=2;c.beginPath()
 for(let i=0;i<8;i++){const b=i*artTau/8+f.x*.01;c.moveTo(f.x+Math.cos(b)*r*.35,f.y+Math.sin(b)*r*.35);c.lineTo(f.x+Math.cos(b)*r*.75,f.y+Math.sin(b)*r*.75)}
 c.stroke();artDisc(f.x,f.y,6*k+2,'#ffffff')
}
// Vfx: an iron spike through the pinned foe's shadow, a violet glint, four tick marks around it (follows f.foe).
function ax1FxPin(f,k){
 const e=f.foe
 if(!e||!(e.hp>0)){f.life=0;return}
 f.x=e.x;f.y=e.y
 const fade=Math.min(1,f.life/.2),gy=e.y+e.r*.75,R=e.r+9,rot=time*1.5
 c.globalAlpha=.5*fade;c.fillStyle='#07060a';c.beginPath();c.ellipse(e.x,gy,e.r*.85,e.r*.32,0,0,artTau);c.fill()
 c.globalAlpha=.8*fade;c.strokeStyle='#b9a2ff';c.lineWidth=1.5;c.stroke()
 const top=gy-e.r*2.2
 c.globalAlpha=fade;c.fillStyle='#1b1a22';c.beginPath();c.moveTo(e.x-5,gy+3);c.lineTo(e.x+6,top);c.lineTo(e.x+5,gy+3);c.closePath();c.fill()
 c.strokeStyle='#cfc4ff';c.lineWidth=1;c.stroke()
 c.strokeStyle='#efe6ff';c.lineWidth=1.4;c.beginPath();c.moveTo(e.x+2,gy);c.lineTo(e.x+5.4,top+4);c.stroke()
 artDisc(e.x+5.8,top+2,2+Math.sin(time*9)*.7,'#ffffff')
 c.globalAlpha=.95*fade;c.strokeStyle='#c9b8ff';c.lineWidth=3;c.lineCap='round';c.beginPath()
 for(let i=0;i<4;i++){const b=rot+i*Math.PI/2;c.moveTo(e.x+Math.cos(b)*R,e.y+Math.sin(b)*R);c.lineTo(e.x+Math.cos(b)*(R+9),e.y+Math.sin(b)*(R+9))}
 c.stroke()
}
// Vfx: the dawn sweep, a bright half-disc wash before the hero.
function ax1FxSweep(f,k){
 const t=1-k,r=f.r*(.75+.3*t),from=f.a-f.half,to=f.a+f.half
 c.globalAlpha=.32*k;c.fillStyle=f.stun?'#fff6c0':'#ffd9a0'
 c.beginPath();c.moveTo(f.x,f.y);c.arc(f.x,f.y,r,from,to);c.closePath();c.fill()
 c.globalAlpha=.9*k;c.strokeStyle='#fff6e0';c.lineWidth=6;c.lineCap='round';c.beginPath();c.arc(f.x,f.y,r,from,to);c.stroke()
 c.globalAlpha=.6*k;c.strokeStyle='#ffb347';c.lineWidth=2;c.beginPath();c.arc(f.x,f.y,r*.8,from+.15,to-.15);c.stroke()
}
// Vfx: a riddled foe bursting: a violet ring and thorns flung outward.
function ax1FxBurst(f,k){
 const t=1-k,r=f.r*(.3+.9*t),n=f.n||8
 artGlow(f.x,f.y,r,'#d08cff',.35*k);c.globalAlpha=k;artRing(f.x,f.y,r,'#d08cff',3)
 c.fillStyle='#2a1838';c.beginPath()
 for(let i=0;i<n;i++){
  const b=f.a+i*artTau/n,cx=Math.cos(b),sy=Math.sin(b),d=r*.9
  c.moveTo(f.x+cx*(d+10),f.y+sy*(d+10));c.lineTo(f.x+cx*d-sy*3,f.y+sy*d+cx*3);c.lineTo(f.x+cx*d+sy*3,f.y+sy*d-cx*3);c.closePath()
 }
 c.fill();c.strokeStyle='#ecd2ff';c.lineWidth=1;c.stroke()
}

// ---- Registration (only when the wave-8 arts infra is present) ----
if(typeof artX!=='undefined'){
 arts.lantern=artWeapon('lantern','Iron Lantern','灯','#ffb347','A lantern casts a beam of sunlight the way you face: foes in the light burn and slow.',
  ['A lantern casts a beam of sunlight the way you face; foes in the light burn and are slowed','+25% damage',
   'A longer, wider beam','Foes held in the light for 1.2s catch fire','+25% damage'],
  {name:'Dawn Lantern',desc:'The beam widens to a full dawn, and foes that die in the light burst into a flare.',needs:'goldbell'},
  {hero:2,unlock:{stars:2},snd:'fire'})
 arts.thorn=artWeapon('thorn','Shrike’s Thorns','棘','#7f8fb8','Thorns pin the nearest foes in place; every hit on a pinned foe is a critical hit.',
  ['Hurl thorns at the two nearest foes every 2.6s: they are pinned for 1.2s, and every hit on a pinned foe is a critical hit',
   '+25% damage','Hurl one more thorn','Throw 15% more often · pins last 1.8s','+25% damage'],
  {name:'Shrike’s Larder',desc:'One more thorn, and a thorn whose prey dies leaps to the nearest foe and pins it too.',needs:'mark'},
  {hero:3,unlock:{stars:2},snd:'blade'})
 fusions.push(
  {id:'dawn',name:'Daybreak Vanguard',glyph:'旭',color:'#ffd9a0',needs:['staff','lantern'],hero:2,unlock:{stars:4},snd:'fire',
   desc:'An advancing wall of sunlight: a broad burning beam before you, and every sweep hurls back what stands in it.'},
  {id:'briar',name:'Night of Thorns',glyph:'荆',color:'#d08cff',needs:['daggers','thorn'],hero:3,unlock:{stars:4},snd:'blade',
   desc:'Every dagger leaves a thorn; riddled foes are pinned, and when they fall their thorns burst outward as blades.'})
 artKits.lantern=ax1Lantern
 artKits.thorn=ax1Thorn
 artUnions.dawn=ax1Dawn
 artUnions.briar=ax1Briar
 artShotLooks.thorn=ax1ShotThorn
 artFxLooks.lanternflare=ax1FxFlare
 artFxLooks.thornpin=ax1FxPin
 artFxLooks.dawnsweep=ax1FxSweep
 artFxLooks.briarburst=ax1FxBurst
 artX.kill.push(ax1Kill)
 artX.auras.push(ax1Auras)
 artX.held.push(ax1Held)
}
