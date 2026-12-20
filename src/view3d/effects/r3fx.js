// r3fx.js: drops, game.js effects (bolt, puff, spark, ghost, ring), enemy missiles, hit sparks and kill ink splashes
// rendered natively in 3D. Prefix r3x. Everything is drawn through pooled InstancedMeshes (no per-frame allocation).
const r3xCaps={box:640,sph:420,cyl:220,oct:420,octB:560,halo:1000,beam:200,smoke:320,ring:200,segA:420,segS:200,gho:120,decal:96}
const r3xM={}                       // name -> {mesh,n,cap}
const r3xQ=new (window.THREE?THREE.Quaternion:Object)(),r3xE=new (window.THREE?THREE.Euler:Object)()
const r3xV=new (window.THREE?THREE.Vector3:Object)(),r3xS=new (window.THREE?THREE.Vector3:Object)()
const r3xMat=new (window.THREE?THREE.Matrix4:Object)(),r3xZ=new (window.THREE?THREE.Vector3:Object)()
const r3xD=new (window.THREE?THREE.Vector3:Object)()
const r3xColors=new Map()
let r3xGroup=null,r3xLight=null,r3xFid=0,r3xLite=0,r3xT=0
let r3xCam=null,r3xU=1
const r3xSeen=new WeakSet()
const r3xRecs=new Map()
const r3xMP1={},r3xMP2={}
// particles (struct of arrays)
const r3xPN=520
const r3xP={n:0,x:new Float32Array(r3xPN),y:new Float32Array(r3xPN),z:new Float32Array(r3xPN),vx:new Float32Array(r3xPN),
 vy:new Float32Array(r3xPN),vz:new Float32Array(r3xPN),life:new Float32Array(r3xPN),max:new Float32Array(r3xPN),
 size:new Float32Array(r3xPN),grav:new Float32Array(r3xPN),typ:new Uint8Array(r3xPN),col:new Array(r3xPN)}
// decals (ink stains)
const r3xDN=r3xCaps.decal
const r3xDc={n:0,x:new Float32Array(r3xDN),z:new Float32Array(r3xDN),s:new Float32Array(r3xDN),a:new Float32Array(r3xDN),
 life:new Float32Array(r3xDN),rot:new Float32Array(r3xDN)}
let r3xFlash=0,r3xFlashCol=null,r3xFx=0,r3xFz=0

function r3xC(s){
 let c=r3xColors.get(s)
 if(!c){
  c=new THREE.Color()
  try{c.set(typeof s==='string'&&s.length===9?s.slice(0,7):s)}catch{c.set('#ffffff')}
  r3xColors.set(s,c)
 }
 return c
}
function r3xTexBeam(){
 const cv=document.createElement('canvas');cv.width=4;cv.height=64
 const g=cv.getContext('2d'),gr=g.createLinearGradient(0,0,0,64)
 gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.5,'rgba(255,255,255,.4)');gr.addColorStop(1,'rgba(255,255,255,.95)')
 g.fillStyle=gr;g.fillRect(0,0,4,64)
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;return t
}
function r3xTexBlot(){
 const cv=document.createElement('canvas');cv.width=cv.height=64
 const g=cv.getContext('2d');g.fillStyle='#fff'
 let s=7
 const rnd=()=>(s=(s*16807)%2147483647)/2147483647
 g.beginPath();g.arc(32,32,15,0,7);g.fill()
 for(let i=0;i<16;i++){
  const a=rnd()*6.28,d=10+rnd()*17,r=2+rnd()*6
  g.beginPath();g.arc(32+Math.cos(a)*d,32+Math.sin(a)*d,r,0,7);g.fill()
 }
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;return t
}
function r3xMake(name,geo,mat,order,shadow){
 const cap=r3xCaps[name],m=new THREE.InstancedMesh(geo,mat,cap)
 m.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(cap*3),3)
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);m.instanceColor.setUsage(THREE.DynamicDrawUsage)
 m.frustumCulled=false;m.castShadow=false;m.receiveShadow=false
 m.renderOrder=order||0;m.count=0;m.visible=false
 r3xGroup.add(m)
 r3xM[name]={mesh:m,n:0,cap}
}
function r3xInit(){
 r3xGroup=new THREE.Group();r3xGroup.name='r3fx'
 r3Root.add(r3xGroup)
 r3xZ.set(0,0,1)
 const toon=r3Toon('#ffffff'),basic=new THREE.MeshBasicMaterial({color:0xffffff})
 const glowMap=r3Glow('#ffffff',1).map
 const add=(map,extra)=>new THREE.MeshBasicMaterial(Object.assign({color:0xffffff,map,transparent:true,blending:THREE.AdditiveBlending,
  depthWrite:false,fog:false,toneMapped:false,forceSinglePass:true},extra||{}))
 r3xMake('box',new THREE.BoxGeometry(1,1,1),toon)
 r3xMake('sph',new THREE.SphereGeometry(1,12,9),toon)
 r3xMake('cyl',new THREE.CylinderGeometry(1,1,1,14),toon)
 r3xMake('oct',new THREE.OctahedronGeometry(1,0),toon)
 r3xMake('octB',new THREE.OctahedronGeometry(1,0),basic)
 r3xMake('segS',new THREE.BoxGeometry(1,1,1),basic)
 r3xMake('segA',new THREE.BoxGeometry(1,1,1),add(null),9)
 r3xMake('halo',new THREE.PlaneGeometry(1,1),add(glowMap),10)
 const bg=new THREE.CylinderGeometry(1,1,1,20,1,true);bg.translate(0,.5,0)
 r3xMake('beam',bg,add(r3xTexBeam(),{side:THREE.DoubleSide}),8)
 const rg=new THREE.RingGeometry(.9,1,64);rg.rotateX(-Math.PI/2)
 r3xMake('ring',rg,add(null,{side:THREE.DoubleSide}),8)
 r3xMake('smoke',new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({color:0xffffff,map:glowMap,transparent:true,opacity:.5,depthWrite:false}),7)
 r3xMake('gho',new THREE.SphereGeometry(1,12,9),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.3,depthWrite:false}),7)
 const dg=new THREE.PlaneGeometry(1,1);dg.rotateX(-Math.PI/2)
 r3xMake('decal',dg,new THREE.MeshBasicMaterial({color:0xffffff,map:r3xTexBlot(),transparent:true,opacity:.5,depthWrite:false}),2)
 r3xLight=new THREE.PointLight(0xffffff,0,420,1)
 r3xLight.castShadow=false
 r3xGroup.add(r3xLight)
}
// ---- instance writers ----
function r3xPut(name,x,y,z,sx,sy,sz,ry,col,k,rx,rz){
 const M=r3xM[name];if(M.n>=M.cap)return
 r3xE.set(rx||0,ry||0,rz||0,'YXZ');r3xQ.setFromEuler(r3xE)
 const u=r3xU===1||name==='beam'||name==='ring'?1:r3xU
 r3xV.set(x,y,z);r3xS.set(sx*u,sy*u,sz*u)
 r3xMat.compose(r3xV,r3xQ,r3xS)
 M.mesh.setMatrixAt(M.n,r3xMat)
 const a=M.mesh.instanceColor.array,i=M.n*3,f=k===undefined?1:k
 a[i]=col.r*f;a[i+1]=col.g*f;a[i+2]=col.b*f
 M.n++
}
function r3xBill(name,x,y,z,size,col,k){
 const M=r3xM[name];if(M.n>=M.cap)return
 r3xV.set(x,y,z);r3xS.set(size*r3xU,size*r3xU,1)
 r3xMat.compose(r3xV,r3xCam.quaternion,r3xS)
 M.mesh.setMatrixAt(M.n,r3xMat)
 const a=M.mesh.instanceColor.array,i=M.n*3,f=k===undefined?1:k
 a[i]=col.r*f;a[i+1]=col.g*f;a[i+2]=col.b*f
 M.n++
}
function r3xSeg(name,ax,ay,az,bx,by,bz,w,col,k){
 const M=r3xM[name];if(M.n>=M.cap)return
 r3xD.set(bx-ax,by-ay,bz-az)
 const len=r3xD.length();if(len<1e-3)return
 r3xD.multiplyScalar(1/len)
 r3xQ.setFromUnitVectors(r3xZ,r3xD)
 r3xV.set((ax+bx)/2,(ay+by)/2,(az+bz)/2);r3xS.set(w,w,len)
 r3xMat.compose(r3xV,r3xQ,r3xS)
 M.mesh.setMatrixAt(M.n,r3xMat)
 const a=M.mesh.instanceColor.array,i=M.n*3,f=k===undefined?1:k
 a[i]=col.r*f;a[i+1]=col.g*f;a[i+2]=col.b*f
 M.n++
}
// upload only the used part of a pooled attribute (perf rule 6)
function r3xUp(a,n){a.updateRange.offset=0;a.updateRange.count=n*a.itemSize;a.needsUpdate=true}
function r3xFlush(){
 for(const n in r3xM){
  const M=r3xM[n]
  M.mesh.count=M.n;M.mesh.visible=M.n>0
  if(M.n>0){r3xUp(M.mesh.instanceMatrix,M.n);r3xUp(M.mesh.instanceColor,M.n)}
  M.n=0
 }
}
function r3xFlashAt(x,y,col,power){
 if(power>r3xFlash){r3xFlash=power;r3xFlashCol=col;r3xFx=x;r3xFz=y}
}

// ---- particles ----
function r3xSpawn(typ,x,y,z,vx,vy,vz,life,size,col,grav){
 const P=r3xP,i=P.n
 if(i>=r3xPN)return
 P.x[i]=x;P.y[i]=y;P.z[i]=z;P.vx[i]=vx;P.vy[i]=vy;P.vz[i]=vz;P.life[i]=life;P.max[i]=life;P.size[i]=size
 P.grav[i]=grav;P.typ[i]=typ;P.col[i]=col;P.n++
}
function r3xDecal(x,z,s,life){
 const D=r3xDc;let i=D.n
 if(i>=r3xDN){ // recycle the oldest (index 0)
  D.x.copyWithin(0,1);D.z.copyWithin(0,1);D.s.copyWithin(0,1);D.a.copyWithin(0,1);D.life.copyWithin(0,1);D.rot.copyWithin(0,1)
  i=r3xDN-1;D.n=i
 }
 D.x[i]=x;D.z[i]=z;D.s[i]=s;D.a[i]=0;D.life[i]=life;D.rot[i]=Math.random()*6.28;D.n++
}
const r3xInk=()=>r3xC('#152a2c'),r3xSparkCol=()=>r3xC('#ffe9a8')
function r3xHitFx(e){
 const lite=r3xLite,h=Math.max(10,e.r*1.1),n=lite?2:4
 r3xSpawn(0,e.x,h,e.y,0,0,0,.12,e.r*2.2+18,r3xC('#fff4cf'),0)
 for(let i=0;i<n;i++){
  const a=Math.random()*6.283,sp=110+Math.random()*170
  r3xSpawn(0,e.x,h,e.y,Math.cos(a)*sp,60+Math.random()*130,Math.sin(a)*sp,.28+Math.random()*.16,5+Math.random()*3,r3xSparkCol(),520)
 }
}
function r3xKillFx(rec){
 const lite=r3xLite,big=rec.boss,R=rec.r,n=(lite?6:11)*(big?2:1),ink=r3xInk()
 for(let i=0;i<n;i++){
  const a=Math.random()*6.283,sp=70+Math.random()*190*(big?1.5:1)
  r3xSpawn(1,rec.x,R*.9,rec.y,Math.cos(a)*sp,90+Math.random()*240,Math.sin(a)*sp,.28+Math.random()*.16,3+Math.random()*(big?7:4.5),ink,900)
 }
 for(let i=0;i<(lite?3:6);i++){
  const a=Math.random()*6.283,sp=20+Math.random()*60
  r3xSpawn(2,rec.x+Math.cos(a)*R*.4,R*.5,rec.y+Math.sin(a)*R*.4,Math.cos(a)*sp,40+Math.random()*60,Math.sin(a)*sp,.7+Math.random()*.5,7+Math.random()*4,r3xC('#7fffd0'),-40)
 }
 r3xSpawn(3,rec.x,R,rec.y,0,16,0,.4,R*2.0,r3xC('#cfd9d2'),0)
 r3xSpawn(0,rec.x,R,rec.y,0,0,0,.14,R*3.4,r3xC('#e8fff4'),0)
 r3xDecal(rec.x,rec.y,R*(big?2.4:1.15),1.0)
}
function r3xParticles(dt){
 const P=r3xP
 for(let i=P.n-1;i>=0;i--){
  if(dt>0){
   P.life[i]-=dt
   if(P.life[i]<=0){const j=P.n-1;if(i!==j){for(const k of ['x','y','z','vx','vy','vz','life','max','size','grav','typ','col'])P[k][i]=P[k][j]};P.n--;continue}
   P.vy[i]-=P.grav[i]*dt
   P.x[i]+=P.vx[i]*dt;P.y[i]+=P.vy[i]*dt;P.z[i]+=P.vz[i]*dt
   if(P.y[i]<2&&P.vy[i]<0){
    if(P.typ[i]===1){
     if(Math.random()<.2)r3xDecal(P.x[i],P.z[i],P.size[i]*1.8,.9)
     P.life[i]=0.001
    }else{P.y[i]=2;P.vy[i]*=-.3;P.vx[i]*=.6;P.vz[i]*=.6}
   }
  }
  const f=P.life[i]/P.max[i],t=P.typ[i]
  if(t===0)r3xBill('halo',P.x[i],P.y[i],P.z[i],P.size[i]*(.4+.6*f),P.col[i],f)
  else if(t===1){const s=P.size[i]*Math.min(1,f*4);r3xPut('sph',P.x[i],P.y[i],P.z[i],s,s,s,0,P.col[i])}
  else if(t===2)r3xBill('halo',P.x[i],P.y[i],P.z[i],P.size[i]*(.5+.5*f),P.col[i],f*.8)
  else r3xBill('smoke',P.x[i],P.y[i],P.z[i],P.size[i]*(1.6-f*.7),P.col[i],1)
 }
}
function r3xDecals(dt){
 const D=r3xDc,fl=r3xC((r3Stages[r3StageNo]||r3Stages[0]).floor),ink=r3xInk()
 const col=r3xTmpC
 for(let i=D.n-1;i>=0;i--){
  if(dt>0){
   D.life[i]-=dt
   if(D.life[i]<=0){const j=D.n-1;if(i!==j){for(const k of ['x','z','s','a','life','rot'])D[k][i]=D[k][j]};D.n--;continue}
   D.a[i]=Math.min(1,D.a[i]+dt*9)
  }
  const f=Math.min(1,D.life[i]/.5),s=D.s[i]*(.5+.5*D.a[i])
  col.copy(fl).lerp(ink,f*.9)
  r3xPut('decal',D.x[i],2,D.z[i],s,1,s,D.rot[i],col)
 }
}
let r3xTmpC=null

// ---- drops ----
function r3xDrops(t){
 const cx=r3Cam.x,cy=r3Cam.y,lite=r3xLite,L2=1900*1900
 r3xU=1.4
 for(const o of drops){
  const dx=o.x-cx,dy=o.y-cy
  if(dx*dx+dy*dy>L2)continue
  const x=o.x,z=o.y,sd=o.x*.05+o.y*.03,bob=Math.sin(t*3+sd)*2.5,spin=t*2.2+sd
  switch(o.type){
  case 'qi':{
   const s=4.6+Math.min(4,(o.value||1)*.45),h=13+bob
   r3xPut('octB',x,h,z,s*.62,s*1.2,s*.62,spin,r3xC('#81ffe1'),1,0,0)
   r3xPut('octB',x,h+s*.35,z,s*.28,s*.5,s*.28,spin,r3xC('#ffffff'),1,0,0)
   if(!lite||(o.value||1)>3)r3xBill('halo',x,h,z,s*2.0,r3xC('#60ffcd'),.35)
   break}
  case 'jade':{
   const k=(o.value||3)>=5?1.35:1,h=15+bob
   r3xPut('cyl',x,h,z,8.5*k,2.2*k,8.5*k,spin,r3xC('#4fae86'),1,0,Math.PI/2)
   r3xPut('cyl',x,h,z,3.2*k,2.7*k,3.2*k,spin,r3xC('#173f31'),1,0,Math.PI/2)
   r3xBill('halo',x,h,z,34*k,r3xC('#86dfbd'),.5)
   break}
  case 'stone':{
   const h=15+bob
   r3xPut('octB',x,h,z,5.5,8,5.5,spin,r3xC('#8fc8ff'),1,0,0)
   r3xPut('octB',x,h,z,2.6,4,2.6,spin,r3xC('#eaf6ff'),1,0,0)
   r3xBill('halo',x,h,z,32,r3xC('#9fd8ff'),.55)
   break}
  case 'shard':{
   const col=r3xC(heroes[o.hero]?heroes[o.hero].color:'#ffffff'),h=19+bob
   r3xPut('octB',x,h,z,5.5,12,5.5,spin,col,1,0,0)
   r3xPut('octB',x,h,z,2.4,6,2.4,spin,r3xC('#ffffff'),.8,0,0)
   r3xBill('halo',x,h,z,44,col,.6)
   r3xPut('beam',x,0,z,1.8,70,1.8,0,col,.4)
   break}
  case 'page':{
   const h=20+bob,ry=Math.sin(t*1.6+sd)*.7
   r3xPut('box',x,h,z,12,18,1.6,ry,r3xC('#efe2bf'),1,0,0)
   r3xPut('box',x,h,z,8,1,1.9,ry,r3xC('#5a3a1a'),1,0,0)
   r3xPut('cyl',x,h+10,z,1.9,16,1.9,ry+Math.PI/2,r3xC('#8b5a2b'),1,0,Math.PI/2)
   r3xPut('cyl',x,h-10,z,1.9,16,1.9,ry+Math.PI/2,r3xC('#8b5a2b'),1,0,Math.PI/2)
   r3xBill('halo',x,h,z,48,r3xC('#f4d48f'),.65)
   r3xPut('beam',x,0,z,2,90,2,0,r3xC('#f4d48f'),.35)
   break}
  case 'bun':{
   const h=10+bob*.6
   r3xPut('sph',x,h,z,10,8,10,0,r3xC('#f4ead4'),1)
   r3xPut('sph',x,h+6.5,z,3,2.2,3,0,r3xC('#e0cfae'),1)
   r3xBill('halo',x,h,z,38,r3xC('#fff3d3'),.35)
   break}
  case 'vortex':{
   r3xBill('halo',x,18,z,60+Math.sin(t*5)*8,r3xC('#7ffed6'),.5)
   for(let j=0;j<3;j++){
    const f=(t*1.1+j/3)%1,r=34*(1-f)+4
    r3xPut('ring',x,3+j*.2,z,r,1,r,0,r3xC('#7ffed6'),f*1.1+.1)
   }
   for(let j=0;j<8;j++){
    const f=(t*.9+j/8)%1,a=t*5+j*.785,r=26-f*20,h=3+f*36,s=2.6+(1-f)*1.2
    r3xPut('octB',x+Math.cos(a)*r,h,z+Math.sin(a)*r,s*.7,s*1.3,s*.7,a,r3xC('#e2fff4'),.4+.6*(1-f),0,0)
   }
   break}
  case 'talisman':{
   const h=22+bob,ry=Math.sin(t*2+sd)*.8,rz=Math.sin(t*3+sd)*.15
   r3xPut('box',x,h,z,14,25,.9,ry,r3xC('#c33a2a'),1,0,rz)
   r3xPut('box',x,h,z,11,21,1.2,ry,r3xC('#f6d27e'),1,0,rz)
   r3xPut('box',x,h,z,4,10,1.5,ry,r3xC('#8a1c12'),1,0,rz)
   r3xBill('halo',x,h,z,46,r3xC('#ffcf7a'),.5)
   r3xPut('beam',x,0,z,2,80,2,0,r3xC('#ff8a5a'),.35)
   break}
  case 'chest':{
   const a=.62+Math.sin(t*2+sd)*.07,ca=Math.cos(a),sa=Math.sin(a),pulse=Math.sin(t*5+sd)
   r3xPut('box',x,8,z,30,16,22,0,r3xC('#5b2c1c'),1)
   r3xPut('box',x-10,8,z,3.6,16.6,22.6,0,r3xC('#e8bf62'),1)
   r3xPut('box',x+10,8,z,3.6,16.6,22.6,0,r3xC('#e8bf62'),1)
   r3xPut('box',x,16.4,z+10.5,30.4,1.6,1.6,0,r3xC('#e8bf62'),1)
   // the lid hangs open on its back edge; golden light spills out
   const ly=16+3.5*ca+11*sa,lz=z-11+(-3.5*sa+11*ca)
   r3xPut('box',x,ly,lz,30,7,22,0,r3xC('#8a4526'),1,-a,0)
   r3xPut('box',x-10,ly,lz,3.6,7.6,22.6,0,r3xC('#e8bf62'),1,-a,0)
   r3xPut('box',x+10,ly,lz,3.6,7.6,22.6,0,r3xC('#e8bf62'),1,-a,0)
   r3xPut('box',x,16.6,z,25,.8,17,0,r3xC('#ffe39a'),1)
   r3xBill('halo',x,22,z,92+pulse*8,r3xC('#ffd27a'),.8)
   r3xPut('beam',x,16,z,4.5,200,4.5,0,r3xC('#ffda79'),.35+.06*pulse)
   if(!lite)for(let j=0;j<4;j++){
    const f=(t*.7+j/4)%1,aa=j*1.9+t
    r3xPut('octB',x+Math.cos(aa)*9*(1-f*.4),18+f*50,z+Math.sin(aa)*5,1.8,2.8,1.8,aa,r3xC('#ffeaa8'),1-f,0,0)
   }
   break}
  case 'gear':{
   const it=o.item,rar=it?it.rarity:0,col=r3xC(rarities[rar][1]),h=20+bob+rar,pulse=Math.sin(t*5+sd)
   r3xPut('box',x,h,z,19,19,4,spin,col,1,0,0)
   r3xPut('box',x,h,z,14,14,5.2,spin,r3xC('#14282b'),1,0,0)
   r3xPut('box',x,h,z,6,6,5.8,spin,col,.9,0,0)
   r3xBill('halo',x,h,z,52+rar*10+pulse*5,col,.7)
   if(rar>=2){
    const w=2.5+rar*1.1,H=140+rar*30
    r3xPut('beam',x,0,z,w,H,w,0,col,.6)
    r3xPut('beam',x,0,z,w*.4,H*.8,w*.4,0,r3xC('#ffffff'),.3)
   }
   if(rar>=3){
    const f=(t*.9)%1
    r3xPut('ring',x,3,z,16+f*34,1,16+f*34,0,col,1-f)
    if(!lite)for(let j=0;j<3;j++){
     const f2=(t*.6+j/3)%1,aa=j*2.1+t*2
     r3xPut('octB',x+Math.cos(aa)*12,10+f2*80,z+Math.sin(aa)*12,2,3.2,2,aa,col,1-f2,0,0)
    }
   }
   break}
  }
 }
}

function r3xDropsEnd(){r3xU=1}
// ---- hazards: enemy missiles ----
function r3xMissiles(){
 for(const h of hazards){
  if(h.type!=='missile')continue
  const sp=Math.hypot(h.vx,h.vy)||1,dx=h.vx/sp,dz=h.vy/sp,H=26
  const yaw=Math.atan2(dx,dz)
  if(h.look==='leaf'){
   r3xPut('oct',h.x,H,h.y,3.2,1.2,11,yaw,r3xC('#9be37a'),1,0,0)
   r3xSeg('segA',h.x,H,h.y,h.x-dx*34,H,h.y-dz*34,2.2,r3xC('#9be37a'),.4)
  }else if(h.look==='shard'){
   r3xPut('octB',h.x,H,h.y,3.2,3.2,10,yaw,r3xC('#e6f6ff'),1,0,0)
   r3xBill('halo',h.x,H,h.y,30,r3xC('#9cdcff'),.8)
   r3xSeg('segA',h.x,H,h.y,h.x-dx*40,H,h.y-dz*40,2.6,r3xC('#9cdcff'),.5)
  }else{
   const tx=h.x-dx*16,tz=h.y-dz*16
   r3xSeg('segS',tx,H,tz,h.x+dx*6,H,h.y+dz*6,1.7,r3xC('#ffd6a0'),1)
   r3xPut('octB',h.x+dx*9,H,h.y+dz*9,2.9,2.9,6,yaw,r3xC('#ff7a4e'),1,0,0)
   r3xPut('box',tx,H,tz,5,.7,5,yaw,r3xC('#ffe9c8'),1,0,0)
   r3xPut('box',tx,H,tz,.7,5,5,yaw,r3xC('#ffe9c8'),1,0,0)
   r3xSeg('segA',h.x,H,h.y,h.x-dx*48,H,h.y-dz*48,2.4,r3xC('#ff9a5a'),.45)
   r3xBill('halo',h.x+dx*9,H,h.y+dz*9,22,r3xC('#ff8a4e'),.7)
  }
 }
}

// ---- hazards: falling mortar blasts (storm) ----
function r3xStorms(dt,t){
 if(typeof runStormPos!=='function')return
 const cx=r3Cam.x,cy=r3Cam.y,L2=2100*2100
 for(const h of hazards){
  if(h.type!=='storm'||!(h.life>0))continue
  const cdx=h.x-cx,cdy=h.y-cy
  if(cdx*cdx+cdy*cdy>L2)continue
  runStormPos(h,r3xMP1)
  const mx=r3xMP1.x,mh=r3xMP1.h,mz=r3xMP1.y,u=r3xMP1.u
  const vlen=Math.hypot(r3xMP1.vx,r3xMP1.vh,r3xMP1.vy)||1
  const dx=r3xMP1.vx/vlen,dy=r3xMP1.vh/vlen,dz=r3xMP1.vy/vlen
  const yaw=Math.atan2(dx,dz),pitch=-Math.asin(Math.max(-1,Math.min(1,dy)))
  const look=h.look||'fire'
  const trailCol=r3xC(look==='spout'?'#8ee6ff':look==='ice'?'#c4ecff':look==='arrows'?'#e6b974':'#ff7d32')
  const smokeCol=r3xC(look==='spout'?'#c8eef8':look==='ice'?'#e2f3ff':look==='arrows'?'#bfa37e':'#594038')
  const sparkCol=r3xC(look==='spout'?'#c8f4ff':look==='ice'?'#eef8ff':look==='arrows'?'#ffd898':'#ffb454')

  // Curved ballistic arc trail + billowing smoke behind the shell
  let px=mx,py=mh,pz=mz,prevU=u
  const steps=r3xLite?3:5
  for(let i=1;i<=steps;i++){
   const pu=Math.max(0,u-i*.048)
   if(pu>=prevU-.001)break
   runStormPos(h,r3xMP2,pu)
   const f=1-i/(steps+1)
   r3xSeg('segA',px,py,pz,r3xMP2.x,r3xMP2.h,r3xMP2.y,1.8+6.2*f,trailCol,.72*f)
   if(!r3xLite||(i&1))r3xBill('smoke',r3xMP2.x,r3xMP2.h,r3xMP2.y,16+i*6.5,smokeCol,1)
   px=r3xMP2.x;py=r3xMP2.h;pz=r3xMP2.y;prevU=pu
  }

  // Overhead ground shadow tracking directly beneath the falling shell
  const shS=28*(1.25-.55*u)
  r3xPut('decal',mx,2.1,mz,shS,1,shS,0,r3xInk())

  // Stage-styled falling mortar projectile
  if(look==='spout'){
   r3xPut('sph',mx,mh,mz,11.5,11.5,16,yaw,r3xC('#1c707e'),1,pitch,0)
   r3xPut('octB',mx+dx*10,mh+dy*10,mz+dz*10,6.5,6.5,10,yaw,r3xC('#cef6ff'),1,pitch,0)
   r3xBill('halo',mx,mh,mz,62+18*u,r3xC('#7be0ff'),.85)
  }else if(look==='ice'){
   const spin=t*4.5+h.x*.05
   r3xPut('oct',mx,mh,mz,13.5,18,12.5,spin,r3xC('#a6dcff'),1,spin*.7,spin*.4)
   r3xPut('octB',mx,mh,mz,8.5,12,8.5,spin,r3xC('#ffffff'),1,spin*.7,spin*.4)
   r3xBill('halo',mx,mh,mz,64+16*u,r3xC('#bce8ff'),.85)
  }else if(look==='arrows'){
   // Tight plunging cluster of five war-arrows riding the mortar arc
   const rl=Math.hypot(-dz,dx)
   const ux=rl>1e-3?-dz/rl:1,uz=rl>1e-3?dx/rl:0
   const vx=-uz*dy,vy=uz*dx-ux*dz,vz=ux*dy
   for(let j=0;j<5;j++){
    const ang=j*1.5708,rad=j?11:0,ca=Math.cos(ang)*rad,sa=Math.sin(ang)*rad
    const ax=mx+ca*ux+sa*vx,ay=mh+sa*vy,az=mz+ca*uz+sa*vz
    r3xSeg('segS',ax-dx*24,ay-dy*24,az-dz*24,ax+dx*10,ay+dy*10,az+dz*10,2.2,r3xC('#dfba82'),1)
    r3xPut('octB',ax+dx*12,ay+dy*12,az+dz*12,3.4,3.4,7.5,yaw,r3xC('#ffae4a'),1,pitch,0)
   }
   r3xBill('halo',mx,mh,mz,54+14*u,r3xC('#ffba68'),.75)
  }else{
   // Fire mortar bomb: cast-iron ovoid shell with glowing ember warhead & hot tail flare
   r3xPut('sph',mx,mh,mz,11.5,11.5,15.5,yaw,r3xC('#2e201d'),1,pitch,0)
   r3xPut('oct',mx-dx*10,mh-dy*10,mz-dz*10,7,7,8,yaw,r3xC('#6b3c29'),1,pitch,0)
   r3xPut('octB',mx+dx*11,mh+dy*11,mz+dz*11,7.5,7.5,10,yaw,r3xC('#ff8c34'),1,pitch,0)
   r3xPut('octB',mx+dx*13,mh+dy*13,mz+dz*13,4.2,4.2,6,yaw,r3xC('#fff1b8'),1,pitch,0)
   r3xBill('halo',mx,mh,mz,66+20*u,r3xC('#ff6e2a'),.9)
  }

  // Shed trailing embers / mist droplets in flight
  if(dt>0&&!r3xLite&&Math.random()<dt*24){
   r3xSpawn(0,mx-dx*10,mh-dy*10,mz-dz*10,(Math.random()-.5)*65,20+Math.random()*55,(Math.random()-.5)*65,
    .25+Math.random()*.18,7+Math.random()*5,sparkCol,160)
  }
 }
}

// ---- hazards: Mistress Wan's whirlpool and Abbot Huiyan's frost fissures (wave 7) ----
function r3xWhirlFissure(t){
 for(const h of hazards){
  if(h.type==='whirl'){
   const a=Math.max(0,Math.min(1,h.life/.4)),col=r3xC(h.color||'#ff8fc8'),pale=r3xC('#ffe6f2')
   r3xPut('ring',h.x,2.5,h.y,h.r,1,h.r,0,col,.4*a)
   const rb=h.r*(.9+.1*Math.sin(t*8))
   r3xPut('ring',h.x,3,h.y,rb,1,rb,0,pale,.2*a)
   r3xPut('ring',h.x,3.4,h.y,h.core,1,h.core,0,pale,.5*a)
   r3xBill('halo',h.x,6,h.y,h.core*2.4,col,.45*a)
   for(let j=0;j<3;j++){
    const a0=t*5+j*2.094
    let px=0,pz=0
    for(let i=0;i<=10;i++){
     const u=i/10,r=h.r-(h.r-h.core*.5)*u,an=a0+u*2.4,x=h.x+Math.cos(an)*r,z=h.y+Math.sin(an)*r
     if(i)r3xSeg('segA',px,4+u*6,pz,x,4+u*6+.6,z,3.2,col,.7*a)
     px=x;pz=z
    }
   }
  }else if(h.type==='fissure'){
   const col=r3xC(h.color||'#a98bff'),warn=r3xC('#ff7a5c')
   if(h.delay>0){
    const k=1-h.delay/(h.wait||1)
    for(let j=0;j<h.n;j++){
     const an=h.a+j*Math.PI*2/h.n,ca=Math.cos(an),sa=Math.sin(an)
     for(let d=0;d<h.len;d+=44)r3xSeg('segA',h.x+ca*d,2.5,h.y+sa*d,h.x+ca*Math.min(h.len,d+24),2.5,h.y+sa*Math.min(h.len,d+24),2.2,warn,.35+.5*k)
    }
   }else{
    const f=Math.max(0,h.life/h.max),step=h.len/(runZig.length-1),fk=.4+.6*f
    const white=r3xC('#f4f8ff')
    for(let j=0;j<h.n;j++){
     const an=h.a+j*Math.PI*2/h.n,ca=Math.cos(an),sa=Math.sin(an)
     let px=0,pz=0
     for(let i=0;i<runZig.length;i++){
      const d=i*step,o=runZig[i],x=h.x+ca*d-sa*o,z=h.y+sa*d+ca*o
      if(i){
       r3xSeg('segA',px,4,pz,x,4,z,10,col,.55*fk)
       r3xSeg('segA',px,5,pz,x,5,z,3,white,fk)
      }
      px=x;pz=z
     }
     for(let d=40;d<h.len;d+=60)r3xPut('oct',h.x+ca*d,7*f,h.y+sa*d,5*f+1,14*f+1,5*f+1,0,white,.9,0,0)
    }
   }
  }
 }
}

// ---- game.js effects ----
function r3xEffects(t){
 const cx=r3Cam.x,cy=r3Cam.y,L2=1900*1900
 for(const f of effects){
  if(f.damage||f.text)continue
  const dx=f.x-cx,dy=f.y-cy
  if(dx*dx+dy*dy>L2)continue
  const k=Math.max(0,f.life/f.max),fresh=!r3xSeen.has(f)
  if(fresh)r3xSeen.add(f)
  if(f.bolt){
   const fl=(Math.floor(t*45)&1)?1:.65,top=430,ex=f.x+20
   let px=ex,pz=f.y,py=top
   const wc=r3xC('#ffffff'),gc=r3xC('#8fc8ff')
   for(let j=1;j<=6;j++){
    const nx=f.x+(j<6?Math.sin(j*7+f.x)*22:0),nz=f.y+(j<6?Math.cos(j*5+f.y)*14:0),ny=top-j*70
    r3xSeg('segA',px,py,pz,nx,ny,nz,2.6,wc,k*fl)
    r3xSeg('segA',px,py,pz,nx,ny,nz,9,gc,k*fl*.6)
    if(j===2||j===4)r3xSeg('segA',nx,ny,nz,nx+(j===2?-45:50),ny-40,nz+14,1.6,gc,k*fl)
    px=nx;py=ny;pz=nz
   }
   r3xBill('halo',f.x,12,f.y,170*(.6+.4*k),r3xC('#bfe0ff'),k*.9)
   r3xBill('halo',f.x,380,f.y,90,r3xC('#9cc8ff'),k*.5)
   r3xPut('ring',f.x,3,f.y,10+(1-k)*60,1,10+(1-k)*60,0,gc,k)
   r3xFlashAt(f.x,f.y,gc,k*3.2)
   if(fresh){
    for(let i=0;i<(r3xLite?4:9);i++){const a=Math.random()*6.283,sp=80+Math.random()*180
     r3xSpawn(0,f.x,8,f.y,Math.cos(a)*sp,80+Math.random()*160,Math.sin(a)*sp,.35+Math.random()*.2,6,r3xC('#d6ecff'),520)}
   }
  }else if(f.puff){
   const fa=k<.3?k/.3:1,c=r3xC('#cfdcd4')
   for(let j=0;j<6;j++){
    const a=j*1.05+f.x*.1,e=1-k
    r3xBill('smoke',f.x+Math.cos(a)*e*40,10+e*26+j*2,f.y+Math.sin(a)*e*34,(10+e*28)*fa+3,c,1)
   }
  }else if(f.spark){
   const e=1-k,col=r3xC(f.spark)
   r3xBill('halo',f.x,12+e*30,f.y,(5+8*k)*2.2,col,k)
   r3xPut('octB',f.x,12+e*30,f.y,1.6*k+.6,2.4*k+.6,1.6*k+.6,t*4,col,1,0,0)
  }else if(f.ghost){
   const s=(f.r||18)*(.55+.3*k),col=r3xC('#bfe8ff'),fk=Math.max(.15,k)
   const M=r3xM.gho
   r3xPut('gho',f.x,s*1.5,f.y,s*.8*fk+s*.2,s*1.3*fk+s*.2,s*.7*fk+s*.2,0,col,1)
   r3xPut('gho',f.x,s*2.9,f.y,s*.5*fk+s*.1,s*.5*fk+s*.1,s*.5*fk+s*.1,0,col,1)
  }else{
   const R=(f.r||40)*(1-k),col=r3xC(f.color||'#a7fbe0'),e=1-k
   r3xPut('ring',f.x,3,f.y,R,1,R,0,col,k+.15)
   r3xPut('ring',f.x,3.4,f.y,R*.91,1,R*.91,0,r3xC('#fffacc'),k*.8)
   if(R>8)r3xPut('beam',f.x,0,f.y,R,10+22*k,R,0,col,k*.7)
   if(k>.45)r3xBill('halo',f.x,10,f.y,(f.r||40)*1.2*(.6+.4*e),col,(k-.45)*1.3)
   if(f.mortar){
    // Mortar ground impact fireball/plume & debris fountain
    const bh=16+e*34
    r3xBill('halo',f.x,bh,f.y,(f.r||70)*1.35*(.5+.5*e),col,k*1.1)
    if(k>.35)r3xBill('halo',f.x,bh*.7,f.y,(f.r||70)*.75,r3xC('#fff6d4'),(k-.35)*1.4)
    if(fresh){
     const n=r3xLite?4:10,sCol=r3xC(f.mortar==='spout'?'#c8f4ff':f.mortar==='ice'?'#ffffff':f.mortar==='arrows'?'#e6c07b':'#ffae4a')
     const smCol=r3xC(f.mortar==='spout'?'#c8eef8':f.mortar==='ice'?'#e0f0ff':'#5a423a')
     for(let i=0;i<n;i++){
      const a=Math.random()*6.283,sp=50+Math.random()*190
      r3xSpawn(0,f.x,10,f.y,Math.cos(a)*sp,130+Math.random()*190,Math.sin(a)*sp,.32+Math.random()*.24,7+Math.random()*6,sCol,640)
     }
     for(let i=0;i<(r3xLite?2:4);i++){
      const a=Math.random()*6.283,sp=20+Math.random()*55
      r3xSpawn(3,f.x+Math.cos(a)*16,12,f.y+Math.sin(a)*16,Math.cos(a)*sp,45+Math.random()*55,Math.sin(a)*sp,.45+Math.random()*.25,(f.r||70)*.55,smCol,0)
     }
    }
   }
   r3xFlashAt(f.x,f.y,col,k*(f.mortar?2.1:f.r>=80?1.4:.7))
  }
 }
}

// ---- hit / kill detection ----
function r3xWatch(dt){
 r3xFid++
 let hits=22,kills=12
 for(const e of foes){
  let rec=r3xRecs.get(e)
  if(!rec){rec={e,hit:e.hit>0?1:0,x:e.x,y:e.y,r:e.r,boss:!!e.boss,stamp:0};r3xRecs.set(e,rec)}
  if(dt>0&&e.hit>0&&rec.hit<=0&&hits>0){hits--;r3xHitFx(e)}
  rec.hit=e.hit;rec.x=e.x;rec.y=e.y;rec.r=e.r;rec.stamp=r3xFid
 }
 for(const rec of r3xRecs.values()){
  if(rec.stamp===r3xFid)continue
  r3xRecs.delete(rec.e)
  if(dt>0&&rec.e.hp<=0&&kills>0){kills--;r3xKillFx(rec)}
 }
}

r3Native.drops=true
for(const k of ['bolt','puff','spark','ghost','ring'])r3Native.effects.add(k)
r3Native.hazards.add('missile')
r3Native.hazards.add('whirl')
r3Native.hazards.add('fissure')

r3Layer({name:'fx',order:60,
 init(){r3xTmpC=new THREE.Color();r3xInit()},
 begin(){
  r3xGroup.visible=true
  r3xP.n=0;r3xDc.n=0;r3xRecs.clear();r3xFlash=0;r3xLight.intensity=0
 },
 frame(dt,t){
  if(!r3xGroup)return
  r3xCam=r3Camera;r3xLite=r3Gfx.quality==='low'?1:0
  r3xFlash=0
  r3xWatch(dt)
  r3xDrops(t);r3xU=1
  r3xMissiles()
  r3xStorms(dt,t)
  r3xWhirlFissure(t)
  r3xEffects(t)
  r3xParticles(dt)
  r3xDecals(dt)
  r3xFlush()
  // one pooled light carries the brightest flash of the frame
  if(r3xFlash>0){
   r3xLight.color.copy(r3xFlashCol);r3xLight.position.set(r3xFx,60,r3xFz)
   r3xLight.intensity=Math.min(3.5,r3xFlash)
  }else r3xLight.intensity=0
 },
 end(){
  if(!r3xGroup)return
  r3xGroup.visible=false
  r3xP.n=0;r3xDc.n=0;r3xRecs.clear()
  for(const n in r3xM){r3xM[n].n=0;r3xM[n].mesh.count=0}
  r3xLight.intensity=0
 }
})
