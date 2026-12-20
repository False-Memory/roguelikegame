// Mistbound 3D lobby: a live 3D showcase of the chosen hero inside the Sect Hall, and the Graphics dialog.
// The showcase has its OWN small transparent WebGL renderer on a canvas placed inside the lobby DOM (over the
// painted 2D landscape); it never touches the run renderer in r3core.js. hall.js calls r3lMount() after every
// page render, r3lHide() when a run starts and r3lGfxOpen() from the gear button. When 3D is unavailable,
// switched off (Classic 2D), or the hero's animated model has not loaded (or cannot load, e.g. the game opened from a
// folder), the portrait stays. r3hero-clips.js calls r3lMount() again when a model finishes loading.

// kind → where the canvas goes and how the view is framed.
// view: visible world height (hero ≈ 70 units), feet: where the ground sits (fraction of the canvas from its
// bottom edge), wide: least visible world width (narrow canvases pull the camera back), spin: idle turn speed.
const r3lKinds={
 court:{sel:'#hall .court-figure',view:105,feet:.114,wide:96,spin:0,sway:.42,front:.5},
 hero:{sel:'#hall .hero-big',view:104,feet:.13,wide:84,spin:.38,sway:0,front:.5}   // the measured pose fit (r3lMeasure) widens it per hero
}
// Per-hero drifting leaves (Lin Yue bamboo, Mei Lan plum petals, Shen Wu maple, Gu Feng wisteria,
// Su Wanqing pear blossom, Lu Mo paper ash, Yan Zhaoxue willow).
const r3lLeafLooks=[
 ['#9fd08a','#6fae72','#d9e6a0'],
 ['#ffb7c4','#ff8fa6','#ffe3dc'],
 ['#f2a23c','#e2692c','#ffd27a'],
 ['#b79cf0','#8d74c9','#e4d8ff'],
 ['#eef3fb','#c9d8f0','#ffffff'],
 ['#efe2c0','#b9ab8a','#3a332c'],
 ['#c3e070','#93b356','#e2efb0']
]
const r3lLeafMax=20
const r3lS={
 renderer:null,canvas:null,scene:null,camera:null,
 turn:null,                 // turntable group: the model stands on it
 models:new Map(),          // hero index → {obj, update, dispose}
 cur:-1,model:null,
 host:null,kind:'',cfg:null,
 raf:0,last:0,t:0,
 yaw:0,vel:0,idle:9,pop:1,  // drag yaw + inertia, seconds since the last drag, hero-swap ease
 drag:null,
 w:0,h:0,ratio:0,fit:null,
 key:null,rim:null,hemi:null,halo:null,shade:null,mist:[],motes:[],leaves:null,leafData:null,leafN:0,leafLook:-1,
 own:[],                    // geometries, materials and textures this module created
 failed:false,frames:0,
 listening:false
}
const r3lDummy=window.THREE?new THREE.Object3D():null
const r3lTint=window.THREE?new THREE.Color():null

// ---------- availability ----------
function r3lCan(){
 return !r3lS.failed&&r3Gfx.mode==='3d'&&typeof r3hModel==='function'&&typeof r3Available==='function'&&r3Available()
}
function r3lVisible(){
 const hall=document.getElementById('hall')
 return !!hall&&!hall.hidden&&document.body.classList.contains('home')&&document.visibilityState!=='hidden'
}

// ---------- model access ----------
// r3hModel(i) may return an Object3D or a wrapper ({group|root|object|obj|mesh, update|animate|tick|frame, dispose}).
function r3lModel(i){
 if(r3lS.models.has(i))return r3lS.models.get(i)
 let made=null
 try{made=r3hModel(i)}catch(err){console.error('r3lobby: r3hModel('+i+')',err)}
 // Not loaded yet: keep the portrait (the placeholder is not cached, so the next mount tries again).
 if(made&&made.isObject3D&&!made.userData.clipHero){made.userData.dispose();return null}
 let obj=null
 if(made&&made.isObject3D)obj=made
 else if(made)obj=[made.group,made.root,made.object,made.obj,made.mesh,made.model].find(o=>o&&o.isObject3D)||null
 let entry=null
 if(obj){
  const ud=obj.userData||{}
  const fn=[made.update,made.animate,made.tick,made.frame,ud.update,ud.animate,ud.tick].find(f=>typeof f==='function')
  const owner=made.isObject3D&&[ud.update,ud.animate,ud.tick].includes(fn)?obj:made
  const drop=[made.dispose,ud.dispose].find(f=>typeof f==='function'&&f!==THREE.Object3D.prototype.dispose)
  // Stand the model on the turntable: feet on the ground, a sane height whatever units the builder used.
  // Measured in its posed state (skinned vertices with bones applied): a skinned body whose rest geometry sits
  // off its bones would otherwise be lifted off the ground by the rest-pose bounding box.
  const holder=new THREE.Group()
  holder.add(obj)
  entry={obj:holder,inner:obj,update:fn?(dt,t)=>fn.call(owner,dt,t):null,dispose:drop?()=>drop.call(drop===made.dispose?made:obj):null,fit:null}
  let f=null
  try{f=r3lMeasure(entry)}catch(err){f=null}
  if(!f){
   obj.updateMatrixWorld(true)
   const box=new THREE.Box3().setFromObject(obj)
   if(isFinite(box.max.y-box.min.y))f={top:box.max.y,bot:box.min.y,r:0}
  }
  const tall=f?f.top-f.bot:0
  if(isFinite(tall)&&tall>0){
   const k=tall<35||tall>170?80/tall:1,lift=Math.abs(f.bot)>1.5?-f.bot:0
   holder.scale.setScalar(k)
   holder.position.y=lift*k
   if(f.r>0)entry.fit={top:(f.top+lift)*k,bot:Math.min(0,(f.bot+lift)*k),r:f.r*k}
  }
 }
 r3lS.models.set(i,entry)
 return entry
}

// The posed model's extent (weapon included) in turntable units: top/bottom y and the largest distance from the
// spin axis, so the camera can pull back for wide stances at any yaw. Skinned meshes are measured with their bones
// applied (a sample of vertices); rigid parts (weapons on hand bones) use their posed bounding boxes. Runs once per model.
function r3lMeasure(entry){
 if(entry.update)for(let i=0;i<3;i++)entry.update(i?1/30:0,4+i/30)
 const o=entry.obj
 o.updateMatrixWorld(true)
 const v=new THREE.Vector3(),bb=new THREE.Box3(),f={top:-Infinity,bot:Infinity,r:0}
 const add=()=>{if(!isFinite(v.x+v.y+v.z))return;f.top=Math.max(f.top,v.y);f.bot=Math.min(f.bot,v.y);f.r=Math.max(f.r,Math.hypot(v.x,v.z))}
 o.traverseVisible(m=>{
  const g=m.geometry,pos=g&&g.attributes&&g.attributes.position
  if(!pos||!(m.isMesh||m.isLine||m.isPoints)||m.isSprite)return
  const mat=Array.isArray(m.material)?m.material[0]:m.material
  if(mat&&(mat.blending===THREE.AdditiveBlending||mat.opacity<.2))return      // glows and auras do not count
  if(m.isSkinnedMesh&&m.skeleton&&g.attributes.skinIndex){
   const step=Math.max(1,Math.floor(pos.count/1500))
   for(let i=0;i<pos.count;i+=step){v.fromBufferAttribute(pos,i);m.boneTransform(i,v);v.applyMatrix4(m.matrixWorld);add()}
  }else{
   if(!g.boundingBox)g.computeBoundingBox()
   bb.copy(g.boundingBox).applyMatrix4(m.matrixWorld)
   for(let c=0;c<8;c++){v.set(c&1?bb.max.x:bb.min.x,c&2?bb.max.y:bb.min.y,c&4?bb.max.z:bb.min.z);add()}
  }
 })
 return isFinite(f.top-f.bot)&&f.top-f.bot>10?f:null
}

// ---------- scene ----------
function r3lSoftTex(inner,mid){
 const cv=document.createElement('canvas');cv.width=cv.height=128
 const g=cv.getContext('2d'),grad=g.createRadialGradient(64,64,2,64,64,64)
 grad.addColorStop(0,'rgba(255,255,255,'+inner+')');grad.addColorStop(.45,'rgba(255,255,255,'+mid+')');grad.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=grad;g.fillRect(0,0,128,128)
 const tex=new THREE.CanvasTexture(cv)
 r3lS.own.push(tex)
 return tex
}
function r3lKeep(x){r3lS.own.push(x);return x}
function r3lInit(){
 const s=r3lS
 if(s.renderer)return true
 if(s.failed)return false
 try{
  const cv=document.createElement('canvas')
  cv.className='r3l-view'
  cv.setAttribute('aria-hidden','true')
  s.renderer=new THREE.WebGLRenderer({canvas:cv,alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'high-performance'})
  s.renderer.setClearColor(0x000000,0)
  s.renderer.outputEncoding=THREE.sRGBEncoding
  s.renderer.toneMapping=THREE.ACESFilmicToneMapping
  s.renderer.toneMappingExposure=1.08
  s.canvas=cv
  cv.addEventListener('pointerdown',r3lDown)
  cv.addEventListener('pointermove',r3lMove)
  cv.addEventListener('pointerup',r3lUp)
  cv.addEventListener('pointercancel',r3lUp)
  cv.addEventListener('lostpointercapture',r3lUp)
  cv.addEventListener('webglcontextlost',r3lLost)
 }catch(err){
  console.error('r3lobby: renderer',err)
  s.failed=true;s.renderer=null;s.canvas=null
  return false
 }
 s.w=s.h=s.ratio=0
 s.scene=new THREE.Scene()
 s.camera=new THREE.PerspectiveCamera(28,1,10,2000)
 s.hemi=new THREE.HemisphereLight('#dcefe6','#22332f',.95)
 s.key=new THREE.DirectionalLight('#ffe9c4',1.3)
 s.key.position.set(-70,120,110)
 s.rim=new THREE.DirectionalLight('#81ffe1',1.5)
 s.rim.position.set(80,70,-120)
 s.turn=new THREE.Group()
 s.scene.add(s.hemi,s.key,s.rim,s.turn)
 // Soft halo behind the figure (separates it from the painted landscape) and a contact shadow under it.
 const soft=r3lSoftTex(1,.38)
 s.halo=new THREE.Sprite(r3lKeep(new THREE.SpriteMaterial({map:soft,color:'#81ffe1',transparent:true,opacity:.2,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})))
 s.halo.position.set(0,44,-40);s.halo.scale.set(150,150,1);s.halo.renderOrder=-2
 s.shade=new THREE.Mesh(r3lKeep(new THREE.PlaneGeometry(1,1)),
  r3lKeep(new THREE.MeshBasicMaterial({map:r3lSoftTex(1,.55),color:'#06100f',transparent:true,opacity:.5,depthWrite:false,toneMapped:false})))
 s.shade.rotation.x=-Math.PI/2;s.shade.position.y=.3;s.shade.scale.set(78,40,1);s.shade.renderOrder=-1
 s.scene.add(s.halo,s.shade)
 // Mist at the feet: soft sprites, some behind and some in front of the figure.
 s.mist=[]
 for(let i=0;i<7;i++){
  const m=new THREE.Sprite(r3lKeep(new THREE.SpriteMaterial({map:soft,color:'#e6f3ee',transparent:true,opacity:.2,depthWrite:false,toneMapped:false})))
  const front=i%2
  m.userData={x:(i-3)*17,z:front?18+i*3:-16-i*3,y:3+((i*5)%7),w:74+((i*13)%34),sp:.1+((i*7)%5)*.03,ph:i*1.7,a:front?.2:.3}
  m.renderOrder=front?3:-1
  s.scene.add(m);s.mist.push(m)
 }
 // A few motes of qi rising around the figure, in the hero's colour.
 s.motes=[]
 for(let i=0;i<6;i++){
  const m=new THREE.Sprite(r3lKeep(new THREE.SpriteMaterial({map:soft,color:'#81ffe1',transparent:true,opacity:.5,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})))
  m.userData={a:i*1.05+.4,r:24+((i*11)%17),sp:5+((i*7)%5),ph:i*.37}
  m.renderOrder=4
  s.scene.add(m);s.motes.push(m)
 }
 // Drifting leaves: one instanced mesh of small bent diamonds.
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-2.6,0,0, 0,.5,-1.05, 0,.5,1.05, 2.6,0,0]),3))
 g.setIndex([0,2,1,1,2,3])
 g.computeVertexNormals()
 s.leaves=new THREE.InstancedMesh(r3lKeep(g),r3lKeep(new THREE.MeshBasicMaterial({color:'#ffffff',side:THREE.DoubleSide,transparent:true,opacity:.92,depthWrite:false})),r3lLeafMax)
 s.leaves.frustumCulled=false
 s.leaves.renderOrder=5
 s.leafData=new Float32Array(r3lLeafMax*8)
 for(let i=0;i<r3lLeafMax;i++){
  const d=s.leafData,o=i*8,r=n=>{const v=Math.sin(i*127.1+n*311.7)*43758.5453;return v-Math.floor(v)}
  d[o]=(r(1)-.5)*150;d[o+1]=r(2)*120-8;d[o+2]=(r(3)-.5)*70;d[o+3]=6+r(4)*7          // x, y, z, fall speed
  d[o+4]=r(5)*6.28;d[o+5]=.8+r(6)*1.6;d[o+6]=.7+r(7)*.7;d[o+7]=r(8)*6.28             // phase, tumble speed, size, heading
  s.leaves.setColorAt(i,r3lTint.set('#ffffff'))
 }
 s.scene.add(s.leaves)
 s.leafLook=-1
 return true
}
function r3lLost(e){
 e.preventDefault()
 r3lS.failed=true
 r3lRelease()
}
// Colours and counts that follow the hero and the graphics quality.
function r3lDress(i){
 const s=r3lS,col=(heroes[i]&&heroes[i].color)||'#deb978',q=r3Gfx.quality
 s.rim.color.set(col)
 s.halo.material.color.set(col)
 for(const m of s.motes)m.material.color.set(col)
 s.leafN=q==='low'?7:q==='medium'?13:r3lLeafMax
 s.leaves.count=s.leafN
 const moteN=q==='low'?2:q==='medium'?4:6
 s.motes.forEach((m,j)=>m.visible=j<moteN)
 const mistN=q==='low'?4:7
 s.mist.forEach((m,j)=>m.visible=j<mistN)
 if(s.leafLook!==i){
  s.leafLook=i
  const look=r3lLeafLooks[i]||r3lLeafLooks[0]
  for(let j=0;j<r3lLeafMax;j++)s.leaves.setColorAt(j,r3lTint.set(look[j%look.length]))
  s.leaves.instanceColor.needsUpdate=true
 }
}
function r3lSetHero(i){
 const s=r3lS
 if(s.cur===i&&s.model)return true
 const entry=r3lModel(i)
 if(!entry)return false
 if(s.model)s.turn.remove(s.model.obj)
 s.model=entry;s.cur=i
 s.models.delete(i);s.models.set(i,entry)     // most recently shown last (r3lTrim drops from the front)
 s.turn.add(entry.obj)
 r3lTrim(r3lBrowseKeep)
 s.pop=0
 r3lDress(i)
 return true
}

// ---------- mounting (called by hall.js after every lobby render) ----------
function r3lMount(){
 const s=r3lS
 let kind='',host=null
 if(r3lVisible()&&r3lCan()&&typeof hallUi==='object'){
  kind=hallUi.page==='court'?'court':hallUi.page==='heroes'?'hero':''
  host=kind?document.querySelector(r3lKinds[kind].sel):null
 }
 if(!host||!r3lInit()||!r3lSetHero(chosen)){r3lPark();return false}
 if(s.kind!==kind){s.yaw=0;s.vel=0;s.idle=9;s.t=s.t%1000;s.w=0}
 s.host=host;s.kind=kind;s.cfg=r3lKinds[kind]
 r3lDress(chosen)
 if(s.canvas.parentNode!==host)host.appendChild(s.canvas)
 host.classList.add('r3l-live')
 if(!s.listening){
  s.listening=true
  document.addEventListener('visibilitychange',r3lWake)
  addEventListener('pagehide',r3lRelease)
 }
 r3lSize()
 r3lDraw(0)          // paint at once, so the swap from the SVG portrait never shows an empty frame
 r3lWake()
 return true
}
// Nothing to show on this page: stop drawing, keep the renderer for the next visit.
function r3lPark(){
 const s=r3lS
 cancelAnimationFrame(s.raf);s.raf=0
 if(s.host)s.host.classList.remove('r3l-live')
 if(s.canvas&&s.canvas.parentNode)s.canvas.parentNode.removeChild(s.canvas)
 s.host=null;s.kind='';s.drag=null
}
// The lobby is hidden (a run is active): stop drawing but KEEP the context, the models and their linked shader
// programs (cold start, wave 8). Freeing them cost ~150 ms at the click on Begin (forceContextLoss) and ~430 ms back
// in the lobby (a new context relinks every program one by one and rebuilds the hero). An idle context costs nothing
// per frame; it is still freed on pagehide and when the browser takes it away (webglcontextlost).
// Only the hero on show stays: the other heroes the player browsed are let go (r3lTrim), because a textured hero
// holds about 35 MB of textures in graphics memory and the run draws its own copy in its own context (measured: the
// lobby held 222 MB through a run after all seven heroes were looked at, and holds 35 MB now).
function r3lHide(){r3lPark();r3lTrim(1)}
// Keeps the `keep` most recently shown heroes and lets the others go: the model is dropped and, for a textured
// (GLB) hero, the graphics-memory copy of its shared textures and geometry is freed (r3ClipRest); coming back to
// such a hero rebuilds it. The hero on show is always the newest entry, so it is never dropped.
const r3lBrowseKeep=3
function r3lTrim(keep){
 const s=r3lS
 if(!s.renderer)return
 for(const [i,m] of s.models){
  if(s.models.size<=keep)break
  if(m===s.model)continue
  s.models.delete(i)
  if(!m)continue
  if(m.obj.parent)m.obj.parent.remove(m.obj)
  const clip=!!m.inner.userData.clipHero
  if(m.dispose)try{m.dispose()}catch(err){console.error('r3lobby: model dispose',err)}
  if(clip&&typeof r3ClipRest==='function')r3ClipRest(i)
 }
}
function r3lRelease(){
 const s=r3lS
 r3lPark()
 if(!s.renderer)return
 for(const m of s.models.values()){
  if(!m)continue
  if(m.obj.parent)m.obj.parent.remove(m.obj)
  if(m.dispose)try{m.dispose()}catch(err){console.error('r3lobby: model dispose',err)}
 }
 s.models.clear()
 s.model=null;s.cur=-1
 if(s.leaves)s.leaves.dispose()
 for(const x of s.own)x.dispose()
 s.own.length=0
 s.mist=[];s.motes=[];s.leaves=null;s.leafData=null;s.halo=s.shade=s.key=s.rim=s.hemi=s.turn=s.scene=s.camera=null
 const cv=s.canvas
 cv.removeEventListener('webglcontextlost',r3lLost)
 try{s.renderer.dispose();s.renderer.forceContextLoss()}catch{}
 s.renderer=null;s.canvas=null
}
function r3lWake(){
 const s=r3lS
 if(s.raf||!s.host||!s.renderer||!r3lVisible())return
 s.last=performance.now()
 s.raf=requestAnimationFrame(r3lLoop)
}
function r3lLoop(now){
 const s=r3lS
 s.raf=0
 if(!s.renderer||!s.host||!s.host.isConnected||!r3lVisible())return
 // the same frame-rate cap as the main loop (r3core.js r3PaceGate): a skipped refresh only reschedules
 if(typeof r3PaceGate==='function'&&!r3PaceGate(now)){s.raf=requestAnimationFrame(r3lLoop);return}
 const dt=Math.min(.05,Math.max(0,(now-s.last)/1000))
 s.last=now
 const t0=performance.now()
 try{r3lDraw(dt);if(typeof r3PaceCost==='function')r3PaceCost(performance.now()-t0)}catch(err){
  console.error('r3lobby: frame',err)
  s.failed=true
  r3lRelease()
  return
 }
 s.raf=requestAnimationFrame(r3lLoop)
}

// ---------- frame ----------
function r3lSize(){
 const s=r3lS,cv=s.canvas,w=cv.clientWidth,h=cv.clientHeight
 const q=(typeof r3Quality==='object'&&r3Quality[r3Gfx.quality])||{dpr:2}
 const ratio=Math.min(devicePixelRatio||1,q.dpr)
 if(w<2||h<2)return false
 const fit=s.model&&s.model.fit
 if(w!==s.w||h!==s.h||ratio!==s.ratio||fit!==s.fit){
  s.w=w;s.h=h;s.ratio=ratio;s.fit=fit
  s.renderer.setPixelRatio(ratio)
  s.renderer.setSize(w,h,false)
  const cfg=s.cfg,cam=s.camera,aspect=w/h
  // the configured framing, widened when the posed model (weapon included) would not fit: head room above the
  // top, the ground band below the feet, and the full spin diameter across
  let view=Math.max(cfg.view,cfg.wide/aspect)
  if(fit)view=Math.max(view,(fit.top+3)*1.06/(1-cfg.feet),-fit.bot*1.1/cfg.feet,(fit.r*2+8)*1.06/aspect)
  const dist=view/(2*Math.tan(cam.fov*Math.PI/360)),pitch=.11
  const cy=view*(.5-cfg.feet)
  cam.aspect=aspect
  cam.position.set(0,cy+Math.sin(pitch)*dist,Math.cos(pitch)*dist)
  cam.lookAt(0,cy,0)
  cam.updateProjectionMatrix()
 }
 return true
}
function r3lDraw(dt){
 const s=r3lS,cfg=s.cfg
 if(!r3lSize())return
 if(!r3lSetHero(chosen)){r3lPark();return}
 s.t+=dt
 const t=s.t
 // Turntable: a slow sway (courtyard) or spin (wanderers); a drag takes over and its momentum fades out.
 if(!s.drag){
  s.yaw+=s.vel*dt
  s.vel*=Math.exp(-dt*3)
  s.idle+=dt
  const auto=Math.min(1,Math.max(0,(s.idle-1.2)/1.5))
  if(cfg.spin)s.yaw+=cfg.spin*auto*dt
  else s.yaw+=(0-s.yaw)*(1-Math.exp(-dt*1.2))*auto     // the courtyard figure eases back to its pose
 }
 s.pop=Math.min(1,s.pop+dt*2.6)
 const ease=1-Math.pow(1-s.pop,3)
 s.turn.rotation.y=cfg.front+s.yaw+Math.sin(t*.42)*cfg.sway+(1-ease)*-1.6
 s.turn.scale.setScalar(.86+.14*ease)
 s.turn.position.y=Math.sin(t*1.7)*.5
 if(s.model.update)s.model.update(dt,t)
 s.halo.material.opacity=.17+Math.sin(t*.9)*.04
 for(const m of s.mist){
  if(!m.visible)continue
  const u=m.userData
  m.position.set(u.x+Math.sin(t*u.sp+u.ph)*26,u.y+Math.sin(t*u.sp*1.7+u.ph)*1.6,u.z)
  m.scale.set(u.w*(1+Math.sin(t*u.sp*.8+u.ph*2)*.12),u.w*.3,1)
  m.material.opacity=u.a*(.75+.25*Math.sin(t*u.sp*1.3+u.ph*3))
 }
 for(const m of s.motes){
  if(!m.visible)continue
  const u=m.userData,life=((t*u.sp/80)+u.ph)%1,a=u.a+t*.25
  m.position.set(Math.cos(a)*u.r,4+life*84,Math.sin(a)*u.r)
  const k=Math.sin(life*Math.PI)
  m.scale.setScalar(1.3+k*1.7)
  m.material.opacity=k*.75
 }
 const d=s.leafData,n=s.leafN
 for(let i=0;i<n;i++){
  const o=i*8
  d[o+1]-=d[o+3]*dt
  d[o]+=(9+Math.sin(t*.7+d[o+4])*8)*dt
  if(d[o+1]<-10){d[o+1]+=128;d[o]-=60}
  if(d[o]>78)d[o]-=156
  const ph=t*d[o+5]+d[o+4]
  r3lDummy.position.set(d[o]+Math.sin(ph)*4,d[o+1],d[o+2])
  r3lDummy.rotation.set(ph*1.3,d[o+7]+ph*.6,Math.sin(ph)*1.1)
  r3lDummy.scale.setScalar(d[o+6])
  r3lDummy.updateMatrix()
  s.leaves.setMatrixAt(i,r3lDummy.matrix)
 }
 s.leaves.instanceMatrix.needsUpdate=true
 s.renderer.render(s.scene,s.camera)
 s.frames++
}

// ---------- drag to rotate ----------
function r3lDown(e){
 if(e.button)return
 r3lS.drag={id:e.pointerId,x:e.clientX,t:performance.now()}
 r3lS.vel=0
 try{r3lS.canvas.setPointerCapture(e.pointerId)}catch{}
}
function r3lMove(e){
 const s=r3lS,dr=s.drag
 if(!dr||dr.id!==e.pointerId)return
 const now=performance.now(),dx=e.clientX-dr.x,dt=Math.max(.004,(now-dr.t)/1000)
 const turn=dx*5/Math.max(120,s.w)
 s.yaw+=turn
 s.vel=s.vel*.5+turn/dt*.5
 dr.x=e.clientX;dr.t=now
 s.idle=0
}
function r3lUp(e){
 const s=r3lS
 if(!s.drag||s.drag.id!==e.pointerId)return
 s.drag=null
 s.idle=0
 s.vel=Math.max(-7,Math.min(7,s.vel))
}

// ---------- Graphics rows of the Settings dialog ----------
const r3lGfxRows=[
 ['mode','Renderer',[['3d','3D'],['2d','Classic 2D']]],
 ['quality','Quality',[['high','High'],['medium','Medium'],['low','Low']]],
 ['shadows','Shadows',[[true,'On'],[false,'Off']]],
 ['camera','Camera',[['far','Far'],['near','Near'],['close','Close']]],
 ['post','Post FX',[[true,'On'],[false,'Off']]],
 ['cine','Cinematics',[[true,'On'],[false,'Off']]]
]
// Boolean rows (stored as true/false; post and cine default to on when never saved).
const r3lGfxBool={shadows:1,post:1,cine:1}
const r3lGfxNotes={
 camera:'Camera: Far shows the most of the battlefield; Near and Close bring the view down to your hero. In a run the mouse wheel zooms between them.',
 post:'Post FX: bloom, colour grading and a painted vignette (High adds paper grain and tilt-shift). Off saves GPU time.',
 cine:'Cinematics: short camera moves and letterbox bars for boss entrances, events and awakenings. Title cards still show when off.'
}
// pick: the row last changed, whose note replaces the quality note (Classic 2D / no WebGL2 notes always win).
function r3lGfxBody(pick){
 const can=typeof r3Available==='function'&&r3Available(),mode=can?r3Gfx.mode:'2d',flat=mode!=='3d'
 const noShade=flat||r3Gfx.quality==='low'
 const rows=r3lGfxRows.map(([key,label,opts])=>{
  // Shadows and Post FX need High or Medium (Low drops both); every 3D row is off in Classic 2D.
  const off=key==='mode'?false:key==='shadows'||key==='post'?noShade:flat
  const cur=key==='mode'?mode:key==='shadows'?(noShade?false:!!r3Gfx.shadows):key==='post'?(noShade?false:r3Gfx.post!==false):
   key==='cine'?r3Gfx.cine!==false:key==='camera'?(r3Gfx.camera||'far'):r3Gfx.quality
  return '<div class="gfx-row'+(off?' off':'')+'"><span class="kicker" id="gfx-'+key+'">'+label+'</span>'+
   '<div class="gfx-seg" role="group" aria-labelledby="gfx-'+key+'">'+opts.map(([v,name])=>
    '<button type="button" class="gfx-opt" data-gfx="'+key+':'+v+'" aria-pressed="'+(cur===v)+'"'+
    (off||(key==='mode'&&v==='3d'&&!can)?' disabled':'')+'>'+name+'</button>').join('')+'</div></div>'
 }).join('')
 const note=!can?'<p class="gfx-note warn">3D unavailable (no WebGL2). The game runs in Classic 2D.</p>':
  flat?'<p class="gfx-note">Classic 2D: the original hand-painted flat view. Lightest on battery and old devices.</p>':
  r3lGfxNotes[pick]?'<p class="gfx-note">'+r3lGfxNotes[pick]+'</p>':
  r3Gfx.quality==='low'?'<p class="gfx-note">Low: fewer props and particles, no shadows. Best for phones and older laptops.</p>':
  r3Gfx.quality==='medium'?'<p class="gfx-note">Medium: softer resolution and smaller shadow maps for steadier frame rates.</p>':
  '<p class="gfx-note">High: full resolution, soft shadows and every prop and particle.</p>'
 return '<div class="gfx" data-gfx-root>'+rows+note+'</div>'
}
// The dialog is the lobby's Settings dialog now (hall.js hallSettings): these graphics rows first, then the rows
// other features registered (hudExt.settings). This name is kept for callers that still use it.
function r3lGfxOpen(){
 if(typeof hallSettings==='function')hallSettings()
}
// A click on one of the dialog's options (hall.js routes [data-gfx] clicks here).
function r3lGfxClick(el){
 const at=el.dataset.gfx.indexOf(':'),key=el.dataset.gfx.slice(0,at),raw=el.dataset.gfx.slice(at+1)
 const value=key in r3lGfxBool?raw==='true':raw
 if(typeof r3SetGfx==='function')r3SetGfx({[key]:value})
 const root=document.querySelector('#hallDialog [data-gfx-root]')
 if(root){
  root.outerHTML=r3lGfxBody(key)
  const again=document.querySelector('#hallDialog [data-gfx="'+key+':'+raw+'"]')
  if(again&&!again.disabled)again.focus()
 }
 // The lobby follows the choice at once: live model in 3D, the painted portrait in Classic 2D. Camera, Post FX and
 // Cinematics only affect runs, so they leave the showcase alone.
 if(key==='camera'||key==='post'||key==='cine')return
 r3lS.w=0
 if(typeof hallRefresh==='function'&&r3lVisible())hallRefresh()
}
