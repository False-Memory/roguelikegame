// r3heroes.js — Sworn to the End 3D: the player hero and player-attached effects. Prefix r3h.
//
// EXPORT
//   r3hModel(heroIndex, opts) -> THREE.Group, about 70 units tall, feet at y=0, facing +Z.
//     The body is the hero's animated model (assets/heroes/*.glb, loaded by r3hero-clips.js). Until it has loaded,
//     or when it cannot load (the game opened from a folder, a network failure), the group is an empty placeholder
//     with userData.clipHero false; callers swap it for the real model once r3ClipReady(heroIndex) turns true
//     (the in-run hero in r3hFrame, the lobby in r3lobby.js, the Rival Duelist in r3bosses.js).
//     opts.dark:true tints the model for the dark "rival" copy.
//     group.userData.pose(t, mode, dt)  animates it; mode 'idle'|'run'|'dash'|'attack'|'victory'|'defeat'.
//     group.userData.update(dt, t)      = pose(t, group.userData.mode||'idle', dt)   (lobby-style hook)
//     group.userData.fx(flash, shimmer)  flash 0..1 = hurt flash, shimmer 0..1 = i-frame shimmer
//     group.userData.fade(a)             opacity 0..1 for the whole figure (death fades)
//     group.userData.dispose()           frees what the model created.
//   For r3bosses.js the same functions are also on the group itself: group.flash(f), group.fade(a),
//   group.dispose(). A model nobody poses (e.g. the Rival Duelist inside r3bosses) is posed automatically by
//   this layer each run frame from its own world movement (run / dash / idle), so it never stands frozen.
//   It does not depend on `p` or the run while building or posing, so the lobby can use it with its own scene.
//     group.userData.makeGhost() -> {g, mat} and syncGhost(ghost): dash afterimage silhouette + pose copy.
//     group.userData.strike(dur) (optional): one weapon strike over the current pose (in-run, weapon fired).
//
// In-run layer 'heroes': the chosen hero at p.x/p.y with smooth turning, run cycle, dash lean + afterimages,
// hurt flash (rising edge of damage), i-frame shimmer, ward bubble, awakened motes, a ground halo ring in
// heroes[i].color that stays visible through bosses, blob shadow, and a victory/defeat pose when state==='over'.
// Sets r3Native.hero=true.

// highest hero index any layer may ask for
function r3hTop(){
 return Math.max(1,typeof heroes!=='undefined'&&heroes?heroes.length:0,r3ClipNames.length)-1
}
const r3hAuto=new Map()             // every live model -> {ext,wx,wz,spd,self} (auto-poses models nobody drives)
const r3hArtBad=[]                  // per hero index: the animated model failed once -> placeholder from now on
let r3hTick=0
// The in-run hero's right hand (userData.hand of any model) relative to p.x/p.y, refreshed every hero frame after the
// pose: x/z offsets and height h in world units; ok false when the model has no hand anchor (r3held chains use it).
const r3hHand={x:0,h:34,z:0,ok:false,tick:-9}
let r3hSoftTex=null,r3hRingTex=null

// Soft round blob and a soft ring texture (white, falloff in alpha). Created once, shared, never disposed.
function r3hTextures(){
 if(r3hSoftTex)return
 const mk=draw=>{const cv=document.createElement('canvas');cv.width=cv.height=128;draw(cv.getContext('2d'));return new THREE.CanvasTexture(cv)}
 r3hSoftTex=mk(g=>{
  const gr=g.createRadialGradient(64,64,0,64,64,64)
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.55,'rgba(255,255,255,.7)');gr.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=gr;g.fillRect(0,0,128,128)
 })
 r3hRingTex=mk(g=>{
  const gr=g.createRadialGradient(64,64,0,64,64,64)
  gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.5,'rgba(255,255,255,0)');gr.addColorStop(.67,'rgba(255,255,255,.9)')
  gr.addColorStop(.8,'rgba(255,255,255,.3)');gr.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=gr;g.fillRect(0,0,128,128)
 })
}

// ---------- dispatch ----------
function r3hModel(heroIndex,opts){
 opts=opts||{}
 const hi=Math.max(0,Math.min(r3hTop(),heroIndex|0))
 if(r3ClipReady(hi)&&!r3hArtBad[hi]){
  try{
   const model=r3hAdopt(r3ClipModel(hi,opts),hi,opts,true)
   model.userData.poseSelf(0,'idle',0)
   if(!r3hBroken(model))return model
   model.userData.dispose()
  }catch(error){r3hArtFail(hi,error)}
 }else r3ClipRequest(hi)
 return r3hAdopt(new THREE.Group(),hi,opts,false)
}
function r3hArtFail(hi,err){
 if(!r3hArtBad[hi])console.error('r3heroes: the animated model of hero '+hi+' failed; nothing is drawn for it',err)
 r3hArtBad[hi]=true
}
// Fills in every contract hook a model lacks (so the lobby, r3bosses and this layer can call them blindly),
// mirrors flash/fade/dispose onto the group, and registers the model for auto-posing.
function r3hAdopt(root,hi,opts,isArt){
 const ud=root.userData||(root.userData={}),noop=()=>{}
 const rec={ext:-9,wx:null,wz:0,spd:0,self:noop,fails:0,broken:false}
 // model hooks never throw into the caller (r3bosses poses the rival inside its own frame): the first error is
 // logged, the model freezes (rec.broken) and later r3hModel calls for this hero return the placeholder
 const safe=fn=>isArt?function(a,b,c){if(rec.broken)return;try{return fn.call(this,a,b,c)}catch(err){rec.broken=true;r3hArtFail(hi,err)}}:fn
 let self=typeof ud.poseSelf==='function'?ud.poseSelf:typeof ud.pose==='function'?ud.pose:noop
 const ext=safe(typeof ud.pose==='function'?ud.pose:self)
 self=safe(self);rec.self=self
 ud.pose=function(t,mode,dt){rec.ext=r3hTick;return ext.call(this,t,mode,dt)}
 ud.poseSelf=self
 ud.update=typeof ud.update==='function'?safe(ud.update):(dt,t)=>self.call(ud,t,ud.mode||'idle',dt)
 ud.fx=typeof ud.fx==='function'?safe(ud.fx):noop
 ud.fade=typeof ud.fade==='function'?safe(ud.fade):a=>r3hFadeAll(root,a)
 const rd=typeof root.dispose==='function'?root.dispose:null
 const own=typeof ud.dispose==='function'?ud.dispose:rd?()=>rd.call(root):()=>r3Dispose(root)
 let gone=false
 ud.dispose=function(){
  if(gone)return
  gone=true
  r3hAuto.delete(root)
  try{own.call(ud)}finally{root.parent&&root.parent.remove(root)}
 }
 root.flash=typeof root.flash==='function'?safe(root.flash):f=>ud.fx(f,0)
 root.fade=typeof root.fade==='function'?safe(root.fade):a=>ud.fade(a)
 root.dispose=ud.dispose
 ud.hero=hi;ud.dark=!!opts.dark;ud.r3hArt=!!isArt;ud.clipHero=!!ud.clipHero
 r3hAuto.set(root,rec)
 return root
}
function r3hBroken(m){const r=r3hAuto.get(m);return !!(r&&r.broken)}
// True when hero hi's animated model has loaded but `model` is still the placeholder: the caller rebuilds it.
function r3hStale(model,hi){return !!model&&!model.userData.clipHero&&!r3hArtBad[hi]&&r3ClipReady(hi)}
// Generic fade for models without their own: every material's opacity scaled by a (originals remembered).
function r3hFadeAll(root,a){
 a=Math.max(0,Math.min(1,a))
 root.traverse(o=>{
  const ms=o.material
  if(!ms)return
  for(let i=0,n=Array.isArray(ms)?ms.length:1;i<n;i++){
   const m=Array.isArray(ms)?ms[i]:ms,u=m.userData
   if(u.r3hO===undefined){u.r3hO=m.opacity;u.r3hT=m.transparent}
   const tr=a<.999||u.r3hT
   if(m.transparent!==tr){m.transparent=tr;m.needsUpdate=true}
   m.opacity=u.r3hO*a
  }
 })
}

function r3hFree(m){if(m&&m.userData&&m.userData.dispose)m.userData.dispose()}

// ---------- in-run layer ----------
const r3hH={model:null,hero:-1,box:null,halo:null,haloX:null,blob:null,ward:null,wardMat:null,pop:0,wardWas:false,
 motes:[],ghosts:[],ghostT:0,lastHp:null,flashT:0,yaw:0,yawSet:false,overT:0,lastReal:0,lastStage:-1,strikeTime:0}

// One afterimage for the in-run hero: the model's own makeGhost/syncGhost; null for the placeholder or when that
// fails (no afterimages, nothing breaks).
function r3hGhostOf(model){
 const ud=model.userData
 try{
  if(typeof ud.makeGhost==='function'){
   const gh=ud.makeGhost()
   if(!gh||!gh.g||!gh.g.isObject3D)return null
   gh.sync=typeof ud.syncGhost==='function'?()=>ud.syncGhost(gh):null
   gh.own=ud.r3hArt
   return gh
  }
  return null
 }catch(err){
  if(!r3hH.ghostWarned){r3hH.ghostWarned=true;console.error('r3heroes: dash afterimage unavailable for this model',err)}
  return null
 }
}
function r3hFreeGhost(gh){
 gh.g.parent&&gh.g.parent.remove(gh.g)
 if(gh.own){
  // an art model's ghost: its own dispose when offered, else free what it holds (shared geometry is harmless
  // to free here: the model is torn down at the same moment)
  if(typeof gh.dispose==='function')gh.dispose()
  else r3Dispose(gh.g)
 }
 if(gh.mat&&gh.mat.dispose)gh.mat.dispose()
}
function r3hBuild(){
 const hi=typeof chosen==='number'?chosen:0
 r3hTextures()
 const box=new THREE.Group();box.name='r3hPlayer'
 const model=r3hModel(hi,{game:true,rim:true})
 box.add(model)
 // art models are built to ~70 units; guard against a wildly different scale so the halo/ward still fit
 let mk=1
 if(model.userData.r3hArt){
  model.updateMatrixWorld(true)
  const bb=new THREE.Box3().setFromObject(model),tall=bb.max.y-bb.min.y
  if(isFinite(tall)&&tall>0&&(tall<35||tall>140))mk=70/tall
  model.scale.setScalar(mk)
 }
 const color=new THREE.Color((heroes[hi]&&heroes[hi].color)||'#81ffe1')
 // ground halo: crisp ring r=30 (2.5 wide) @ .8 + inner disc @ .12 + soft outer glow, drawn above zones/splats;
 // plus a faint copy with depthTest off so the ring stays visible under a boss or a crowd.
 const halo=new THREE.Group(),haloX=new THREE.Group()
 const ringG=new THREE.RingGeometry(28.75,31.25,64,1);ringG.rotateX(-Math.PI/2)
 const discG=new THREE.CircleGeometry(28.75,48);discG.rotateX(-Math.PI/2)
 const glowG=new THREE.PlaneGeometry(92,92);glowG.rotateX(-Math.PI/2)
 const hm=(o,tr)=>new THREE.MeshBasicMaterial(Object.assign({color,transparent:true,depthWrite:false,fog:false,toneMapped:false},o))
 const haloMats=[hm({opacity:.8}),hm({opacity:.12}),hm({map:r3hRingTex,opacity:.3,blending:THREE.AdditiveBlending}),
  hm({opacity:.6,depthTest:false}),hm({opacity:.12,depthTest:false})]
 halo.add(new THREE.Mesh(glowG,haloMats[2]),new THREE.Mesh(discG,haloMats[1]),new THREE.Mesh(ringG,haloMats[0]))
 haloX.add(new THREE.Mesh(ringG,haloMats[3]),new THREE.Mesh(discG,haloMats[4]))
 halo.children.forEach((m,i)=>m.renderOrder=8+i)
 haloX.children.forEach(m=>m.renderOrder=40)
 halo.position.y=2.2;haloX.position.y=2.2
 halo.userData.geos=[ringG,discG,glowG];halo.userData.mats=haloMats
 const bg=new THREE.PlaneGeometry(1,1);bg.rotateX(-Math.PI/2)
 const tint=['#0e2224','#24100e','#0a0d20'][typeof r3wStageBase==='function'?r3wStageBase(r3StageNo):r3StageNo]||'#0e2224'
 const blob=new THREE.Mesh(bg,new THREE.MeshBasicMaterial({map:r3hSoftTex,color:new THREE.Color(tint),transparent:true,opacity:.5,depthWrite:false,fog:false}))
 blob.position.y=.9;blob.scale.set(46,1,40);blob.renderOrder=2
 // ward bubble: fresnel shell
 const wardMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  uniforms:{uC:{value:new THREE.Color('#9fe7ff')},uA:{value:1},uT:{value:0}},
  vertexShader:'varying vec3 vN;varying vec3 vV;varying float vY;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);vY=position.y;gl_Position=projectionMatrix*mv;}',
  fragmentShader:'uniform vec3 uC;uniform float uA;uniform float uT;varying vec3 vN;varying vec3 vV;varying float vY;void main(){float f=1.-abs(dot(normalize(vN),vV));float r=pow(f,2.6);float band=.5+.5*sin(vY*.28-uT*3.);gl_FragColor=vec4(uC*(r*.95+.05+band*.05*r),(r*.75+.06)*uA);}'})
 const ward=new THREE.Mesh(new THREE.IcosahedronGeometry(42,2),wardMat)
 ward.position.y=34;ward.visible=false;ward.renderOrder=6
 box.add(halo,haloX,blob,ward)
 // awakened motes
 const motes=[]
 const mm=r3Glow('#'+color.getHexString(),.9)
 for(let j=0;j<7;j++){const s=new THREE.Sprite(mm);s.scale.setScalar(11);s.visible=false;box.add(s);motes.push(s)}
 r3Scene.add(box)
 // dash afterimages (siblings of box, in world space)
 const ghosts=[]
 for(let j=0;j<4;j++){
  const gh=r3hGhostOf(model)
  if(!gh)break
  const mt=gh.mat
  if(mt){if(mt.color)mt.color.copy(color);mt.transparent=true;mt.depthWrite=false;mt.opacity=0}
  gh.g.traverse(o=>{o.castShadow=false})
  gh.g.scale.setScalar(mk);gh.g.visible=false;gh.age=9
  r3Scene.add(gh.g);ghosts.push(gh)
 }
 Object.assign(r3hH,{model,hero:hi,box,halo,haloX,blob,ward,wardMat,motes,ghosts,pop:0,wardWas:false,ghostT:0,lastHp:null,
  flashT:0,yawSet:false,overT:0,lastReal:r3PaceClock(),strikeTime:0,atkT:0})
}
function r3hTear(){
 const H=r3hH
 if(!H.box)return
 for(const gh of H.ghosts){try{r3hFreeGhost(gh)}catch(err){console.error('r3heroes: ghost dispose',err)}}
 if(H.model)H.model.userData.dispose()
 for(const g of H.halo.userData.geos)g.dispose()
 for(const m of H.halo.userData.mats)m.dispose()
 H.blob.geometry.dispose();H.blob.material.dispose()
 H.ward.geometry.dispose();H.wardMat.dispose()
 H.box.parent&&H.box.parent.remove(H.box)
 r3hHand.ok=false
 Object.assign(H,{model:null,box:null,halo:null,haloX:null,blob:null,ward:null,wardMat:null,motes:[],ghosts:[],hero:-1})
}
// The animated model of the in-run hero threw while posing: the placeholder stands in for the rest of the session.
function r3hSwapToFallback(err){
 r3hArtFail(r3hH.hero,err)
 r3hTear();r3hBuild()
}
// auto-pose live models that nobody else drives (the Rival Duelist inside r3bosses, etc.): only models that
// are in the run scene and whose pose() was not called in the last 2 frames
let r3hAutoDt=0,r3hAutoT=0
function r3hAutoPose(dt,t){r3hAutoDt=dt;r3hAutoT=t;r3hAuto.forEach(r3hAutoOne)}
function r3hAutoOne(rec,m){
 const dt=r3hAutoDt,t=r3hAutoT
 if(m===r3hH.model||rec.broken||rec.ext>=r3hTick-2||!m.parent)return
 let o=m.parent
 while(o&&o!==r3Scene)o=o.parent
 if(!o)return
 const e=m.matrixWorld.elements
 let mode='idle'
 if(rec.wx!==null&&dt>0){
  const sp=Math.hypot(e[12]-rec.wx,e[14]-rec.wz)/dt
  rec.spd+=(sp-rec.spd)*Math.min(1,dt*10)
  mode=rec.spd>520?'dash':rec.spd>25?'run':'idle'
 }
 rec.wx=e[12];rec.wz=e[14]
 try{rec.self.call(m.userData,t,mode,dt)}
 catch(err){if(++rec.fails===1)console.error('r3heroes: auto-pose failed',err);if(rec.fails>3)rec.broken=true}
}
function r3hFrame(dt,t){
 r3hTick++
 const H=r3hH
 r3hAutoPose(dt,t)
 if(!H.box||typeof p==='undefined'||!p){if(H.box)H.box.visible=false;return}
 if(H.hero!==chosen||r3hStale(H.model,chosen)){r3hTear();r3hBuild()}
 const box=H.box,model=H.model,ud=model.userData
 box.visible=true
 box.position.set(p.x,0,p.y)
 const now=r3PaceClock(),real=Math.min(.1,Math.max(0,now-H.lastReal)/1000);H.lastReal=now // one frame clock (r3core.js)
 const over=state==='over'
 // facing: movement direction, smooth turn
 const moving=!!p.moving||p.dash>0
 if(moving&&(p.dx||p.dy)){
  const target=Math.atan2(p.dx||0,p.dy||0)
  if(!H.yawSet){H.yaw=target;H.yawSet=true}
  let d=target-H.yaw;d=Math.atan2(Math.sin(d),Math.cos(d))
  H.yaw+=d*(1-Math.exp(-(p.dash>0?30:14)*dt))
 }else if(!H.yawSet){H.yaw=p.face<0?-1.1:1.1;H.yawSet=true}
 model.rotation.y=H.yaw
 // hurt flash on the rising edge of damage
 // (shown for at least one rendered frame, then ~80 ms; blended onto the colours, never replacing them)
 const hit=H.lastHp!==null&&p.hp<H.lastHp
 if(hit)H.flashT=.085+(dt||0)
 H.lastHp=p.hp
 const shim=p.inv>0&&!over?(.5+.5*Math.sin(t*38))*Math.min(1,p.inv*4):0
 // pose
 let mode=p.dash>0?'dash':p.moving?'run':'idle',pt=t,pdt=dt
 if(over){H.overT+=real;mode=typeof boss!=='undefined'&&boss&&(boss.dead||boss.hp<=0)?'victory':'defeat';pt=t+H.overT;pdt=real}
 else H.overT=0
 const fire=!over&&p.dash<=0?H.strikeTime:0
 H.strikeTime=0
 H.atkT=Math.max(0,H.atkT-(dt||0))
 try{
  if(hit&&!over&&p.dash<=0&&ud.hurt)ud.hurt()
  else if(fire){if(typeof ud.strike==='function')ud.strike(fire,p.moving);else H.atkT=fire}
  if(H.atkT>0&&mode!=='dash'&&!over)mode='attack'
  ud.fx(H.flashT>0?Math.min(1,H.flashT/.03):0,shim)
  ud.poseSelf(pt,mode,pdt)
  if(ud.r3hArt&&r3hBroken(model))throw new Error('art hero broke while posing')
 }catch(err){
  if(ud.r3hArt){r3hSwapToFallback(err);return}
  throw err
 }
 // (the run is frozen once it is over - dt 0 - so the flash and the afterimages run out on real time there)
 H.flashT=Math.max(0,H.flashT-(over?real:dt||0))
 // hand anchor for held weapons (r3held hammer chains)
 const hd=ud.hand
 if(hd&&hd.isObject3D){
  hd.updateWorldMatrix(true,false)
  const e=hd.matrixWorld.elements
  r3hHand.x=e[12]-p.x;r3hHand.h=e[13];r3hHand.z=e[14]-p.y;r3hHand.ok=isFinite(e[12]+e[13]+e[14]);r3hHand.tick=r3hTick
 }else r3hHand.ok=false
 // halo + blob
 const pulse=1+Math.sin(t*2.4)*.03
 H.halo.scale.set(pulse,1,pulse);H.haloX.scale.set(pulse*1.15,1,pulse*1.15)
 // ward bubble (+ pop when it breaks)
 const ward=!!p.ward
 if(H.wardWas&&!ward)H.pop=.32
 H.wardWas=ward
 H.pop=Math.max(0,H.pop-(over?real:dt||0))
 if(ward||H.pop>0){
  H.ward.visible=true
  const k=H.pop>0?1+(1-H.pop/.32)*.7:1+Math.sin(t*3.1)*.025
  H.ward.scale.setScalar(k)
  H.wardMat.uniforms.uA.value=H.pop>0?H.pop/.32:.85
  H.wardMat.uniforms.uT.value=t
  H.ward.rotation.y=t*.4
 }else H.ward.visible=false
 // awakened motes orbiting
 const awake=p.awake&&Object.keys(p.awake).length>0,nm=r3Gfx.quality==='low'?4:7
 for(let j=0;j<7;j++){
  const s=H.motes[j],on=awake&&j<nm
  s.visible=on
  if(on){
   const a=t*2+j*Math.PI*2/nm
   s.position.set(Math.sin(a)*44,30+Math.sin(t*3+j*1.7)*10,Math.cos(a)*44)
   s.scale.setScalar(9+Math.sin(t*5+j)*2)
  }
 }
 // dash afterimages: snapshot every ~45 ms while dashing, fade in .25 s
 H.ghostT-=dt||0
 if(p.dash>0&&dt>0&&H.ghostT<=0&&H.ghosts.length){
  H.ghostT=.045
  let gh=H.ghosts[0]
  for(const g of H.ghosts)if(g.age>gh.age)gh=g
  try{if(gh.sync)gh.sync()}
  catch(err){
   // a model whose syncGhost breaks loses its afterimages (logged once), nothing else
   if(!H.ghostWarned){H.ghostWarned=true;console.error('r3heroes: syncGhost failed; afterimages off',err)}
   for(const g of H.ghosts){try{r3hFreeGhost(g)}catch(e2){}}
   H.ghosts=[];gh=null
  }
  if(gh){gh.g.position.set(p.x,0,p.y);gh.g.rotation.set(0,H.yaw,0);gh.age=0;gh.g.visible=true}
 }
 for(const gh of H.ghosts){
  if(!gh.g.visible)continue
  gh.age+=over?real:dt||0
  const k=1-gh.age/.25
  if(k<=0){gh.g.visible=false;continue}
  if(gh.mat)gh.mat.opacity=.42*k
 }
}

if(window.THREE&&typeof r3Layer==='function'){
 gameOn('fire',id=>{
  const H=r3hH
  if(!H.model||state!=='running'||id!==heroes[H.hero]?.weaponId)return
  const cooldown=artRun?.ws[id]?.t||0
  H.strikeTime=H.model.userData.clipHero
   ?Math.min(.56,Math.max(.36,cooldown*.65))
   :Math.min(.34,Math.max(.18,cooldown*.6))
 })
 r3Native.hero=true
 r3Layer({name:'heroes',order:30,
  init(){
   r3hTextures()
   // upload the shared textures now so first use mid-run does not grow renderer memory
   r3Glow('#ffffff',.9)
   try{for(const tx of [r3hSoftTex,r3hRingTex,r3GlowTex])if(tx)r3Renderer.initTexture(tx)}catch(err){}
  },
  begin(){r3hTear();r3hBuild()},
  frame:r3hFrame,
  end(){r3hTear()}})
}
