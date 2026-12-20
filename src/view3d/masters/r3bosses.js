// Mistbound 3D bosses: the three stage bosses (e.boss) and the Rival Duelist (e.kind==='rival').
// Each boss is a small rig of merged toon meshes (vertex colours, one material per rig so a hit can flash it):
// skirt, chest, head, two arms, a signature weapon, a cloth cape, orbiting motifs and an aura in e.special.color.
// Model space: ~100 units tall, forward is +Z, the weapon arm is at +X. Everything is built once per boss spawn.
//
// ===== BOSS ART CONTRACT (r3boss0..2.js; stable, do not rename) =====
// r3Art.bosses.qing | .chiyan | .abbess = {build(rig), pose(rig,T,t)  [, update(rig,dt,t), fx(rig,flash,chill,glow),
//                                          fade(rig,a), dispose(rig)]}
// r3bMake() calls build(rig) on a fresh r3bRig() instead of r3bBuildQing/Chiyan/Abbess and pose(rig,T,t) instead of
// r3bPoseQing/...; if either is missing or throws, the built-in toon boss below is used (logged once as "r3b art").
// window.r3bNoArt=true (set before the boss spawns) forces the built-in models.
// RIG FIELDS (made by r3bRig, read-only unless noted):
//   e (the foe), color (e.special.color), tint (THREE.Color of it), height (world units), scale (=height/100),
//   seed, speed (0..1 smoothed movement), mode (0 idle/move, 1 charge wind-up, 2 lunge, 3 cast wind-up, 4 cast release),
//   k (0..1 progress inside the mode), yaw, dying (<0 alive, else seconds into the death), boss (bool),
//   hover (WRITE in build: model units the body floats above the floor; Abbess 10),
//   em [r,g,b] (WRITE: resting emissive added to rig.mat/rig.cloth), glowK (WRITE: aura/back-glow strength, 1 = full),
//   flashK (WRITE: white added at the peak of a hit flash, linear, default .17 = about 45% towards white on screen; pale figures use less),
//   pulseK (WRITE: e.special.color emissive added at full r3bGL; Chiyan .13, others .07),
//   mats[] (PUSH every material you create per rig: they are faded on death and disposed with the rig; materials in
//   mats that have .emissive get the hit flash added on top of their own resting emissive automatically).
// JOINTS (THREE.Group, model units, origin at the feet, +Z forward):
//   group (world pos) > model (uniform scale, yaw) > body (bob/hover, lean, roll) > chest (y 50; twist)
//     > head (y 35) , armR (shoulder, weapon side +X) > weapon (the hand) , armL.   fx = unscaled, un-yawed sibling of
//   model for sprites/ground effects. build() must position armR/armL/weapon, may move chest/head, and should set
//   rig.skirt (the mesh/group under body that counter-leans; an empty Group is created when it is missing).
// SHARED MATERIALS: rig.mat (toon, vertex colours), rig.cloth (same, double sided), rig.lit (unlit, vertex colours),
//   rig.ink (back-face outline shell, r3bInkW model units). You may replace rig.mat/rig.cloth with your own (keep an
//   .emissive) — push the new ones into rig.mats.
// OPTIONAL PARTS animated by r3bApply (leave the arrays empty to animate your own in update()):
//   capes[] (via r3bCape), orb[] + orbNode (qing: 7 leaf blades with userData.i -3..3 under model; chiyan: ember
//   sprites under fx; abbess: moon beads, orbNode under model is counter-rotated), wisps[] (sprites under fx with
//   userData.i), halo (abbess), eyeGlow (sprite whose scale.y pulses), veilMat (abbess, base opacity .5).
// POSE CHANNELS (indices into T, a Float32Array(16) zeroed each frame with SQ=ST=1; eased into rig.pose):
//   r3bBOB body y offset · r3bLEAN body pitch (+ = forward) · r3bROLL body roll · r3bTW chest twist · r3bHX head pitch
//   r3bARX/r3bARZ right arm pitch/spread · r3bALX/r3bALZ left arm · r3bWA weapon pitch in world terms (0 = pointing
//   forward, -1.57 = up) · r3bSQ/r3bST model squash (xz) / stretch (y), not eased · r3bSPIN extra yaw, not eased ·
//   r3bORB orbiters (0 rest, 1 gathered/forward, <0 scattered) · r3bGL glow 0..1 (aura, eyes, emissive pulse) ·
//   r3bWZ spare. r3bApply(rig,t,dt,dash) writes rig.pose to the joints; hit flash, stun stars, charge ring, dash
//   streak, blink burst, contact shadow and the death (r3bDie) are done here for every model.
// The Rival Duelist is r3hModel(heroIndex,{dark:true}) from r3heroes.js (which dispatches to r3Art.heroes[i]); the
// small built-in wanderer (r3bBuildRival) is only the fallback when that is missing or throws.

const r3bRigs=[],r3bDying=[]
let r3bGroup=null,r3bLast=0,r3bTmp=null,r3bReal=0
// Pose channels (targets are written into r3bT every frame, then eased into rig.pose).
const r3bBOB=0,r3bLEAN=1,r3bTW=2,r3bHX=3,r3bARX=4,r3bARZ=5,r3bALX=6,r3bALZ=7,r3bWA=8,r3bROLL=9,
 r3bSQ=10,r3bST=11,r3bWZ=12,r3bSPIN=13,r3bORB=14,r3bGL=15
const r3bT=new Float32Array(16)
const r3bInkW=3            // outline = 3% of the boss height
const r3bBadArt=new Set()   // art entries that threw: not used again this session
const r3bRivalColor='#ff7a6a'

// ---------- geometry kit ----------
function r3bSetup(){
 if(r3bTmp)return
 r3bTmp={m:new THREE.Matrix4(),q:new THREE.Quaternion(),e:new THREE.Euler(),v:new THREE.Vector3(),s:new THREE.Vector3(),
  c1:new THREE.Color(),c2:new THREE.Color()}
}
// Adds a transformed copy of geo to the part list L. color2 (optional) tints the bottom of the part.
function r3bAdd(L,geo,color,px=0,py=0,pz=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx,color2){
 const k=r3bTmp
 k.e.set(rx,ry,rz);k.q.setFromEuler(k.e);k.m.compose(k.v.set(px,py,pz),k.q,k.s.set(sx,sy,sz))
 const g=geo.index?geo.toNonIndexed():geo.clone()
 g.applyMatrix4(k.m)
 L.push({g,color,color2})
 return L
}
// Merges a part list into one geometry with position, normal and (linear) vertex colour.
function r3bMerge(L){
 let n=0
 for(const part of L)n+=part.g.attributes.position.count
 const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),k=r3bTmp
 let o=0
 for(const part of L){
  const a=part.g.attributes.position,b=part.g.attributes.normal,cnt=a.count
  pos.set(a.array.subarray(0,cnt*3),o*3)
  if(b)nor.set(b.array.subarray(0,cnt*3),o*3)
  k.c1.set(part.color)
  let lo=1e9,hi=-1e9
  if(part.color2){
   k.c2.set(part.color2)
   for(let i=0;i<cnt;i++){const y=a.getY(i);if(y<lo)lo=y;if(y>hi)hi=y}
  }
  for(let i=0;i<cnt;i++){
   const j=(o+i)*3
   if(part.color2){
    const f=Math.min(1,Math.max(0,(a.getY(i)-lo)/Math.max(.001,hi-lo)))
    col[j]=k.c2.r+(k.c1.r-k.c2.r)*f;col[j+1]=k.c2.g+(k.c1.g-k.c2.g)*f;col[j+2]=k.c2.b+(k.c1.b-k.c2.b)*f
   }else{col[j]=k.c1.r;col[j+1]=k.c1.g;col[j+2]=k.c1.b}
  }
  o+=cnt
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(pos,3))
 g.setAttribute('normal',new THREE.BufferAttribute(nor,3))
 g.setAttribute('color',new THREE.BufferAttribute(col,3))
 g.computeBoundingSphere()
 return g
}
function r3bLathe(arr,seg=12){
 const pts=[]
 for(let i=0;i<arr.length;i+=2)pts.push(new THREE.Vector2(Math.max(.001,arr[i]),arr[i+1]))
 return new THREE.LatheGeometry(pts,seg)
}
const r3bSph=(r,w=10,h=8)=>new THREE.SphereGeometry(r,w,h)
const r3bCyl=(rt,rb,h,seg=10,open=false)=>new THREE.CylinderGeometry(rt,rb,h,seg,1,open)
const r3bCone=(r,h,seg=8)=>new THREE.ConeGeometry(r,h,seg)
// Lit toon mesh of a part list, with an ink shell (normals pushed out in the vertex shader).
function r3bMesh(rig,L,parent,ink=true){
 const g=r3bMerge(L),m=new THREE.Mesh(g,rig.mat)
 m.castShadow=true
 if(ink){const shell=new THREE.Mesh(g,rig.ink);shell.userData.shell=true;m.add(shell)}
 parent.add(m)
 return m
}
// Unlit bright mesh (blades, eyes, glowing trims).
function r3bGlowMesh(rig,L,parent){
 const m=new THREE.Mesh(r3bMerge(L),rig.lit)
 parent.add(m)
 return m
}
function r3bMats(rig){
 rig.mat=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:r3Ramp()})
 rig.cloth=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:r3Ramp(),side:THREE.DoubleSide})
 rig.lit=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 rig.ink=new THREE.MeshBasicMaterial({color:new THREE.Color('#0b1719'),side:THREE.BackSide})
 rig.ink.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed+=normalize(normal)*'+r3bInkW.toFixed(2)+';')}
 rig.ink.customProgramCacheKey=()=>'r3bInk'
 rig.mats=[rig.mat,rig.cloth,rig.lit,rig.ink]
}
// A cloth strip hanging from the back of the chest; its vertices are waved every frame.
function r3bCape(rig,parent,o){
 const cols=o.cols||4,rows=o.rows||7,n=(cols+1)*(rows+1)
 const g=new THREE.BufferGeometry(),pos=new Float32Array(n*3),col=new Float32Array(n*3),idx=[]
 const a=new THREE.Color(o.top),b=new THREE.Color(o.bottom),hem=new THREE.Color(o.hem||o.bottom)
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const v=j/rows,q=(j*(cols+1)+i)*3,f=v*v
  const cc=j===rows?hem:a
  col[q]=j===rows?hem.r:a.r+(b.r-a.r)*f;col[q+1]=j===rows?cc.g:a.g+(b.g-a.g)*f;col[q+2]=j===rows?cc.b:a.b+(b.b-a.b)*f
 }
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const p0=j*(cols+1)+i,p1=p0+1,p2=p0+cols+1,p3=p2+1
  idx.push(p0,p2,p1,p1,p2,p3)
 }
 g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage))
 g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage))
 g.setAttribute('color',new THREE.BufferAttribute(col,3))
 g.setIndex(idx)
 const m=new THREE.Mesh(g,rig.cloth)
 m.castShadow=true;m.frustumCulled=false
 parent.add(m)
 const cp=Object.assign({mesh:m,cols,rows,swing:.2,jag:0,x:0,dir:1,sw:1,amp:1},o)
 rig.capes.push(cp)
 r3bWaveCape(rig,cp,0,0)
 return cp
}
function r3bWaveCape(rig,cp,t,speed){
 const pos=cp.mesh.geometry.attributes.position,arr=pos.array,cols=cp.cols,rows=cp.rows
 const amp=(1.6+speed*3.2)*cp.amp,sw=cp.swing,w1=3.2+speed*5,dir=cp.dir
 for(let j=0;j<=rows;j++){
  const v=j/rows,ang=sw*(.35+.65*v),cy=Math.cos(ang),sy=Math.sin(ang),wd=cp.wTop+(cp.wBot-cp.wTop)*v
  for(let i=0;i<=cols;i++){
   const u=i/cols-.5,q=(j*(cols+1)+i)*3
   const wave=Math.sin(t*w1-v*4.6+u*2.6+rig.seed)*amp*v+Math.sin(t*1.7+u*5+rig.seed*2)*1.2*v
   const jag=j===rows&&cp.jag?(i%2?cp.jag:-cp.jag*.4):0
   arr[q]=cp.x+u*wd*(1+.12*Math.sin(t*2.1+v*3+rig.seed))+Math.sin(t*2.3+v*3)*1.4*v
   arr[q+1]=cp.y-(cp.len+jag)*v*cy+Math.abs(u)*v*3*sy
   arr[q+2]=cp.z+dir*(-cp.len*v*sy-wave-v*cp.belly*(1-4*u*u))
  }
 }
 pos.needsUpdate=true
 cp.mesh.geometry.computeVertexNormals()
}

// ---------- rig skeleton ----------
// rig.group (world position) > rig.model (scale, yaw) > body > [skirt, chest > [head, armR > weapon, armL, cape]]
// rig.fx (unscaled, no yaw): ground aura, charge ring, back glow, death motes, dash streak, blob shadow.
function r3bRig(e,color,height){
 r3bSetup()
 const rig={e,color,height,scale:height/100,seed:(e.seed||Math.random())*6.283,pose:new Float32Array(16),
  yaw:0,px:e.x,py:e.y,speed:0,mode:0,k:0,rel:0,wasWind:false,appear:.45,flash:0,streak:0,sdx:0,sdy:1,
  dying:-1,dieLen:1.7,orb:[],capes:[],wisps:[],kind:'',hover:0,stars:null,
  flashT:0,flashCd:0,hitPrev:0,em:[0,0,0],glowK:1,flashK:.14,pulseK:.07,art:null,artPose:null}
 r3bMats(rig)
 rig.tint=new THREE.Color(color)
 rig.group=new THREE.Group()
 rig.model=new THREE.Group();rig.model.scale.setScalar(rig.scale)
 rig.body=new THREE.Group()
 rig.chest=new THREE.Group();rig.chest.position.y=50
 rig.head=new THREE.Group();rig.head.position.y=35;rig.head.scale.setScalar(1.14)
 rig.armR=new THREE.Group();rig.armL=new THREE.Group()
 rig.weapon=new THREE.Group()
 rig.armR.add(rig.weapon)
 rig.chest.add(rig.head,rig.armR,rig.armL)
 rig.body.add(rig.chest)
 rig.model.add(rig.body)
 rig.fx=new THREE.Group()
 rig.group.add(rig.model,rig.fx)
 rig.pose[r3bSQ]=rig.pose[r3bST]=1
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
function r3bEyes(rig,color,y,z,gap,size=1.5){
 const L=[]
 r3bAdd(L,r3bSph(size,6,5),color,gap,y,z,0,0,0,1.25,.7,.6)
 r3bAdd(L,r3bSph(size,6,5),color,-gap,y,z,0,0,0,1.25,.7,.6)
 r3bGlowMesh(rig,L,rig.head)
 const s=new THREE.Sprite(r3Glow(color,.8));s.scale.set(gap*5.5,size*4.6,1);s.position.set(0,y,z+1.5)
 rig.head.add(s);rig.eyeGlow=s
}

// ---------- Summit Master Qing: pale jade robes, white beard, jian, a wing of leaf blades ----------
function r3bBuildQing(rig){
 rig.kind='qing'
 const robe='#c2ccc0',shade='#87998f',trim='#9fb5a6',dark='#5f7f70',skin='#d9b088',hair='#d5ded6',gold='#d2aa5c',jade='#9be37a',hem='#7fc98a'
 rig.em=[.012,.022,.016];rig.glowK=.4;rig.flashK=.1
 let L=[]
 r3bAdd(L,r3bLathe([0,0,27,0,25.5,5,19,22,14.5,38,11.5,51,0,51],12),robe,0,0,0,0,0,0,1,1,.92,shade)
 r3bAdd(L,r3bLathe([28.2,0,28.4,3.5,26.6,6.5],12),'#27433f',0,0,0,0,0,0,1,1,.92)
 r3bAdd(L,r3bLathe([26.2,7.5,26.4,9,25.6,10.4],12),hem,0,0,0,0,0,0,1,1,.92)
 r3bAdd(L,r3bCyl(2.2,5.5,44,5),trim,0,26,11,-.16,0,0,1,1,.35,dark)
 rig.skirt=r3bMesh(rig,L,rig.body)
 L=[]
 r3bAdd(L,r3bCyl(15,11.5,25,10),'#c6d0c4',0,12.5,0,0,0,0,1,1,.72,shade)
 r3bAdd(L,r3bCyl(12.9,12.9,6.5,10),'#27433f',0,1.5,0,0,0,0,1,1,.78)
 // Ink-black scabbard slung across the back: a pale figure needs dark accents to have a shape.
 r3bAdd(L,r3bCyl(2.1,1.5,50,5),'#14201f',-2,15,-10.5,0,0,.85)
 r3bAdd(L,r3bCyl(2.5,2.5,4,5),gold,-19.5,30.5,-10.5,0,0,.85)
 r3bAdd(L,r3bSph(2.8,6,5),jade,0,1.5,9.8)
 r3bAdd(L,r3bCyl(3.2,6.5,24,4),robe,0,14,8.2,-.12,.785,0,1,1,.3)
 r3bAdd(L,r3bCyl(4.6,7.5,5,8),robe,0,27.5,0)
 for(const sx of [1,-1])r3bAdd(L,r3bCyl(1.7,1.7,26,4),'#27433f',sx*4.6,15.5,8.6,-.14,0,sx*.33,1,1,.5)
 r3bAdd(L,r3bCyl(3.4,3.4,5,8),skin,0,30,0)
 rig.torso=r3bMesh(rig,L,rig.chest)
 L=[]
 r3bAdd(L,r3bSph(8.6,10,8),skin,0,0,0,0,0,0,.95,1.05,.98)
 r3bAdd(L,r3bSph(9.1,10,8),hair,0,1.6,-2.2,0,0,0,1,1,1)
 r3bAdd(L,r3bCyl(6,2.5,30,6),hair,0,-13,-7.5,.1,0,0,1,1,.5)
 // Huge white douli: from the hawk camera this disc IS Qing.
 r3bAdd(L,r3bCyl(1.2,22,17,12),'#dde2d6',0,15.5,-2.7,-.34,0,0,1,1,1,'#a9b8ac')
 r3bAdd(L,r3bCyl(12.6,14.6,1.8,12),jade,0,13.6,-3.4,-.34,0,0)
 r3bAdd(L,r3bCyl(22.6,23.2,1.6,12),'#6f837b',0,6.8,-5.7,-.34,0,0)
 r3bAdd(L,r3bCyl(1.6,2.6,4,6),jade,0,25,.6,-.34,0,0)
 r3bAdd(L,r3bCone(3.2,12,6),hair,0,-9,6.6,3.0,0,0,1,1,.6)
 r3bAdd(L,r3bCone(1.5,11,4),hair,5.2,-6,7.2,3.1,0,.25)
 r3bAdd(L,r3bCone(1.5,11,4),hair,-5.2,-6,7.2,3.1,0,-.25)
 r3bAdd(L,r3bCone(1.1,9,4),hair,6.6,3.4,6,0,0,-1.95)
 r3bAdd(L,r3bCone(1.1,9,4),hair,-6.6,3.4,6,0,0,1.95)
 r3bMesh(rig,L,rig.head)
 r3bEyes(rig,'#c8ffb0',1,8,3.2,1.25)
 for(const [arm,sx] of [[rig.armR,1],[rig.armL,-1]]){
  arm.position.set(sx*15,24,0)
  L=[]
  r3bAdd(L,r3bSph(6.6,8,6),robe,0,0,0)
  r3bAdd(L,r3bCyl(4.8,10.5,27,8),robe,0,-13,0,0,0,0,1,1,.8,shade)
  r3bAdd(L,r3bCyl(10.7,11,2.6,8),'#27433f',0,-26,0,0,0,0,1,1,.8)
  r3bAdd(L,r3bCyl(8.6,9.6,2.2,8),'#27433f',0,-21.5,0,0,0,0,1,1,.8)
  r3bAdd(L,r3bSph(3.3,6,5),skin,0,-28.5,0)
  r3bMesh(rig,L,arm)
 }
 rig.weapon.position.set(0,-28.5,0)
 L=[]
 r3bAdd(L,r3bCyl(1.3,1.3,11,6),dark,0,0,-1,1.5708,0,0)
 r3bAdd(L,r3bSph(2.1,6,5),gold,0,0,-7)
 r3bAdd(L,r3bCyl(1.4,1.4,9,6),gold,0,0,5,0,0,1.5708,1,1,1.6)
 r3bAdd(L,r3bCone(1.6,13,5),'#5f9a70',0,-6,-8.5,3.1416,0,0)
 r3bMesh(rig,L,rig.weapon)
 L=[]
 r3bAdd(L,r3bCyl(.6,4,64,4),'#f7fff0',0,0,38,1.5708,0,0,.45,1,1)
 r3bAdd(L,r3bCyl(.3,1.5,60,4),jade,0,0,37,1.5708,0,0,.8,1,1)
 r3bGlowMesh(rig,L,rig.weapon)
 r3bCape(rig,rig.chest,{wTop:22,wBot:40,len:60,y:25,z:-8,top:'#c9d3c7',bottom:'#8fa39a',hem:'#6fae7e',belly:5})
 // Long white beard and two hair streamers: cloth strips that lag behind every move.
 r3bCape(rig,rig.chest,{wTop:8,wBot:2.5,len:34,y:27,z:9.5,top:'#e2e9e0',bottom:'#c3cec5',hem:'#d5ded6',belly:0,cols:2,rows:6,dir:-1,sw:-.55,amp:.55})
 r3bCape(rig,rig.chest,{wTop:5,wBot:2,len:58,y:36,z:-9,x:7,top:'#dfe6dd',bottom:'#bcc8be',hem:'#d5ded6',belly:0,cols:1,rows:7,sw:1.5,amp:1.5})
 r3bCape(rig,rig.chest,{wTop:5,wBot:2,len:52,y:36,z:-9,x:-7,top:'#dfe6dd',bottom:'#bcc8be',hem:'#d5ded6',belly:0,cols:1,rows:7,sw:1.7,amp:1.7})
 // Green qi wisps curling up around him.
 const wn=r3Gfx.quality==='low'?5:10,wm=r3Glow(jade,.55)
 for(let i=0;i<wn;i++){const s=new THREE.Sprite(wm);s.userData.i=i;s.renderOrder=3;rig.fx.add(s);rig.wisps.push(s)}
 // Leaf blades: fanned behind him like a wing; they swing forward and fly on the volley.
 rig.orbNode=new THREE.Group();rig.model.add(rig.orbNode)
 const LG=[]
 r3bAdd(LG,r3bCyl(.4,3,30,4),'#8fe86a',0,4,0,0,0,0,1,1,.4)
 r3bAdd(LG,r3bCone(3,8,4),'#4fb84a',0,-15,0,3.1416,0,0,1,1,.4)
 r3bAdd(LG,r3bCyl(.2,1.6,26,4),'#eaffd8',0,3,0,0,0,0,1.1,1,.6)
 const lg=r3bMerge(LG)
 for(let i=-3;i<=3;i++){
  const m=new THREE.Mesh(lg,rig.lit);m.rotation.order='YXZ'
  m.userData.i=i
  rig.orbNode.add(m);rig.orb.push(m)
 }
}
// ---------- Ember Warlord Chiyan: black-and-crimson armour, horned helm, guandao ----------
function r3bBuildChiyan(rig){
 rig.kind='chiyan'
 const iron='#2c1917',black='#150b0a',red='#b5321f',deep='#5e1710',gold='#c9913f',ember='#ff8a4a',seam='#ff7a30'
 rig.em=[.03,.012,.008];rig.pulseK=.13
 let L=[]
 r3bAdd(L,r3bLathe([0,0,29,0,28,6,22,24,17,40,0,40],10),'#3a1c19',0,0,0,0,0,0,1,1,.9,black)
 r3bAdd(L,r3bLathe([20,20,23.5,22,21,36,17.5,52,0,52],8),iron,0,0,0,0,.39,0,1,1,.9,black)
 r3bAdd(L,r3bLathe([23.6,19,25,21.5,24,24],8),gold,0,0,0,0,.39,0,1,1,.9)
 r3bAdd(L,r3bCyl(3.5,7.5,34,4),red,0,30,16.5,-.2,.785,0,1,1,.3,deep)
 rig.skirt=r3bMesh(rig,L,rig.body)
 // Glowing seams between the lamellar rows.
 L=[]
 r3bAdd(L,r3bLathe([28.6,5,29.2,6.2,28.4,7.4],10),seam,0,0,0,0,0,0,1,1,.9)
 r3bAdd(L,r3bLathe([25.4,14,26,15,25.2,16],10),seam,0,0,0,0,0,0,1,1,.9)
 r3bAdd(L,r3bLathe([22.6,23,23.2,24,22.4,25],10),'#ffa24a',0,0,0,0,0,0,1,1,.9)
 r3bGlowMesh(rig,L,rig.skirt)
 L=[]
 r3bAdd(L,r3bCyl(20,15,26,8),iron,0,13,0,0,.39,0,1,1,.78,black)
 r3bAdd(L,r3bCyl(16.4,16.4,6,8),gold,0,1.5,0,0,.39,0,1,1,.8)
 r3bAdd(L,r3bSph(8.5,8,6),gold,0,16,10.5,0,0,0,1,1,.45)
 r3bAdd(L,r3bCyl(5.5,7.5,6,8),iron,0,28,0)
 for(const sx of [1,-1]){
  r3bAdd(L,r3bSph(12.5,8,6),iron,sx*23,24,0,0,0,sx*-.35,1.15,.72,1.1,black)
  r3bAdd(L,r3bSph(10.5,8,6),iron,sx*27,20,0,0,0,sx*-.6,1.1,.6,1.1)
  r3bAdd(L,r3bCone(3.6,15,5),gold,sx*29,34,0,0,0,sx*-.75)
  r3bAdd(L,r3bCone(2.4,9,5),gold,sx*21,33,6,0.5,0,sx*-.3)
 }
 rig.torso=r3bMesh(rig,L,rig.chest)
 L=[]
 r3bAdd(L,r3bCyl(18.3,18.3,1.2,8),seam,0,9,0,0,.39,0,1,1,.8)
 r3bAdd(L,r3bCyl(19.6,19.6,1.2,8),seam,0,17,0,0,.39,0,1,1,.8)
 r3bAdd(L,r3bSph(4.2,6,5),'#ffc070',0,16,13.4,0,0,0,1,1,.5)
 for(const sx of [1,-1]){
  r3bAdd(L,new THREE.TorusGeometry(12.6,.9,4,12),seam,sx*24.5,22.4,0,1.5708,0,sx*-.5,1.12,1.08,1)
 }
 r3bGlowMesh(rig,L,rig.chest)
 L=[]
 r3bAdd(L,r3bSph(9.8,10,8),iron,0,.5,0,0,0,0,1,1.02,1.04)
 r3bAdd(L,r3bCyl(10.6,12.4,3,10),gold,0,1.5,0)
 r3bAdd(L,r3bCyl(6.5,10.8,8,8,true),iron,0,-5,-1.5,0,0,0,1.05,1,1.05)
 r3bAdd(L,r3bCone(3.2,10,4),gold,0,7,8.5,-.5,.785,0,1,1,.5)
 for(const sx of [1,-1]){
  r3bAdd(L,r3bCyl(2.3,3.6,11,6),'#f1dcb0',sx*10.5,7,0,0,0,sx*-1.05)
  r3bAdd(L,r3bCone(2.3,15,6),'#f1dcb0',sx*17.5,15.5,0,0,0,sx*-.25)
 }
 r3bAdd(L,r3bCone(4.2,26,6),red,0,14,-9,-1.05,0,0,1,1,.6,ember)
 r3bMesh(rig,L,rig.head)
 r3bEyes(rig,'#ffd08a',0,9.4,3.6,1.5)
 for(const [arm,sx] of [[rig.armR,1],[rig.armL,-1]]){
  arm.position.set(sx*23,22,0)
  L=[]
  r3bAdd(L,r3bCyl(6.4,5.4,18,8),black,0,-9,0)
  r3bAdd(L,r3bCyl(6.6,5.8,12,8),iron,0,-21,0)
  r3bAdd(L,r3bCyl(6.9,6.9,2.6,8),gold,0,-16,0)
  r3bAdd(L,r3bCyl(6.1,6.1,2.2,8),gold,0,-26.5,0)
  r3bAdd(L,r3bSph(4.8,7,6),iron,0,-30,0)
  r3bMesh(rig,L,arm)
 }
 rig.weapon.position.set(0,-30,0)
 L=[]
 r3bAdd(L,r3bCyl(1.7,1.7,112,6),'#4a2418',0,0,16,1.5708,0,0)
 r3bAdd(L,r3bCone(2.6,11,6),gold,0,0,-44.5,-1.5708,0,0)
 r3bAdd(L,r3bCyl(3.4,2.4,7,6),gold,0,0,70,1.5708,0,0)
 r3bAdd(L,r3bCone(4.2,17,6),red,0,-9,66,3.1416,0,0,1,1,.7,ember)
 r3bMesh(rig,L,rig.weapon)
 const sh=new THREE.Shape()
 sh.moveTo(0,3.5);sh.lineTo(0,-5);sh.quadraticCurveTo(24,-19,46,-3);sh.lineTo(53,9);sh.lineTo(40,6.5);sh.lineTo(35,15);sh.lineTo(29,6);sh.lineTo(0,3.5)
 const edge=new THREE.Shape()
 edge.moveTo(0,-5);edge.quadraticCurveTo(24,-19,46,-3);edge.lineTo(53,9);edge.lineTo(44,-.5);edge.quadraticCurveTo(24,-13.5,0,-2.5);edge.lineTo(0,-5)
 L=[]
 r3bAdd(L,new THREE.ExtrudeGeometry(sh,{depth:1.6,bevelEnabled:false}),'#f3e2c8',.8,0,72,0,-1.5708,0)
 r3bAdd(L,new THREE.ExtrudeGeometry(edge,{depth:2.2,bevelEnabled:false}),ember,1.1,0,72,0,-1.5708,0)
 r3bGlowMesh(rig,L,rig.weapon)
 r3bCape(rig,rig.chest,{wTop:34,wBot:56,len:60,y:27,z:-11,top:'#a8362a',bottom:'#3a0d0a',hem:'#e0602a',belly:7,jag:7,cols:6})
 // Embers rising around him.
 rig.orbNode=new THREE.Group();rig.fx.add(rig.orbNode)
 const n=r3Gfx.quality==='low'?6:12,em=r3Glow('#ffb060',.9)
 for(let i=0;i<n;i++){const s=new THREE.Sprite(em);s.userData.i=i;rig.orbNode.add(s);rig.orb.push(s)}
 // Embers shed by the pauldrons.
 const sn=r3Gfx.quality==='low'?4:10,sm=r3Glow('#ff9a3c',1)
 for(let i=0;i<sn;i++){const s=new THREE.Sprite(sm);s.userData.i=i;s.renderOrder=3;rig.fx.add(s);rig.wisps.push(s)}
}
// ---------- Moonveil Abbess: pale floating nun, veiled hat, crescent staff, ring of moon shards ----------
function r3bBuildAbbess(rig){
 rig.kind='abbess'
 rig.hover=10
 const robe='#97a6dc',shade='#3a4270',deep='#232a55',silver='#cfdcff',glow='#9cdcff',skin='#efe2e2',hair='#161c36'
 rig.em=[.01,.012,.026];rig.glowK=.7
 let L=[]
 r3bAdd(L,r3bLathe([0,2,6,0,21,1,22.5,5,15,24,10.5,40,9.5,51,0,51],12),robe,0,0,0,0,0,0,1,1,.95,shade)
 r3bAdd(L,r3bLathe([23,1,24.2,4.5,22.4,7.5],12),deep,0,0,0,0,0,0,1,1,.95)
 r3bAdd(L,r3bCyl(2.6,6.5,46,5),deep,0,26,9.4,-.13,0,0,1,1,.3,'#16204a')
 rig.skirt=r3bMesh(rig,L,rig.body)
 L=[]
 r3bAdd(L,r3bCyl(11.5,9.5,25,10),'#4a5590',0,12.5,0,0,0,0,1,1,.7,deep)
 r3bAdd(L,r3bCyl(10.4,10.4,5.5,10),silver,0,1.5,0,0,0,0,1,1,.76)
 r3bAdd(L,r3bCyl(2.6,5.5,24,4),silver,0,14,7.2,-.1,.785,0,1,1,.3)
 r3bAdd(L,r3bCyl(5,17,8,10),'#b9c8f8',0,23.5,0,0,0,0,1,1,.8,robe)
 r3bAdd(L,r3bCyl(3,3,6,8),skin,0,29,0)
 rig.torso=r3bMesh(rig,L,rig.chest)
 L=[]
 r3bAdd(L,r3bSph(8,10,8),skin,0,0,0,0,0,0,.94,1.06,.96)
 r3bAdd(L,r3bSph(8.7,10,8),hair,0,1.4,-2)
 r3bAdd(L,r3bCyl(5.5,3,34,6),hair,0,-17,-6.5,.12,0,0,1,1,.5)
 // Tall veiled headdress: a wide brim under a high indigo crown with a silver band and a moon pearl.
 r3bAdd(L,r3bCyl(7,19,5,12),'#aebcf4',0,8.6,-2.5,-.22,0,0,1,1,1,robe)
 r3bAdd(L,r3bCyl(19,19.6,1.6,12),deep,0,6.3,-3.4,-.22,0,0)
 r3bAdd(L,r3bCyl(4.6,7.2,17,8),shade,0,18.5,-.4,-.22,0,0,1,1,1,deep)
 r3bAdd(L,r3bCyl(7.5,7.5,2.2,8),silver,0,12,-1.8,-.22,0,0)
 r3bAdd(L,r3bSph(3.4,6,5),silver,0,28.5,1.8)
 r3bMesh(rig,L,rig.head)
 r3bEyes(rig,'#e8fbff',.5,7.6,3,1.3)
 // Veil hanging from the brim.
 rig.veilMat=new THREE.MeshBasicMaterial({color:new THREE.Color('#c9d2ff'),transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false})
 rig.mats.push(rig.veilMat)
 const veil=new THREE.Mesh(new THREE.CylinderGeometry(18,17,16,12,1,true,1.9,5.6),rig.veilMat);veil.position.set(0,-2.6,-3);veil.rotation.x=-.22
 rig.head.add(veil)
 // Crescent halo behind the head.
 L=[]
 r3bAdd(L,new THREE.TorusGeometry(30,2.2,5,26,4.4),'#e8f8ff',0,30,-13,0,0,2.51)
 r3bAdd(L,new THREE.TorusGeometry(35.5,.8,4,26,3.6),glow,0,30,-13.6,0,0,2.91)
 rig.halo=r3bGlowMesh(rig,L,rig.chest)
 for(const [arm,sx] of [[rig.armR,1],[rig.armL,-1]]){
  arm.position.set(sx*12,24,0)
  L=[]
  r3bAdd(L,r3bSph(5.2,8,6),'#a9bcf6',0,0,0)
  r3bAdd(L,r3bCyl(4,10.5,30,8),robe,0,-14,0,0,0,0,1,1,.7,shade)
  r3bAdd(L,r3bCyl(10.6,11,2.4,8),silver,0,-28.5,0,0,0,0,1,1,.7)
  r3bAdd(L,r3bCone(7,16,6),robe,0,-36,-2.5,3.1416,0,0,1,1,.45,shade)
  r3bAdd(L,r3bSph(2.9,6,5),skin,0,-29,1)
  r3bMesh(rig,L,arm)
 }
 rig.weapon.position.set(0,-29,1)
 L=[]
 r3bAdd(L,r3bCyl(1.2,1.2,104,6),'#3b4a86',0,0,14,1.5708,0,0)
 r3bAdd(L,r3bCyl(2.4,1.6,5,6),silver,0,0,64,1.5708,0,0)
 r3bAdd(L,r3bCone(1.8,8,6),silver,0,0,-41,-1.5708,0,0)
 r3bMesh(rig,L,rig.weapon)
 L=[]
 r3bAdd(L,new THREE.TorusGeometry(10.5,1.7,5,18,4.3),'#f1fbff',0,0,77.5,0,1.5708,0)
 r3bAdd(L,r3bSph(3.3,8,6),glow,0,0,78)
 r3bGlowMesh(rig,L,rig.weapon)
 const orbGlow=new THREE.Sprite(r3Glow(glow,.7));orbGlow.scale.setScalar(30);orbGlow.position.set(0,0,78);rig.weapon.add(orbGlow)
 r3bCape(rig,rig.chest,{wTop:18,wBot:34,len:66,y:25,z:-7,top:'#97a6dc',bottom:'#2a3162',hem:'#9cdcff',belly:4})
 // Long sleeve ribbons trailing from both wrists' side of the back.
 r3bCape(rig,rig.chest,{wTop:6,wBot:3,len:70,y:27,z:-6,x:15,top:'#cfdcff',bottom:'#5f78c8',hem:'#c8ecff',belly:0,cols:1,rows:7,sw:1.5,amp:1.6})
 r3bCape(rig,rig.chest,{wTop:6,wBot:3,len:64,y:27,z:-6,x:-15,top:'#cfdcff',bottom:'#5f78c8',hem:'#c8ecff',belly:0,cols:1,rows:7,sw:1.7,amp:1.8})
 // Twelve moon shards circle her (the blink scatters twelve).
 rig.orbNode=new THREE.Group();rig.model.add(rig.orbNode)
 const sg=r3bMerge(r3bAdd([],new THREE.IcosahedronGeometry(3.1,0),'#eaf2ff',0,0,0))
 const n=r3Gfx.quality==='low'?6:8
 for(let i=0;i<n;i++){const m=new THREE.Mesh(sg,rig.lit);m.userData.i=i;rig.orbNode.add(m);rig.orb.push(m)}
}
// ---------- Rival Duelist fallback figure: a shadowed wanderer in the hero's colours ----------
const r3bRivalPal=[['#1c3a3e','#3d7a74','#b53a2a'],['#5e2638','#c96a7a','#e2b07c'],['#7a3c1c','#d9a244','#4a1f1c'],['#231c36','#65508f','#c9c2dc']]
function r3bBuildRival(rig,hi){
 rig.kind='rival'
 const pal=r3bRivalPal[hi]||r3bRivalPal[0],robe=pal[0],light=pal[1],sash=pal[2],dark='#120d14',skin='#c9a183'
 let L=[]
 r3bAdd(L,r3bLathe([0,0,20,0,19,5,14,24,10.5,40,9.5,51,0,51],10),robe,0,0,0,0,0,0,1,1,.9,dark)
 r3bAdd(L,r3bCyl(2.4,6,42,5),light,0,27,8.6,-.13,0,0,1,1,.3,robe)
 rig.skirt=r3bMesh(rig,L,rig.body)
 L=[]
 r3bAdd(L,r3bCyl(12.5,9.8,25,8),robe,0,12.5,0,0,0,0,1,1,.72,dark)
 r3bAdd(L,r3bCyl(10.6,10.6,5,8),sash,0,1.5,0,0,0,0,1,1,.78)
 r3bAdd(L,r3bCyl(5,15,7,8),light,0,24,0,0,0,0,1,1,.8,robe)
 r3bAdd(L,r3bCyl(3.1,3.1,6,6),skin,0,29,0)
 rig.torso=r3bMesh(rig,L,rig.chest)
 L=[]
 r3bAdd(L,r3bSph(8.4,10,8),skin,0,0,0,0,0,0,.95,1.05,.98)
 if(hi===2){
  r3bAdd(L,r3bCyl(1.5,23,9,12),'#b98a4c',0,9.5,0,0,0,0,1,1,1,'#7a5a30')
  r3bAdd(L,r3bCyl(23,23.5,1.4,12),dark,0,5,0)
 }else{
  r3bAdd(L,r3bSph(9,10,8),dark,0,1.6,-2)
  r3bAdd(L,r3bSph(4.4,8,6),dark,0,11,-2.5)
  r3bAdd(L,r3bCone(4.5,26,6),dark,0,-3,-13,-2.4,0,0,1,1,.55)
  r3bAdd(L,r3bCyl(.7,.7,14,5),'#bd935d',0,11,-2.5,0,0,1.5708)
 }
 r3bAdd(L,r3bCyl(8.8,9,4.6,8,true),dark,0,-1.6,.6,0,0,0,1,1,1.02)
 r3bMesh(rig,L,rig.head)
 r3bEyes(rig,'#ffb0a0',.7,8.2,3.1,1.3)
 for(const [arm,sx] of [[rig.armR,1],[rig.armL,-1]]){
  arm.position.set(sx*13,24,0)
  L=[]
  r3bAdd(L,r3bSph(5.4,8,6),robe,0,0,0)
  r3bAdd(L,r3bCyl(4.2,7.6,26,8),robe,0,-13,0,0,0,0,1,1,.8,dark)
  r3bAdd(L,r3bCyl(7.8,8,2.2,8),light,0,-25,0,0,0,0,1,1,.8)
  r3bAdd(L,r3bSph(3.1,6,5),skin,0,-28,0)
  r3bMesh(rig,L,arm)
 }
 rig.weapon.position.set(0,-28,0)
 L=[]
 const G=[]
 if(hi===1){
  r3bAdd(L,r3bCyl(1.1,1.1,9,5),'#fbca95',0,0,1,1.5708,0,0)
  r3bAdd(G,new THREE.CylinderGeometry(30,30,.9,9,1,false,-1.05,2.1),'#b8404f',0,0,4,0,0,1.5708)
  r3bAdd(G,new THREE.CylinderGeometry(31,31,.5,9,1,false,-1.05,2.1),'#ffd0a8',0,0,4,0,0,1.5708,1,.5,1)
 }else if(hi===2){
  r3bAdd(L,r3bCyl(1.9,1.9,104,6),'#7a4426',0,0,10,1.5708,0,0)
  r3bAdd(G,r3bCyl(2.4,2.4,12,6),'#f9c360',0,0,58,1.5708,0,0)
  r3bAdd(G,r3bCyl(2.4,2.4,12,6),'#f9c360',0,0,-38,1.5708,0,0)
 }else{
  const len=hi===3?30:50
  r3bAdd(L,r3bCyl(1.2,1.2,10,6),dark,0,0,-1,1.5708,0,0)
  r3bAdd(L,r3bCyl(1.3,1.3,8,6),'#c09351',0,0,5,0,0,1.5708,1,1,1.5)
  r3bAdd(G,r3bCyl(.5,2.8,len,4),hi===3?'#e6e3f2':'#f9f3d9',0,0,6+len/2,1.5708,0,0,.42,1,1)
 }
 if(L.length)r3bMesh(rig,L,rig.weapon)
 r3bGlowMesh(rig,G,rig.weapon)
 if(hi===3){
  // Twin daggers: the off hand holds the second one, reversed.
  const D=[]
  r3bAdd(D,r3bCyl(.5,2.8,30,4),'#e6e3f2',0,-28,-20,-1.5708,0,0,.42,1,1)
  r3bGlowMesh(rig,D,rig.armL)
 }
 // The red scarf of the wanderer figure, streaming behind.
 r3bCape(rig,rig.chest,{wTop:9,wBot:15,len:54,y:29,z:-6,top:'#c0392b',bottom:'#5a1212',hem:'#ff8a6a',belly:0,cols:2,rows:7})
}

// ---------- Generic armoured master (fallback for bosses without art, e.g. stages 3-5 before r3boss3..5.js land) ----------
// A sect general in dark lacquered lamellar over a long robe, crested helm and a long glaive; every accent (trim, plume,
// cape hem, eyes, glaive edge, qi wisps) takes the boss colour (runBosses[i].color = e.special.color).
function r3bBuildGeneric(rig){
 rig.kind='generic'
 const tc=rig.tint,hx=c=>'#'+c.getHexString(),C=new THREE.Color()
 const acc=hx(tc),accD=hx(C.copy(tc).multiplyScalar(.45)),lac=hx(C.copy(tc).multiplyScalar(.16).addScalar(.06))
 const robe='#2a2a30',shade='#17171c',plate='#3a3c44',plateD='#22232a',skin='#c99b76',hair='#14110f',gold='#c9a55a'
 rig.em=[tc.r*.02,tc.g*.02,tc.b*.02];rig.glowK=.7;rig.flashK=.15;rig.pulseK=.08
 let L=[]
 r3bAdd(L,r3bLathe([0,0,26,0,24.5,5,19.5,22,15,38,12,51,0,51],12),robe,0,0,0,0,0,0,1,1,.9,shade)
 r3bAdd(L,r3bLathe([26.4,0,26.6,3,25.2,6],12),accD,0,0,0,0,0,0,1,1,.9)
 for(const sx of [1,-1])r3bAdd(L,r3bCyl(7,10.5,26,6),plate,sx*9,30,2,.08,0,sx*.12,1,1,.5,plateD)
 r3bAdd(L,r3bCyl(9,11,22,6),lac,0,33,9.5,-.12,0,0,1,1,.35,plateD)
 rig.skirt=r3bMesh(rig,L,rig.body)
 L=[]
 r3bAdd(L,r3bCyl(15.5,12,25,10),plate,0,12.5,0,0,0,0,1,1,.74,plateD)
 for(let i=0;i<4;i++)r3bAdd(L,r3bCyl(15.8-i*.9,15.2-i*.9,1.2,10),accD,0,4+i*5.5,0,0,0,0,1,1,.76)
 r3bAdd(L,r3bCyl(12.6,12.6,6,10),'#1a1410',0,1.5,0,0,0,0,1,1,.8)
 r3bAdd(L,r3bCyl(5.5,5.5,1.6,10),gold,0,1.5,9.6,1.5708,0,0)
 r3bAdd(L,r3bSph(3,8,6),acc,0,13,11.6,0,0,0,1,1,.5)
 r3bAdd(L,r3bCyl(4.6,7.5,5,8),plate,0,27.5,0)
 r3bAdd(L,r3bCyl(3.4,3.4,5,8),skin,0,30,0)
 rig.torso=r3bMesh(rig,L,rig.chest)
 L=[]
 r3bAdd(L,r3bSph(8.4,10,8),skin,0,0,0,0,0,0,.95,1.05,.98)
 r3bAdd(L,r3bSph(9.4,10,8),plate,0,2.6,-1,0,0,0,1,.9,1.05,plateD)
 r3bAdd(L,r3bCyl(10.4,11.2,2,12),accD,0,1.6,-1,0,0,0,1,1,1.05)
 r3bAdd(L,r3bCyl(1.4,2.6,8,6),gold,0,11.5,-1)
 r3bAdd(L,r3bCone(3,12,6),acc,0,10,-6.5,-2.3,0,0,1,1,.7)
 r3bAdd(L,r3bCyl(6,2.6,24,6),hair,0,-10,-7.5,.12,0,0,1,1,.5)
 for(const sx of [1,-1])r3bAdd(L,r3bCyl(4.5,6.5,10,6),plate,sx*7.6,-3.5,-1,0,0,sx*.25,.5,1,1)
 r3bMesh(rig,L,rig.head)
 r3bEyes(rig,acc,1,8,3.2,1.3)
 for(const [arm,sx] of [[rig.armR,1],[rig.armL,-1]]){
  arm.position.set(sx*15.5,24,0)
  L=[]
  r3bAdd(L,r3bSph(8.4,8,6),plate,0,1,0,0,0,0,1.1,.8,1.05,plateD)
  r3bAdd(L,r3bCyl(9.2,9.6,1.6,8),accD,0,-3,0,0,0,sx*.2,1.1,1,1.05)
  r3bAdd(L,r3bCyl(4.6,6.4,26,8),robe,0,-13,0,0,0,0,1,1,.85,shade)
  r3bAdd(L,r3bCyl(5.4,5,9,8),plate,0,-21,0,0,0,0,1,1,.9,plateD)
  r3bAdd(L,r3bSph(3.4,6,5),skin,0,-28,0)
  r3bMesh(rig,L,arm)
 }
 rig.weapon.position.set(0,-28,0)
 L=[]
 r3bAdd(L,r3bCyl(1.2,1.2,70,6),'#2a1c14',0,0,10,1.5708,0,0)
 r3bAdd(L,r3bCyl(1.8,1.8,3,6),gold,0,0,44,1.5708,0,0)
 r3bAdd(L,r3bCone(3,6,6),gold,0,0,-26,-1.5708,0,0)
 r3bAdd(L,r3bCyl(.3,4.6,22,4),'#d8dde2',0,1.2,56,1.5708,0,0,.4,1,1,'#8c949c')
 r3bAdd(L,r3bCyl(2.6,2.6,1.4,6),acc,0,0,45.5,1.5708,0,0)
 r3bMesh(rig,L,rig.weapon)
 L=[]
 r3bAdd(L,r3bCyl(.25,1.6,20,4),acc,0,2.4,56,1.5708,0,0,.6,1,1)
 r3bGlowMesh(rig,L,rig.weapon)
 r3bCape(rig,rig.chest,{wTop:24,wBot:38,len:58,y:25,z:-8.5,top:lac,bottom:'#141418',hem:acc,belly:5})
 const wn=r3Gfx.quality==='low'?4:8,wm=r3Glow(acc,.5)
 for(let i=0;i<wn;i++){const s=new THREE.Sprite(wm);s.userData.i=i;s.renderOrder=3;rig.fx.add(s);rig.wisps.push(s)}
}
// ---------- spawn / despawn ----------
const r3bBuilders={qing:r3bBuildQing,chiyan:r3bBuildChiyan,abbess:r3bBuildAbbess,generic:r3bBuildGeneric}
const r3bPosers={qing:r3bPoseQing,chiyan:r3bPoseChiyan,abbess:r3bPoseAbbess,generic:r3bPoseQing}
// Boss dispatch (SPEC3D Wave 7): runBosses[i].look names the art. 'boss0..2' are the built-in three (art keys qing /
// chiyan / abbess, unchanged); any other look uses r3Art.bosses[look] (r3boss3..5.js: boss3, boss4, boss5) and falls back
// to the generic armoured master tinted by the boss colour. A boss without a look keeps the old attack-based choice.
const r3bLegacy={boss0:'qing',boss1:'chiyan',boss2:'abbess'}
function r3bKey(e){
 const look=String(e.look||(e.special&&e.special.look)||'')
 if(r3bLegacy[look])return r3bLegacy[look]
 if(look){const a=typeof r3Art!=='undefined'&&r3Art&&r3Art.bosses?r3Art.bosses[look]:null;return a?look:'generic'}
 const attack=e.special&&e.special.attack
 return attack==='quake'?'chiyan':attack==='blink'?'abbess':'qing'
}
// Builds a boss rig with the high-detail art from r3boss0..2.js when it is registered, else with the built-in model.
function r3bBuildBoss(e,color,H,key){
 const art=typeof r3Art!=='undefined'&&r3Art&&r3Art.bosses?r3Art.bosses[key]:null
 let rig=null
 if(art&&typeof art.build==='function'&&!r3bBadArt.has(art)&&!window.r3bNoArt){
  rig=r3bRig(e,color,H)
  try{
   rig.kind=key;rig.art=art
   art.build(rig)
   rig.kind=key
   if(typeof art.pose==='function')rig.artPose=art.pose
   r3bAdopt(rig)
  }catch(err){
   console.error('r3b art build '+key,err)
   r3bBadArt.add(art)
   try{r3bFree(rig)}catch(err2){}
   rig=null
  }
 }
 if(!rig){rig=r3bRig(e,color,H);(r3bBuilders[key]||r3bBuildGeneric)(rig)}
 r3BossClipLoad(rig,key)
 return rig
}
// Makes an art-built rig safe for r3bApply/r3bDie: missing optional parts, per-material resting emissive/opacity.
function r3bAdopt(rig){
 if(!rig.skirt){rig.skirt=new THREE.Group();rig.body.add(rig.skirt)}
 if(!rig.mat||!rig.mat.emissive||!rig.cloth||!rig.cloth.emissive)throw new Error('rig.mat / rig.cloth need an emissive')
 for(const m of [rig.mat,rig.cloth,rig.lit,rig.ink])if(m&&!rig.mats.includes(m))rig.mats.push(m)
 rig.extraEm=[]
 // Materials the art did not hand over (shared kit presets) cannot be faded here: the death shrinks such a model instead.
 rig.model.traverse(o=>{const mm=o.material;if(mm&&!(rig.art&&rig.art.fade))for(const m of [].concat(mm))if(!rig.mats.includes(m))rig.foreign=true})
 for(const m of rig.mats)if(m&&m.emissive&&m!==rig.mat&&m!==rig.cloth)rig.extraEm.push(m,m.emissive.r,m.emissive.g,m.emissive.b)
}
// Wave 8 perf: begin() builds this stage's master and every rival the run can meet, hidden (r3bPre), so r3Prewarm
// compiles their shader programs and uploads their textures behind the run start. r3bMake adopts a matching
// prebuilt rig instead of building one mid-fight (which cost 0.3 s of CPU and 1-2 s of shader links).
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
   try{r3bFadeWarm(rig)}catch(err){console.error('r3b fade warm',err)}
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
  try{r3bFadeWarm(rig)}catch(err){console.error('r3b fade warm',err)}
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
// The death fade turns every rig material transparent, which in three r149 is another shader program (OPAQUE define):
// a hidden twin mesh per opaque material, transparent and on the same geometry, gets that program compiled by
// r3Prewarm and keeps it alive until the rig is freed.
function r3bFadeWarm(rig){
 const warm=new THREE.Group(),done=new Set()
 warm.visible=false;warm.name='r3bFadeWarm'
 rig.group.traverse(o=>{
  if(!o.isMesh||!o.geometry||Array.isArray(o.material))return
  const m=o.material
  if(!m||m.transparent||done.has(m)||!rig.mats.includes(m))return
  done.add(m)
  const c=m.clone()
  c.transparent=true
  if(Object.prototype.hasOwnProperty.call(m,'onBeforeCompile'))c.onBeforeCompile=m.onBeforeCompile
  if(Object.prototype.hasOwnProperty.call(m,'customProgramCacheKey'))c.customProgramCacheKey=m.customProgramCacheKey
  const t=new THREE.Mesh(o.geometry,c)
  t.frustumCulled=false;t.matrixAutoUpdate=false
  warm.add(t)
 })
 if(warm.children.length)rig.group.add(warm)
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
  const H=e.r*3.8*.9,attack=e.special&&e.special.attack,color=(e.special&&e.special.color)||'#ffd27a'
  rig=r3bBuildBoss(e,color,H,r3bKey(e))
  r3bFx(rig,true)
 }else{
  const hi=+String(e.look||'rival0').slice(5)||0
  rig=r3bRig(e,r3bRivalColor,Math.max(64,e.r*3.2*.88))
  rig.hero=hi;rig.dieLen=.8
  let model=null
  try{if(typeof r3hModel==='function')model=r3hModel(hi,{dark:true})}catch(err){console.error('r3b rival model',err)}
  if(model&&(model.isObject3D||model.group||model.root)){
   // Hero model from r3heroes.js (≈70 units tall, forward +Z expected): drive it as a whole.
   rig.kind='hero';rig.ext=model
   const obj=model.isObject3D?model:(model.group||model.root)
   rig.extObj=obj
   rig.hs=rig.height/70
   rig.model.scale.setScalar(rig.hs)
   rig.body.add(obj);rig.chest.visible=false
  }else r3bBuildRival(rig,hi)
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
function r3bFree(rig){
 r3BossClipFree(rig)
 if(rig.ext&&rig.extObj){
  // The hero module owns its model: let it clean up if it offers a way, else just detach it.
  rig.extObj.parent&&rig.extObj.parent.remove(rig.extObj)
  try{if(rig.ext.dispose)rig.ext.dispose();else if(typeof r3hFree==='function')r3hFree(rig.ext)}catch(err){}
 }
 if(rig.art&&typeof rig.art.dispose==='function')try{rig.art.dispose(rig)}catch(err){console.error('r3b art dispose',err)}
 r3Dispose(rig.group)
 for(const m of rig.mats)if(m&&m.dispose)m.dispose()
}

// ---------- poses ----------
const r3bEase=k=>k*k*(3-2*k)
const r3bMix=(a,b,k)=>a+(b-a)*k
function r3bPoseQing(rig,T,t){
 const mv=rig.speed,k=rig.k,s=Math.sin(t*1.8+rig.seed)
 T[r3bBOB]=s*1+Math.abs(Math.sin(t*8))*1.4*mv
 T[r3bLEAN]=.1*mv;T[r3bHX]=-.05
 T[r3bARX]=.12+mv*.35;T[r3bARZ]=.24;T[r3bALX]=.5;T[r3bALZ]=.12
 T[r3bWA]=r3bMix(1.2,2.15,mv);T[r3bORB]=0;T[r3bGL]=0
 if(rig.mode===1){
  const q=r3bEase(k)
  T[r3bLEAN]=-.2*q;T[r3bBOB]=-6*q;T[r3bARX]=.95*q;T[r3bWA]=r3bMix(T[r3bWA],.08,q);T[r3bTW]=.55*q;T[r3bALX]=-1.25*q;T[r3bGL]=.5*q
 }else if(rig.mode===2){
  T[r3bLEAN]=.6;T[r3bARX]=-1.45;T[r3bWA]=.02;T[r3bTW]=-.5;T[r3bALX]=.9;T[r3bBOB]=-3;T[r3bGL]=.6
 }else if(rig.mode===3){
  const q=r3bEase(k)
  T[r3bARX]=-2.95*q;T[r3bARZ]=.15;T[r3bWA]=r3bMix(T[r3bWA],-1.57,q);T[r3bALX]=-1.4*q;T[r3bALZ]=-.2*q
  T[r3bBOB]=3*q;T[r3bLEAN]=-.1*q;T[r3bORB]=q;T[r3bGL]=q;T[r3bHX]=-.15*q
 }else if(rig.mode===4){
  const q=1-k
  T[r3bARX]=-1.15;T[r3bWA]=.35;T[r3bLEAN]=.35*q;T[r3bTW]=-.4*q;T[r3bORB]=1;T[r3bGL]=q;T[r3bALX]=.6
 }
}
function r3bPoseChiyan(rig,T,t){
 const mv=rig.speed,k=rig.k,s=Math.sin(t*1.5+rig.seed)
 T[r3bBOB]=s*.8+Math.abs(Math.sin(t*6.5))*2.4*mv
 T[r3bROLL]=Math.sin(t*6.5)*.06*mv
 T[r3bLEAN]=.1*mv+.03
 T[r3bARX]=-.38;T[r3bARZ]=.32;T[r3bALX]=.05;T[r3bALZ]=.3
 T[r3bWA]=r3bMix(-1.5,-1.2,mv);T[r3bGL]=0
 if(rig.mode===1){
  const q=r3bEase(k)
  T[r3bLEAN]=-.16*q;T[r3bBOB]=-7*q;T[r3bARX]=r3bMix(-.38,.55,q);T[r3bWA]=r3bMix(-1.5,.06,q);T[r3bTW]=.5*q;T[r3bALX]=-.9*q;T[r3bGL]=.5*q
 }else if(rig.mode===2){
  T[r3bLEAN]=.55;T[r3bARX]=-1.1;T[r3bWA]=.05;T[r3bTW]=-.45;T[r3bALX]=-1;T[r3bALZ]=-.3;T[r3bBOB]=-4;T[r3bGL]=.6
 }else if(rig.mode===3){
  const q=r3bEase(k)
  T[r3bARX]=r3bMix(-.38,-2.75,q);T[r3bALX]=-2.55*q;T[r3bALZ]=-.35*q;T[r3bARZ]=.1
  T[r3bWA]=r3bMix(-1.5,-2.7,q);T[r3bLEAN]=-.28*q;T[r3bBOB]=k*k*24;T[r3bGL]=q;T[r3bHX]=-.2*q
 }else if(rig.mode===4){
  const q=k<.6?1:1-(k-.6)/.4
  T[r3bARX]=-.85;T[r3bALX]=-.95;T[r3bALZ]=-.3;T[r3bARZ]=.05;T[r3bWA]=r3bMix(-1.5,1.0,q)
  T[r3bLEAN]=.55*q;T[r3bBOB]=-10*q;T[r3bGL]=q
 }
}
function r3bPoseAbbess(rig,T,t){
 const mv=rig.speed,k=rig.k,s=Math.sin(t*1.6+rig.seed)
 T[r3bBOB]=s*3
 T[r3bLEAN]=.16*mv;T[r3bROLL]=Math.sin(t*1.1+rig.seed)*.03
 T[r3bARX]=-.5;T[r3bARZ]=.42;T[r3bALX]=-1.05;T[r3bALZ]=-.42
 T[r3bWA]=-1.5+mv*.2;T[r3bGL]=0;T[r3bORB]=0
 if(rig.mode===1){
  const q=r3bEase(k)
  T[r3bLEAN]=-.14*q;T[r3bARX]=r3bMix(-.5,.5,q);T[r3bWA]=r3bMix(-1.5,.04,q);T[r3bTW]=.45*q;T[r3bGL]=.5*q
 }else if(rig.mode===2){
  T[r3bLEAN]=.5;T[r3bARX]=-1.25;T[r3bWA]=0;T[r3bTW]=-.4;T[r3bALX]=.9;T[r3bALZ]=.2;T[r3bGL]=.6
 }else if(rig.mode===3){
  const q=r3bEase(k)
  T[r3bARX]=r3bMix(-.5,-2.85,q);T[r3bALX]=r3bMix(-1.05,-2.85,q);T[r3bARZ]=.3;T[r3bALZ]=-.3;T[r3bWA]=-1.57
  T[r3bSPIN]=k*k*k*20;T[r3bSQ]=1-.72*k*k;T[r3bST]=1+.45*k*k;T[r3bBOB]=s*3+k*k*16;T[r3bGL]=q;T[r3bORB]=q
 }else if(rig.mode===4){
  const q=1-k
  T[r3bSQ]=1-.72*q*q;T[r3bST]=1+.45*q*q;T[r3bSPIN]=-q*q*7;T[r3bARX]=-1.6;T[r3bALX]=-1.6;T[r3bARZ]=.9;T[r3bALZ]=-.9
  T[r3bGL]=q;T[r3bORB]=-q
 }
}
function r3bPoseRival(rig,T,t){
 const u=rig.e.duel,ph=u?u.phase:'chase',mv=rig.speed,run=Math.sin(t*13+rig.seed)
 T[r3bBOB]=Math.abs(run)*2.2*mv;T[r3bLEAN]=.26*mv;T[r3bROLL]=run*.05*mv
 T[r3bARX]=.3+run*.25*mv;T[r3bARZ]=.25;T[r3bALX]=-run*.7*mv;T[r3bALZ]=-.15
 T[r3bWA]=r3bMix(1.2,2.2,mv);T[r3bGL]=0
 if(ph==='aim'){
  const q=r3bEase(Math.min(1,1-u.t/.75))
  T[r3bBOB]=-7*q;T[r3bLEAN]=-.12*q+.1;T[r3bARX]=1.0*q;T[r3bWA]=r3bMix(1.2,.05,q);T[r3bTW]=.6*q;T[r3bALX]=-1.2*q;T[r3bALZ]=-.1;T[r3bGL]=q
 }else if(ph==='dash'){
  T[r3bBOB]=-4;T[r3bLEAN]=.75;T[r3bARX]=-1.5;T[r3bWA]=0;T[r3bTW]=-.5;T[r3bALX]=1;T[r3bALZ]=.2;T[r3bGL]=1;T[r3bROLL]=0
 }else if(ph==='rest'){
  T[r3bBOB]=-2+Math.sin(t*7)*1.2;T[r3bLEAN]=.22;T[r3bARX]=.1;T[r3bWA]=1.45;T[r3bALX]=-.2;T[r3bHX]=.25
 }
}

// ---------- per-frame update ----------
function r3bUpdate(rig,e,dt,t){
 const T=r3bT,P=rig.pose,H=rig.height
 // Movement measured from the simulation; a big jump is the Abbess's blink.
 const dx=e.x-rig.px,dy=e.y-rig.py,jump=dx*dx+dy*dy>120*120
 if(dt>0){
  const sp=jump?0:Math.min(1,Math.hypot(dx,dy)/dt/120)
  rig.speed+=(sp-rig.speed)*Math.min(1,dt*8)
  if(jump){rig.appear=.45;rig.burst=.6}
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
 // Pose targets.
 T.fill(0);T[r3bSQ]=T[r3bST]=1
 const poser=r3bPosers[rig.kind]||(rig.boss?r3bPoseQing:r3bPoseRival)
 if(rig.artPose){
  try{rig.artPose(rig,T,t)}
  catch(err){console.error('r3b art pose '+rig.kind,err);rig.artPose=null;T.fill(0);T[r3bSQ]=T[r3bST]=1;poser(rig,T,t)}
 }else poser(rig,T,t)
 const ease=Math.min(1,dt*(rig.mode===4||dash?26:13))
 for(let i=0;i<16;i++)P[i]+=(T[i]-P[i])*ease
 P[r3bSPIN]=T[r3bSPIN];P[r3bSQ]=T[r3bSQ];P[r3bST]=T[r3bST]
 // Spawn / blink-in: rise out of a thin column of light.
 if(rig.appear>0){
  // Real time while the sim is paused: a rival that fires right before a pause (or a cine freeze) must not stay a
  // thin column of light (wave 8 fix: the duel rival looked missing in paused 3D shots).
  rig.appear-=dt>0?dt:r3bReal
  const a=Math.max(0,rig.appear/.45)
  P[r3bSQ]*=1-.8*a*a;P[r3bST]*=1+.5*a*a
 }
 // Hit flash: only on a fresh hit (e.hit rising), 70 ms long, at most every 250 ms. DoTs re-arm e.hit every tick,
 // so holding the flash while e.hit>0 used to turn the boss into a white silhouette for the whole fight.
 const hit=e.hit||0
 rig.flashCd-=dt;rig.flashT-=dt
 if(hit>rig.hitPrev+.001&&rig.flashCd<=0&&dt>0){rig.flashT=.07;rig.flashCd=.25}
 rig.hitPrev=hit
 rig.flash=rig.flashT>0?1:Math.max(0,rig.flash-dt*14)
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
// Writes rig.pose into the scene graph and animates cape, orbiters and aura. Shared by live and dying rigs.
function r3bApply(rig,t,dt,dash){
 const P=rig.pose,H=rig.height,sc=rig.scale
 rig.model.rotation.y=rig.yaw+P[r3bSPIN]
 if(rig.kind==='hero'){
  // The hero model animates itself (run cycle, cloth, weapon); we only pick the mode and add the duel crouch.
  rig.model.scale.set(rig.hs*P[r3bSQ],rig.hs*P[r3bST],rig.hs*P[r3bSQ])
  const u=rig.e.duel,ph=u?u.phase:'chase',ud=rig.extObj.userData
  const mode=rig.dying>=0?'defeat':ph==='dash'?'dash':ph==='aim'?'attack':rig.speed>.12?'run':'idle'
  rig.body.position.y=ph==='aim'&&rig.dying<0?Math.min(0,P[r3bBOB])*.6:0
  rig.body.rotation.x=ph==='aim'&&rig.dying<0?P[r3bLEAN]:0;rig.body.rotation.z=0
  if(ud&&ud.pose)ud.pose(t,mode,dt)
 }else{
  rig.model.scale.set(sc*P[r3bSQ],sc*P[r3bST],sc*P[r3bSQ])
  rig.body.position.y=rig.hover+P[r3bBOB]
  rig.body.rotation.x=P[r3bLEAN];rig.body.rotation.z=P[r3bROLL]
  rig.skirt.rotation.x=-P[r3bLEAN]*.55
  rig.skirt.rotation.z=-P[r3bROLL]*.6+Math.sin(t*2.2+rig.seed)*.02
  rig.chest.rotation.y=P[r3bTW]
  rig.head.rotation.x=P[r3bHX]-P[r3bLEAN]*.5;rig.head.rotation.y=-P[r3bTW]*.7
  rig.armR.rotation.set(P[r3bARX],0,P[r3bARZ])
  rig.armL.rotation.set(P[r3bALX],0,-P[r3bALZ]-.12)
  rig.weapon.rotation.x=P[r3bWA]-P[r3bARX]-P[r3bLEAN]
  rig.weapon.rotation.z=-P[r3bARZ]
  const sw=.16+rig.speed*.75+(dash?.55:0)+Math.sin(t*1.3+rig.seed)*.05,swMax=1.12-Math.max(0,P[r3bLEAN])*.95
  for(let j=0;j<rig.capes.length;j++){
   const cp=rig.capes[j]
   cp.swing+=(Math.max(-1,Math.min(swMax,sw*cp.sw))-cp.swing)*Math.min(1,dt*6)
   r3bWaveCape(rig,cp,t+j*1.7,rig.speed+(dash?1:0))
  }
 }
 const f=rig.flash,chill=rig.dying<0&&rig.e.slow>0?1:0,tg=rig.boss?Math.max(0,P[r3bGL])*rig.pulseK:0
 {
  const cc=rig.tint
  // Emissive ADD (not a colour replace): rig tint + 45%-ish white on a hit + a frost tint while slowed.
  const em=rig.em,w=f*rig.flashK,r=em[0]+w+chill*.008+cc.r*tg,g=em[1]+w+chill*.03+cc.g*tg,b=em[2]+w+chill*.06+cc.b*tg
  rig.mat.emissive.setRGB(r,g,b);rig.cloth.emissive.setRGB(r,g,b)
  if(rig.kind==='hero'&&f!==rig.flashOn&&rig.ext&&rig.ext.flash){rig.flashOn=f;rig.ext.flash(f*.6)}
  const xe=rig.extraEm
  if(xe)for(let j=0;j<xe.length;j+=4)xe[j].emissive.setRGB(xe[j+1]+w+cc.r*tg,xe[j+2]+w+cc.g*tg,xe[j+3]+w+cc.b*tg)
  if(rig.art&&rig.art.fx&&!rig.fxBad)try{rig.art.fx(rig,f,chill,Math.max(0,P[r3bGL]))}catch(err){rig.fxBad=true;console.error('r3b art fx',err)}
 }
 const gl=P[r3bGL],orb=P[r3bORB],o=rig.orb
 if(rig.kind==='qing'){
  // Leaf blades: wing behind the back -> fan in front along the volley lines -> fly.
  const k=Math.max(0,Math.min(1,orb)),fly=rig.mode===4?rig.k:0,aim=rig.e.aim!==undefined&&rig.mode>=3?Math.atan2(Math.cos(rig.e.aim),Math.sin(rig.e.aim))-rig.yaw:0
  for(let j=0;j<o.length;j++){
   const m=o[j],i=m.userData.i,a=i*.52,b=aim+i*.15
   const bx=Math.sin(a)*34,by=52+Math.cos(a)*22+Math.sin(t*2+i)*1.5,bz=-19-Math.abs(i)*1.5
   const dist=30+fly*330
   const tx=Math.sin(b)*dist,ty=52,tz=Math.cos(b)*dist
   m.position.set(bx+(tx-bx)*k,by+(ty-by)*k,bz+(tz-bz)*k)
   m.rotation.set(1.5708*k,b*k,-a*(1-k))
   const s=(1+gl*.5)*(rig.mode===4?Math.max(0,1-fly*1.1):1)*(i===3||i===-3?k:1)
   m.scale.setScalar(s)
  }
  const ws=rig.wisps
  for(let j=0;j<ws.length;j++){
   const s=ws[j],ph=(t*(.28+(j%3)*.06)+j*.283+rig.seed)%1,a=j*2.1+rig.seed+ph*4.2,r=H*(.42-.2*ph)*(1+gl*.3),w=Math.sin(ph*3.1416)
   s.position.set(Math.cos(a)*r,H*(.04+ph*1.15),Math.sin(a)*r)
   s.scale.set(H*.07*w*(1+gl),H*.26*w*(1+gl*.6),1)
  }
 }else if(rig.kind==='chiyan'){
  for(let j=0;j<o.length;j++){
   const s=o[j],ph=(t*(.35+(j%4)*.07)+j*.137+rig.seed)%1,a=j*2.4+rig.seed+ph*1.5,r=H*(.28+(j%3)*.1)*(1+gl*.5)
   s.position.set(Math.cos(a)*r,H*(.05+ph*(1+gl*.4)),Math.sin(a)*r)
   s.scale.setScalar(H*(.035+.05*(1-ph))*(1+gl))
  }
  // Shoulder embers: born on a pauldron, rise, drift downwind (+X) and gutter out.
  const ws=rig.wisps,ya=rig.model.rotation.y,cy=Math.cos(ya),sy=Math.sin(ya),bodyY=(rig.hover+P[r3bBOB]+74)*sc
  for(let j=0;j<ws.length;j++){
   const s=ws[j],ph=(t*(.55+(j%5)*.09)+j*.317+rig.seed)%1,side=(j&1?1:-1)*(25+(j%3)*3)*sc,wob=Math.sin(t*5+j*1.9)*H*.03*ph
   s.position.set(cy*side+wob+ph*ph*H*.16,bodyY+ph*H*(.5+(j%4)*.08)*(1+gl*.5),-sy*side+Math.cos(t*4+j)*H*.03*ph)
   s.scale.setScalar(H*(.02+.07*(1-ph)*(1-ph))*(1+gl*.8)*(ph<.08?ph/.08:1))
  }
 }else if(rig.kind==='abbess'){
  const n=o.length,spread=orb<0?1+(-orb)*2.2:1-orb*.55
  for(let j=0;j<n;j++){
   const m=o[j],a=j/n*6.2832+t*(.9+Math.max(0,orb)*6)
   m.position.set(Math.cos(a)*41*spread,80+Math.sin(t*1.7+j*1.3)*3+Math.max(0,orb)*8,Math.sin(a)*41*spread)
   m.rotation.set(Math.sin(a)*.5,-a,Math.cos(a)*.5+.3)
   m.scale.setScalar(orb<0?1+orb:1)
  }
  if(rig.orbNode)rig.orbNode.rotation.y=-rig.model.rotation.y
  if(rig.halo)rig.halo.rotation.z=Math.sin(t*.9)*.08
 }else if(rig.kind==='generic'){
  // Qi wisps in the boss colour spiral up around the generic master (brighter in the wind-up).
  const ws=rig.wisps
  for(let j=0;j<ws.length;j++){
   const s=ws[j],ph=(t*(.3+(j%3)*.06)+j*.31+rig.seed)%1,a=j*2.3+rig.seed+ph*4,r=H*(.4-.18*ph)*(1+gl*.3),w=Math.sin(ph*3.1416)
   s.position.set(Math.cos(a)*r,H*(.04+ph*1.1),Math.sin(a)*r)
   s.scale.set(H*.07*w*(1+gl),H*.24*w*(1+gl*.6),1)
  }
 }
 if(!rig.boss){
  const ws=rig.wisps
  for(let j=0;j<ws.length;j++){
   const s=ws[j],ph=(t*(.5+(j%3)*.11)+j*.271+rig.seed)%1,a=j*2.3+rig.seed+ph*2.2,r=H*(.3-.12*ph),w=Math.sin(ph*3.1416)
   s.position.set(Math.cos(a)*r+ph*ph*H*.2,H*(.1+ph*1.05),Math.sin(a)*r)
   s.scale.set(H*.3*w+.01,H*.42*w+.01,1)
  }
 }
 if(rig.art&&rig.art.update&&!rig.updBad)try{rig.art.update(rig,dt,t)}catch(err){rig.updBad=true;console.error('r3b art update',err)}
 r3BossClipTick(rig,dt)
 // Aura.
 const pulse=.5+.5*Math.sin(t*3+rig.seed)
 rig.aura.material.opacity=((rig.boss?.3:.34)+pulse*.08)*rig.glowK+gl*.3
 rig.aura.scale.setScalar(H*(2+gl*.6+pulse*.08))
 rig.back.scale.set(H*(1.35+gl*.5),H*(1.6+gl*.5),1)
 rig.blob.visible=rig.boss||!(r3Gfx.shadows&&r3Gfx.quality!=='low')
 if(rig.eyeGlow)rig.eyeGlow.scale.y=(rig.kind==='rival'?6:7)*(1+gl*.8+pulse*.2)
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
// Motes spiralling up and out; k 0..1 over their life.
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
// Death: stagger, kneel, flare, dissolve into motes. Runs on real time (the run is over when a boss dies).
function r3bDie(rig,dt,t){
 rig.dying+=dt
 const k=Math.min(1,rig.dying/rig.dieLen),P=rig.pose,H=rig.height
 const fall=r3bEase(Math.min(1,k/.45)),fade=Math.max(0,(k-.4)/.6)
 P[r3bLEAN]=-.35*Math.sin(Math.min(1,k/.25)*Math.PI)*(1-fall)+.75*fall*fall
 P[r3bBOB]=-(rig.boss?26:20)*fall-rig.hover*fall
 P[r3bARX]+=(.35-P[r3bARX])*.12;P[r3bALX]+=(.25-P[r3bALX])*.12
 P[r3bWA]+=(1.45-P[r3bWA])*.1
 P[r3bHX]=.5*fall;P[r3bROLL]=.16*fall
 P[r3bSQ]=1-.25*fade;P[r3bST]=1-.3*fade
 if(rig.foreign){const sh=1-fade*fade*.97;P[r3bSQ]*=sh;P[r3bST]*=sh}
 P[r3bGL]=Math.sin(Math.min(1,k/.5)*Math.PI);P[r3bORB]=0;P[r3bSPIN]=0
 rig.speed*=.9
 rig.flash=k<.12?1:Math.max(0,.6-k*2)
 rig.mode=0
 r3bApply(rig,t,dt,false)
 for(const m of rig.mats){
  if(m.userData.r3bOp===undefined)m.userData.r3bOp=m===rig.veilMat||m===rig.smokeMat?.5:m.transparent?m.opacity:1
  if(!m.transparent){m.transparent=true;m.needsUpdate=true}
  m.opacity=m.userData.r3bOp*(1-fade)
 }
 if(rig.art&&rig.art.fade&&!rig.fadeBad)try{rig.art.fade(rig,1-fade)}catch(err){rig.fadeBad=true;console.error('r3b art fade',err)}
 if(rig.ext&&rig.ext.fade)rig.ext.fade(1-fade)
 else if(rig.extObj)rig.extObj.scale.setScalar(Math.max(.01,1-fade))
 if(rig.orbNode)rig.orbNode.visible=fade<.2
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

// ---------- layer ----------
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
  init(){r3bSetup()},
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
