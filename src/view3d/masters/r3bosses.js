// Sworn to the End 3D: the stage masters (e.boss) and the Rival Duelist (e.kind==='rival').
// A master's body is its animated model (assets/bosses, loaded by r3boss-clips.js: idle, run, charge and special clips,
// with props such as hats and weapons). A rival's body is the animated hero model, tinted dark (r3hModel(i,{dark:true})).
// Until a model has loaded, or when it cannot (the game opened from a folder, a network failure), only the effects
// below are drawn. This file keeps the rig: the state read from the foe (mode, progress, facing, speed, hit flash,
// death) and the effects every master and rival shares: ground aura, back glow, charge-warning rings, dash streak,
// blink and death motes, stun stars and a blob shadow.
// RIG FIELDS (made by r3bRig): e (the foe), color, tint, height (world units), seed, speed (0..1 smoothed movement),
//   mode (0 idle/move, 1 charge wind-up, 2 lunge, 3 cast wind-up, 4 cast release), k (0..1 progress inside the mode),
//   yaw, gl (0..1 glow), flash (0..1), dying (<0 alive, else seconds into the death), dieLen, boss (bool), mats[]
//   (materials faded on death and disposed with the rig).
// JOINTS: group (world position) > model (yaw; holds the rival's hero model) ; fx (unscaled, no yaw: effects).
//   r3boss-clips.js adds the master's animated model to group and turns it by yaw itself.

const r3bRigs=[],r3bDying=[]
let r3bGroup=null,r3bLast=0,r3bReal=0
const r3bRivalColor='#ff7a6a'
const r3bEase=k=>k*k*(3-2*k)

function r3bRig(e,color,height){
 const rig={e,color,height,seed:(e.seed||Math.random())*6.283,
  yaw:0,px:e.x,py:e.y,speed:0,mode:0,k:0,rel:0,wasWind:false,gl:0,flash:0,streak:0,
  dying:-1,dieLen:1.7,wisps:[],kind:'',stars:null,flashT:0,flashCd:0,hitPrev:0,glowK:1,mats:[]}
 rig.tint=new THREE.Color(color)
 rig.group=new THREE.Group()
 rig.model=new THREE.Group()
 rig.fx=new THREE.Group()
 rig.group.add(rig.model,rig.fx)
 return rig
}
function r3bFlat(color,size,opacity,additive=true){
 r3Glow(color,1)
 const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:r3GlowTex,color:new THREE.Color(color),
  transparent:true,opacity,depthWrite:false,fog:false,toneMapped:false,blending:additive?THREE.AdditiveBlending:THREE.NormalBlending}))
 m.rotation.x=-Math.PI/2;m.scale.setScalar(size);m.renderOrder=2
 return m
}
function r3bFx(rig,boss){
 const H=rig.height,col=rig.color
 rig.blob=r3bFlat('#04080a',H*(boss?1.25:.95),boss?.62:.5,false);rig.blob.position.y=1
 rig.aura=r3bFlat(col,H*2.1,.4);rig.aura.position.y=1.4
 rig.back=new THREE.Sprite(r3Glow(col,+(.22*rig.glowK).toFixed(3)));rig.back.scale.set(H*1.5,H*1.7,1);rig.back.position.set(0,H*.5,-H*.45)
 rig.back.renderOrder=3
 rig.fx.add(rig.blob,rig.aura,rig.back)
 if(boss){
  // Charge telegraph: the 2D game ringed the boss in orange just before it lunges.
  rig.ringMat=new THREE.MeshBasicMaterial({color:new THREE.Color('#ff955d'),transparent:true,opacity:0,depthWrite:false,fog:false,
   toneMapped:false,side:THREE.DoubleSide})
  rig.ring=new THREE.Mesh(new THREE.RingGeometry(51,56,48),rig.ringMat)
  rig.ring2=new THREE.Mesh(new THREE.RingGeometry(53,55,48),rig.ringMat)
  rig.ring.rotation.x=rig.ring2.rotation.x=-Math.PI/2
  rig.ring.position.y=rig.ring2.position.y=2
  rig.ring.renderOrder=rig.ring2.renderOrder=3
  rig.ring.visible=rig.ring2.visible=false
  rig.fx.add(rig.ring,rig.ring2)
 }
 // Dash streak behind a lunging boss or rival.
 rig.trail=r3bFlat(col,1,0);rig.trail.position.y=H*.4;rig.trail.visible=false
 rig.trailPivot=new THREE.Group();rig.trailPivot.add(rig.trail);rig.fx.add(rig.trailPivot)
 // Motes: used for the death dissolve and the blink.
 const n=boss?(r3Gfx.quality==='low'?12:22):10
 rig.motes=[];rig.moteP=new Float32Array(n*4)
 const mm=r3Glow(col,.85)
 for(let i=0;i<n;i++){
  const s=new THREE.Sprite(mm);s.visible=false
  rig.moteP[i*4]=Math.random()*6.283;rig.moteP[i*4+1]=.25+Math.random()*.75;rig.moteP[i*4+2]=.5+Math.random()*.8;rig.moteP[i*4+3]=Math.random()
  rig.motes.push(s);rig.fx.add(s)
 }
 // Stun stars.
 rig.stars=[]
 const sm=r3Glow('#fff1a0',1)
 for(let i=0;i<3;i++){const s=new THREE.Sprite(sm);s.scale.setScalar(H*.13);s.visible=false;rig.stars.push(s);rig.fx.add(s)}
}
// ---------- spawn / despawn ----------
// runBosses[i].look names the master's model: 'boss0..2' are qing / chiyan / abbess, 'boss3..5' keep their names
// (r3BossClipKeys in r3boss-clips.js). A boss without a look keeps the old attack-based choice.
const r3bLegacy={boss0:'qing',boss1:'chiyan',boss2:'abbess'}
function r3bKey(e){
 const look=String(e.look||(e.special&&e.special.look)||'')
 if(r3bLegacy[look])return r3bLegacy[look]
 if(look)return look
 const attack=e.special&&e.special.attack
 return attack==='quake'?'chiyan':attack==='blink'?'abbess':'qing'
}
function r3bMake(e){
 const key=r3bPreKey(e)
 let rig=null
 for(let j=0;j<r3bPre.length;j++)if(r3bPre[j].preKey===key){rig=r3bPre[j];r3bPre.splice(j,1);break}
 if(rig){
  rig.e=e;rig.px=e.x;rig.py=e.y;rig.group.visible=true
 }
 else rig=r3bBuild(e)
 r3bGroup.add(rig.group)
 rig.group.position.set(e.x,0,e.y)
 rig.yaw=Math.atan2(p.x-e.x,p.y-e.y)
 r3bRigs.push(rig)
 return rig
}
function r3bBuild(e){
 let rig
 if(e.boss){
  const H=e.r*3.8*.9,color=(e.special&&e.special.color)||'#ffd27a'
  rig=r3bRig(e,color,H)
  rig.kind=r3bKey(e)
  r3BossClipLoad(rig,rig.kind)
  r3bFx(rig,true)
 }else{
  rig=r3bRig(e,r3bRivalColor,Math.max(64,e.r*3.2*.88))
  rig.hero=+String(e.look||'rival0').slice(5)||0;rig.dieLen=.8;rig.kind='hero'
  r3bRivalBody(rig)
  r3bFx(rig,false)
  // "Your shadow": ink-smoke wisps curl up off the duelist (normal blending, so they read dark).
  rig.smokeMat=new THREE.SpriteMaterial({map:r3GlowTex,color:new THREE.Color('#0a0c12'),transparent:true,opacity:.5,depthWrite:false})
  rig.mats.push(rig.smokeMat)
  const wn=r3Gfx.quality==='low'?4:7
  for(let i=0;i<wn;i++){const s=new THREE.Sprite(rig.smokeMat);s.userData.i=i;rig.fx.add(s);rig.wisps.push(s)}
 }
 rig.boss=!!e.boss
 return rig
}
// Puts the rival's hero model (≈70 units tall, forward +Z) into rig.model; called again when the animated model
// finishes loading after the rig was built with the placeholder.
function r3bRivalBody(rig){
 r3bRivalDrop(rig)
 let model=null
 try{model=r3hModel(rig.hero,{dark:true})}catch(err){console.error('r3b rival model',err)}
 if(!model)return
 rig.ext=rig.extObj=model
 rig.hs=rig.height/70
 rig.model.scale.setScalar(rig.hs)
 rig.model.add(model)
}
function r3bRivalDrop(rig){
 if(!rig.extObj)return
 rig.extObj.parent&&rig.extObj.parent.remove(rig.extObj)
 try{r3hFree(rig.extObj)}catch(err){}
 rig.ext=rig.extObj=null
}
function r3bFree(rig){
 r3BossClipFree(rig)
 r3bRivalDrop(rig)
 r3Dispose(rig.group)
 for(const m of rig.mats)if(m&&m.dispose)m.dispose()
}
const r3bPre=[]
// The prebuilt rigs are in the scene only for r3Prewarm (r3bPreOn), then leave it until a foe adopts one.
// Rivals are NOT prebuilt by default: their extra programs (6 heroes, MeshPhysical/Standard face-kit materials; three
// r149 links them one by one, ~0.3 s each on a cold browser) added ~7 s to the run start; window.r3bPreRivals=true does.
let r3bPreOn=false
function r3bPreKey(e){
 if(e.boss)return 'b|'+r3bKey(e)+'|'+e.r+'|'+((e.special&&e.special.color)||'#ffd27a')
 return 'r|'+(+String(e.look||'rival0').slice(5)||0)+'|'+e.r
}
function r3bPrebuild(stageNo){
 // window.r3bNoPre (tests, A/B): 1 = build nothing ahead, 2 = the master only
 if(typeof runKinds==='undefined'||!r3bGroup||window.r3bNoPre===1)return
 const mk=(e)=>{
  try{
   const rig=r3bBuild(e)
   rig.preKey=r3bPreKey(e);rig.group.visible=false
   r3bGroup.add(rig.group);r3bPre.push(rig);r3bPreOn=true
  }catch(err){console.error('r3b prebuild',err)}
 }
 const b=typeof runBosses!=='undefined'&&(runBosses[stageNo]||runBosses[0])
 if(b&&runKinds.master)mk({boss:true,kind:'master',x:0,y:0,r:runKinds.master.r,seed:Math.random()*9,look:b.look,special:b,hit:0,stun:0})
 // Rivals: any hero but the player's own can challenge (evRivals in game.js; ascent echoes use the same looks).
 if(runKinds.rival&&typeof evRivals!=='undefined'&&window.r3bNoPre!==2&&window.r3bPreRivals)for(const w of evRivals){
  if(typeof chosen!=='undefined'&&w.hero===chosen)continue
  mk({kind:'rival',x:0,y:0,r:runKinds.rival.r,seed:Math.random()*9,look:'rival'+w.hero,hit:0,stun:0})
 }
}
// Wave 8 (K5): a rival rig cost ~31 ms of CPU plus its first shader links on the frame it appeared (a 91 ms tick was
// seen). Rivals are now stocked ahead of time, one per quiet slice: the duel's challenger during the 3 s warning, and
// one of every possible rival while Hunted (vows) or Ascent can send them without warning. r3bMake adopts the rig.
let r3bStockT=0
function r3bRivalKey(h){return r3bPreKey({kind:'rival',look:'rival'+h,r:runKinds.rival.r})}
function r3bRivalWant(){
 if(typeof run==='undefined'||!run||state!=='running'||typeof runKinds==='undefined'||!runKinds.rival||window.r3bNoPre===1)return -1
 const has=h=>r3bPre.some(r=>r.preKey===r3bRivalKey(h))
 const ev=run.ev
 if(ev&&ev.id==='rival'&&ev.phase==='warn'&&ev.who)return has(ev.who.hero)?-1:ev.who.hero
 if(boss||time<3||typeof evRivals==='undefined')return -1
 const many=(typeof vowRun!=='undefined'&&vowRun&&vowRun.deg&&vowRun.deg.hunted)||(typeof ascOnNow==='function'&&ascOnNow())
 if(!many)return -1
 for(const w of evRivals)if((typeof chosen==='undefined'||w.hero!==chosen)&&!has(w.hero))return w.hero
 return -1
}
function r3bRivalStock(now){
 if(now-r3bStockT<450)return
 const h=r3bRivalWant()
 if(h<0)return
 r3bStockT=now
 try{
  const e={kind:'rival',x:0,y:0,r:runKinds.rival.r,seed:Math.random()*9,look:'rival'+h,hit:0,stun:0}
  const rig=r3bBuild(e)
  rig.preKey=r3bPreKey(e)
  r3bPre.push(rig)
  // Issue its shader programs now (three does not wait on the link: r3Prewarm turned checkShaderErrors off) and
  // upload its textures, so the driver links them during the slack before the rival is drawn.
  if(r3Renderer&&r3Scene&&r3Camera){
   const hid=[]
   rig.group.traverse(o=>{if(!o.visible){hid.push(o);o.visible=true}})
   r3bGroup.add(rig.group)
   try{
    r3Renderer.debug.checkShaderErrors=false
    r3Renderer.compile(r3Scene,r3Camera)
    if(r3Renderer.initTexture){const seen=new Set();rig.group.traverse(o=>{if(!o.material)return;for(const m of [].concat(o.material))for(const k of ['map','alphaMap','emissiveMap','normalMap','gradientMap','matcap'])if(m[k]&&m[k].isTexture&&!seen.has(m[k])){seen.add(m[k]);r3Renderer.initTexture(m[k])}})}
   }finally{r3bGroup.remove(rig.group);for(const o of hid)o.visible=false}
  }
  rig.group.visible=false
 }catch(err){console.error('r3b rival stock',err);r3bStockT=now+60000}
}
// ---------- per-frame update ----------
function r3bUpdate(rig,e,dt,t){
 const H=rig.height
 // Movement measured from the simulation; a big jump is the Abbess's blink.
 const dx=e.x-rig.px,dy=e.y-rig.py,jump=dx*dx+dy*dy>120*120
 if(dt>0){
  const sp=jump?0:Math.min(1,Math.hypot(dx,dy)/dt/120)
  rig.speed+=(sp-rig.speed)*Math.min(1,dt*8)
  if(jump)rig.burst=.6
 }
 rig.px=e.x;rig.py=e.y
 // State.
 let fx=p.x-e.x,fy=p.y-e.y,dash=false
 if(rig.boss){
  if(e.wind>0){rig.mode=3;rig.k=Math.min(1,1-e.wind/(e.windMax||1));rig.wasWind=true}
  else{
   if(rig.wasWind){rig.wasWind=false;rig.rel=.5}
   if(rig.rel>0){rig.mode=4;rig.k=1-rig.rel/.5}
   else if(e.charge>2.55&&e.vx!==undefined){rig.mode=2;rig.k=(3-e.charge)/.45;dash=true;fx=e.vx;fy=e.vy}
   else if(e.charge<.6){rig.mode=1;rig.k=Math.max(0,1-e.charge/.6)}
   else{rig.mode=0;rig.k=0}
  }
  rig.rel-=dt
 }else{
  const u=e.duel
  if(u&&(u.phase==='aim'||u.phase==='dash')){fx=u.ax;fy=u.ay;dash=u.phase==='dash'}
 }
 // Facing: turn towards the target the short way round.
 const want=Math.atan2(fx,fy)
 let da=want-rig.yaw
 da-=Math.round(da/6.2832)*6.2832
 rig.yaw+=da*Math.min(1,dt*(dash?30:9))
 // Glow: half during a charge wind-up, strong in the lunge, rising through a special's wind-up, fading after it.
 const q=r3bEase(Math.max(0,Math.min(1,rig.k)))
 const glow=!rig.boss?0:rig.mode===1?.5*q:rig.mode===2?.6:rig.mode===3?q:rig.mode===4?1-rig.k:0
 rig.gl+=(glow-rig.gl)*Math.min(1,dt*(rig.mode===4||dash?26:13))
 // Hit flash: only on a fresh hit (e.hit rising), 70 ms long, at most every 250 ms. DoTs re-arm e.hit every tick,
 // so holding the flash while e.hit>0 used to turn the boss into a white silhouette for the whole fight.
 const hit=e.hit||0
 rig.flashCd-=dt;rig.flashT-=dt
 if(hit>rig.hitPrev+.001&&rig.flashCd<=0&&dt>0){rig.flashT=.07;rig.flashCd=.25}
 rig.hitPrev=hit
 rig.flash=rig.flashT>0?1:Math.max(0,rig.flash-dt*14)
 if(rig.kind==='hero'&&r3hStale(rig.extObj,rig.hero))r3bRivalBody(rig)
 r3bApply(rig,t,dt,dash)
 // Stun stars (bosses shrug stuns off; the rival does not).
 const stunned=e.stun>0
 for(let j=0;j<3;j++){
  const s=rig.stars[j]
  s.visible=stunned
  if(stunned)s.position.set(Math.cos(t*6+j*2.1)*H*.2,H*1.02+Math.sin(t*9+j)*2,Math.sin(t*6+j*2.1)*H*.2)
 }
 rig.group.position.set(e.x,0,e.y)
}
// Drives the body and the shared effects. Shared by live and dying rigs.
function r3bApply(rig,t,dt,dash){
 const H=rig.height,gl=rig.gl,f=rig.flash
 rig.model.rotation.y=rig.yaw
 if(rig.kind==='hero'&&rig.extObj){
  // The hero model animates itself (run cycle, weapon); we only pick the mode.
  const u=rig.e.duel,ph=u?u.phase:'chase',ud=rig.extObj.userData
  const mode=rig.dying>=0?'defeat':ph==='dash'?'dash':ph==='aim'?'attack':rig.speed>.12?'run':'idle'
  if(ud&&ud.pose)ud.pose(t,mode,dt)
  if(f!==rig.flashOn&&rig.ext.flash){rig.flashOn=f;rig.ext.flash(f*.6)}
 }
 if(!rig.boss){
  const ws=rig.wisps
  for(let j=0;j<ws.length;j++){
   const s=ws[j],ph=(t*(.5+(j%3)*.11)+j*.271+rig.seed)%1,a=j*2.3+rig.seed+ph*2.2,r=H*(.3-.12*ph),w=Math.sin(ph*3.1416)
   s.position.set(Math.cos(a)*r+ph*ph*H*.2,H*(.1+ph*1.05),Math.sin(a)*r)
   s.scale.set(H*.3*w+.01,H*.42*w+.01,1)
  }
 }
 r3BossClipTick(rig,dt)
 // Aura.
 const pulse=.5+.5*Math.sin(t*3+rig.seed)
 rig.aura.material.opacity=((rig.boss?.3:.34)+pulse*.08)*rig.glowK+gl*.3
 rig.aura.scale.setScalar(H*(2+gl*.6+pulse*.08))
 rig.back.scale.set(H*(1.35+gl*.5),H*(1.6+gl*.5),1)
 rig.blob.visible=rig.boss||!(r3Gfx.shadows&&r3Gfx.quality!=='low')
 if(rig.ring){
  const on=rig.mode===1
  rig.ring.visible=rig.ring2.visible=on
  if(on){
   rig.ringMat.opacity=.35+.6*rig.k
   rig.ring2.scale.setScalar(1.7-.7*rig.k)
  }
 }
 // Dash streak.
 rig.streak+=((dash?1:0)-rig.streak)*Math.min(1,dt*(dash?30:7))
 const st=rig.streak
 rig.trail.visible=st>.03
 if(rig.trail.visible){
  rig.trailPivot.rotation.y=rig.yaw
  const len=H*(rig.boss?2.4:3.2)*st
  rig.trail.scale.set(H*.75,len,1)
  rig.trail.position.z=-len*.42
  rig.trail.material.opacity=.55*st
 }
 // Blink burst: motes scatter from where she lands.
 if(rig.burst>0){
  rig.burst-=dt
  r3bMotes(rig,1-Math.max(0,rig.burst)/.6,.7,t)
 }else if(rig.dying<0&&rig.motesOn){rig.motesOn=false;for(const s of rig.motes)s.visible=false}
}
function r3bMotes(rig,k,spread,t){
 const H=rig.height,mp=rig.moteP
 rig.motesOn=true
 for(let i=0;i<rig.motes.length;i++){
  const s=rig.motes[i],a=mp[i*4]+k*2.5*mp[i*4+2],r=H*(.12+k*spread*mp[i*4+1]),lk=Math.min(1,Math.max(0,k*1.25-mp[i*4+3]*.25))
  s.visible=lk>0&&lk<1
  if(!s.visible)continue
  s.position.set(Math.cos(a)*r,H*(.15+mp[i*4+3]*.6+lk*mp[i*4+2]*.9),Math.sin(a)*r)
  s.scale.setScalar(H*.11*(1-lk)*(1-lk)+.01)
 }
}
// Death: flare and dissolve into motes while the model plays its defeat (r3boss-clips.js fades a master's model).
// Runs on real time (the run is over when a boss dies).
function r3bDie(rig,dt,t){
 rig.dying+=dt
 const k=Math.min(1,rig.dying/rig.dieLen),H=rig.height,fade=Math.max(0,(k-.4)/.6)
 rig.gl=Math.sin(Math.min(1,k/.5)*Math.PI)
 rig.speed*=.9
 rig.flash=k<.12?1:Math.max(0,.6-k*2)
 rig.mode=0
 r3bApply(rig,t,dt,false)
 for(const m of rig.mats){
  if(m.userData.r3bOp===undefined)m.userData.r3bOp=m===rig.smokeMat?.5:m.transparent?m.opacity:1
  if(!m.transparent){m.transparent=true;m.needsUpdate=true}
  m.opacity=m.userData.r3bOp*(1-fade)
 }
 if(rig.ext&&rig.ext.fade)rig.ext.fade(1-fade)
 // Shockwave on the ground and a pillar of light.
 rig.aura.scale.setScalar(H*(2+k*5))
 rig.aura.material.opacity=.7*(1-k)
 rig.back.scale.set(H*(1.4+k*1.2)*(1-fade*.6),H*(1.7+k*3),1)
 rig.back.position.set(0,H*(.55+k*.8),0)
 rig.blob.material.opacity=.5*(1-fade)
 r3bMotes(rig,Math.max(0,(k-.3)/.7),1.1,t)
 for(const s of rig.stars)s.visible=false
 return k>=1
}

function r3bFrame(dt,t){
 if(!r3bGroup)return
 if(r3bPreOn){r3bPreOn=false;for(let j=0;j<r3bPre.length;j++)r3bGroup.remove(r3bPre[j].group)}
 const now=r3PaceClock(),real=Math.min(.05,Math.max(0,(now-r3bLast)/1000)) // one frame clock (r3core.js)
 r3bRivalStock(now)
 r3bLast=now;r3bReal=real
 for(const rig of r3bRigs)rig.seen=false
 for(let i=0;i<foes.length;i++){
  const e=foes[i]
  if(!(e.boss||e.kind==='rival')||e.dead)continue
  let rig=null
  for(let j=0;j<r3bRigs.length;j++)if(r3bRigs[j].e===e){rig=r3bRigs[j];break}
  if(!rig)rig=r3bMake(e)
  rig.seen=true
  r3bUpdate(rig,e,dt,t)
 }
 for(let j=r3bRigs.length-1;j>=0;j--){
  const rig=r3bRigs[j]
  if(rig.seen)continue
  r3bRigs.splice(j,1)
  const e=rig.e
  if(e.hp<=0&&!e.gone){rig.dying=0;rig.clock=t;r3bDying.push(rig)}
  else if(e.gone){rig.dying=0;rig.dieLen=.45;rig.clock=t;r3bDying.push(rig)}
  else r3bFree(rig)
 }
 // The run ends the moment a boss dies, so death sequences keep their own clock while the game is over.
 const ddt=dt>0?dt:state==='over'?real:0
 for(let j=r3bDying.length-1;j>=0;j--){
  const rig=r3bDying[j]
  rig.clock+=ddt
  if(r3bDie(rig,ddt,rig.clock)){r3bDying.splice(j,1);r3bFree(rig)}
 }
}
function r3bClear(){
 for(const rig of r3bRigs)r3bFree(rig)
 for(const rig of r3bDying)r3bFree(rig)
 for(const rig of r3bPre)r3bFree(rig)
 r3bRigs.length=r3bDying.length=r3bPre.length=0
}
if(typeof r3Layer==='function'&&window.THREE){
 r3Native.bosses=true
 r3Layer({name:'bosses',order:40,
  begin(stageNo){
   r3bClear()
   if(!r3bGroup){r3bGroup=new THREE.Group();r3bGroup.name='r3bosses';r3Root.add(r3bGroup)}
   // built during the run-start warm-up's first slices (behind its veil), or now when there is none
   const s=stageNo|0
   if(!(typeof r3WarmTask==='function'&&r3WarmTask(()=>{if(r3bGroup)r3bPrebuild(s)})))r3bPrebuild(s)
   r3bLast=r3PaceClock()
  },
  frame:r3bFrame,
  end(){r3bClear()}
 })
}
