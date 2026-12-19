// r3heroes.js — Mistbound 3D: the player hero (4 heroes) and player-attached effects. Prefix r3h.
//
// EXPORT
//   r3hModel(heroIndex, opts) -> THREE.Group, about 70 units tall, feet at y=0, facing +Z.
//     opts.dark:true builds the dark crimson "rival" variant (palette L -40%, red scarf/eyes, red weapon rim).
//     group.userData.pose(t, mode, dt)  animates it; mode 'idle'|'run'|'dash'|'attack'|'victory'|'defeat'.
//                                        t = seconds (any clock), dt = frame delta (0 freezes cloth).
//     group.userData.update(dt, t)      = pose(t, group.userData.mode||'idle', dt)   (lobby-style hook)
//     group.userData.fx(flash, shimmer)  flash 0..1 = hurt flash (blends #ff5a4a, rival: white),
//                                        shimmer 0..1 = i-frame shimmer (hero colour pulse)
//     group.userData.fade(a)             opacity 0..1 for the whole figure (death fades)
//     group.userData.dispose()           frees every geometry/material the model created.
//   For r3bosses.js the same functions are also on the group itself: group.flash(f), group.fade(a),
//   group.dispose(). A model nobody poses (e.g. the Rival Duelist inside r3bosses) is posed automatically by
//   this layer each run frame from its own world movement (run / dash / idle), so it never stands frozen.
//   It does not depend on `p` or the run while building or posing, so the lobby can use it with its own scene.
//     group.userData.makeGhost() -> {g, mat} and syncGhost(ghost): dash afterimage silhouette + pose copy.
//     group.userData.strike(dur) (optional): one weapon strike over the current pose (in-run, weapon fired).
//
// DISPATCH (wave 6): r3hModel(i, opts) returns r3Art.heroes[i](opts) (the high-detail art model) when that
// entry exists, with opts.lod defaulted to 'run' (in-run hero, opts.game), 'lo' (rival, opts.dark) or 'hi'
// (lobby). If the entry is missing, throws, or returns no Object3D, this file's toon model (r3hModelLow) is
// used instead (logged once per hero). Missing optional hooks are filled in (r3hAdopt) so callers can rely
// on the whole contract. Every in-run effect below works on any model (it only uses the contract).
//
// In-run layer 'heroes': the chosen hero at p.x/p.y with smooth turning, run cycle, dash lean + afterimages,
// hurt flash (rising edge of damage), i-frame shimmer, ward bubble, awakened motes, a ground halo ring in
// heroes[i].color that stays visible through bosses, blob shadow, and a victory/defeat pose when state==='over'.
// Sets r3Native.hero=true.

const r3hInk='#101c21'
const r3hLooks=[
 {robe:'#204448',light:'#45827b',accent:'#af3224',head:'topknot',weapon:'sword',glow:'#81ffe1'},
 {robe:'#773249',light:'#ea8695',accent:'#ecbc87',head:'bun',weapon:'fan',glow:'#ffac92'},
 {robe:'#9e5025',light:'#f5bd55',accent:'#552421',head:'hat',weapon:'staff',glow:'#ffda79'},
 {robe:'#3b2f5c',light:'#8f74bd',accent:'#d8d2e6',head:'hood',weapon:'daggers',glow:'#c7a6ff'},
 // wave 7 heroes (only used when their art builder is missing or fails): Su Wanqing, Lu Mo, Yan Zhaoxue
 {robe:'#2c3a56',light:'#9cb4d8',accent:'#e6ecf5',head:'bun',weapon:'fan',glow:'#9cc4ff'},
 {robe:'#2a2622',light:'#b9ab8a',accent:'#b8402c',head:'topknot',weapon:'sword',glow:'#efe2c0'},
 {robe:'#3c4a2a',light:'#8fa067',accent:'#c3e070',head:'topknot',weapon:'staff',glow:'#c3e070'}
]
// highest hero index any layer may ask for (data.js heroes[], the art registry, the fallback looks)
function r3hTop(){
 const n=Math.max(r3hLooks.length,typeof heroes!=='undefined'&&heroes?heroes.length:0,typeof r3Art!=='undefined'&&r3Art&&r3Art.heroes?r3Art.heroes.length:0)
 return n-1
}
const r3hSkin='#d5aa7c',r3hGold='#c39b5f',r3hSteel='#f9f3d9',r3hGrip='#282528',r3hGuard='#c09351'
const r3hAuto=new Map()             // every live model -> {ext,wx,wz,spd,self} (auto-poses models nobody drives)
const r3hArtBad=[]                  // per hero index: the art builder failed once -> built-in model from now on
let r3hTick=0
// The in-run hero's right hand (userData.hand of any model) relative to p.x/p.y, refreshed every hero frame after the
// pose: x/z offsets and height h in world units; ok false when the model has no hand anchor (r3held chains use it).
const r3hHand={x:0,h:34,z:0,ok:false,tick:-9}
let r3hSoftTex=null,r3hRingTex=null,r3hCrimson=null

// ---------- build helpers ----------
function r3hDarken(hex){
 const c=new THREE.Color(hex),h={}
 c.getHSL(h)
 c.setHSL(h.h,h.s*.75,h.l*.62)
 c.lerp(r3hCrimson||(r3hCrimson=new THREE.Color('#4a0f14')),.3)
 return '#'+c.getHexString()
}
// Bakes a list of parts into one vertex-coloured geometry plus a matching ink hull (each part's hull is
// scaled about the part's own centre so outlines are even on every piece).
const r3hM4=window.THREE?new THREE.Matrix4():null
const r3hQ=window.THREE?new THREE.Quaternion():null
const r3hE=window.THREE?new THREE.Euler():null
const r3hV=window.THREE?new THREE.Vector3():null
const r3hV2=window.THREE?new THREE.Vector3():null
function r3hBake(parts,rimT){
 let n=0,nh=0
 const prepared=parts.map(pt=>{
  const g=pt.g.index?pt.g.toNonIndexed():pt.g
  if(g!==pt.g)pt.g.dispose()
  const c=g.attributes.position.count
  n+=c;if(pt.ink>0)nh+=c
  return {g,pt,c}
 })
 const pos=new Float32Array(n*3),col=new Float32Array(n*3),hpos=new Float32Array(nh*3),rpos=rimT>0?new Float32Array(nh*3):null
 const tint=new THREE.Color()
 let o=0,oh=0
 for(const {g,pt,c} of prepared){
  r3hE.set(pt.rx||0,pt.ry||0,pt.rz||0)
  r3hQ.setFromEuler(r3hE)
  r3hV2.set(pt.sx||1,pt.sy||1,pt.sz||1)
  r3hV.set(pt.x||0,pt.y||0,pt.z||0)
  r3hM4.compose(r3hV,r3hQ,r3hV2)
  tint.set(pt.c)
  const a=g.attributes.position.array
  g.computeBoundingSphere()
  const ctr=g.boundingSphere.center,rad=Math.max(.5,g.boundingSphere.radius)
  const hk=pt.ink>0?1+pt.ink/rad:1,rk=pt.ink>0&&rpos?1+(pt.ink+rimT)/rad:1
  for(let j=0;j<c;j++){
   r3hV.set(a[j*3],a[j*3+1],a[j*3+2])
   if(pt.ink>0){
    if(rpos){
     r3hV2.copy(r3hV).sub(ctr).multiplyScalar(rk).add(ctr).applyMatrix4(r3hM4)
     rpos[oh*3]=r3hV2.x;rpos[oh*3+1]=r3hV2.y;rpos[oh*3+2]=r3hV2.z
    }
    r3hV2.copy(r3hV).sub(ctr).multiplyScalar(hk).add(ctr).applyMatrix4(r3hM4)
    hpos[oh*3]=r3hV2.x;hpos[oh*3+1]=r3hV2.y;hpos[oh*3+2]=r3hV2.z;oh++
   }
   r3hV.applyMatrix4(r3hM4)
   pos[o*3]=r3hV.x;pos[o*3+1]=r3hV.y;pos[o*3+2]=r3hV.z
   col[o*3]=tint.r;col[o*3+1]=tint.g;col[o*3+2]=tint.b;o++
  }
  g.dispose()
 }
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('color',new THREE.BufferAttribute(col,3))
 geo.computeVertexNormals()
 let hull=null
 let rim=null
 if(nh){hull=new THREE.BufferGeometry();hull.setAttribute('position',new THREE.BufferAttribute(hpos,3))}
 if(nh&&rpos){rim=new THREE.BufferGeometry();rim.setAttribute('position',new THREE.BufferAttribute(rpos,3))}
 return {geo,hull,rim}
}
const r3hCyl=(rt,rb,h,s=8,hs=1,open=false)=>new THREE.CylinderGeometry(rt,rb,h,s,hs,open)
const r3hBox=(w,h,d)=>new THREE.BoxGeometry(w,h,d)
const r3hIco=(r,d=1)=>new THREE.IcosahedronGeometry(r,d)
const r3hCone=(r,h,s=10)=>new THREE.ConeGeometry(r,h,s)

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

// A cloth ribbon (scarf, ponytail, sash tail): a strip whose centre line is recomputed each pose.
function r3hRibbon(n,w0,w1,mat,ink,parent,x,y,z){
 const verts=(n+1)*2,pos=new Float32Array(verts*3),ipos=new Float32Array(verts*3),nrm=new Float32Array(verts*3),idx=[]
 for(let i=0;i<n;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.BufferAttribute(nrm,3));geo.setIndex(idx)
 const igeo=new THREE.BufferGeometry()
 igeo.setAttribute('position',new THREE.BufferAttribute(ipos,3));igeo.setIndex(idx)
 const mesh=new THREE.Mesh(geo,mat),hull=new THREE.Mesh(igeo,ink)
 mesh.frustumCulled=hull.frustumCulled=false
 mesh.position.set(x,y,z);hull.position.set(x,y,z)
 parent.add(hull,mesh)
 return {n,w0,w1,pos,ipos,nrm,geo,igeo,mesh,hull,px:new Float32Array(n+1),py:new Float32Array(n+1),pz:new Float32Array(n+1)}
}
// Lays the ribbon out: seg = segment length, pitch 0 = hanging down, PI/2 = streaming straight back (-Z),
// curl = extra pitch per segment, yaw = sideways swing (lag), wave = flutter amplitude, ph = flutter phase.
function r3hLay(rb,seg,pitch,curl,yaw,wave,ph,t,floorY){
 const n=rb.n,P=rb.pos,I=rb.ipos,N=rb.nrm
 let x=0,y=0,z=0
 for(let i=0;i<=n;i++){
  const k=i/n
  rb.px[i]=x;rb.py[i]=y;rb.pz[i]=z
  const sw=Math.sin(t*7.5-i*1.1+ph)*wave*(.35+k),side=Math.sin(t*4.3-i*.8+ph*1.7)*wave*.7*k
  const ph2=pitch+curl*k+sw,ya=yaw*k+side
  const s=Math.sin(ph2),nx=Math.sin(ya)*Math.cos(ph2),nz=-Math.cos(ya)*Math.cos(ph2)
  N[i*6]=N[i*6+3]=nx;N[i*6+1]=N[i*6+4]=s;N[i*6+2]=N[i*6+5]=nz
  x+=Math.sin(ya)*s*seg;y-=Math.cos(ph2)*seg;z-=Math.cos(ya)*s*seg
  if(y<floorY)y=floorY
  const hw=(rb.w0+(rb.w1-rb.w0)*k)*.5,cx=Math.cos(ya)*hw,cz=Math.sin(ya)*hw
  const iw=1+.9/Math.max(.5,hw)
  const px=rb.px[i],py=rb.py[i],pz=rb.pz[i]
  P[i*6]=px-cx;P[i*6+1]=py;P[i*6+2]=pz-cz;P[i*6+3]=px+cx;P[i*6+4]=py;P[i*6+5]=pz+cz
  I[i*6]=px-cx*iw;I[i*6+1]=py-.35;I[i*6+2]=pz-cz*iw;I[i*6+3]=px+cx*iw;I[i*6+4]=py-.35;I[i*6+5]=pz+cz*iw
 }
 rb.geo.attributes.position.needsUpdate=true
 rb.geo.attributes.normal.needsUpdate=true
 rb.igeo.attributes.position.needsUpdate=true
}

// Flat (faceted) normals for a non-indexed geometry, in place, no allocation.
function r3hFlat(g){
 const a=g.attributes.position.array,nA=g.attributes.normal,nn=nA.array
 for(let i=0;i<a.length;i+=9){
  const ux=a[i+3]-a[i],uy=a[i+4]-a[i+1],uz=a[i+5]-a[i+2],vx=a[i+6]-a[i],vy=a[i+7]-a[i+1],vz=a[i+8]-a[i+2]
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
  const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l
  nn[i]=nn[i+3]=nn[i+6]=nx;nn[i+1]=nn[i+4]=nn[i+7]=ny;nn[i+2]=nn[i+5]=nn[i+8]=nz
 }
 nA.needsUpdate=true
}

// ---------- dispatch ----------
function r3hModel(heroIndex,opts){
 opts=opts||{}
 const hi=Math.max(0,Math.min(r3hTop(),heroIndex|0))
 if(!opts.dark&&r3ClipReady(hi)&&!r3hArtBad[hi]){
  try{
   const model=r3hAdopt(r3ClipModel(hi,opts),hi,opts,true)
   model.userData.poseSelf(0,'idle',0)
   if(!r3hBroken(model))return model
   model.dispose()
  }catch(error){r3hArtFail(hi,error)}
 }else if(!opts.dark)r3ClipRequest(hi)
 const art=typeof r3Art!=='undefined'&&r3Art&&r3Art.heroes?r3Art.heroes[hi]:null
 if(typeof art==='function'&&!r3hArtBad[hi]){
  let m=null
  try{
   m=art(Object.assign({},opts,{lod:opts.lod||(opts.dark?'lo':opts.game?'run':'hi')}))
   if(!m||!m.isObject3D)throw new Error('r3Art.heroes['+hi+'] did not return a THREE.Object3D')
   r3hAdopt(m,hi,opts,true)
   m.userData.poseSelf(0,m.userData.mode||'idle',0)   // validate: a builder that cannot pose falls back now
   if(r3hBroken(m))throw new Error('r3Art.heroes['+hi+'] cannot pose')
   return m
  }catch(err){
   r3hArtFail(hi,err)
   try{if(m&&m.isObject3D){if(m.userData&&typeof m.userData.dispose==='function')m.userData.dispose();else r3Dispose(m)}}catch(e2){}
  }
 }
 return r3hAdopt(r3hModelLow(hi,opts),hi,opts,false)
}
function r3hArtFail(hi,err){
 if(!r3hArtBad[hi])console.error('r3heroes: r3Art.heroes['+hi+'] failed; using the built-in hero model',err)
 r3hArtBad[hi]=true
}
// Fills in every contract hook a model lacks (so the lobby, r3bosses and this layer can call them blindly),
// mirrors flash/fade/dispose onto the group, and registers the model for auto-posing.
function r3hAdopt(root,hi,opts,isArt){
 const ud=root.userData||(root.userData={}),noop=()=>{}
 const rec={ext:-9,wx:null,wz:0,spd:0,self:noop,fails:0,broken:false}
 // art hooks never throw into the caller (r3bosses poses the rival inside its own frame): the first error is
 // logged, the model freezes (rec.broken) and later r3hModel calls for this hero use the built-in model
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
 ud.hero=hi;ud.dark=!!opts.dark;ud.r3hArt=!!isArt
 r3hAuto.set(root,rec)
 return root
}
function r3hBroken(m){const r=r3hAuto.get(m);return !!(r&&r.broken)}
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

// ---------- the built-in model (fallback) ----------
function r3hModelLow(heroIndex,opts){
 opts=opts||{}
 const hi=Math.max(0,Math.min(r3hTop(),heroIndex|0)),L=r3hLooks[hi]||r3hLooks[0],dark=!!opts.dark
 const col=h=>dark?r3hDarken(h):h
 const glow=dark?'#ff3b30':((typeof heroes!=='undefined'&&heroes[hi]&&heroes[hi].color)||L.glow)
 const accent=dark?'#c0281f':L.accent
 const root=new THREE.Group();root.name='r3hHero'+hi
 const mats=[],geos=[]
 const inkMat=new THREE.MeshBasicMaterial({color:dark?'#07080b':r3hInk,side:THREE.BackSide})
 const ribInk=new THREE.MeshBasicMaterial({color:dark?'#07080b':r3hInk,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:6})
 const toon=o=>{
  const m=new THREE.MeshToonMaterial(Object.assign({gradientMap:r3Ramp()},o))
  m.userData.e0=m.emissive.clone()
  mats.push(m);return m
 }
 const vcMat=toon({vertexColors:true})
 const skirtMat=toon({color:new THREE.Color(col(L.robe)),side:THREE.DoubleSide})
 const ribMat=toon({color:new THREE.Color(accent),side:THREE.DoubleSide,emissive:new THREE.Color(dark?'#ff3b30':'#000000'),emissiveIntensity:dark?.35:1})
 const hairMat=toon({color:new THREE.Color(dark?'#0b0d10':'#1a1c22'),side:THREE.DoubleSide})
 const sashMat=hi===1?toon({color:new THREE.Color(col(L.accent)),side:THREE.DoubleSide}):null
 const bladeMat=toon({color:new THREE.Color(hi===3?'#e6e3f2':r3hSteel),emissive:new THREE.Color(glow).multiplyScalar(dark?.75:.6)})
 mats.push(inkMat,ribInk)
 const shadowOn=()=>!!(typeof r3Gfx!=='undefined'&&r3Gfx.shadows&&r3Gfx.quality!=='low')
 // mesh + hull from baked parts
 const rimMat=opts.rim?new THREE.MeshBasicMaterial({color:new THREE.Color('#e7f0df'),side:THREE.BackSide}):null
 if(rimMat)mats.push(rimMat)
 const rigid=(parent,parts,rim)=>{
  const {geo,hull,rim:rg}=r3hBake(parts,rim&&rimMat?1.25:0)
  geos.push(geo)
  const m=new THREE.Mesh(geo,vcMat)
  m.castShadow=shadowOn()
  parent.add(m)
  if(hull){geos.push(hull);const h=new THREE.Mesh(hull,inkMat);parent.add(h)}
  if(rg){geos.push(rg);const r=new THREE.Mesh(rg,rimMat);parent.add(r)}
  return m
 }
 const ink=dark?'#07080b':r3hInk,robe=col(L.robe),light=col(L.light),skin=col(r3hSkin),gold=col(r3hGold),pant=dark?'#0d0f13':r3hInk
 const T=1.35   // outline thickness (≈2% of height)

 // hierarchy: root > hips (bob) > body (lean) > {head, armR, armL}; legs + skirt hang from hips.
 const hips=new THREE.Group();hips.position.y=27;root.add(hips)
 const body=new THREE.Group();hips.add(body)
 const head=new THREE.Group();head.position.y=21;body.add(head)
 const armR=new THREE.Group();armR.position.set(-9.2,18,0);body.add(armR)
 const armL=new THREE.Group();armL.position.set(9.2,18,0);body.add(armL)
 const handR=new THREE.Group();handR.position.y=-18.5;armR.add(handR)
 const handL=new THREE.Group();handL.position.y=-18.5;armL.add(handL)
 const legR=new THREE.Group();legR.position.set(-4,0,0);hips.add(legR)
 const legL=new THREE.Group();legL.position.set(4,0,0);hips.add(legL)

 // legs: trousers + boots (mostly under the robe; seen in the run cycle)
 const shinR=new THREE.Group(),shinL=new THREE.Group()
 shinR.position.y=shinL.position.y=-12;legR.add(shinR);legL.add(shinL)
 for(const lg of [legR,legL])rigid(lg,[{g:r3hCyl(3,2.6,12.6,6),c:pant,y:-6,ink:T*.6}])
 for(const sh of [shinR,shinL])rigid(sh,[
  {g:r3hCyl(2.6,2.3,11.4,6),c:pant,y:-5.5,ink:T*.6},
  {g:r3hBox(5.4,3.6,9.5),c:col('#1d1a1a'),y:-12.8,z:1.8,ink:T*.5}])

 // torso: tapered robe top, shoulders, cross collar, belt/sash + buckle
 const belt=hi===1?col(L.accent):ink
 const torso=[
  {g:r3hCyl(9.4,7,19,8),c:robe,y:9.5,sz:.82,ink:T},
  {g:r3hIco(4.8,0),c:light,x:-8.6,y:16.6,ink:T*.8},
  {g:r3hIco(4.8,0),c:light,x:8.6,y:16.6,ink:T*.8},
  {g:r3hBox(3.2,15,1.4),c:light,x:-1.8,y:11,z:6.6,rz:-.42,ink:0},
  {g:r3hBox(3.2,15,1.4),c:light,x:2,y:10.4,z:6.5,rz:.42,ink:0},
  {g:r3hCyl(7.7,7.5,3.6,8),c:belt,y:1.6,sz:.86,ink:T*.6},
  {g:r3hBox(3.6,3.2,1.6),c:gold,y:1.6,z:6.6,ink:0},
  {g:r3hCyl(2.8,3.2,3,6),c:skin,y:20,ink:0}
 ]
 torso.push(...[-1,1].map(sd=>({g:r3hBox(2.6,17,1.2),c:light,x:sd*5.6,y:9.5,z:5.4,ry:sd*.5,ink:0})))
 if(hi===2)torso.push({g:r3hCyl(8.2,8.2,1.6,10),c:col('#5a2a1a'),y:14,sz:.84,rz:.55,ink:0}) // prayer-bead sash
 rigid(body,torso,true)

 // skirt: open cone with a jagged hem, deformed every pose (sway, trail, flutter)
 const skH=23,skirtSrc=r3hCyl(7.6,16.5,skH,12,3,true),skirtGeo=skirtSrc.toNonIndexed()
 skirtSrc.dispose()
 geos.push(skirtGeo)
 const sp=skirtGeo.attributes.position,sBase=new Float32Array(sp.array),sW=new Float32Array(sp.count),sA=new Float32Array(sp.count)
 for(let j=0;j<sp.count;j++){
  const x=sBase[j*3],y=sBase[j*3+1],z=sBase[j*3+2]
  const k=(skH/2-y)/skH,a=Math.atan2(x,z)
  sA[j]=a;sW[j]=Math.pow(k,1.5)
  if(k>.99){
   // jagged hem: every other vertex is a point, the back points longest (2-3 tails trailing behind)
   const seg=Math.round((a+Math.PI)/(Math.PI*2)*12)
   const back=Math.max(0,-Math.cos(a))
   if(seg%2){sBase[j*3+1]+=3.2;sBase[j*3]*=.93;sBase[j*3+2]*=.93}
   else{sBase[j*3+1]-=back*3.5;sBase[j*3]*=1+back*.12;sBase[j*3+2]*=1+back*.18}
  }
 }
 sp.array.set(sBase)
 const skirt=new THREE.Mesh(skirtGeo,skirtMat)
 skirt.position.y=-skH/2+1;skirt.frustumCulled=false;skirt.castShadow=shadowOn()
 const skirtInk=new THREE.Mesh(skirtGeo,inkMat);skirtInk.scale.set(1.08,1.03,1.08);skirtInk.frustumCulled=false
 skirt.add(skirtInk)
 // pale rim (in-run hero only): its own copy of the skirt, widened towards the hem only (no ring at the waist)
 let rimGeo=null,rimArr=null
 if(rimMat){
  rimGeo=skirtGeo.clone();rimArr=rimGeo.attributes.position.array;geos.push(rimGeo)
  const sr=new THREE.Mesh(rimGeo,rimMat);sr.frustumCulled=false;skirt.add(sr)
 }
 hips.add(skirt)
 // front panel of the outer robe (lighter value) rides on top of the skirt
 const panelGeo=new THREE.PlaneGeometry(7,skH*.9,1,3);geos.push(panelGeo)
 const panelMat=toon({color:new THREE.Color(light),side:THREE.DoubleSide})
 const panel=new THREE.Mesh(panelGeo,panelMat);panel.position.set(0,-skH*.45+.5,10.6);panel.rotation.x=-.36
 hips.add(panel)

 // arms: wide wuxia sleeves with dark cuffs and hands
 for(const [arm,s] of [[armR,-1],[armL,1]])rigid(arm,[
  {g:r3hCyl(3.2,5,12,7),c:light,y:-6,ink:T*.8},
  {g:r3hCyl(3.6,3.4,6.5,7),c:ink,y:-14.6,ink:T*.5},
  {g:r3hIco(2.8,0),c:skin,y:-18.8,ink:T*.5}],true)

 // head: face, hair cap, per-hero headgear
 const hp=[
  {g:r3hIco(7,1),c:skin,y:7,sy:1.08,ink:T},
  {g:r3hCyl(7.25,6.4,4.2,9),c:hi===3?col('#3a2d4f'):hi===1?col('#4a1e2e'):ink,y:3.6,z:.5,ink:0}
 ]
 // eye line: only the rival's red eyes (in-run a face is noise from this camera; the lobby keeps a brow line)
 if(dark||!opts.game)hp.push({g:r3hBox(8.6,.9,1.2),c:dark?'#ff4a3a':ink,y:8.4,z:6.2,ink:0})
 const hair=col('#1a1c22')
 let tail=null,tail2=null
 if(L.head==='topknot'){
  hp.push({g:r3hIco(7.8,1),c:hair,y:8.6,z:-1.6,sy:1.06,ink:T},
   {g:r3hBox(11,2.6,3),c:hair,y:12.2,z:4.4,rx:.35,ink:0},
   {g:r3hIco(4.2,1),c:hair,y:16.4,z:-1.2,ink:T*.7},
   {g:r3hCyl(.75,.75,15,5),c:col('#bd935d'),y:16.2,z:-1.2,rz:Math.PI/2,ry:.35,ink:.5})
 }else if(L.head==='bun'){
  hp.push({g:r3hIco(7.8,1),c:hair,y:8.6,z:-1.6,sy:1.06,ink:T},
   {g:r3hBox(11,2.4,3),c:hair,y:12.2,z:4.4,rx:.35,ink:0},
   {g:r3hIco(4.8,1),c:hair,y:16.4,z:-3,ink:T*.7},
   {g:r3hIco(1.9,0),c:col('#ffdaac'),x:4,y:16.4,z:-1,ink:0},
   {g:r3hCyl(.6,.6,13,5),c:col('#c39b5f'),y:17.4,z:-3,rx:Math.PI/2,rz:.6,ink:0})
 }else if(L.head==='hat'){
  // wide conical straw hat (the only hero with a hat): exaggerated, dark underside
  hp.push({g:r3hIco(7.2,1),c:col('#3a2a20'),y:8,z:-.8,sy:.96,ink:0},
   {g:r3hCone(20,14,14),c:col('#a08566'),y:20.4,rx:-.17,z:-1.6,ink:T},
   {g:r3hCyl(20.2,20.6,1.4,14),c:col('#72604a'),y:13.6,rx:-.17,z:-2.7,ink:0},
   {g:r3hCyl(9.5,9.5,1.2,12),c:col('#6b3a1f'),y:16.5,rx:-.17,z:-1.7,ink:0})
 }else{
  // hood + mask over the lower face
  hp.push({g:r3hIco(8.4,1),c:col('#2b2340'),y:8.6,z:-1.8,sy:1.08,ink:T},
   {g:r3hCone(3,7,6),c:col('#2b2340'),y:17.6,z:-3.2,rx:-.5,ink:T*.5})
 }
 rigid(head,hp,false)   // no pale rim on the head: from the run camera it read as a helmet

 // cloth ribbons
 const ribbons=[]
 if(L.head==='topknot'){
  tail=r3hRibbon(4,4,1.8,hairMat,ribInk,head,0,13,-6.5);ribbons.push(tail)
 }else if(L.head==='bun'){
  tail=r3hRibbon(5,7,4,hairMat,ribInk,head,0,10,-7);ribbons.push(tail)
  tail2=r3hRibbon(4,2.6,2,ribMat,ribInk,head,1.5,16,-7);ribbons.push(tail2)
 }else if(L.head==='hood'){
  tail=r3hRibbon(3,3,1.6,hairMat,ribInk,head,0,11,-8.5);ribbons.push(tail)
 }
 // the scarf (Mei Lan: a long sash pair from the waist instead)
 let scarf=null,scarf2=null
 if(hi===1){
  scarf=r3hRibbon(5,4.5,2.6,sashMat,ribInk,hips,-3,1.5,-6);scarf2=r3hRibbon(4,4,2.2,sashMat,ribInk,hips,3,1.5,-6)
 }else{
  scarf=r3hRibbon(hi===2?5:6,hi===2?5:7.5,hi===2?3.5:3.6,ribMat,ribInk,body,-1.5,18.5,-6.5)
  if(hi!==2)scarf2=r3hRibbon(4,6,2.8,ribMat,ribInk,body,2.5,18.5,-6)
 }
 for(const r of [scarf,scarf2])if(r)ribbons.push(r)
 for(const r of ribbons){geos.push(r.geo,r.igeo)}

 // weapons (exaggerated: identity from above)
 const wR=new THREE.Group(),wL=new THREE.Group()
 let fanG=null
 handR.add(wR);handL.add(wL)
 const glowPart=(parent,g,x,y,z,rx,rz)=>{
  geos.push(g)
  const m=new THREE.Mesh(g,bladeMat);m.position.set(x||0,y||0,z||0);m.rotation.set(rx||0,0,rz||0)
  m.castShadow=shadowOn()
  const h=new THREE.Mesh(g,inkMat);h.scale.set(1.5,1.03,1.9);m.add(h)
  parent.add(m);return m
 }
 if(L.weapon==='sword'){
  // straight jian, 60 long, pale steel with a jade rim glow
  rigid(wR,[{g:r3hCyl(1.1,1.1,8,6),c:r3hGrip,y:0,ink:.6},{g:r3hBox(9,1.6,2.6),c:r3hGuard,y:4.6,ink:.6},
   {g:r3hIco(1.5,0),c:r3hGuard,y:-4.6,ink:0}])
  const bg=r3hBox(2.6,58,.8);bg.translate(0,29+5.4,0)
  const tip=r3hCone(1.6,4.5,4);tip.translate(0,58+5.4+2.2,0);tip.rotateY(Math.PI/4)
  glowPart(wR,bg);glowPart(wR,tip)
 }else if(L.weapon==='fan'){
  // open folding fan: 120 deg semicircle disc, red leaf, cream ribs and rim
  const fr=36,leaf=new THREE.CircleGeometry(fr-3,12,Math.PI/2-1.05,2.1),rim=new THREE.RingGeometry(fr-3,fr,12,1,Math.PI/2-1.05,2.1)
  const back=new THREE.CircleGeometry(fr+1.5,12,Math.PI/2-1.11,2.22)
  geos.push(leaf,rim,back)
  const fan=new THREE.Group();wR.add(fan)
  const fm=toon({color:new THREE.Color(col('#a63445')),side:THREE.DoubleSide,emissive:new THREE.Color(glow).multiplyScalar(dark?.4:.12)})
  const rm=toon({color:new THREE.Color(col('#ffdaac')),side:THREE.DoubleSide,emissive:new THREE.Color(glow).multiplyScalar(dark?.4:.3)})
  // ink edge: a slightly larger sector in the same plane, pushed back in depth so it only shows at the border
  const leafM=new THREE.Mesh(leaf,fm),rimM=new THREE.Mesh(rim,rm),backM=new THREE.Mesh(back,ribInk)
  leafM.castShadow=shadowOn()
  fan.add(backM,leafM,rimM)
  const ribs=[]
  for(let j=0;j<8;j++){const a=Math.PI/2-1.05+2.1*(j+.5)/8;ribs.push({g:r3hBox(.9,fr-4,.9),c:col('#ffdaac'),x:Math.cos(a)*(fr-4)/2,y:Math.sin(a)*(fr-4)/2,z:0,rz:a-Math.PI/2,ink:0})}
  ribs.push({g:r3hCyl(1.6,1.6,1.4,6),c:r3hGuard,rx:Math.PI/2,ink:.5})
  rigid(fan,ribs)
  fanG=fan
 }else if(L.weapon==='staff'){
  // long staff (110): gold core, wooden grips, bright caps
  rigid(wR,[{g:r3hCyl(2.1,2.1,104,7),c:col('#d9a548'),y:8,ink:T*.8},
   {g:r3hCyl(2.5,2.5,16,7),c:col('#673724'),y:0,ink:0},
   {g:r3hCyl(2.5,2.5,10,7),c:col('#673724'),y:38,ink:0}])
  const c1=r3hCyl(3,3,7,7);c1.translate(0,8+52+1,0)
  const c2=r3hCyl(3,3,7,7);c2.translate(0,8-52-1,0)
  glowPart(wR,c1);glowPart(wR,c2)
 }else{
  // twin daggers: right forward, left reversed along the forearm
  for(const w of [wR,wL]){
   rigid(w,[{g:r3hCyl(1,1,6,6),c:r3hGrip,ink:.5},{g:r3hBox(6.5,1.4,2.2),c:r3hGuard,y:3.4,ink:.5}])
   const bg=r3hCone(2.3,20,4);bg.rotateY(Math.PI/4);bg.scale(1,1,.35);bg.translate(0,14,0)
   glowPart(w,bg)
  }
 }

 // ---------- pose ----------
 const S={run:0,dash:0,phase:0,over:0,overMode:0,atk:0,atkOn:0,yaw:null,lag:0,wx:null,wz:0,spd:0,flash:0,shim:0,
  fxF:-1,fxS:-1,fade:1,tick:-9,ext:-9,shotT:0,shotDur:.3,shotN:0,st:opts.game||dark?0:1,scarfK:dark?1:opts.game?1.35:1.6}
 const W=L.weapon
 const appr=(a,b,r,dt)=>a+(b-a)*(1-Math.exp(-r*dt))
 function pose(t,mode,dt){
  dt=Math.max(0,Math.min(.1,dt||0))
  if(!(t>=0||t<0))t=0
  S.tick=r3hTick
  // world motion of the figure: turning lag for cloth
  const me=root.matrixWorld.elements,yaw=Math.atan2(me[8],me[10])
  if(S.yaw===null)S.yaw=yaw
  if(dt>0){
   let dy=yaw-S.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy))
   S.lag=appr(S.lag,Math.max(-1.2,Math.min(1.2,dy/dt*.22)),6,dt)
  }
  S.yaw=yaw
  const runT=mode==='run'||mode==='dash'?1:0,dashT=mode==='dash'?1:0,overT=mode==='victory'||mode==='defeat'?1:0
  if(overT)S.overMode=mode==='victory'?1:-1
  S.run=appr(S.run,runT,9,dt);S.dash=appr(S.dash,dashT,dashT?22:7,dt);S.over=appr(S.over,overT,3.2,dt)
  S.atkOn=appr(S.atkOn,mode==='attack'?1:0,14,dt)
  S.st=appr(S.st,mode==='stance'?1:0,5,dt)
  const stn=S.st
  if(mode==='attack')S.atk+=dt;else S.atk=0
  if(S.shotT>0)S.shotT=Math.max(0,S.shotT-dt)
  S.phase+=dt*Math.PI*2*(2.7+S.dash*1.5)*S.run
  const run=S.run,dsh=S.dash,ov=S.over,vic=S.overMode>0?ov:0,def=S.overMode<0?ov:0,crouch=hi===3?1:0
  const sP=Math.sin(S.phase),cP=Math.cos(S.phase)
  const breath=Math.sin(t*Math.PI)*.75
  // hips bob / lean
  hips.position.y=27+breath*(1-run)+Math.abs(cP)*2.2*run-dsh*3-crouch*2.2-def*12-stn*6.5
  const lean=run*(.22+crouch*.08)+dsh*.42+crouch*.1*(1-run)-vic*.08+def*.5+stn*.2
  body.rotation.x=lean
  body.rotation.y=sP*.12*run*(1-dsh)
  body.rotation.z=S.lag*-.12
  head.rotation.x=-lean*.55+def*.35+Math.sin(t*.7)*.03-stn*.1
  head.rotation.y=Math.sin(t*.45)*.18*(1-run)*(1-ov)*(1-stn)
  // legs
  const stride=.78*run*(1-dsh)
  legR.rotation.x=-sP*stride-dsh*.5+def*-1.3-stn*1.05
  legL.rotation.x=sP*stride+dsh*.7+def*.15+stn*.55
  const kr=1-dsh
  shinR.rotation.x=run*(.2+.8*Math.max(0,cP))*kr*(1-stn)+dsh*.6+def*1.3+stn*1.05
  shinL.rotation.x=run*(.2+.8*Math.max(0,-cP))*kr*(1-stn)+dsh*.9+def*1.4+stn*.05
  legR.rotation.z=stn*-.12;legL.rotation.z=stn*.1
  legR.position.z=def*2;legL.position.z=-def*1
  // arms + weapon by weapon type (base pose, then run/dash/attack/victory/defeat blends)
  let rX=-.3,rZ=-.18,lX=sP*.55*run,lZ=.16,wX=0,wY=0,wZ=0,lwX=0
  if(W==='sword'){
   rX=-.42+run*.87;rZ=-.2-run*.3;wX=2.0+run*2.06;lX=-.2*(1-run)+sP*.5*run;lZ=.2+run*.15
  }else if(W==='fan'){
   rX=-.95+run*.35;rZ=-.32;wX=-.1;wY=-.25;wZ=.4;lX=-.25+sP*.45*run;lZ=.24
  }else if(W==='staff'){
   rX=-.75+run*.15;rZ=.08;wX=1.25;wY=0;wZ=1.05;lX=-.85+run*.1;lZ=-.42
  }else{
   rX=-.62+run*.2;rZ=-.62;wX=1.55;lX=-.2+run*.35;lZ=.62;lwX=-1.55
  }
  // stance (lobby showcase): wide lunge, weapon arm extended, off-hand back
  if(stn>.001){
   const k=stn,mx=(a,b)=>a+(b-a)*k
   if(W==='sword'){rX=mx(rX,-1.75);rZ=mx(rZ,-.3);wX=mx(wX,.55);lX=mx(lX,.95);lZ=mx(lZ,.55)}
   else if(W==='fan'){rX=mx(rX,-1.5);rZ=mx(rZ,-.3);wX=mx(wX,2.36);wY=mx(wY,1.57);wZ=mx(wZ,0);lX=mx(lX,.85);lZ=mx(lZ,.6)}
   else if(W==='staff'){rX=mx(rX,-1.45);rZ=mx(rZ,.15);wX=mx(wX,1.35);wZ=mx(wZ,.55);lX=mx(lX,-1.05);lZ=mx(lZ,-.55)}
   else{rX=mx(rX,-1.35);rZ=mx(rZ,-.95);wX=mx(wX,1.35);lX=mx(lX,.75);lZ=mx(lZ,1.05);lwX=mx(lwX,-1.55)}
  }
  // dash: arms swept back, weapon trailing
  rX=rX*(1-dsh)+.85*dsh;lX=lX*(1-dsh)+.95*dsh;rZ=rZ*(1-dsh)-.35*dsh;lZ=lZ*(1-dsh)+.35*dsh
  // attack: a strike cycle (anticipation, fast strike, follow-through)
  const per=W==='staff'?.7:W==='daggers'?.36:.55
  let k=-1,a=0
  if(S.atkOn>.01){k=(S.atk%per)/per;a=S.atkOn}
  else if(S.shotT>0){k=1-S.shotT/S.shotDur;a=(k<.12?k/.12:k>.7?(1-k)/.3:1)*(1-ov)}
  if(k>=0&&a>0){
   const sw=k<.25?-k/.25*.6:k<.42?-.6+(k-.25)/.17*2.2:1.6-(k-.42)/.58*1.6
   if(W==='sword'){rX+=(-1.5+sw*.2-rX)*a;rZ+=(-.4+sw*.9-rZ)*a;wX+=(1.7-wX)*a}
   else if(W==='fan'){rX+=(-1.2-rX)*a;rZ+=(-.4+sw*.7-rZ)*a;wZ+=sw*.6*a}
   else if(W==='staff'){wY+=sw*2.2*a;rX+=(-1.1-rX)*a}
   else{const alt=S.atkOn>.01?Math.floor(S.atk/per)%2:S.shotN%2;if(alt)rX+=(-1.5-sw*.4-rX)*a;else lX+=(-1.4-sw*.4-lX)*a}
  }
  // victory: weapon raised high; defeat: kneeling, arms hanging
  if(vic>0){
   const ar=W==='staff'?-2.7:-2.85
   rX+=(ar-rX)*vic;rZ+=(-.15-rZ)*vic;lX+=(.05-lX)*vic;lZ+=(.3-lZ)*vic
   if(W==='sword')wX+=(.05-wX)*vic
   if(W==='staff'){wZ+=(1.5708-wZ)*vic;wX+=(1.5708-wX)*vic}
   if(W==='daggers'){lX+=(-2.6-lX)*vic;lZ+=(.2-lZ)*vic;lwX+=(.1-lwX)*vic;wX+=(.1-wX)*vic}
  }
  if(def>0){rX+=(-.15-rX)*def;rZ+=(-.1-rZ)*def;lX+=(.1-lX)*def;lZ+=(.12-lZ)*def;if(W==='sword')wX+=(2.9-wX)*def}
  armR.rotation.set(rX,0,rZ);armL.rotation.set(lX,0,lZ)
  wR.rotation.set(wX,wY,wZ);wL.rotation.set(lwX,0,0)
  if(fanG){fanG.rotation.z=Math.sin(t*2.1)*.06*(1-run);fanG.scale.setScalar(1-.38*stn)}
  // skirt: sway, trail behind movement, hem flutter, kick from the legs
  const trail=Math.min(1,run*.75+dsh*.6+stn*.78),flut=.7+trail*1.7+def*.5
  const sa=sp.array
  for(let j=0;j<sp.count;j++){
   const w=sW[j]
   if(w<=0.001)continue
   const a=sA[j],bx=sBase[j*3],by=sBase[j*3+1],bz=sBase[j*3+2]
   const wave=Math.sin(t*6.3+a*3+S.phase*.5)*flut*w
   const rr=1+wave*.06+(Math.cos(a)>0?Math.max(0,Math.cos(a))*Math.abs(sP)*run*.12*w:0)+def*.35*w
   const fr=Math.max(0,Math.cos(a)),bk=Math.max(0,-Math.cos(a))
   const X=bx*rr+S.lag*7*w,Y=by+trail*w*w*(5+bk*4)+stn*w*w*bk*3,Z=bz*rr-trail*w*13+stn*w*(fr*7-bk*9)
   sa[j*3]=X;sa[j*3+1]=Y;sa[j*3+2]=Z
   if(rimArr){const k2=1+1.5*w/(Math.hypot(bx,bz)||1);rimArr[j*3]=X*k2;rimArr[j*3+1]=Y-1.2*w*w;rimArr[j*3+2]=Z*k2+(Z<0?0:0)}
  }
  sp.needsUpdate=true
  if(rimGeo)rimGeo.attributes.position.needsUpdate=true
  r3hFlat(skirtGeo)
  skirt.rotation.x=-lean*.35+trail*.05
  panel.rotation.x=-.36-trail*.55-lean*.2+Math.sin(t*6+1)*.05*flut
  // ribbons: hang + wind when still, stream back when running
  const wind=.38+Math.sin(t*1.3)*.08,stream=Math.min(1.6,Math.PI/2*(trail*.95+dsh*.1)),floor=-hips.position.y+1.2
  const pitch=wind*(1-trail)+stream+.1*trail+vic*.5
  if(scarf){
   if(hi===1){
    r3hLay(scarf,9*S.scarfK,pitch*.92,.2,S.lag*-1.4+.25,.16+trail*.1,0,t,floor)
    if(scarf2)r3hLay(scarf2,9*S.scarfK,pitch*.85,.25,S.lag*-1.4-.25,.16+trail*.1,1.7,t,floor)
   }else{
    r3hLay(scarf,(hi===2?7:10.5)*S.scarfK,pitch+(1-trail)*.2,.3*trail,S.lag*-1.5+.12,.13+trail*.12,0,t,floor-18)
    if(scarf2)r3hLay(scarf2,10*S.scarfK,pitch*.95+(1-trail)*.15,.2*trail,S.lag*-1.5-.25,.15+trail*.12,2.1,t,floor-18)
   }
  }
  const hFloor=floor-21-18
  if(tail)r3hLay(tail,L.head==='bun'?7:hi===3?4:6,(L.head==='bun'?.28:.3)*(1-trail)+trail*(hi===0?.95:1.3)+.15,.15,S.lag*-1.2,.08+trail*.08,.6,t,hFloor)
  if(tail2)r3hLay(tail2,7,.6*(1-trail)+trail*1.45,.2,S.lag*-1.2+.3,.14+trail*.1,2.4,t,hFloor)
  // weapon glow breathes slightly
  const gk=1+Math.sin(t*3)*.12+S.atkOn*.6+(S.shotT>0?.5:0)+vic*.5
  bladeMat.emissive.copy(bladeMat.userData.e0).multiplyScalar(gk)
  bladeMat.userData.gk=gk
  applyFx()
 }
 const fxCol=new THREE.Color(dark?'#ffffff':'#ff5a4a'),shimCol=new THREE.Color(glow)
 function applyFx(){
  const f=S.flash*(dark?.45:.75),s=S.shim
  for(const m of mats){
   if(!m.emissive)continue
   const e0=m.userData.e0,gk=m===bladeMat?(m.userData.gk||1):1
   m.emissive.setRGB(e0.r*gk+fxCol.r*f+shimCol.r*s*.28,e0.g*gk+fxCol.g*f+shimCol.g*s*.28,e0.b*gk+fxCol.b*f+shimCol.b*s*.28)
  }
 }
 function fx(flash,shimmer){S.flash=Math.max(0,Math.min(1,flash||0));S.shim=Math.max(0,Math.min(1,shimmer||0));applyFx()}
 function fade(a){
  a=Math.max(0,Math.min(1,a))
  if(a===S.fade)return
  S.fade=a
  for(const m of mats){
   const tr=a<.999
   if(m.transparent!==tr){m.transparent=tr;m.needsUpdate=true}
   m.opacity=a
  }
 }
 let disposed=false
 function dispose(){
  if(disposed)return
  disposed=true
  root.parent&&root.parent.remove(root)
  for(const g of geos)g.dispose()
  for(const m of mats)m.dispose()
 }
 root.userData.pose=pose
 root.userData.poseSelf=pose
 root.userData.mode=opts.game||dark?'idle':'stance'
 root.userData.update=(dt,t)=>pose(t,root.userData.mode||'idle',dt)
 root.userData.fx=fx
 // one strike over the current pose (in-run: each time the signature weapon fires)
 root.userData.strike=(dur)=>{S.shotDur=Math.max(.12,dur||.3);S.shotT=S.shotDur;S.shotN++}
 root.userData.fade=fade
 root.userData.dispose=dispose
 root.userData.state=S
 root.userData.hero=hi
 root.userData.dark=dark
 root.userData.hand=handR
 root.userData.parts={hips,body,head,armR,armL,legR,legL,shinR,shinL,wR,wL,skirt}
 root.flash=f=>fx(f,S.shim)
 root.fade=fade
 root.dispose=dispose
 // dash afterimages: a single-material clone sharing these geometries; syncGhost copies the joint transforms
 root.userData.makeGhost=()=>r3hMakeGhost(root)
 root.userData.syncGhost=gh=>r3hSyncClone(gh)
 pose(0,root.userData.mode,0)
 return root
}
function r3hFree(m){if(m&&m.userData&&m.userData.dispose)m.userData.dispose()}

// ---------- in-run layer ----------
const r3hH={model:null,hero:-1,box:null,halo:null,haloX:null,blob:null,ward:null,wardMat:null,pop:0,wardWas:false,
 motes:[],ghosts:[],ghostT:0,lastHp:null,flashT:0,yaw:0,yawSet:false,overT:0,lastReal:0,lastStage:-1,strikeTime:0}

// Generic afterimage for any non-skinned model: a single-material copy sharing the model's geometries.
// (Object3D.clone JSON-copies userData, so every node's userData is parked while cloning.)
function r3hMakeGhost(model){
 const parked=[]
 model.traverse(o=>{parked.push(o.userData);o.userData={}})
 let g
 try{g=model.clone(true)}
 finally{let i=0;model.traverse(o=>{o.userData=parked[i++]})}
 const mat=new THREE.MeshBasicMaterial({color:new THREE.Color('#ffffff'),transparent:true,opacity:0,depthWrite:false,fog:false})
 const live=[],copy=[]
 model.traverse(o=>live.push(o));g.traverse(o=>copy.push(o))
 for(const o of copy){
  if(o.isMesh||o.isSprite||o.isPoints||o.isLine){
   o.castShadow=false
   if(o.isMesh&&o.material&&!Array.isArray(o.material)&&o.material.side===THREE.BackSide)o.visible=false
   else if(o.isMesh)o.material=mat
   else o.visible=false
  }
 }
 g.visible=false
 return {g,mat,live,copy}
}
function r3hSyncClone(gh){
 const L=gh.live,C=gh.copy
 for(let j=0;j<L.length&&j<C.length;j++){
  const a=L[j],b=C[j]
  b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.scale.copy(a.scale)
 }
}
function r3hHasSkin(model){let s=false;model.traverse(o=>{if(o.isSkinnedMesh)s=true});return s}
// One afterimage for the in-run hero: the model's own makeGhost/syncGhost when it has them (art models,
// SkinnedMesh-safe), else the generic clone; null when neither works (no afterimages, nothing breaks).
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
  if(r3hHasSkin(model))return null
  const gh=r3hMakeGhost(model)
  gh.sync=()=>r3hSyncClone(gh)
  return gh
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
// The art model of the in-run hero threw while posing: switch to the built-in model for the rest of the session.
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
 if(H.hero!==chosen||(!H.model.userData.clipHero&&!r3hArtBad[chosen]&&r3ClipReady(chosen))){r3hTear();r3hBuild()}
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
